import { customerService } from './customer.service.js';

import {
  occasionService,
  packageService,
  albumService,
  bookingService,
  bookingEventService,
  miniEventService,
  miniBookingService,
  paymentService,
  reportService,
  managementService,
} from './studio.service.js';

import {
  normalizeCustomer,
  newBooking,
} from '../data-store.js';

/* ---------- Helpers ---------- */

const text = (value) => String(value ?? '');

const number = (value) =>
  Number.isFinite(Number(value))
    ? Number(value)
    : 0;

const array = (value) =>
  Array.isArray(value) ? value : [];

const object = (value) =>
  value &&
  typeof value === 'object' &&
  !Array.isArray(value)
    ? value
    : {};

const time = (value) =>
  text(value).slice(0, 5);

/* ---------- Pagination ---------- */

async function fetchAll(run) {
  const records = [];
  const seen = new Set();
  const limit = 100;

  for (let page = 1; page <= 100000; page++) {
    const response = await run(page, limit);

    if (
      response.success !== true ||
      !Array.isArray(response.data)
    ) {
      throw new Error('Invalid server response.');
    }

    for (const row of response.data) {
      if (seen.has(row.id)) {
        throw new Error('Repeated pagination record.');
      }

      seen.add(row.id);
      records.push(row);
    }

    if (response.data.length < limit) {
      return records;
    }
  }

  throw new Error('Pagination limit exceeded.');
}

/* ---------- Preserve existing records ---------- */

function mergeRecords(local, remote, deleted = []) {
  const removed = new Set(deleted);

  const records = new Map(
    array(local)
      .filter((row) => !removed.has(row.id))
      .map((row) => [row.id, row])
  );

  for (const row of remote) {
    if (!removed.has(row.id)) {
      records.set(row.id, row);
    }
  }

  return [...records.values()];
}

/* ---------- Package mapping ---------- */

function mapPackage(row, occasions) {
  const details = object(row.details);

  return {
    ...details,

    id: row.id,
    name: text(row.name),

    occasionId: row.occasion_id,

    occasion:
      occasions.get(row.occasion_id) ||
      text(details.occasion),

    price: number(row.price),
    description: text(row.description),

    deposit: number(details.deposit),
    sheet: number(details.sheet),

    extra:
      details.extra == null
        ? null
        : number(details.extra),

    contents: array(details.contents),
    events: array(details.events),

    active: row.is_active !== false,
isActive: row.is_active !== false,

    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/* ---------- Album mapping ---------- */

function mapAlbum(row) {
  if (!row?.id) return null;

  return {
    id: row.id,
    name: text(row.name),
    size: text(row.size),
    sheets: text(row.sheets),
    finish: text(row.finish),

    image: '',
    imageKey: row.image_key || null,
  };
}

/* ---------- Payment mapping ---------- */

function mapPayment(row) {
  return {
    id: row.id,

    amount: number(row.amount),

    date: text(row.payment_date),
    method: text(row.payment_method),

    ref: text(row.reference),
    receiptNumber: text(row.receipt_number),

    notes: text(row.notes),

    created: row.created_at,
  };
}

/* ---------- Booking event mapping ---------- */

function mapBookingEvent(row) {
  return {
    ...object(row.details),

    id: row.id,
    label: text(row.label),

    selected: true,

    date: text(row.event_date),

    start: time(row.start_time),
    end: time(row.end_time),

    location: text(row.location),

    status: text(row.status),
    notes: text(row.notes),
  };
}

/* ---------- Booking mapping ---------- */

function mapBooking(
  row,
  occasions,
  events,
  payments
) {
  const customer = object(row.customer_snapshot);
  const details = object(row.details);

  const packageSnapshot = row.package_snapshot?.id
    ? mapPackage(row.package_snapshot, occasions)
    : null;

  const contract = object(row.contract_terms);

  return {
    ...newBooking(),
    ...details,

    id: row.id,
    ref: text(row.ref),

    date: text(row.booking_date),
    eventDate: text(row.event_date),

    occasion:
      occasions.get(row.occasion_id) ||
      packageSnapshot?.occasion ||
      '',

    occasionId: row.occasion_id,
    packageId: row.package_id,
    albumId: row.album_id,

    customerId: row.customer_id,

    name: text(customer.name),
    phone: text(customer.phone),
    whatsapp: text(customer.whatsapp),
    email: text(customer.email),
    address: text(customer.address),

    location: text(row.location),
    status: text(row.status),
    notes: text(row.notes),

    package: packageSnapshot,
    album: mapAlbum(row.album_snapshot),

    // Use the server total without adding charges twice.
    price: number(row.total_amount),
    travel: 0,
    locationFee: 0,
    extraFee: 0,

    discount: number(row.discount),

    contents: array(details.contents),

    events: events
      .filter((event) => event.booking_id === row.id)
      .map(mapBookingEvent),

    payments: payments
      .filter((payment) => payment.booking_id === row.id)
      .map(mapPayment),

    terms: array(contract.terms),
    termMode: text(contract.termMode),

    created: row.created_at,
    updatedAt: row.updated_at,
  };
}

/* ---------- Mini event mapping ---------- */

function mapMiniEvent(row) {
  return {
    ...object(row.details),

    id: row.id,
    name: text(row.name),
    description: text(row.description),
    price: number(row.price),

    details: array(row.items),
    items: array(row.items),

    image: '',
    imageKey: row.image_key || null,

    isActive: row.is_active !== false,

    created: row.created_at,
  };
}

/* ---------- Mini booking mapping ---------- */

function mapMiniBooking(row, payments) {
  const customer = object(row.customer_snapshot);
  const event = object(row.event_snapshot);

  return {
    ...object(row.details),

    id: row.id,
    ref: text(row.ref),

    eventId: row.mini_event_id,
    eventName: text(event.name),

    customerId: row.customer_id,

    name: text(customer.name),
    phone: text(customer.phone),
    whatsapp: text(customer.whatsapp),
    email: text(customer.email),
    address: text(customer.address),

    date: text(row.event_date),

    start: time(row.start_time),
    end: time(row.end_time),

    location: text(row.location),

    price: number(row.total_amount),
    extra: 0,

    discount: number(row.discount),

    status: text(row.status),
    notes: text(row.notes),

    items: array(row.items),

    payments: payments
      .filter(
        (payment) =>
          payment.mini_booking_id === row.id
      )
      .map(mapPayment),

    created: row.created_at,
    updatedAt: row.updated_at,
  };
}

/* ---------- Main synchronization ---------- */

export async function loadStudioData(state) {
  const [
    customers,
    occasions,
    packages,
    albums,
    bookings,
    bookingEvents,
    miniEvents,
    miniBookings,
    payments,
    miniPayments,
    dashboard,
    settings,
    trash,
  ] = await Promise.all([
    fetchAll((p, l) => customerService.list(p, l)),

    fetchAll((p, l) => occasionService.list(p, l)),

    fetchAll((p, l) => packageService.list(p, l)),

    fetchAll((p, l) => albumService.list(p, l)),

    fetchAll((page, limit) =>
      bookingService.list({ page, limit })
    ),

    fetchAll((page, limit) =>
      bookingEventService.list({ page, limit })
    ),

    fetchAll((p, l) => miniEventService.list(p, l)),

    fetchAll((page, limit) =>
      miniBookingService.list({ page, limit })
    ),

    fetchAll((page, limit) =>
      paymentService.list('booking', { page, limit })
    ),

    fetchAll((page, limit) =>
      paymentService.list('mini', { page, limit })
    ),

    reportService.dashboard(),

    managementService.getSettings(),

    fetchAll((page, limit) =>
      managementService.trash({ page, limit })
    ),
  ]);

  const archivedResponse = await occasionService.trash();

  const archivedOccasions = archivedResponse.data;

  if (!Array.isArray(archivedOccasions)) {
    throw new Error('Invalid archived occasions response.');
  }

  const occasionMap = new Map(
    [...archivedOccasions, ...occasions]
      .map(row => [row.id, row.name])
  );

  const deletedIds = trash.map((row) => row.id);

  const nextState = {
    customers: mergeRecords(
      state.customers,
      customers.map(normalizeCustomer),
      deletedIds
    ),

    occasions: [
      ...new Set([
        ...occasions
          .filter((row) => row.is_active !== false)
          .map((row) => row.name),
      ]),
    ],

    weddingOccasions: [
      ...new Set([
        ...[...occasions, ...archivedOccasions]
          .filter((row) => row.is_wedding)
          .map((row) => row.name),
      ]),
    ],

    packages: packages.map(row => mapPackage(row, occasionMap)),

    albums: albums.map(mapAlbum),

    bookings: mergeRecords(
      state.bookings,
      bookings.map((row) =>
        mapBooking(
          row,
          occasionMap,
          bookingEvents,
          payments
        )
      ),
      deletedIds
    ),

    miniEvents: miniEvents.map(mapMiniEvent),

    miniBookings: mergeRecords(
      state.miniBookings,
      miniBookings.map((row) =>
        mapMiniBooking(row, miniPayments)
      ),
      deletedIds
    ),

    settings: {
      ...state.settings,

      name:
        settings.data?.name ||
        state.settings.name,

      email:
        settings.data?.email ??
        state.settings.email,

      phone:
        settings.data?.phone ??
        state.settings.phone,

      address:
        settings.data?.address ??
        state.settings.address ??
        '',
    },

    backendDashboard: dashboard.data,

    backendOccasions: occasions,
    backendTrash: [
      ...trash.filter(row => row.entity_type !== 'occasions'),
      ...archivedOccasions.map(row => ({
        entity_type: 'occasions',
        id: row.id,
        label: row.name,
        deleted_at: row.deleted_at
      }))
    ],

    backendSyncedAt: new Date().toISOString(),
  };

  Object.assign(state, nextState);

  return state;
}