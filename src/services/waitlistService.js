import { DomainError } from '../domain/errors.js';
import { Queue } from '../domain/waitlistQueue.js';
import { Clock } from '../lib/clock.js';
import { newId, referenceCode } from '../domain/ids.js';

export const DEFAULT_OFFER_TIME_MS = 15 * 60 * 1000;

export class WaitlistService {
  constructor(repository, clock = new Clock(), seatService, offerTimeMs = DEFAULT_OFFER_TIME_MS) {
    this.repository = repository;
    this.clock = clock;
    this.seatService = seatService;
    this.offerTimeMs = offerTimeMs;
    this.waitlists = repository.store?.waitlists ?? new Map();
    this.offers = repository.store?.waitlistOffers ?? new Map();
    if (repository.store && !repository.store.waitlistOffers) {
      repository.store.waitlistOffers = this.offers;
    }
  }

  ensureQueue(tierId) {
    if (!this.waitlists.has(tierId)) this.waitlists.set(tierId, new Queue());
    return this.waitlists.get(tierId);
  }

  async join(tierId, userId, quantity = 1) {
    if (typeof userId !== 'string' || userId.trim() === '') {
      throw new DomainError('VALIDATION', 'User ID is required');
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      throw new DomainError('VALIDATION', 'quantity must be between 1 and 10');
    }
    const tier = await this.repository.getTier(tierId);
    if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
    if (tier.capacity - tier.sold >= quantity) {
      throw new DomainError('NOT_SOLD_OUT', 'Seats are available, so book them instead');
    }
    const queue = this.ensureQueue(tierId);
    if (queue.toArray().some((item) => item.userId === userId.trim())) {
      throw new DomainError('ALREADY_ON_WAITLIST', 'You are already on this waitlist');
    }
    for (const offer of this.offers.values()) {
      if (offer.tierId === tierId
        && offer.userId === userId.trim()
        && offer.status === 'offered') {
        throw new DomainError('ALREADY_ON_WAITLIST', 'You are already on this waitlist');
      }
    }
    queue.enqueue({ userId: userId.trim(), quantity });
    return { tierId, userId: userId.trim(), quantity, position: queue.size };
  }

  async offerNext(tierId) {
    const tier = await this.repository.getTier(tierId);
    if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
    const queue = this.ensureQueue(tierId);
    const head = queue.peek();
    if (!head || tier.capacity - tier.sold < head.quantity) return undefined;
    queue.dequeue();
    await this.seatService.holdSeats(tierId, head.quantity);
    const now = this.clock.now();
    const offer = {
      id: newId(),
      tierId,
      userId: head.userId,
      quantity: head.quantity,
      status: 'offered',
      offeredAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + this.offerTimeMs).toISOString(),
    };
    this.offers.set(offer.id, offer);
    return offer;
  }

  async expireOffers() {
    const now = this.clock.now();
    const expired = [];
    for (const offer of this.offers.values()) {
      if (offer.status !== 'offered') continue;
      if (new Date(offer.expiresAt).getTime() > now.getTime()) continue;
      offer.status = 'expired';
      await this.seatService.releaseSeats(offer.tierId, offer.quantity);
      expired.push(offer);
      await this.offerNext(offer.tierId);
    }
    return expired;
  }

  async acceptOffer(offerId, userId) {
    const offer = this.offers.get(offerId);
    if (!offer) throw new DomainError('NOT_FOUND', 'Waitlist offer not found');
    if (offer.userId !== userId) throw new DomainError('NOT_FOUND', 'Waitlist offer not found');
    if (offer.status === 'expired') {
      throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
    }
    if (new Date(offer.expiresAt).getTime() <= this.clock.now().getTime()) {
      offer.status = 'expired';
      await this.seatService.releaseSeats(offer.tierId, offer.quantity);
      await this.offerNext(offer.tierId);
      throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
    }
    if (offer.status !== 'offered') {
      throw new DomainError('INVALID_TRANSITION', 'This waitlist offer is no longer available');
    }
    offer.status = 'accepted';
    const tier = await this.repository.getTier(offer.tierId);
    let reference;
    do {
      reference = referenceCode();
    } while (await this.repository.getBookingByReference(reference));
    const now = this.clock.now();
    const booking = {
      id: newId(),
      reference,
      userId,
      tierId: offer.tierId,
      quantity: offer.quantity,
      amountCents: tier.priceCents * offer.quantity,
      status: 'pending',
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
    };
    await this.repository.saveBooking(booking);
    return { offer, booking };
  }

  listOffersForUser(userId) {
    return [...this.offers.values()].filter((offer) => offer.userId === userId);
  }
}

export default WaitlistService;
