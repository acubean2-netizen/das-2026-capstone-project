import { createSQLiteRepository } from '../src/repositories/sqlite.js';
import { EventService } from '../src/services/eventService.js';
import { BookingService } from '../src/services/bookingService.js';
import { getDatabase, closeDatabase } from '../src/db/connection.js';
import { DomainError } from '../src/domain/errors.js';

const database = getDatabase();
database.prepare(
  'DELETE FROM ticket_tiers WHERE event_id = ?',
).run('oversell-demo-event');
database.prepare(
  'DELETE FROM events WHERE id = ?',
).run('oversell-demo-event');

const repository = createSQLiteRepository(database);
const eventService = new EventService(repository);
const bookingService = new BookingService(repository, {
  async charge() { return { success: true }; },
});

const event = await eventService.createEvent({
  title: 'Oversell Demo',
  city: 'Lagos',
  venue: 'Test Venue',
  startsAt: '2026-12-10T18:00:00Z',
}, 'organizer');
await repository.saveEvent(event);

const tier = await eventService.addTier(event.id, {
  name: 'Last Seat',
  priceCents: 1000,
  capacity: 1,
});

const results = await Promise.all(Array.from({ length: 50 }, (_, index) =>
  bookingService.book(tier.id, `attendee-${index + 1}`, 1)
    .then((booking) => ({ ok: true, booking }))
    .catch((error) => ({ ok: false, error })),
));

const succeeded = results.filter((result) => result.ok).length;
const soldOut = results.filter((result) =>
  !result.ok && result.error instanceof DomainError && result.error.code === 'SOLD_OUT',
).length;
const bookingSold = database.prepare(`
  SELECT COALESCE(SUM(quantity), 0) AS quantity
  FROM bookings
  WHERE tier_id = ?
`).get(tier.id);

console.log(`Successful bookings: ${succeeded}`);
console.log(`SOLD_OUT responses: ${soldOut}`);
console.log(`Seats sold: ${bookingSold.quantity}`);

closeDatabase();
