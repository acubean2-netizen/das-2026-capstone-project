import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { Clock } from '../src/lib/clock.js';
import { SeatService } from '../src/services/seatService.js';
import { WaitlistService } from '../src/services/waitlistService.js';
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
});
