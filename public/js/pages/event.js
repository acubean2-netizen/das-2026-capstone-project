import { createBooking, getEvent, joinWaitlist, pay } from '../api.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const app = document.querySelector('#app');
const eventId = new URLSearchParams(window.location.search).get('id');
let countdownInterval;

function showError(container, message) {
  container.replaceChildren(el('p', { className: 'error-message', role: 'alert' }, message));
}

function tierCard(tier, event, checkout) {
  const soldOut = tier.seatsLeft === 0;
  const quantity = el('input', {
    id: `quantity-${tier.id}`,
    name: `quantity-${tier.id}`,
    type: 'number',
    min: '1',
    max: String(Math.min(10, tier.seatsLeft)),
    value: '1',
    disabled: soldOut,
    required: true,
  });
  const feedback = el('div', { className: 'form-feedback', 'aria-live': 'polite' });
  const buyButton = el('button', {
    className: 'button',
    type: 'submit',
    disabled: soldOut,
  }, soldOut ? 'Sold out' : 'Choose tickets');
  const form = el('form', {
    className: 'tier-card',
    onsubmit: async (submitEvent) => {
      submitEvent.preventDefault();
      feedback.replaceChildren();
      const count = Number(quantity.value);
      if (!Number.isInteger(count) || count < 1 || count > 10 || count > tier.seatsLeft) {
        showError(feedback, `Choose between 1 and ${Math.min(10, tier.seatsLeft)} tickets.`);
        return;
      }

      buyButton.disabled = true;
      try {
        const booking = await createBooking(tier.id, count);
        showCheckout(event, tier, booking, checkout);
      } catch (error) {
        showError(feedback, error.message);
        buyButton.disabled = false;
      }
    },
  }, [
    el('div', { className: 'tier-details' }, [
      el('div', {}, [
        el('h3', {}, tier.name),
        soldOut
          ? el('span', { className: 'badge badge-sold-out' }, 'Sold out')
          : el('p', { className: 'muted' }, `${tier.seatsLeft} tickets remaining`),
      ]),
      el('strong', { className: 'tier-price' }, formatPrice(tier.priceCents)),
    ]),
    el('div', { className: 'tier-actions' }, [
      el('div', { className: 'field quantity-field' }, [
        el('label', { for: quantity.id }, 'Quantity'),
        quantity,
      ]),
      buyButton,
      soldOut
        ? el('button', {
            className: 'button button-secondary',
            type: 'button',
            onclick: async () => {
              try {
                await joinWaitlist(tier.id, 1);
                showError(feedback, 'You joined the waitlist.');
              } catch (error) {
                showError(feedback, error.message);
              }
            },
          }, 'Join waitlist')
        : null,
    ]),
    feedback,
  ]);
  return form;
}

function showCheckout(event, tier, booking, checkout) {
  if (countdownInterval) window.clearInterval(countdownInterval);
  const countdown = el('strong', { className: 'countdown', 'aria-live': 'off' });
  const message = el('div', { className: 'form-feedback', 'aria-live': 'polite' });
  const paymentChoice = el('select', { id: 'mock-card', name: 'mockCard' }, [
    el('option', { value: 'success' }, 'Approve payment'),
    el('option', { value: 'declined' }, 'Decline payment (test error)'),
  ]);
  const payButton = el('button', { className: 'button', type: 'submit' }, 'Pay securely');
  const paymentForm = el('form', {
    className: 'checkout-card',
    onsubmit: async (submitEvent) => {
      submitEvent.preventDefault();
      message.replaceChildren();
      payButton.disabled = true;
      try {
        const paidBooking = await pay(booking.reference, { mockCard: paymentChoice.value });
        if (countdownInterval) window.clearInterval(countdownInterval);
        paymentForm.replaceChildren(
          el('p', { className: 'eyebrow' }, 'Booking confirmed'),
          el('h3', {}, 'You’re going!'),
          el('p', {}, `Your booking ${paidBooking.reference} is confirmed for ${event.title}.`),
          el('p', { className: 'muted' }, `${booking.quantity} × ${tier.name} · ${formatPrice(booking.amountCents)}`),
          el('a', { className: 'button button-secondary', href: '/' }, 'Browse more events'),
        );
      } catch (error) {
        showError(message, error.code === 'PAYMENT_DECLINED'
          ? 'Payment declined. Your tickets are still held—choose another option and try again.'
          : error.message);
        payButton.disabled = false;
      }
    },
  }, [
    el('p', { className: 'eyebrow' }, 'Checkout'),
    el('h3', {}, 'Your tickets are held for 10 minutes'),
    el('p', { className: 'checkout-summary' }, `${booking.quantity} × ${tier.name} · ${formatPrice(booking.amountCents)}`),
    el('p', { className: 'hold-timer' }, ['Time remaining: ', countdown]),
    el('div', { className: 'field' }, [
      el('label', { for: 'mock-card' }, 'Mock card outcome'),
      paymentChoice,
      el('span', { className: 'field-hint' },
        'Choose “Decline payment (test error)” to test a declined card, then choose approve to retry.'),
    ]),
    payButton,
    message,
  ]);
  checkout.replaceChildren(paymentForm);

  const updateCountdown = () => {
    const remaining = Math.max(0, Date.parse(booking.expiresAt) - Date.now());
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    countdown.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    if (remaining === 0) {
      window.clearInterval(countdownInterval);
      payButton.disabled = true;
      showError(message, 'Your 10-minute ticket hold has expired. Please start a new booking.');
    }
  };
  updateCountdown();
  countdownInterval = window.setInterval(updateCountdown, 1000);
  checkout.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function loadEvent() {
  if (!eventId) {
    app.replaceChildren(
      el('h1', {}, 'Event not found'),
      el('p', { className: 'error-message', role: 'alert' }, 'Choose an event from the browse page.'),
      el('a', { className: 'button button-secondary', href: '/' }, 'Browse events'),
    );
    return;
  }

  try {
    const event = await getEvent(eventId);
    const checkout = el('section', { className: 'checkout-area', 'aria-label': 'Checkout' });
    app.replaceChildren(
      el('a', { className: 'back-link', href: '/' }, '← All events'),
      el('section', { className: 'event-hero' }, [
        el('p', { className: 'eyebrow' }, `${event.city} · ${formatEventDate(event.startsAt)}`),
        el('h1', {}, event.title),
        el('p', { className: 'hero-copy' }, event.venue),
      ]),
      el('section', { className: 'ticket-section', 'aria-labelledby': 'tickets-heading' }, [
        el('div', { className: 'section-heading' }, [
          el('div', {}, [
            el('p', { className: 'eyebrow' }, 'Pick your spot'),
            el('h2', { id: 'tickets-heading' }, 'Tickets'),
          ]),
        ]),
        ...event.tiers.map((tier) => tierCard(tier, event, checkout)),
      ]),
      checkout,
    );
  } catch (error) {
    app.replaceChildren(
      el('h1', {}, 'Event unavailable'),
      el('p', { className: 'error-message', role: 'alert' }, error.message),
      el('a', { className: 'button button-secondary', href: '/' }, 'Browse events'),
    );
  }
}

loadEvent();
