export const mockEvents = [
  {
    id: 'event-lagos-tech',
    title: 'Lagos Tech Meetup',
    city: 'Lagos',
    venue: 'The Foundry, Yaba',
    startsAt: '2026-12-20T17:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-lagos-vip', name: 'VIP', priceCents: 2500000, capacity: 20, sold: 20 },
      { id: 'tier-lagos-general', name: 'General', priceCents: 500000, capacity: 40, sold: 3 },
    ],
  },
  {
    id: 'event-abuja-jazz',
    title: 'Abuja Jazz Night',
    city: 'Abuja',
    venue: 'Arts District, Wuse 2',
    startsAt: '2026-12-05T18:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-abuja-standard', name: 'Standard', priceCents: 350000, capacity: 80, sold: 80 },
      { id: 'tier-abuja-balcony', name: 'Balcony', priceCents: 600000, capacity: 30, sold: 12 },
    ],
  },
  {
    id: 'event-ph-design',
    title: 'Port Harcourt Design Forum',
    city: 'Port Harcourt',
    venue: 'Civic Centre',
    startsAt: '2026-12-28T09:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-ph-general', name: 'General admission', priceCents: 800000, capacity: 120, sold: 18 },
      { id: 'tier-ph-student', name: 'Student', priceCents: 300000, capacity: 25, sold: 4 },
    ],
  },
  {
    id: 'event-ibadan-food',
    title: 'Ibadan Street Food Festival',
    city: 'Ibadan',
    venue: 'Agodi Gardens',
    startsAt: '2027-01-16T11:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-ibadan-entry', name: 'Festival entry', priceCents: 200000, capacity: 250, sold: 35 },
    ],
  },
];
