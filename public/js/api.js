import { mockEvents } from './mockData.js';

const HOLD_DURATION_MS = 10 * 60 * 1000;
const events = mockEvents.map((event) => ({
  ...event,
  tiers: event.tiers.map((tier) => ({ ...tier })),
}));
const bookings = new Map();
let nextBookingNumber = 1;

function apiError(code, message) {
  return Object.assign(new Error(message), { code });
}

function expireBookings() {
  const now = Date.now();
  for (const booking of bookings.values()) {
    if (booking.status !== 'pending' || Date.parse(booking.expiresAt) > now) continue;
    const tier = findTier(booking.tierId);
    tier.sold -= booking.quantity;
    booking.status = 'expired';
  }
}

function findTier(tierId) {
  for (const event of events) {
    const tier = event.tiers.find((item) => item.id === tierId);
    if (tier) return tier;
  }
  return undefined;
}

function eventSummary(event) {
  const prices = event.tiers.map((tier) => tier.priceCents);
  return {
    id: event.id,
    title: event.title,
    city: event.city,
    venue: event.venue,
    startsAt: event.startsAt,
    status: event.status,
    tierCount: event.tiers.length,
    minPriceCents: prices.length ? Math.min(...prices) : null,
    seatsLeft: event.tiers.reduce((total, tier) => total + tier.capacity - tier.sold, 0),
  };
}

function compareText(left, right) {
  return left.localeCompare(right, undefined, { sensitivity: 'base' });
}

function sortSummaries(summaries, sortBy) {
  const compare = (left, right) => {
    let order = 0;
    if (sortBy === 'price') {
      if (left.minPriceCents === null) order = right.minPriceCents === null ? 0 : 1;
      else if (right.minPriceCents === null) order = -1;
      else order = left.minPriceCents - right.minPriceCents;
    } else if (sortBy === 'availability') {
      order = right.seatsLeft - left.seatsLeft;
    } else {
      order = left.startsAt.slice(0, 10).localeCompare(right.startsAt.slice(0, 10));
    }
    return order || compareText(left.title, right.title) || compareText(left.id, right.id);
  };

  return summaries
    .map((summary, index) => ({ summary, index }))
    .sort((left, right) => compare(left.summary, right.summary) || left.index - right.index)
    .map(({ summary }) => summary);
}

export async function listEvents(criteria = {}, sortBy = 'date') {
  expireBookings();
  const query = (criteria.q ?? '').trim().toLocaleLowerCase();
  const city = criteria.city?.trim().toLocaleLowerCase();
  const maxPriceCents = criteria.maxPriceCents;
  const from = criteria.from ? Date.parse(`${criteria.from}T00:00:00.000Z`) : undefined;
  const to = criteria.to ? Date.parse(`${criteria.to}T23:59:59.999Z`) : undefined;
  if (maxPriceCents !== undefined
    && (!Number.isInteger(maxPriceCents) || maxPriceCents < 0)) {
    throw apiError('VALIDATION', 'maxPriceCents must be a non-negative whole number');
  }

  const summaries = events
    .filter((event) => event.status === 'published')
    .map(eventSummary)
    .filter((event) => {
      if (query && !`${event.title} ${event.venue}`.toLocaleLowerCase().includes(query)) return false;
      if (city && event.city.toLocaleLowerCase() !== city) return false;
      if (from !== undefined && Date.parse(event.startsAt) < from) return false;
      if (to !== undefined && Date.parse(event.startsAt) > to) return false;
      if (maxPriceCents !== undefined
        && (event.minPriceCents === null || event.minPriceCents > maxPriceCents)) return false;
      if (criteria.onlyAvailable && event.seatsLeft <= 0) return false;
      return true;
    });

  if (!['date', 'price', 'availability'].includes(sortBy)) {
    throw apiError('VALIDATION', 'sortBy must be date, price, or availability');
  }
  return sortSummaries(summaries, sortBy);
}

export async function getEvent(eventId) {
  expireBookings();
  const event = events.find((item) => item.id === eventId && item.status === 'published');
  if (!event) throw apiError('NOT_FOUND', 'Event not found');
  return {
    id: event.id,
    title: event.title,
    city: event.city,
    venue: event.venue,
    startsAt: event.startsAt,
    status: event.status,
    tiers: event.tiers.map((tier) => ({
      ...tier,
      seatsLeft: tier.capacity - tier.sold,
    })),
  };
}

export async function createBooking(tierId, quantity) {
  expireBookings();
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    throw apiError('VALIDATION', 'quantity must be between 1 and 10');
  }
  const tier = findTier(tierId);
  if (!tier) throw apiError('NOT_FOUND', 'Ticket tier not found');
  const seatsLeft = tier.capacity - tier.sold;
  if (seatsLeft < quantity) throw apiError('SOLD_OUT', `Only ${seatsLeft} ticket(s) left in ${tier.name}`);

  tier.sold += quantity;
  const createdAt = new Date();
  const reference = `MOCK-${String(nextBookingNumber++).padStart(6, '0')}`;
  const booking = {
    id: `mock-booking-${reference}`,
    reference,
    userId: 'mock-attendee',
    tierId,
    quantity,
    amountCents: tier.priceCents * quantity,
    status: 'pending',
    createdAt: createdAt.toISOString(),
    expiresAt: new Date(createdAt.getTime() + HOLD_DURATION_MS).toISOString(),
  };
  bookings.set(reference, booking);
  return { ...booking };
}

export async function pay(reference, payment = {}) {
  expireBookings();
  const booking = bookings.get(reference);
  if (!booking) throw apiError('NOT_FOUND', 'Booking not found');
  if (booking.status === 'expired') throw apiError('INVALID_TRANSITION', 'The ticket hold has expired');
  if (booking.status === 'paid') throw apiError('INVALID_TRANSITION', 'Booking is already paid');

  if (payment.mockCard === 'declined' || payment.card === 'declined') {
    throw apiError('PAYMENT_DECLINED', 'Mock payment was declined');
  }
  booking.status = 'paid';
  return { ...booking };
}
