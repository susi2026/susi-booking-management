import {
  api,
  setSession,
  clearSession
} from './api.js';

export const authService = {
  async login(email, password) {
    const result = await api.post(
      '/auth/login',
      {
        email,
        password
      },
      {
        authenticated: false
      }
    );

    if (result.data.user.role !== 'admin') {
      throw new Error(
        'Administrator access is required.'
      );
    }

    setSession(result.data.session);

    return result.data.user;
  },

  async getMe() {
    const result = await api.get('/auth/me');

    return result.data;
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      clearSession();
    }
  },

  async changePassword(
    currentPassword,
    newPassword
  ) {
    const result = await api.patch(
      '/auth/change-password',
      {
        currentPassword,
        newPassword
      }
    );

    clearSession();

    return result;
  }
};