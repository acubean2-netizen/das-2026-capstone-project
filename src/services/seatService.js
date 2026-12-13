import { DomainError } from '../domain/errors.js';

export class SeatService {
  constructor(repository) {
    this.repository = repository;
  }

  async holdSeats(tierId, quantity) {
    const tier = await this.repository.getTier(tierId);
    if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
    if (typeof this.repository.reserveSeats === 'function') {
      await this.repository.reserveSeats(tierId, quantity);
      return;
    }
    if (tier.capacity - tier.sold < quantity) {
      throw new DomainError('SOLD_OUT', 'Ticket tier is sold out');
    }
    tier.sold += quantity;
    await this.repository.saveTier(tier);
  }

  async releaseSeats(tierId, quantity) {
    if (typeof this.repository.releaseSeats === 'function') {
      return this.repository.releaseSeats(tierId, quantity);
    }
    const tier = await this.repository.getTier(tierId);
    if (!tier || tier.sold < quantity) return false;
    tier.sold -= quantity;
    await this.repository.saveTier(tier);
    return true;
  }
}

export default SeatService;
