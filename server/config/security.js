import { randomBytes } from 'node:crypto';
const localSecret = randomBytes(32).toString('hex');
export const demoEnabled = () => process.env.NODE_ENV === 'development' && process.env.LOCAL_DEMO === 'true';
export const isDemoEmail = (email) =>
  /^(admin|roads\.officer|sanitation\.officer|electricity\.officer|citizen[1-5])@civicfix\.org$/i.test(email);

export function getJwtSecret() {
  if (demoEnabled()) return localSecret;
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 32 || /civicfix|change.me|replace.me|example/i.test(secret)) {
    throw new Error('Set JWT_SECRET to a securely generated secret of at least 32 characters.');
  }
  return secret;
}
