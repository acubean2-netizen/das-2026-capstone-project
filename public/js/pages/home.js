import { listEvents } from '../api.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const app = document.querySelector('#app');

function eventCard(event) {
  const price = event.minPriceCents === null
    ? 'No ticket tiers'
    : `From ${formatPrice(event.minPriceCents)}`;
  return el('article', { className: 'event-card' }, [
    el('p', { className: 'eyebrow' }, event.city),
    el('h2', {}, event.title),
    el('p', { className: 'muted' }, `${event.venue} · ${formatEventDate(event.startsAt)}`),
    el('div', { className: 'event-card-bottom' }, [
      el('strong', {}, price),
      el('span', { className: 'muted' }, `${event.seatsLeft} seats left`),
    ]),
    el('a', {
      className: 'button button-secondary',
      href: `/event.html?id=${encodeURIComponent(event.id)}`,
      'aria-label': `View tickets for ${event.title}`,
    }, 'View event'),
  ]);
}

function render(events, results) {
  results.replaceChildren(...events.map(eventCard));
  if (!events.length) {
    results.append(el('p', { className: 'empty-state', role: 'status' },
      'No events match those filters. Try changing your search.'));
  }
}

function buildPage() {
  const search = el('input', { id: 'search', name: 'q', type: 'search', placeholder: 'Search title or venue' });
  const city = el('select', { id: 'city', name: 'city' }, [
    el('option', { value: '' }, 'All cities'),
    ...['Abuja', 'Ibadan', 'Lagos', 'Port Harcourt'].map((name) =>
      el('option', { value: name }, name)),
  ]);
  const maxPrice = el('input', {
    id: 'max-price',
    name: 'max-price',
    type: 'number',
    min: '0',
    step: '1',
    placeholder: 'Any price',
    inputmode: 'numeric',
  });
  const sort = el('select', { id: 'sort-by', name: 'sort-by' }, [
    el('option', { value: 'date' }, 'Date (soonest)'),
    el('option', { value: 'price' }, 'Price (lowest)'),
    el('option', { value: 'availability' }, 'Availability'),
  ]);
  const results = el('section', { className: 'event-grid', 'aria-label': 'Events' });
  const status = el('p', { className: 'sr-only', role: 'status', 'aria-live': 'polite' });

  const updateResults = async () => {
    const criteria = { q: search.value, city: city.value || undefined };
    if (maxPrice.value !== '') criteria.maxPriceCents = Math.round(Number(maxPrice.value) * 100);
    status.textContent = 'Loading events…';
    results.replaceChildren(el('p', { className: 'loading-message', role: 'status' }, 'Loading events…'));
    try {
      const events = await listEvents(criteria, sort.value);
      render(events, results);
      status.textContent = `${events.length} event${events.length === 1 ? '' : 's'} found`;
    } catch (error) {
      status.textContent = error.message;
      results.replaceChildren(el('p', { className: 'error-message', role: 'alert' }, error.message));
    }
  };
  [search, city, maxPrice, sort].forEach((control) => {
    control.addEventListener(control === search || control === maxPrice ? 'input' : 'change', updateResults);
  });

  app.replaceChildren(
    el('section', { className: 'hero' }, [
      el('p', { className: 'eyebrow' }, 'Make a date with something great'),
      el('h1', {}, 'Find your next live experience.'),
      el('p', { className: 'hero-copy' }, 'Discover talks, music and more happening across Nigeria.'),
    ]),
    el('section', { className: 'browse-section', 'aria-labelledby': 'browse-title' }, [
      el('div', { className: 'section-heading' }, [
        el('div', {}, [
          el('p', { className: 'eyebrow' }, 'The good stuff'),
          el('h2', { id: 'browse-title' }, 'Upcoming events'),
        ]),
      ]),
      el('form', { className: 'filters', onsubmit: (event) => event.preventDefault() }, [
        el('div', { className: 'field' }, [
          el('label', { for: 'search' }, 'Search events'),
          search,
        ]),
        el('div', { className: 'field' }, [
          el('label', { for: 'city' }, 'City'),
          city,
        ]),
        el('div', { className: 'field' }, [
          el('label', { for: 'max-price' }, 'Maximum price (₦)'),
          maxPrice,
        ]),
        el('div', { className: 'field' }, [
          el('label', { for: 'sort-by' }, 'Sort by'),
          sort,
        ]),
      ]),
      status,
      results,
    ]),
  );
  updateResults();
}

buildPage();
