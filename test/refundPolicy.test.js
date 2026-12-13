import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateRefund } from '../src/domain/refundPolicy.js';
import { DomainError } from '../src/domain/errors.js';
import { Clock } from '../src/lib/clock.js';

describe('refund policy', () => {
  const now = '2026-12-01T12:00:00Z';

  it('refunds 100% at exactly 7 days', () => {
    assert.equal(calculateRefund({
      amountCents: 10101,
      startsAt: '2026-12-08T12:00:00Z',
      now,
    }), 10101);
  });

  it('refunds 50% at 6 days 23 hours', () => {
    assert.equal(calculateRefund({
      amountCents: 10101,
      startsAt: '2026-12-08T11:00:00Z',
      now,
    }), 5050);
  });

  it('refunds 50% at exactly 2 days', () => {
    assert.equal(calculateRefund({
      amountCents: 101,
      startsAt: '2026-12-03T12:00:00Z',
      now,
    }), 50);
  });

  it('refunds 0 cents at 1 day 23 hours', () => {
    assert.equal(calculateRefund({
      amountCents: 10101,
      startsAt: '2026-12-03T11:00:00Z',
      now,
    }), 0);
  });

  it('rejects cancellation policy calculation after the event starts', () => {
    assert.throws(
      () => calculateRefund({
        amountCents: 1000,
        startsAt: '2026-12-01T12:00:00Z',
        now,
      }),
      (error) => error instanceof DomainError && error.code === 'EVENT_STARTED',
    );
  });

  it('uses a controllable clock', () => {
    const clock = new Clock(() => new Date('2026-12-01T12:00:00Z'));
    assert.equal(calculateRefund({
      amountCents: 1000,
      startsAt: '2026-12-08T12:00:00Z',
      now: clock.now(),
    }), 1000);
  });
});
