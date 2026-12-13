import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { Clock } from '../src/lib/clock.js';
import { SeatService } from '../src/services/seatService.js';
import { WaitlistService } from '../src/services/waitlistService.js';
import { BookingService } from '../src/services/bookingService.js';
import { runMaintenance } from '../src/jobs/maintenance.js';
import { DomainError } from '../src/domain/errors.js';

describe('timed waitlist offers', () => {
  async function setup() {
    const repository = createMemoryRepository();
    await repository.saveTier({
      id: 'tier-1',
      eventId: 'event-1',
      name: 'General',
      priceCents: 1000,
      capacity: 1,
      sold: 1,
    });
    const clock = new Clock(() => new Date('2026-12-06T12:00:00Z'));
    const seatService = new SeatService(repository);
    const waitlistService = new WaitlistService(
      repository,
      clock,
      seatService,
      15 * 60 * 1000,
    );
    return { repository, clock, seatService, waitlistService };
  }

  it('joins in order, rejects available seats and duplicate joins', async () => {
    const { repository, waitlistService } = await setup();
    await waitlistService.join('tier-1', 'A', 1);
    await waitlistService.join('tier-1', 'B', 1);
    await assert.rejects(
      () => waitlistService.join('tier-1', 'A', 1),
      (error) => error instanceof DomainError
        && error.code === 'ALREADY_ON_WAITLIST',
    );
    await repository.saveTier({
      id: 'tier-1',
      eventId: 'event-1',
      name: 'General',
      priceCents: 1000,
      capacity: 2,
      sold: 1,
    });
    await assert.rejects(
      () => waitlistService.join('tier-1', 'C', 1),
      (error) => error instanceof DomainError
        && error.code === 'NOT_SOLD_OUT',
    );
  });

  it('offers A first, holds the seat, expires to B, and rejects A acceptance', async () => {
    const { repository, clock, seatService, waitlistService } = await setup();
    await waitlistService.join('tier-1', 'A', 1);
    await waitlistService.join('tier-1', 'B', 1);

    await seatService.releaseSeats('tier-1', 1);
    const offerA = await waitlistService.offerNext('tier-1');
    assert.equal(offerA.userId, 'A');
    assert.equal((await repository.getTier('tier-1')).sold, 1);

    clock.source = () => new Date('2026-12-06T12:16:00Z');
    await waitlistService.expireOffers();
    const offerB = waitlistService.listOffersForUser('B')[0];
    assert.equal(offerB.status, 'offered');
    assert.equal((await repository.getTier('tier-1')).sold, 1);

    await assert.rejects(
      () => waitlistService.acceptOffer(offerA.id, 'A'),
      (error) => error instanceof DomainError
        && error.code === 'OFFER_EXPIRED',
    );
  });

  it('offers the freed seat to A, then passes it from A to B to C as offers expire', async () => {
    const { repository, clock, seatService, waitlistService } = await setup();
    await waitlistService.join('tier-1', 'A', 1);
    await waitlistService.join('tier-1', 'B', 1);
    await waitlistService.join('tier-1', 'C', 1);

    await seatService.releaseSeats('tier-1', 1);
    const offerA = await waitlistService.offerNext('tier-1');
    assert.equal(offerA.userId, 'A');
    assert.equal(offerA.status, 'offered');
    assert.equal(waitlistService.listOffersForUser('B').length, 0);
    assert.equal(waitlistService.listOffersForUser('C').length, 0);
    assert.equal((await repository.getTier('tier-1')).sold, 1);

    clock.source = () => new Date('2026-12-06T12:16:00Z');
    await waitlistService.expireOffers();
    assert.equal(offerA.status, 'expired');
    const offerB = waitlistService.listOffersForUser('B')[0];
    assert.equal(offerB.status, 'offered');
    assert.equal(waitlistService.listOffersForUser('C').length, 0);
    assert.equal((await repository.getTier('tier-1')).sold, 1);

    await assert.rejects(
      () => waitlistService.acceptOffer(offerA.id, 'A'),
      (error) => error instanceof DomainError
        && error.code === 'OFFER_EXPIRED',
    );

    clock.source = () => new Date('2026-12-06T12:31:00Z');
    await waitlistService.expireOffers();
    assert.equal(offerB.status, 'expired');
    const offerC = waitlistService.listOffersForUser('C')[0];
    assert.equal(offerC.status, 'offered');
    assert.equal((await repository.getTier('tier-1')).sold, 1);
  });

  it('does not change a paid booking during maintenance', async () => {
    const { repository, clock, seatService } = await setup();
    await repository.saveTier({
      id: 'tier-1',
      eventId: 'event-1',
      name: 'General',
      priceCents: 1000,
      capacity: 1,
      sold: 0,
    });
    const bookingService = new BookingService(
      repository,
      { async charge() { return { success: true }; } },
      clock,
    );
    const booking = await bookingService.book('tier-1', 'A', 1);
    await bookingService.pay(booking.reference, 'A');

    clock.source = () => new Date('2026-12-06T12:20:00Z');
    const result = await runMaintenance({
      repository,
      clock,
      seatService,
      holdTimeMs: 10 * 60 * 1000,
    });

    assert.equal(result.cancelled, 0);
    assert.equal((await repository.getBookingByReference(booking.reference)).status, 'paid');
    assert.equal((await repository.getTier('tier-1')).sold, 1);
  });

  it('rejects payment for an expired booking with BOOKING_EXPIRED', async () => {
    const { repository, clock } = await setup();
    await repository.saveTier({
      id: 'tier-1',
      eventId: 'event-1',
      name: 'General',
      priceCents: 1000,
      capacity: 1,
      sold: 0,
    });
    const bookingService = new BookingService(
      repository,
      { async charge() { return { success: true }; } },
      clock,
    );
    const booking = await bookingService.book('tier-1', 'A', 1);
    clock.source = () => new Date('2026-12-06T12:11:00Z');

    await assert.rejects(
      () => bookingService.pay(booking.reference, 'A'),
      (error) => error instanceof DomainError
        && error.code === 'BOOKING_EXPIRED',
    );
  });
});
