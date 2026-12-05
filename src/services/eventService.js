import { DomainError } from '../domain/errors.js';
import { newId } from '../domain/ids.js';
import { summarizeEvent, searchEvents } from '../domain/eventSearch.js';

function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DomainError('VALIDATION', `${field} is required`);
  }
  return value.trim();
}

function requireWholeNumber(value, field, min) {
  if (!Number.isInteger(value) || value < min) {
    throw new DomainError('VALIDATION', `${field} must be a whole number of at least ${min}`);
  }
  return value;
}

function parseStartsAt(value) {
  const datePart = typeof value === 'string' ? value.slice(0, 10) : '';
  const isIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(datePart)
    && (value.length === 10 || value[10] === 'T');
  const calendarDate = isIsoDate ? new Date(`${datePart}T00:00:00.000Z`) : undefined;
  const date = new Date(value);
  if (!isIsoDate
    || Number.isNaN(calendarDate.getTime())
    || calendarDate.toISOString().slice(0, 10) !== datePart
    || Number.isNaN(date.getTime())) {
    throw new DomainError('VALIDATION', 'startsAt must be a valid ISO date');
  }
  return date;
}

export class EventService {
  constructor(repository) {
    this.repository = repository;
  }

  async getEvent(eventId) {
    const event = await this.repository.getEvent(eventId);
    if (!event || event.status !== 'published') {
      throw new DomainError('NOT_FOUND', 'Event not found');
    }
    const tiers = await this.repository.listTiers(eventId);
    return {
      id: event.id,
      title: event.title,
      city: event.city,
      venue: event.venue,
      startsAt: event.startsAt,
      status: event.status,
      tiers: tiers.map((tier) => ({
        ...tier,
        seatsLeft: tier.capacity - tier.sold,
      })),
    };
  }

  async listOrganizerEvents(organizerId) {
    const events = await this.repository.listEvents();
    const ownEvents = events.filter((event) => event.organizerId === organizerId);
    return Promise.all(ownEvents.map(async (event) => ({
      ...event,
      tiers: (await this.repository.listTiers(event.id)).map((tier) => ({
        ...tier,
        seatsLeft: tier.capacity - tier.sold,
      })),
    })));
  }

  async createEvent({ title, city, venue = '', startsAt }, organizerId) {
    if (typeof organizerId !== 'string' || organizerId.trim() === '') {
      throw new DomainError('VALIDATION', 'User ID is required');
    }
    const date = parseStartsAt(startsAt);
    const event = {
      id: newId(),
      organizerId: organizerId.trim(),
      title: requireText(title, 'Title'),
      city: requireText(city, 'City'),
      venue: String(venue).trim(),
      startsAt: date.toISOString(),
      status: 'draft',
      tierIds: [],
    };
    return this.repository.saveEvent(event);
  }

  async addTier(eventId, { name, priceCents, capacity }, organizerId) {
    const event = await this.repository.getEvent(eventId);
    if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
    if (event.organizerId !== organizerId) {
      throw new DomainError('FORBIDDEN', 'You can only modify your own events');
    }
    const tier = {
      id: newId(),
      eventId,
      name: requireText(name, 'Tier name'),
      priceCents: requireWholeNumber(priceCents, 'priceCents', 0),
      capacity: requireWholeNumber(capacity, 'capacity', 1),
      sold: 0,
    };
    await this.repository.saveTier(tier);
    event.tierIds.push(tier.id);
    await this.repository.saveEvent(event);
    return tier;
  }

  async publishEvent(eventId, organizerId) {
    const event = await this.repository.getEvent(eventId);
    if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
    if (event.organizerId !== organizerId) {
      throw new DomainError('FORBIDDEN', 'You can only modify your own events');
    }
    if (event.tierIds.length === 0) {
      throw new DomainError('INVALID_STATE', 'Add at least one ticket tier before publishing');
    }
    event.status = 'published';
    return this.repository.saveEvent(event);
  }

  async unpublishEvent(eventId, organizerId) {
    const event = await this.repository.getEvent(eventId);
    if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
    if (event.organizerId !== organizerId) {
      throw new DomainError('FORBIDDEN', 'You can only modify your own events');
    }
    event.status = 'draft';
    return this.repository.saveEvent(event);
  }

  async listEvents(criteria = {}, sortBy = 'date') {
    const events = await this.repository.listEvents();
    const summaries = [];
    for (const event of events) {
      if (event.status !== 'published') continue;
      const tiers = await this.repository.listTiers(event.id);
      summaries.push(summarizeEvent(event, tiers));
    }
    return searchEvents(summaries, criteria, sortBy);
  }
}
