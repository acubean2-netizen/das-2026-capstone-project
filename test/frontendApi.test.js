import test from 'node:test';
import assert from 'node:assert/strict';
import { createBooking, getEvent, listEvents, pay } from '../public/js/api.js';

test('mock event list filters and sorts published event summaries', async () => {
  const events = await listEvents({ q: 'JAZZ', city: 'abuja' }, 'price');
  assert.equal(events.length, 1);
  assert.equal(events[0].title, 'Abuja Jazz Night');
  assert.equal(events[0].minPriceCents, 350000);
});

test('event details include a clearly sold-out tier', async () => {
  const event = await getEvent('event-lagos-tech');
  const soldOut = event.tiers.find((tier) => tier.seatsLeft === 0);
  assert.equal(soldOut.name, 'VIP');
  assert.equal(soldOut.capacity, soldOut.sold);
});

test('a declined mock payment keeps the booking pending for a successful retry', async () => {
  const booking = await createBooking('tier-lagos-general', 1);
  await assert.rejects(pay(booking.reference, { mockCard: 'declined' }), {
    code: 'PAYMENT_DECLINED',
  });
  const paid = await pay(booking.reference, { mockCard: 'success' });
  assert.equal(paid.status, 'paid');
});

test('mock booking enforces quantity and available-seat limits', async () => {
  await assert.rejects(createBooking('tier-lagos-general', 11), { code: 'VALIDATION' });
  await assert.rejects(createBooking('tier-abuja-standard', 1), { code: 'SOLD_OUT' });
});
