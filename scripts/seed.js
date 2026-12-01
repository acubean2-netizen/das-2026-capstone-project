import { getDatabase, closeDatabase } from '../src/db/connection.js';

const database = getDatabase();

database.prepare(
  'INSERT OR IGNORE INTO users (id, name) VALUES (?, ?)',
).run('organizer', 'Organizer');
database.prepare(
  'INSERT OR IGNORE INTO users (id, name) VALUES (?, ?)',
).run('ada', 'Ada');
database.prepare(
  'INSERT OR IGNORE INTO users (id, name) VALUES (?, ?)',
).run('bayo', 'Bayo');

database.prepare(`
  INSERT OR IGNORE INTO events (
    id, organizer_id, title, city, venue, starts_at, status
  )
  VALUES (?, ?, ?, ?, ?, ?, ?)
`).run(
  'seed-lagos-meetup',
  'organizer',
  'Lagos Tech Meetup',
  'Lagos',
  'Yaba Hub',
  '2026-12-05T17:00:00.000Z',
  'published',
);

database.prepare(`
  INSERT OR IGNORE INTO ticket_tiers (
    id, event_id, name, price_cents, capacity, sold
  )
  VALUES (?, ?, ?, ?, ?, ?)
`).run(
  'seed-general-tier',
  'seed-lagos-meetup',
  'General',
  50000,
  100,
  0,
);

console.log('Database seeded at data/ticketing.db.');
closeDatabase();
