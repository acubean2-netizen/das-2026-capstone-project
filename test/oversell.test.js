import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase, closeDatabase } from '../src/db/connection.js';
import { createSQLiteRepository } from '../src/repositories/sqlite.js';
import { EventService } from '../src/services/eventService.js';
import { BookingService } from '../src/services/bookingService.js';
import { DomainError } from '../src/domain/errors.js';

describe('SQLite overselling', () => {
  it('allows exactly one of 50 simultaneous bookings for the last seat', async () => {
    const database = createDatabase(':memory:');
    const repository = createSQLiteRepository(database);
    const eventService = new EventService(repository);
    const bookingService = new BookingService(repository, {
      async charge() { return { success: true }; },
    });

    try {
      const event = await eventService.createEvent({
        title: 'Concurrency Test',
        city: 'Lagos',
        venue: 'Test Venue',
        startsAt: '2026-12-12T18:00:00Z',
      }, 'organizer');
      const tier = await eventService.addTier(event.id, {
        name: 'Last Seat',
        priceCents: 1000,
        capacity: 1,
      }, 'organizer');

      const results = await Promise.all(Array.from({ length: 50 }, (_, index) =>
        bookingService.book(tier.id, `attendee-${index + 1}`, 1)
          .then((booking) => ({ ok: true, booking }))
          .catch((error) => ({ ok: false, error })),
      ));

      const successes = results.filter((result) => result.ok);
      const soldOut = results.filter((result) =>
        !result.ok
        && result.error instanceof DomainError
        && result.error.code === 'SOLD_OUT',
      );
      const storedTier = await repository.getTier(tier.id);

      assert.equal(successes.length, 1);
      assert.equal(soldOut.length, 49);
      assert.equal(storedTier.sold, 1);
      assert.equal(storedTier.capacity - storedTier.sold, 0);
    } finally {
      database.close();
    }
  });
});
