import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { Clock } from '../src/lib/clock.js';
import { BookingService } from '../src/services/bookingService.js';
import { SeatService } from '../src/services/seatService.js';
import { runMaintenance } from '../src/jobs/maintenance.js';
import { DomainError } from '../src/domain/errors.js';

describe('booking hold maintenance', () => {
  it('cancels an old pending booking once, releases seats once, and rejects expired payment', async () => {
    const repository = createMemoryRepository();
    await repository.saveTier({
      id: 'tier-1',
      eventId: 'event-1',
      name: 'General',
      priceCents: 1000,
      capacity: 1,
      sold: 0,
    });
    const clock = new Clock(() => new Date('2026-12-06T12:20:00Z'));
    const seatService = new SeatService(repository);
    const gateway = { async charge() { return { success: true }; } };
    const bookingService = new BookingService(repository, gateway, clock);
    const booking = await bookingService.book('tier-1', 'ada', 1);
    booking.createdAt = '2026-12-06T12:00:00Z';
    await repository.saveBooking(booking);

    const result = await runMaintenance({
      repository,
      clock,
      seatService,
      holdTimeMs: 10 * 60 * 1000,
    });
    assert.equal(result.cancelled, 1);
    assert.equal((await repository.getTier('tier-1')).sold, 0);

    const again = await runMaintenance({
      repository,
      clock,
      seatService,
      holdTimeMs: 10 * 60 * 1000,
    });
    assert.equal(again.cancelled, 0);
    assert.equal((await repository.getTier('tier-1')).sold, 0);

    await assert.rejects(
      () => bookingService.pay(booking.reference, 'ada'),
      (error) => error instanceof DomainError
        && error.code === 'BOOKING_EXPIRED',
    );
  });
});
