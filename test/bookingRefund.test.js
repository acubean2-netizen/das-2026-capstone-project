import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { BookingService } from '../src/services/bookingService.js';
import { Clock } from '../src/lib/clock.js';
import { DomainError } from '../src/domain/errors.js';

describe('paid booking cancellation refunds', () => {
  it('refunds once and releases seats once when cancelled twice', async () => {
    const repository = createMemoryRepository();
    let refundCalls = 0;
    const gateway = {
      async charge() { return { success: true }; },
      async refund(options) {
        refundCalls += 1;
        return { success: true, amountCents: options.amountCents };
      },
    };
    const clock = new Clock(() => new Date('2026-12-01T12:00:00Z'));
    const bookingService = new BookingService(repository, gateway, clock);

    await repository.saveEvent({
      id: 'event-1',
      organizerId: 'organizer',
      title: 'Refund Event',
      city: 'Lagos',
      venue: 'Hall',
      startsAt: '2026-12-08T12:00:00Z',
      status: 'published',
    });
    await repository.saveTier({
      id: 'tier-1',
      eventId: 'event-1',
      name: 'General',
      priceCents: 1001,
      capacity: 3,
      sold: 0,
    });

    const booking = await bookingService.book('tier-1', 'ada', 2);
    await bookingService.pay(booking.reference, 'ada');
    const refunded = await bookingService.cancel(booking.reference, 'ada');

    assert.equal(refunded.status, 'refunded');
    assert.equal(refunded.refundCents, 2002);
    assert.equal((await repository.getTier('tier-1')).sold, 0);
    assert.equal(refundCalls, 1);

    await assert.rejects(
      () => bookingService.cancel(booking.reference, 'ada'),
      (error) => error instanceof DomainError
        && error.code === 'INVALID_TRANSITION',
    );
    assert.equal((await repository.getTier('tier-1')).sold, 0);
    assert.equal(refundCalls, 1);
  });
});
