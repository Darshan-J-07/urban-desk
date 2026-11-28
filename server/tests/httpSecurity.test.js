import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../server.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';

let database, server, base;
const password = randomBytes(16).toString('hex');
const mail = (name) => name + '@example.test';
const bearer = (token) => ({ Authorization: 'Bearer ' + token });
const request = (path, { method = 'GET', token, body } = {}) => fetch(base + path, {
  method,
  headers: { ...(token ? bearer(token) : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});
const register = async (name) => {
  const response = await request('/api/auth/register', { method: 'POST', body: {
    name, email: mail(name), password, role: 'admin',
  } });
  assert.equal(response.status, 201);
  return response.json();
};

before(async () => {
  process.env.NODE_ENV = 'production';
  process.env.LOCAL_DEMO = 'true';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  delete process.env.CRON_SECRET;
  database = await MongoMemoryServer.create();
  await mongoose.connect(database.getUri());
  await User.init();
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await mongoose.disconnect();
  await database?.stop();
});

test('production disables demo endpoints and requires notification authentication', async () => {
  assert.equal((await request('/api/auth/demo-login', { method: 'POST', body: { email: mail('admin') } })).status, 404);
  assert.equal((await request('/api/auth/demo-users')).status, 404);
  assert.equal((await request('/api/notifications')).status, 401);
  assert.equal((await request('/api/cron/escalate', { method: 'POST' })).status, 401);
});

test('registration uses citizen role, valid passwords, and existing sessions', async () => {
  const user = await register('citizen');
  assert.equal(user.role, 'citizen');
  assert.equal((await request('/api/auth/login', { method: 'POST', body: { email: user.email, password: 'incorrect password' } })).status, 401);
  assert.equal((await request('/api/auth/login', { method: 'POST', body: { email: user.email, password } })).status, 200);
  assert.equal((await request('/api/auth/me', { token: user.token })).status, 200);
  assert.equal((await request('/api/sla-rules', { token: user.token, method: 'PATCH', body: {} })).status, 403);
  await User.deleteOne({ _id: user._id });
  assert.equal((await request('/api/auth/me', { token: user.token })).status, 401);
});

test('notification reads and writes are scoped to the authenticated account', async () => {
  const owner = await register('owner');
  const stranger = await register('stranger');
  const notification = await Notification.create({ user: owner._id, issue: new mongoose.Types.ObjectId(), message: 'Local test' });
  const list = await request('/api/notifications?userId=' + owner._id, { token: stranger.token });
  assert.deepEqual(await list.json(), []);
  const payload = { id: String(notification._id) };
  assert.equal((await request('/api/notifications', { method: 'PATCH', token: stranger.token, body: payload })).status, 404);
  assert.equal((await request('/api/notifications', { method: 'PATCH', token: owner.token, body: payload })).status, 200);
  assert.equal((await Notification.findById(notification._id)).read, true);
});
