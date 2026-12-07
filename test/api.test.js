import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/http/app.js';
import { signToken } from '../src/lib/token.js';

process.env.JWT_SECRET ??= 'api-test-secret';

const servers = [];

async function startApp() {
  const server = createApp();
  servers.push(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

async function api(baseUrl, method, requestPath, body, userId = 'ada') {
  const headers = { 'Content-Type': 'application/json' };
  if (userId !== '') {
    const role = userId.startsWith('organizer') ? 'organizer' : 'attendee';
    headers.Authorization = `Bearer ${signToken({
      id: userId,
      email: `${userId}@example.test`,
      role,
    })}`;
  }
  const response = await fetch(`${baseUrl}${requestPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) =>
    new Promise((resolve) => server.close(resolve))));
});

describe('Build 4 REST API', () => {
  it('requires authentication and the organizer role for event creation', async () => {
    const baseUrl = await startApp();
    const forbidden = await api(baseUrl, 'POST', '/api/events', {
      title: 'Attendee Event',
      city: 'Lagos',
      startsAt: '2026-12-05',
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.error.code, 'FORBIDDEN');

    const created = await api(baseUrl, 'POST', '/api/events', {
      title: 'Organizer Event',
      city: 'Lagos',
      startsAt: '2026-12-05',
    }, 'organizer-1');
    assert.equal(created.status, 201);
  });

  it('prevents an organizer from changing another organizer’s event', async () => {
    const baseUrl = await startApp();
    const created = await api(baseUrl, 'POST', '/api/events', {
      title: 'Private Draft',
      city: 'Lagos',
      startsAt: '2026-12-05',
    }, 'organizer-1');

    const forbidden = await api(baseUrl, 'POST',
      `/api/events/${created.body.id}/publish`, {}, 'organizer-2');
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.error.code, 'FORBIDDEN');
  });

  it('creates, publishes, searches, books, and pays through real HTTP routes', async () => {
    const baseUrl = await startApp();
    const created = await api(baseUrl, 'POST', '/api/events', {
      title: 'Lagos Tech Meetup',
      city: 'Lagos',
      venue: 'Yaba Hub',
      startsAt: '2026-12-05T17:00:00Z',
    }, 'organizer');
    assert.equal(created.status, 201);

    const tier = await api(baseUrl, 'POST', `/api/events/${created.body.id}/tiers`, {
      name: 'General',
      priceCents: 500000,
      capacity: 3,
    }, 'organizer');
    assert.equal(tier.status, 201);
    assert.equal(tier.body.sold, 0);

    const published = await api(baseUrl, 'POST',
      `/api/events/${created.body.id}/publish`, {}, 'organizer');
    assert.equal(published.status, 200);
    assert.equal(published.body.status, 'published');

    const searched = await api(baseUrl, 'GET', '/api/events?q=tech&city=lagos');
    assert.equal(searched.status, 200);
    assert.equal(searched.body.length, 1);

    const booking = await api(baseUrl, 'POST', '/api/bookings', {
      tierId: tier.body.id,
      quantity: 2,
    });
    assert.equal(booking.status, 201);
    assert.equal(booking.body.status, 'pending');
    assert.equal(booking.body.amountCents, 1000000);

    const paid = await api(baseUrl, 'POST',
      `/api/bookings/${booking.body.reference}/pay`, { mockCard: 'success' });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.status, 'paid');

    const paidAgain = await api(baseUrl, 'POST',
      `/api/bookings/${booking.body.reference}/pay`, { mockCard: 'success' });
    assert.equal(paidAgain.status, 409);
    assert.equal(paidAgain.body.error.code, 'INVALID_TRANSITION');
  });

  it('keeps a booking pending after decline and allows retry', async () => {
    const baseUrl = await startApp();
    const created = await api(baseUrl, 'POST', '/api/events', {
      title: 'Payment Test',
      city: 'Abuja',
      startsAt: '2026-12-06',
    }, 'organizer');
    const tier = await api(baseUrl, 'POST', `/api/events/${created.body.id}/tiers`, {
      name: 'General',
      priceCents: 100,
      capacity: 2,
    }, 'organizer');
    await api(baseUrl, 'POST', `/api/events/${created.body.id}/publish`, {}, 'organizer');
    const booking = await api(baseUrl, 'POST', '/api/bookings', {
      tierId: tier.body.id,
      quantity: 1,
    });

    const declined = await api(baseUrl, 'POST',
      `/api/bookings/${booking.body.reference}/pay`, { mockCard: 'declined' });
    assert.equal(declined.status, 402);
    assert.equal(declined.body.error.code, 'PAYMENT_DECLINED');

    const retry = await api(baseUrl, 'POST',
      `/api/bookings/${booking.body.reference}/pay`, { mockCard: 'success' });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.status, 'paid');
  });

  it('only lets the owner pay and refunds a paid booking once', async () => {
    const baseUrl = await startApp();
    const created = await api(baseUrl, 'POST', '/api/events', {
      title: 'Ownership Test',
      city: 'Lagos',
      startsAt: '2030-01-01',
    }, 'organizer');
    const tier = await api(baseUrl, 'POST', `/api/events/${created.body.id}/tiers`, {
      name: 'VIP',
      priceCents: 2500,
      capacity: 1,
    }, 'organizer');
    await api(baseUrl, 'POST', `/api/events/${created.body.id}/publish`, {}, 'organizer');
    const booking = await api(baseUrl, 'POST', '/api/bookings', {
      tierId: tier.body.id,
      quantity: 1,
    }, 'ada');

    const wrongUser = await api(baseUrl, 'POST',
      `/api/bookings/${booking.body.reference}/pay`, {}, 'bayo');
    assert.equal(wrongUser.status, 404);
    assert.equal(wrongUser.body.error.code, 'NOT_FOUND');

    await api(baseUrl, 'POST',
      `/api/bookings/${booking.body.reference}/pay`, {}, 'ada');
    const cancelPaid = await api(baseUrl, 'POST',
      `/api/bookings/${booking.body.reference}/cancel`, undefined, 'ada');
    assert.equal(cancelPaid.status, 200);
    assert.equal(cancelPaid.body.status, 'refunded');
    assert.equal(cancelPaid.body.refundCents, booking.body.amountCents);

    const eventAfterCancel = await api(baseUrl, 'GET',
      `/api/events/${created.body.id}`);
    assert.equal(eventAfterCancel.body.tiers[0].sold, 0);
    assert.equal(eventAfterCancel.body.tiers[0].seatsLeft, 1);

    const cancelAgain = await api(baseUrl, 'POST',
      `/api/bookings/${booking.body.reference}/cancel`, undefined, 'ada');
    assert.equal(cancelAgain.status, 409);
    assert.equal(cancelAgain.body.error.code, 'INVALID_TRANSITION');
  });

  it('returns sold-out, validation, and unpaid-cancellation responses', async () => {
    const baseUrl = await startApp();
    const missingUser = await api(baseUrl, 'POST', '/api/events', {
      title: 'Missing User',
      city: 'Lagos',
      startsAt: '2026-12-08',
    }, '');
    assert.equal(missingUser.status, 401);
    assert.equal(missingUser.body.error.code, 'UNAUTHENTICATED');

    const created = await api(baseUrl, 'POST', '/api/events', {
      title: 'Capacity Test',
      city: 'Lagos',
      startsAt: '2026-12-09',
    }, 'organizer');
    const tier = await api(baseUrl, 'POST', `/api/events/${created.body.id}/tiers`, {
      name: 'Only Seat',
      priceCents: 500,
      capacity: 1,
    }, 'organizer');
    const first = await api(baseUrl, 'POST', '/api/bookings', {
      tierId: tier.body.id,
      quantity: 1,
    }, 'ada');
    assert.equal(first.status, 201);

    const soldOut = await api(baseUrl, 'POST', '/api/bookings', {
      tierId: tier.body.id,
      quantity: 1,
    }, 'bayo');
    assert.equal(soldOut.status, 409);
    assert.equal(soldOut.body.error.code, 'SOLD_OUT');

    const cancelled = await api(baseUrl, 'POST',
      `/api/bookings/${first.body.reference}/cancel`, undefined, 'ada');
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, 'cancelled');
  });
});
