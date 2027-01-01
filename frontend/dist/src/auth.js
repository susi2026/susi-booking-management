import {
  api,
  setSession,
  getSession,
  clearSession,
} from './services/api.js';

export const MIN_LENGTH = 12;

let currentUser = null;

export function getCurrentUser() {
  return currentUser;
}

export async function login(email, password) {
  const response = await api.post(
    '/auth/login',
    {
      email: email.trim(),
      password,
    },
    {
      authenticated: false,
    }
  );

  setSession(response.data.session);
  currentUser = response.data.user;

  return currentUser;
}

export async function getMe() {
  const session = getSession();

  if (!session?.accessToken) {
    currentUser = null;
    return null;
  }

  const response = await api.get('/auth/me');

  currentUser = response.data;

  return currentUser;
}

export async function logout() {
  try {
    await api.post('/auth/logout', {});
  } finally {
    clearSession();
    currentUser = null;
  }
}

export async function changePassword(
  currentPassword,
  newPassword
) {
  const response = await api.patch(
    '/auth/change-password',
    {
      currentPassword,
      newPassword,
    }
  );

  clearSession();
  currentUser = null;

  return response;
}

export function validateNewPassword(
  current,
  next,
  confirm
) {
  if (!current)
    return 'Enter your current password.';

  if (next.length < MIN_LENGTH)
    return `Use at least ${MIN_LENGTH} characters.`;

  if (!/[A-Z]/.test(next))
    return 'Include an uppercase letter.';

  if (!/[a-z]/.test(next))
    return 'Include a lowercase letter.';

  if (!/\d/.test(next))
    return 'Include a number.';

  if (!/[^A-Za-z0-9]/.test(next))
    return 'Include a special character.';

  if (next === current)
    return 'The new password must be different.';

  if (next !== confirm)
    return 'Passwords do not match.';

  return '';
}

export function strength(password) {
  let score = 0;

  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) &&
      /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  return score;
}