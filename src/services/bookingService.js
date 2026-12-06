import { DomainError } from '../domain/errors.js';
import { newId, referenceCode } from '../domain/ids.js';
import { assertTransition } from '../domain/bookingStateMachine.js';

export const MAX_TICKETS_PER_BOOKING = 10;

export class BookingService {
  constructor(repository, paymentGateway) {
    this.repository = repository;
    this.paymentGateway = paymentGateway;
  }

  async book(tierId, userId, quantity) {
    if (typeof userId !== 'string' || userId.trim() === '') {
      throw new DomainError('VALIDATION', 'User ID is required');
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_TICKETS_PER_BOOKING) {
      throw new DomainError('VALIDATION', `quantity must be between 1 and ${MAX_TICKETS_PER_BOOKING}`);
    }
    const tier = await this.repository.getTier(tierId);
    if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
    if (typeof this.repository.reserveSeats === 'function') {
      await this.repository.reserveSeats(tierId, quantity);
    } else {
      const left = tier.capacity - tier.sold;
      if (left < quantity) {
        const message = left === 0 ? `${tier.name} is sold out` : `Only ${left} ticket(s) left in ${tier.name}`;
        throw new DomainError('SOLD_OUT', message, { seatsLeft: left });
      }
      tier.sold += quantity;
      await this.repository.saveTier(tier);
    }
    let reference;
    do {
      reference = referenceCode();
    } while (await this.repository.getBookingByReference(reference));

    const booking = {
      id: newId(),
      reference,
      userId: userId.trim(),
      tierId,
      quantity,
      amountCents: tier.priceCents * quantity,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    await this.repository.saveBooking(booking);
    return booking;
  }

  async listForUser(userId) {
    if (typeof userId !== 'string' || userId.trim() === '') {
      throw new DomainError('VALIDATION', 'User ID is required');
    }
    const bookings = await this.repository.listBookings();
    return Promise.all(bookings
      .filter((booking) => booking.userId === userId.trim())
      .map(async (booking) => {
        const tier = await this.repository.getTier(booking.tierId);
        if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
        const event = await this.repository.getEvent(tier.eventId);
        if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
        const { userId: _userId, ...safeBooking } = booking;
        return {
          ...safeBooking,
          event: {
            id: event.id,
            title: event.title,
            startsAt: event.startsAt,
          },
          tier: {
            id: tier.id,
            name: tier.name,
          },
        };
      }));
  }

  async pay(reference, userId, payment = {}) {
    if (typeof userId !== 'string' || userId.trim() === '') {
      throw new DomainError('VALIDATION', 'User ID is required');
    }
    const booking = await this.repository.getBookingByReference(reference);
    if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
    if (booking.userId !== userId.trim()) {
      throw new DomainError('NOT_FOUND', 'Booking not found');
    }
    if (booking.status === 'paid') {
      throw new DomainError('INVALID_TRANSITION', 'Booking is already paid');
    }
    assertTransition(booking.status, 'paid');

    const result = await this.paymentGateway.charge({
      decline: payment.decline === true || payment.declined === true
        || payment.outcome === 'declined'
        || payment.mockCard === 'declined'
        || payment.card === 'declined',
    });
    if (!result.success) {
      throw new DomainError('PAYMENT_DECLINED', 'Mock payment was declined');
    }
    booking.status = 'paid';
    await this.repository.saveBooking(booking);
    return booking;
  }

  async cancel(reference, userId) {
    if (typeof userId !== 'string' || userId.trim() === '') {
      throw new DomainError('VALIDATION', 'User ID is required');
    }
    const booking = await this.repository.getBookingByReference(reference);
    if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
    if (booking.userId !== userId.trim()) {
      throw new DomainError('NOT_FOUND', 'Booking not found');
    }
    if (booking.status !== 'pending') {
      throw new DomainError('INVALID_TRANSITION', `Cannot cancel a ${booking.status} booking`);
    }
    assertTransition(booking.status, 'cancelled');

    const tier = await this.repository.getTier(booking.tierId);
    tier.sold -= booking.quantity;
    await this.repository.saveTier(tier);
    booking.status = 'cancelled';
    await this.repository.saveBooking(booking);
    return booking;
  }
}
