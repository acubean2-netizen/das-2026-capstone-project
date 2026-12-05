import { DomainError } from '../domain/errors.js';
import { TokenError, verifyToken } from '../lib/token.js';

export function requireUser(req) {
  const authorization = req.headers?.authorization;
  const match = typeof authorization === 'string'
    ? /^Bearer\s+([^\s]+)$/i.exec(authorization)
    : undefined;
  if (!match) {
    throw new DomainError('UNAUTHENTICATED', 'Authentication is required');
  }

  try {
    req.user = verifyToken(match[1]);
  } catch (error) {
    if (error instanceof TokenError) {
      throw new DomainError('UNAUTHENTICATED', 'Authentication is required');
    }
    throw error;
  }
  return req.user;
}

export function requireRole(role) {
  return (req) => {
    if (!req.user) {
      throw new DomainError('UNAUTHENTICATED', 'Authentication is required');
    }
    if (req.user.role !== role) {
      throw new DomainError('FORBIDDEN', 'You do not have permission to perform this action');
    }
    return req.user;
  };
}
