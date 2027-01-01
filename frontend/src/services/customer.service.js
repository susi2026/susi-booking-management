import { api } from './api.js';

import {
  normalizeCustomer,
  customerPayload,
} from '../data-store.js';

const BASE = '/customers';

export const customerService = {
  async list(page = 1, limit = 100) {
    const response = await api.get(
      `${BASE}?page=${page}&limit=${limit}`
    );

    return response;
  },

  async getById(id) {
    const response = await api.get(
      `${BASE}/${encodeURIComponent(id)}`
    );

    return normalizeCustomer(response.data);
  },

  async create(customer) {
    const response = await api.post(
      BASE,
      customerPayload(customer)
    );

    return normalizeCustomer(response.data);
  },

  async update(id, customer) {
    const response = await api.patch(
      `${BASE}/${encodeURIComponent(id)}`,
      customerPayload(customer)
    );

    return normalizeCustomer(response.data);
  },

  async remove(id) {
    return api.delete(
      `${BASE}/${encodeURIComponent(id)}`
    );
  },

  async restore(id) {
    return api.post(
      `${BASE}/${encodeURIComponent(id)}/restore`,
      {}
    );
  },
};