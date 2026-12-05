import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createApp } from '../src/http/app.js';

process.env.JWT_SECRET ??= randomBytes(32).toString('base64url');

let server;
let baseUrl;

before(async () => {
  server = createApp();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function request(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function signUp(email, role = 'attendee') {
  const response = await request('POST', '/api/auth/signup', {
    body: { email, password: 'a-correct-password', role },
  });
  assert.equal(response.status, 201);
  return response.body;
}

test('signup and login endpoints return a usable bearer session', async () => {
  const created = await signUp('route-attendee@example.test');
  assert.equal(created.user.role, 'attendee');
  assert.equal(Object.hasOwn(created.user, 'password'), false);
  assert.equal(Object.hasOwn(created.user, 'passwordHash'), false);

  const loggedIn = await request('POST', '/api/auth/login', {
    body: { email: 'route-attendee@example.test', password: 'a-correct-password' },
  });
  assert.equal(loggedIn.status, 200);
  const currentUser = await request('GET', '/api/auth/me', { token: loggedIn.body.token });
  assert.deepEqual(currentUser.body, created.user);
});

test('event detail is public only after publishing and organizer event lists are private', async () => {
  const first = await signUp('first-organizer@example.test', 'organizer');
  const second = await signUp('second-organizer@example.test', 'organizer');
  const draft = await request('POST', '/api/events', {
    token: first.token,
    body: { title: 'My Draft', city: 'Lagos', startsAt: '2027-01-10T18:00:00Z' },
  });
  assert.equal(draft.status, 201);
  assert.equal((await request('GET', `/api/events/${draft.body.id}`)).status, 404);
  assert.deepEqual(
    (await request('GET', '/api/events/mine', { token: second.token })).body,
    [],
  );

  const tier = await request('POST', `/api/events/${draft.body.id}/tiers`, {
    token: first.token,
    body: { name: 'General', priceCents: 5000, capacity: 20 },
  });
  assert.equal(tier.status, 201);
  assert.equal((await request('POST', `/api/events/${draft.body.id}/publish`, {
    token: first.token,
    body: {},
  })).status, 200);

  const detail = await request('GET', `/api/events/${draft.body.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.tiers[0].name, 'General');
  const firstEvents = await request('GET', '/api/events/mine', { token: first.token });
  assert.equal(firstEvents.body.length, 1);
  assert.equal(firstEvents.body[0].organizerId, first.user.id);
  assert.equal((await request('GET', '/api/events/mine', { token: second.token })).body.length, 0);
});

test('my bookings are restricted to the signed-in attendee', async () => {
  const organizer = await signUp('booking-organizer@example.test', 'organizer');
  const attendeeA = await signUp('booking-a@example.test');
  const attendeeB = await signUp('booking-b@example.test');
  const event = await request('POST', '/api/events', {
    token: organizer.token,
    body: { title: 'Tickets', city: 'Abuja', startsAt: '2027-01-11T18:00:00Z' },
  });
  const tier = await request('POST', `/api/events/${event.body.id}/tiers`, {
    token: organizer.token,
    body: { name: 'Standard', priceCents: 2500, capacity: 5 },
  });
  await request('POST', `/api/events/${event.body.id}/publish`, {
    token: organizer.token,
    body: {},
  });
  const booking = await request('POST', '/api/bookings', {
    token: attendeeA.token,
    body: { tierId: tier.body.id, quantity: 2 },
  });

  const ownBookings = await request('GET', '/api/bookings', { token: attendeeA.token });
  assert.equal(ownBookings.status, 200);
  assert.equal(ownBookings.body.length, 1);
  assert.equal(ownBookings.body[0].reference, booking.body.reference);
  assert.equal(ownBookings.body[0].event.title, 'Tickets');
  assert.equal(Object.hasOwn(ownBookings.body[0], 'userId'), false);
  assert.deepEqual((await request('GET', '/api/bookings', { token: attendeeB.token })).body, []);
  assert.equal((await request('GET', '/api/bookings')).status, 401);

  const organizerBookings = await request('GET', '/api/bookings', { token: organizer.token });
  assert.equal(organizerBookings.status, 403);
});
