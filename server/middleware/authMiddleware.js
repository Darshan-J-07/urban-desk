import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { demoEnabled, getJwtSecret, isDemoEmail } from '../config/security.js';

export async function findSessionUser(token) {
  let id;
  try {
    ({ id } = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }));
  } catch {
    return null;
  }
  if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) return null;
  const user = await User.findById(id).select('-password').populate('department');
  return user && (demoEnabled() || !isDemoEmail(user.email)) ? user : null;
}

export async function protect(req, res, next) {
  const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
  try {
    const user = token && await findSessionUser(token);
    if (!user) return res.status(401).json({ error: 'A valid session is required.' });
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Your role cannot perform this action.' });
    }
    next();
  };
}
