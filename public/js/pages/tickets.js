import { listMyBookings } from '../api.js';
import { currentUser, logout } from '../session.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const app = document.querySelector('#app');

function showError(message) {
  app.replaceChildren(
    el('h1', {}, 'Tickets unavailable'),
    el('p', { className: 'error-message', role: 'alert' }, message),
    el('a', { className: 'button button-secondary', href: '/login.html' }, 'Sign in'),
  );
}

function bookingCard(booking) {
  return el('article', { className: 'booking-card' }, [
    el('div', {}, [
      el('p', { className: 'eyebrow' }, booking.status),
      el('h2', {}, booking.event.title),
      el('p', { className: 'muted' }, formatEventDate(booking.event.startsAt)),
    ]),
    el('dl', { className: 'booking-details' }, [
      el('div', {}, [el('dt', {}, 'Ticket'), el('dd', {}, booking.tier.name)]),
      el('div', {}, [el('dt', {}, 'Quantity'), el('dd', {}, String(booking.quantity))]),
      el('div', {}, [el('dt', {}, 'Booking reference'), el('dd', {}, booking.reference)]),
      el('div', {}, [el('dt', {}, 'Total'), el('dd', {}, formatPrice(booking.amountCents))]),
    ]),
  ]);
}

async function loadPage() {
  try {
    const user = await currentUser();
    if (!user) {
      app.replaceChildren(
        el('h1', {}, 'Sign in to see your tickets'),
        el('p', { className: 'muted' }, 'Your bookings are private to your account.'),
        el('a', { className: 'button', href: '/login.html' }, 'Sign in'),
      );
      return;
    }
    if (user.role !== 'attendee') {
      showError('This page is for attendee accounts. Sign in with an attendee account to continue.');
      return;
    }

    const bookings = await listMyBookings();
    app.replaceChildren(
      el('section', { className: 'page-intro' }, [
        el('p', { className: 'eyebrow' }, 'Your account'),
        el('h1', {}, 'My tickets'),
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
      bookings.length
        ? el('section', { className: 'booking-list', 'aria-label': 'Your bookings' },
          bookings.map(bookingCard))
        : el('p', { className: 'empty-state', role: 'status' }, 'You have no bookings yet.'),
    );
  } catch (error) {
    showError(error.message);
  }
}

loadPage();
