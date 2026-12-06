import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearToken,
  createEvent,
  listEvents,
  setToken,
} from '../public/js/api.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  clearToken();
});

test('public event search uses fetch without attaching a session token', async () => {
  clearToken();
  const calls = [];
  globalThis.fetch = async (path, options) => {
    calls.push({ path, options });
    return {
      ok: true,
      text: async () => JSON.stringify([{ id: 'event-1', title: 'Jazz' }]),
    };
  };

  const events = await listEvents({ q: 'jazz', city: 'Abuja' }, 'price');

  assert.equal(events[0].title, 'Jazz');
  assert.equal(calls[0].path, '/api/events?q=jazz&city=Abuja&sort=price');
  assert.equal(calls[0].options.headers.Authorization, undefined);
});

test('protected API requests send a bearer token and JSON body', async () => {
  setToken('signed-session-token');
  let call;
  globalThis.fetch = async (path, options) => {
    call = { path, options };
    return { ok: true, text: async () => '{"id":"event-1"}' };
  };

  await createEvent({ title: 'Meetup', city: 'Lagos' });

  assert.equal(call.path, '/api/events');
  assert.equal(call.options.headers.Authorization, 'Bearer signed-session-token');
  assert.equal(call.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(call.options.body), { title: 'Meetup', city: 'Lagos' });
});

test('API errors preserve the server code and message', async () => {
  globalThis.fetch = async () => ({
    ok: false,
    text: async () => JSON.stringify({
      error: { code: 'UNAUTHENTICATED', message: 'Authentication is required' },
    }),
  });

  await assert.rejects(listEvents(), {
    code: 'UNAUTHENTICATED',
    message: 'Authentication is required',
  });
});
