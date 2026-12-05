import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AuthService } from '../src/services/authService.js';
import { requireRole, requireUser } from '../src/http/guards.js';
import { MemoryRepository } from '../src/repositories/memory.js';
import { verifyPassword } from '../src/lib/password.js';
import { verifyToken } from '../src/lib/token.js';

process.env.JWT_SECRET ??= 'auth-test-secret';

function captureError(operation) {
  try {
    operation();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe('authentication service', () => {
  it('registers an attendee without returning or storing a raw password', async () => {
    const repository = new MemoryRepository();
    const service = new AuthService(repository);
    const result = await service.register('Attendee@example.test', 'correct horse');

    assert.equal(result.user.email, 'attendee@example.test');
    assert.equal(result.user.role, 'attendee');
    assert.equal(Object.hasOwn(result.user, 'password'), false);
    assert.equal(Object.hasOwn(result.user, 'passwordHash'), false);
    const [salt, hash] = repository.users.get(result.user.id).passwordHash.split(':');
    assert.equal(await verifyPassword('correct horse', salt, hash), true);
    assert.equal(verifyToken(result.token).id, result.user.id);
  });

  it('rejects duplicate emails and invalid passwords', async () => {
    const service = new AuthService(new MemoryRepository());
    await service.register('attendee@example.test', 'correct horse');

    await assert.rejects(
      service.register('ATTENDEE@example.test', 'another password'),
      { code: 'EMAIL_TAKEN' },
    );
    await assert.rejects(
      service.register('new@example.test', 'short'),
      { code: 'VALIDATION' },
    );
  });

  it('uses the same credentials error for unknown emails and wrong passwords', async () => {
    const service = new AuthService(new MemoryRepository());
    await service.register('attendee@example.test', 'correct horse');

    const wrongPassword = await service.login('attendee@example.test', 'wrong password')
      .catch((error) => error);
    const unknownEmail = await service.login('unknown@example.test', 'wrong password')
      .catch((error) => error);
    assert.equal(wrongPassword.code, 'INVALID_CREDENTIALS');
    assert.equal(unknownEmail.code, 'INVALID_CREDENTIALS');
    assert.equal(wrongPassword.message, unknownEmail.message);
  });
});

describe('authentication guards', () => {
  it('accepts a bearer token and rejects missing or insufficient authorization', async () => {
    const service = new AuthService(new MemoryRepository());
    const { user, token } = await service.register(
      'organizer@example.test',
      'correct horse',
      'organizer',
    );
    const req = { headers: { authorization: `Bearer ${token}` } };

    assert.equal(requireUser(req).id, user.id);
    assert.equal(requireRole('organizer')(req).role, 'organizer');
    assert.equal(captureError(() => requireRole('attendee')(req)).code, 'FORBIDDEN');
    assert.equal(captureError(() => requireUser({ headers: {} })).code, 'UNAUTHENTICATED');
    assert.equal(captureError(() => requireUser({
      headers: { authorization: 'Bearer invalid' },
    })).code, 'UNAUTHENTICATED');
  });
});
