import { DomainError } from '../domain/errors.js';
import { Clock } from '../lib/clock.js';

export const DEFAULT_HOLD_TIME_MS = 10 * 60 * 1000;

export async function runMaintenance({
  repository,
  clock = new Clock(),
  seatService,
  waitlistService,
  holdTimeMs = DEFAULT_HOLD_TIME_MS,
}) {
  const now = clock.now();
  let cancelled = 0;
  const bookings = await repository.listBookings();
  for (const booking of bookings) {
    if (booking.status !== 'pending') continue;
    const createdAt = new Date(booking.createdAt);
    if (Number.isNaN(createdAt.getTime())
      || now.getTime() - createdAt.getTime() <= holdTimeMs) continue;
    const changed = typeof repository.compareAndSetBookingStatus === 'function'
      ? await repository.compareAndSetBookingStatus(booking.reference, 'pending', 'cancelled')
      : false;
    if (!changed) continue;
    const released = await seatService.releaseSeats(booking.tierId, booking.quantity);
    if (!released) {
      throw new DomainError('INVALID_STATE', 'Booking seats could not be released');
    }
    cancelled += 1;
    if (waitlistService) await waitlistService.offerNext(booking.tierId);
  }
  if (waitlistService) await waitlistService.expireOffers();
  return { cancelled };
}

export default runMaintenance;
