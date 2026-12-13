import { createHmac, timingSafeEqual } from 'node:crypto';

export interface AdminCredentialsOptions {
  adminEmail?: string;
  adminPassword?: string;
  secret?: string;
}

export function getAdminCredentials(options: AdminCredentialsOptions = {}): {
  email: string;
  password: string | null;
  secret: string;
} {
  const email = (
    options.adminEmail ??
    process.env.ADMIN_EMAIL ??
    'cestavoa@gmail.com'
  )
    .trim()
    .toLowerCase();

  const configuredPassword = (
    options.adminPassword ??
    process.env.ADMIN_PASSWORD ??
    ''
  ).trim();

  const password =
    configuredPassword.length > 0
      ? configuredPassword
      : process.env.NODE_ENV === 'production'
        ? null
        : 'cestavoa-admin-dev';

  const secret = (
    options.secret ??
    process.env.AUTH_SECRET ??
    process.env.ADMIN_PASSWORD ??
    process.env.SUPABASE_SERVICE_KEY ??
    'cestavoa-admin-hmac-v1'
  ).trim();

  return { email, password, secret };
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function verifyAdminLogin(
  inputEmail: string,
  inputPassword: string,
  options: AdminCredentialsOptions = {}
): { ok: true; email: string } | { ok: false; configured: boolean } {
  const creds = getAdminCredentials(options);
  if (!creds.password) {
    return { ok: false, configured: false };
  }
  const cleanEmail = inputEmail.trim().toLowerCase();
  if (!safeEqualText(cleanEmail, creds.email) || !safeEqualText(inputPassword, creds.password)) {
    return { ok: false, configured: true };
  }
  return { ok: true, email: creds.email };
}

export function createAdminToken(
  email: string,
  options: AdminCredentialsOptions = {},
  ttlSeconds = 7 * 24 * 60 * 60
): string {
  const creds = getAdminCredentials(options);
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(JSON.stringify({ email, exp }), 'utf8').toString('base64url');
  const sig = createHmac('sha256', creds.secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminToken(
  token: string,
  options: AdminCredentialsOptions = {}
): { email: string } | null {
  const creds = getAdminCredentials(options);
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = createHmac('sha256', creds.secret).update(payload).digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    if (!parsed.email || !parsed.exp || parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { email: parsed.email };
  } catch {
    return null;
  }
}
