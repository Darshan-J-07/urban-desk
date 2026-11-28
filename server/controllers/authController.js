import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { demoEnabled, getJwtSecret, isDemoEmail } from '../config/security.js';

const normalizeEmail = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const validPassword = (password) => typeof password === 'string' && Buffer.byteLength(password) <= 72;

function session(user) {
  const { _id, name, email, role, department, phone } = user;
  const token = jwt.sign({ id: String(_id) }, getJwtSecret(), { algorithm: 'HS256', expiresIn: '1d' });
  return { _id, name, email, role, department, phone, token };
}

export async function register(req, res, next) {
  const { name, password, phone } = req.body;
  const email = normalizeEmail(req.body.email);
  if (typeof name !== 'string' || !name.trim() || name.length > 100 || !validEmail(email)
    || isDemoEmail(email) || !validPassword(password) || password.length < 8
    || (phone != null && (typeof phone !== 'string' || phone.length > 32))) {
    return res.status(400).json({ error: 'Provide a valid name, email and password of at least eight characters.' });
  }
  try {
    const user = await User.create({ name: name.trim(), email, password, phone, role: 'citizen' });
    res.status(201).json(session(user));
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ error: 'User with this email already exists.' });
    next(error);
  }
}

export async function login(req, res, next) {
  const email = normalizeEmail(req.body.email);
  const { password } = req.body;
  if (!validEmail(email) || !validPassword(password)) {
    return res.status(400).json({ error: 'Provide a valid email and password.' });
  }
  try {
    const user = !isDemoEmail(email) && await User.findOne({ email }).populate('department');
    if (!user || !await user.matchPassword(password)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    res.json(session(user));
  } catch (error) {
    next(error);
  }
}

export async function demoLogin(req, res, next) {
  if (!demoEnabled()) return res.sendStatus(404);
  const email = normalizeEmail(req.body.email);
  if (!isDemoEmail(email)) return res.sendStatus(404);
  try {
    const user = await User.findOne({ email }).populate('department');
    if (!user) return res.sendStatus(404);
    res.json(session(user));
  } catch (error) {
    next(error);
  }
}

export function getMe(req, res) {
  res.json(req.user);
}
