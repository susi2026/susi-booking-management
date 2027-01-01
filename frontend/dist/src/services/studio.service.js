import { api } from './api.js';

/* ---------- Common helpers ---------- */

const encode = (value) =>
  encodeURIComponent(String(value));

function query(params = {}) {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (
      value !== undefined &&
      value !== null &&
      value !== ''
    ) {
      search.set(key, String(value));
    }
  }

  const result = search.toString();

  return result ? `?${result}` : '';
}

function pick(data, fields) {
  return Object.fromEntries(
    fields
      .filter((key) => data[key] !== undefined)
      .map((key) => [key, data[key]])
  );
}

/* ---------- Catalog service factory ---------- */

function catalogService(path, fields) {
  return {
    list(page = 1, limit = 100, search = '') {
      return api.get(
        `${path}${query({ page, limit, search })}`
      );
    },

    get(id) {
      return api.get(`${path}/${encode(id)}`);
    },

    create(data) {
      return api.post(path, pick(data, fields));
    },

    update(id, data) {
      return api.patch(
        `${path}/${encode(id)}`,
        pick(data, fields)
      );
    },

    remove(id) {
      return api.delete(`${path}/${encode(id)}`);
    },

    trash(page = 1, limit = 100) {
      return api.get(
        `${path}/trash${query({ page, limit })}`
      );
    },

    restore(id) {
      return api.post(
        `${path}/${encode(id)}/restore`,
        {}
      );
    },
  };
}

/* ---------- Occasions ---------- */

export const occasionService = catalogService(
  '/occasions',
  [
    'name',
    'is_wedding',
    'is_active',
  ]
);

/* ---------- Packages ---------- */

export const packageService = catalogService(
  '/packages',
  [
    'occasion_id',
    'name',
    'price',
    'description',
    'details',
    'is_active',
  ]
);

/* ---------- Albums ---------- */

export const albumService = catalogService(
  '/albums',
  [
    'name',
    'size',
    'sheets',
    'finish',
  ]
);

/* ---------- Mini events ---------- */

export const miniEventService = catalogService(
  '/mini-events',
  [
    'name',
    'description',
    'price',
    'items',
    'details',
    'is_active',
  ]
);

/* ---------- Bookings ---------- */

export const bookingService = {
  list(params = {}) {
    return api.get(
      `/bookings${query({
        page: 1,
        limit: 100,
        ...params,
      })}`
    );
  },

  get(id) {
    return api.get(`/bookings/${encode(id)}`);
  },

  create(data) {
    return api.post(
      '/bookings',
      pick(data, [
        'customer_id',
        'occasion_id',
        'package_id',
        'album_id',
        'booking_date',
        'event_date',
        'location',
        'discount',
        'additional_charges',
        'notes',
        'contract_terms',
        'details',
        'events',
      ])
    );
  },

  update(id, data) {
    return api.patch(
      `/bookings/${encode(id)}`,
      pick(data, [
        'event_date',
        'location',
        'notes',
        'contract_terms',
        'details',
      ])
    );
  },

  updateStatus(id, status) {
    return api.patch(
      `/bookings/${encode(id)}/status`,
      { status }
    );
  },
};

/* ---------- Booking events ---------- */

const eventFields = [
  'label',
  'event_date',
  'start_time',
  'end_time',
  'location',
  'status',
  'notes',
  'details',
];

export const bookingEventService = {
  list(params = {}) {
    return api.get(
      `/booking-events${query({
        page: 1,
        limit: 100,
        ...params,
      })}`
    );
  },

  get(id) {
    return api.get(
      `/booking-events/${encode(id)}`
    );
  },

  create(bookingId, data) {
    return api.post(
      `/booking-events/booking/${encode(bookingId)}`,
      pick(data, eventFields)
    );
  },

  update(id, data) {
    return api.patch(
      `/booking-events/${encode(id)}`,
      pick(data, eventFields)
    );
  },

  updateStatus(id, status) {
    return api.patch(
      `/booking-events/${encode(id)}/status`,
      { status }
    );
  },

  cancel(id) {
    return api.post(
      `/booking-events/${encode(id)}/cancel`,
      {}
    );
  },
};

/* ---------- Mini bookings ---------- */

export const miniBookingService = {
  list(params = {}) {
    return api.get(
      `/mini-bookings${query({
        page: 1,
        limit: 100,
        ...params,
      })}`
    );
  },

  get(id) {
    return api.get(
      `/mini-bookings/${encode(id)}`
    );
  },

  create(data) {
    return api.post(
      '/mini-bookings',
      pick(data, [
        'customer_id',
        'mini_event_id',
        'event_date',
        'start_time',
        'end_time',
        'location',
        'notes',
        'details',
        'discount',
        'additional_charges',
      ])
    );
  },

  update(id, data) {
    return api.patch(
      `/mini-bookings/${encode(id)}`,
      pick(data, [
        'event_date',
        'start_time',
        'end_time',
        'location',
        'notes',
        'details',
      ])
    );
  },

  updateStatus(id, status) {
    return api.patch(
      `/mini-bookings/${encode(id)}/status`,
      { status }
    );
  },

  cancel(id) {
    return api.post(
      `/mini-bookings/${encode(id)}/cancel`,
      {}
    );
  },
};

/* ---------- Payments ---------- */

function paymentType(type) {
  if (type !== 'booking' && type !== 'mini') {
    throw new Error('Invalid payment type.');
  }

  return type;
}

export const paymentService = {
  list(type, params = {}) {
    return api.get(
      `/payments/${paymentType(type)}${query({
        page: 1,
        limit: 100,
        ...params,
      })}`
    );
  },

  forBooking(type, bookingId, params = {}) {
    return api.get(
      `/payments/${paymentType(type)}/booking/${encode(bookingId)}${query({
        page: 1,
        limit: 100,
        ...params,
      })}`
    );
  },

  balance(type, bookingId) {
    return api.get(
      `/payments/${paymentType(type)}/booking/${encode(bookingId)}/balance`
    );
  },

  create(type, bookingId, data) {
    if (!data.request_id) {
      throw new Error('Payment request ID is required.');
    }

    return api.post(
      `/payments/${paymentType(type)}/booking/${encode(bookingId)}`,
      pick(data, [
        'request_id',
        'amount',
        'payment_date',
        'payment_method',
        'reference',
        'notes',
      ])
    );
  },

  get(type, id) {
    return api.get(
      `/payments/${paymentType(type)}/${encode(id)}`
    );
  },

  receipt(type, id) {
    return api.get(
      `/payments/${paymentType(type)}/${encode(id)}/receipt`
    );
  },
};

/* ---------- Dashboard and reports ---------- */

export const reportService = {
  dashboard() {
    return api.get('/reports/dashboard');
  },

  financial(from, to) {
    return api.get(
      `/reports/financial${query({ from, to })}`
    );
  },

  bookings(params = {}) {
    return api.get(
      `/reports/bookings${query(params)}`
    );
  },

  payments(params = {}) {
    return api.get(
      `/reports/payments${query(params)}`
    );
  },

  outstanding(params = {}) {
    return api.get(
      `/reports/outstanding${query(params)}`
    );
  },

  calendar(params = {}) {
    return api.get(
      `/reports/calendar${query(params)}`
    );
  },
};

/* ---------- Studio management ---------- */

export const managementService = {
  getSettings() {
    return api.get('/management/settings');
  },

  updateSettings(data) {
    return api.patch(
      '/management/settings',
      pick(data, [
        'name',
        'email',
        'phone',
        'address',
      ])
    );
  },

  auditLogs(params = {}) {
    return api.get(
      `/management/audit-logs${query({
        page: 1,
        limit: 100,
        ...params,
      })}`
    );
  },

  trash(params = {}) {
    return api.get(
      `/management/trash${query({
        page: 1,
        limit: 100,
        ...params,
      })}`
    );
  },
};