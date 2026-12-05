import { createHmac, timingSafeEqual } from 'node:crypto';

const TOKEN_LIFETIME_SECONDS = 60 * 60;

export class TokenError extends Error {
  constructor() {
    super('Invalid token');
    this.name = 'TokenError';
  }
}

function invalidToken() {
  return new TokenError();
}

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (typeof secret !== 'string' || secret.length === 0) {
    throw new Error('JWT_SECRET is not configured');
  }
  return secret;
}

function encodeJson(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decodeJson(segment) {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw invalidToken();
  }

  const decoded = Buffer.from(segment, 'base64url');
  if (decoded.toString('base64url') !== segment) {
    throw invalidToken();
  }

  try {
    return JSON.parse(decoded.toString('utf8'));
  } catch {
    throw invalidToken();
  }
}

function hasRequiredClaims(payload) {
  return payload !== null
    && typeof payload === 'object'
    && !Array.isArray(payload)
    && typeof payload.id === 'string'
    && payload.id.length > 0
    && typeof payload.email === 'string'
    && payload.email.length > 0
    && typeof payload.role === 'string'
    && payload.role.length > 0
    && Number.isFinite(payload.exp);
}

function sign(input, secret) {
  return createHmac('sha256', secret)
    .update(input)
    .digest('base64url');
}

export function signToken(payload) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Token payload must be an object');
  }

  const now = Math.floor(Date.now() / 1000);
  const tokenPayload = {
    ...payload,
    exp: payload.exp ?? now + TOKEN_LIFETIME_SECONDS,
  };
  if (!hasRequiredClaims(tokenPayload)) {
    throw new TypeError('Token payload must include id, email, role, and a valid exp');
  }

  const header = encodeJson({ alg: 'HS256', typ: 'JWT' });
  const body = encodeJson(tokenPayload);
  const input = `${header}.${body}`;
  return `${input}.${sign(input, getSecret())}`;
}

export function verifyToken(token) {
  if (typeof token !== 'string') {
    throw invalidToken();
  }

  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    throw invalidToken();
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const header = decodeJson(encodedHeader);
  if (header === null
    || typeof header !== 'object'
    || Array.isArray(header)
    || header.alg !== 'HS256') {
    throw invalidToken();
  }

  const payload = decodeJson(encodedPayload);
  if (!hasRequiredClaims(payload)) {
    throw invalidToken();
  }

  if (!/^[A-Za-z0-9_-]+$/.test(encodedSignature)) {
    throw invalidToken();
  }
  const signature = Buffer.from(encodedSignature, 'base64url');
  if (signature.toString('base64url') !== encodedSignature) {
    throw invalidToken();
  }

  const expectedSignature = Buffer.from(
    sign(`${encodedHeader}.${encodedPayload}`, getSecret()),
    'base64url',
  );
  if (signature.length !== expectedSignature.length
    || !timingSafeEqual(signature, expectedSignature)) {
    throw invalidToken();
  }

  if (payload.exp <= Date.now() / 1000) {
    throw invalidToken();
  }

  return payload;
}
