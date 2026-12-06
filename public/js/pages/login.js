import { el } from '../ui.js';
import { currentUser, login, register } from '../session.js';

const app = document.querySelector('#app');

function showMessage(node, message, error = false) {
  node.textContent = message;
  node.className = error ? 'error-message' : 'form-message';
}

function redirectForRole(user) {
  window.location.assign(user.role === 'organizer' ? '/organizer.html' : '/tickets.html');
}

function accountForm({ title, submitText, roleSelector, onSubmit }) {
  const email = el('input', {
    id: `${roleSelector ? 'signup' : 'login'}-email`,
    name: 'email',
    type: 'email',
    autocomplete: 'email',
    required: true,
  });
  const password = el('input', {
    id: `${roleSelector ? 'signup' : 'login'}-password`,
    name: 'password',
    type: 'password',
    minlength: '8',
    autocomplete: roleSelector ? 'new-password' : 'current-password',
    required: true,
  });
  const role = roleSelector
    ? el('select', { id: 'signup-role', name: 'role' }, [
      el('option', { value: 'attendee' }, 'Attendee'),
      el('option', { value: 'organizer' }, 'Organizer'),
    ])
    : null;
  const feedback = el('p', { className: 'form-feedback', role: 'status', 'aria-live': 'polite' });
  const submit = el('button', { className: 'button', type: 'submit' }, submitText);
  const form = el('form', {
    className: 'account-form',
    onsubmit: async (event) => {
      event.preventDefault();
      feedback.textContent = '';
      submit.disabled = true;
      submit.textContent = 'Please wait…';
      try {
        const user = await onSubmit(email.value, password.value, role?.value);
        redirectForRole(user);
      } catch (error) {
        showMessage(feedback, error.message, true);
      } finally {
        submit.disabled = false;
        submit.textContent = submitText;
      }
    },
  }, [
    el('h2', {}, title),
    el('div', { className: 'field' }, [
      el('label', { for: email.id }, 'Email'),
      email,
    ]),
    el('div', { className: 'field' }, [
      el('label', { for: password.id }, 'Password (at least 8 characters)'),
      password,
    ]),
    ...(role ? [el('div', { className: 'field' }, [
      el('label', { for: role.id }, 'Account type'),
      role,
    ])] : []),
    submit,
    feedback,
  ]);
  return form;
}

async function buildPage() {
  try {
    const user = await currentUser();
    if (user) {
      redirectForRole(user);
      return;
    }
  } catch (error) {
    app.replaceChildren(
      el('h1', {}, 'Account unavailable'),
      el('p', { className: 'error-message', role: 'alert' }, error.message),
    );
    return;
  }

  app.replaceChildren(
    el('section', { className: 'page-intro' }, [
      el('p', { className: 'eyebrow' }, 'Your Eventide account'),
      el('h1', {}, 'Sign in or join us'),
      el('p', { className: 'muted' }, 'Sign in to see your tickets or create an account to get started.'),
    ]),
    el('div', { className: 'account-grid' }, [
      accountForm({
        title: 'Sign in',
        submitText: 'Sign in',
        onSubmit: async (email, password) => login(email, password),
      }),
      accountForm({
        title: 'Create an account',
        submitText: 'Create account',
        roleSelector: true,
        onSubmit: async (email, password, role) => register(email, password, role),
      }),
    ]),
  );
}

buildPage();
