import { clearToken, getMe, getToken, logIn, setToken, signUp } from './api.js';

export async function register(email, password, role) {
  const session = await signUp(email, password, role);
  setToken(session.token);
  return session.user;
}

export async function login(email, password) {
  const session = await logIn(email, password);
  setToken(session.token);
  return session.user;
}

export async function currentUser() {
  if (!getToken()) return null;
  try {
    return await getMe();
  } catch (error) {
    if (error.code === 'UNAUTHENTICATED') {
      clearToken();
      return null;
    }
    throw error;
  }
}

export function logout() {
  clearToken();
}
