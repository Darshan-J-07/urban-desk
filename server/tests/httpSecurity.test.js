import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { Issue } from '../models/Issue.js';
import { Department } from '../models/Department.js';
import { Category } from '../models/Category.js';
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
  await Promise.all([User.init(), Issue.init(), Notification.init()]);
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

const submitReport = (token, category, photos) => request('/api/issues', { method: 'POST', token, body: {
  title: 'Local integration test report', description: 'An issue created on disposable storage.',
  category_id: String(category._id), lat: 12.98, lng: 77.6, photos,
} });
const changeStatus = (issue, token, status, details = {}) => request('/api/issues/' + issue._id + '/status', {
  method: 'PATCH', token, body: { status, ...details },
});
async function fixtures(name) {
  const reporter = await register(name + '-reporter');
  const department = await Department.create({ name, code: name });
  const category = await Category.create({ name, department: department._id });
  const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#80a000' } }).png().toBuffer();
  return { reporter, department, category, png: 'data:image/png;base64,' + image.toString('base64') };
}
async function account(name, role, department) {
  const user = await register(name);
  await User.updateOne({ _id: user._id }, { role, department });
  return user;
}

test('report uploads require authentication and reject unsupported, oversized or invalid image content', async () => {
  const { reporter, category, png } = await fixtures('uploads');
  assert.equal((await submitReport(undefined, category, [png])).status, 401);
  const oversized = 'data:image/png;base64,' + Buffer.alloc(2 * 1024 * 1024 + 1).toString('base64');
  for (const values of [[png, png, png, png], [png.replace('image/png', 'image/jpeg')], ['https://example.test/file.png'], ['data:image/png;base64,YQ=='], [oversized]]) {
    assert.equal((await submitReport(reporter.token, category, values)).status, 400);
  }
  assert.equal(await Issue.countDocuments({ category: category._id }), 0);
  const response = await submitReport(reporter.token, category, [png]);
  assert.equal(response.status, 201);
  const report = await response.json();
  assert.match(report.photos[0].url, /^data:image\/webp;base64,/);
});

test('officer department and reporter ownership restrict the complete proof and dispute lifecycle', async () => {
  const { reporter, department, category, png } = await fixtures('lifecycle');
  const officer = await account('assigned-officer', 'officer', department._id);
  const outside = await Department.create({ name: 'outside', code: 'outside' });
  const other = await account('outside-officer', 'officer', outside._id);
  const stranger = await register('unrelated-citizen');
  const response = await submitReport(reporter.token, category, [png]);
  assert.equal(response.status, 201);
  const issue = await response.json();
  assert.equal((await changeStatus(issue, other.token, 'Acknowledged')).status, 403);
  assert.equal((await changeStatus(issue, reporter.token, 'Acknowledged')).status, 403);
  assert.equal((await changeStatus(issue, officer.token, 'Acknowledged')).status, 200);
  assert.equal((await changeStatus(issue, officer.token, 'In Progress')).status, 200);
  const proof = { note: 'Repaired and checked.', proofPhotoUrl: png };
  assert.equal((await changeStatus(issue, officer.token, 'Resolved', { ...proof, proofPhotoUrl: 'data:image/png;base64,YQ==' })).status, 400);
  assert.equal((await changeStatus(issue, officer.token, 'Resolved', proof)).status, 200);
  assert.equal((await changeStatus(issue, stranger.token, 'Reopened', { note: 'Recheck requested.' })).status, 403);
  assert.equal((await changeStatus(issue, reporter.token, 'Reopened', { note: 'Recheck requested.' })).status, 200);
  const stored = await Issue.findById(issue._id);
  assert.equal(stored.status, 'Reopened');
  assert.equal(stored.photos.filter((photo) => photo.kind === 'proof').length, 1);
});

test('concurrent issue submissions have distinct IDs and overlapping status updates append one event', async () => {
  const { reporter, department, category, png } = await fixtures('parallel');
  const submitted = await Promise.all(Array.from({ length: 5 }, () => submitReport(reporter.token, category, [png])));
  assert.deepEqual(submitted.map((response) => response.status), Array(5).fill(201));
  const issues = await Promise.all(submitted.map((response) => response.json()));
  assert.equal(new Set(issues.map((issue) => issue.public_id)).size, 5);
  const officer = await account('parallel-officer', 'officer', department._id);
  const updates = await Promise.all(issues.slice(0, 2).map(() => changeStatus(issues[0], officer.token, 'Acknowledged')));
  const codes = updates.map((response) => response.status).sort();
  assert.equal(codes[0], 200);
  assert.ok([400, 409].includes(codes[1]));
  const issue = await Issue.findById(issues[0]._id);
  assert.equal(issue.status, 'Acknowledged');
  assert.equal(issue.events.filter((event) => event.toStatus === 'Acknowledged').length, 1);
});

test('overlapping SLA jobs persist one escalation and retry a failed notification safely', async (context) => {
  const { reporter, department, category, png } = await fixtures('sla');
  const admin = await account('sla-admin', 'admin', department._id);
  const issue = await (await submitReport(reporter.token, category, [png])).json();
  await Issue.updateOne({ _id: issue._id }, { sla_deadline: new Date(Date.now() - 60_000) });
  const escalate = () => request('/api/cron/escalate', { method: 'POST', token: admin.token });
  const actualUpdate = Notification.updateOne;
  const mocked = context.mock.method(Notification, 'updateOne', async function (...args) {
    if (args[0].deliveryKey) throw new Error('Transient local notification error');
    return actualUpdate.apply(this, args);
  });
  assert.equal((await escalate()).status, 500);
  mocked.mock.restore();
  const replies = await Promise.all([escalate(), escalate(), escalate()]);
  assert.deepEqual(replies.map((reply) => reply.status), [200, 200, 200]);
  const stored = await Issue.findById(issue._id).select('+pendingEscalations');
  assert.equal(stored.escalation_level, 1);
  assert.equal(stored.events.filter((event) => event.eventType === 'escalation').length, 1);
  assert.equal(stored.pendingEscalations.length, 0);
  assert.equal(await Notification.countDocuments({ issue: issue._id, user: admin._id }), 1);
});
