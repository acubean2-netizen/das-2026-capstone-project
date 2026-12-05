import { addTier, createEvent, listMyEvents, publishEvent } from '../api.js';
import { currentUser, logout } from '../session.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const app = document.querySelector('#app');

function setFeedback(node, message, error = false) {
  node.textContent = message;
  node.className = error ? 'error-message' : 'form-message';
  node.setAttribute('role', error ? 'alert' : 'status');
}

function eventCard(event, refresh) {
  const status = el('p', { className: 'form-message', role: 'status' });
  const tiers = el('ul', { className: 'tier-list' }, event.tiers.map((tier) =>
    el('li', {}, `${tier.name} · ${formatPrice(tier.priceCents)} · ${tier.capacity} tickets`)));
  const tierName = el('input', { id: `tier-name-${event.id}`, required: true });
  const tierPrice = el('input', {
    id: `tier-price-${event.id}`,
    type: 'number',
    min: '0',
    step: '0.01',
    required: true,
  });
  const tierCapacity = el('input', {
    id: `tier-capacity-${event.id}`,
    type: 'number',
    min: '1',
    step: '1',
    required: true,
  });
  const addButton = el('button', { className: 'button button-secondary', type: 'submit' }, 'Add tier');
  const tierForm = el('form', {
    className: 'tier-form',
    onsubmit: async (submitEvent) => {
      submitEvent.preventDefault();
      status.textContent = '';
      addButton.disabled = true;
      try {
        await addTier(event.id, {
          name: tierName.value,
          priceCents: Math.round(Number(tierPrice.value) * 100),
          capacity: Number(tierCapacity.value),
        });
        await refresh();
      } catch (error) {
        setFeedback(status, error.message, true);
      } finally {
        addButton.disabled = false;
      }
    },
  }, [
    el('div', { className: 'field' }, [el('label', { for: tierName.id }, 'Tier name'), tierName]),
    el('div', { className: 'field' }, [el('label', { for: tierPrice.id }, 'Price (₦)'), tierPrice]),
    el('div', { className: 'field' }, [el('label', { for: tierCapacity.id }, 'Capacity'), tierCapacity]),
    addButton,
  ]);
  const publishButton = el('button', {
    className: 'button',
    type: 'button',
    disabled: event.status === 'published',
    onclick: async () => {
      status.textContent = '';
      publishButton.disabled = true;
      try {
        await publishEvent(event.id);
        await refresh();
      } catch (error) {
        setFeedback(status, error.message, true);
        publishButton.disabled = false;
      }
    },
  }, event.status === 'published' ? 'Published' : 'Publish event');

  return el('article', { className: 'organizer-event' }, [
    el('div', { className: 'event-heading' }, [
      el('div', {}, [
        el('p', { className: 'eyebrow' }, `${event.status} · ${event.city}`),
        el('h2', {}, event.title),
        el('p', { className: 'muted' }, `${event.venue || 'Venue to be announced'} · ${formatEventDate(event.startsAt)}`),
      ]),
      publishButton,
    ]),
    el('h3', {}, 'Ticket tiers'),
    tiers.children.length ? tiers : el('p', { className: 'muted' }, 'No tiers added yet.'),
    tierForm,
    status,
  ]);
}

async function loadEvents(container, loadingMessage) {
  container.replaceChildren(loadingMessage);
  const events = await listMyEvents();
  container.replaceChildren(...(events.length
    ? events.map((event) => eventCard(event, () => loadEvents(container, loadingMessage)))
    : [el('p', { className: 'empty-state', role: 'status' }, 'You have not created any events yet.')]));
}

async function loadPage() {
  try {
    const user = await currentUser();
    if (!user) {
      app.replaceChildren(
        el('h1', {}, 'Sign in to manage events'),
        el('p', { className: 'muted' }, 'Organizer tools are available to organizer accounts.'),
        el('a', { className: 'button', href: '/login.html' }, 'Sign in'),
      );
      return;
    }
    if (user.role !== 'organizer') {
      app.replaceChildren(
        el('h1', {}, 'Organizer account required'),
        el('p', { className: 'error-message', role: 'alert' }, 'This page is only available to organizers.'),
      );
      return;
    }

    const eventList = el('section', { className: 'organizer-event-list', 'aria-label': 'Your events' });
    const formFeedback = el('p', { className: 'form-feedback', role: 'status', 'aria-live': 'polite' });
    const title = el('input', { id: 'event-title', name: 'title', required: true });
    const city = el('input', { id: 'event-city', name: 'city', required: true });
    const venue = el('input', { id: 'event-venue', name: 'venue' });
    const startsAt = el('input', {
      id: 'event-starts-at',
      name: 'startsAt',
      type: 'datetime-local',
      required: true,
    });
    const createButton = el('button', { className: 'button', type: 'submit' }, 'Create draft event');
    const form = el('form', {
      className: 'create-event-form',
      onsubmit: async (submitEvent) => {
        submitEvent.preventDefault();
        formFeedback.textContent = '';
        formFeedback.className = 'form-feedback';
        formFeedback.setAttribute('role', 'status');
        createButton.disabled = true;
        try {
          await createEvent({
            title: title.value,
            city: city.value,
            venue: venue.value,
            startsAt: new Date(startsAt.value).toISOString(),
          });
          form.reset();
          await loadEvents(eventList, 'Loading your events…');
          formFeedback.textContent = 'Draft event created.';
        } catch (error) {
          setFeedback(formFeedback, error.message, true);
        } finally {
          createButton.disabled = false;
        }
      },
    }, [
      el('h2', {}, 'Create an event'),
      el('div', { className: 'field' }, [el('label', { for: title.id }, 'Event title'), title]),
      el('div', { className: 'field' }, [el('label', { for: city.id }, 'City'), city]),
      el('div', { className: 'field' }, [el('label', { for: venue.id }, 'Venue'), venue]),
      el('div', { className: 'field' }, [el('label', { for: startsAt.id }, 'Date and time'), startsAt]),
      createButton,
      formFeedback,
    ]);

    app.replaceChildren(
      el('section', { className: 'page-intro' }, [
        el('p', { className: 'eyebrow' }, 'Organizer dashboard'),
        el('h1', {}, 'Manage your events'),
        el('p', { className: 'muted' }, `Signed in as ${user.email}`),
        el('button', {
          className: 'button button-secondary',
          type: 'button',
          onclick: () => {
            logout();
            window.location.assign('/login.html');
          },
        }, 'Sign out'),
      ]),
      form,
      el('section', { className: 'browse-section' }, [
        el('div', { className: 'section-heading' }, [el('h2', {}, 'Your events')]),
        eventList,
      ]),
    );
    await loadEvents(eventList, 'Loading your events…');
  } catch (error) {
    app.replaceChildren(
      el('h1', {}, 'Organizer dashboard unavailable'),
      el('p', { className: 'error-message', role: 'alert' }, error.message),
    );
  }
}

loadPage();
