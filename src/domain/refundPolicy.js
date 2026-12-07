import { DomainError } from './errors.js';

function toDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new DomainError('VALIDATION', 'Invalid refund date');
  }
  return date;
}

export function calculateRefund({ amountCents, startsAt, now }) {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new DomainError('VALIDATION', 'amountCents must be a whole non-negative number');
  }

  const start = toDate(startsAt);
  const current = toDate(now);
  const millisecondsUntilStart = start.getTime() - current.getTime();
  if (millisecondsUntilStart <= 0) {
    throw new DomainError('EVENT_STARTED', 'The event has started');
  }
  if (millisecondsUntilStart >= 7 * 24 * 60 * 60 * 1000) {
    return Math.floor(amountCents);
  }
  if (millisecondsUntilStart >= 2 * 24 * 60 * 60 * 1000) {
    return Math.floor(amountCents * 0.5);
  }
  return 0;
}

export default calculateRefund;
