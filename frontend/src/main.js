import {
  bookingStatusControl,
  BOOKING_STATUSES
} from './booking-status-menu.js';

import {
  chooseBookingTeam,
  prepareBookingTeams,
  withTeamPayload,
  isTerminalBooking
} from './booking-team.js';

import { storageService } from './services/storage.service.js';
import {matchesRecord} from './record-search.js';
import {studioAlert, confirmAction, askName} from './studio-alerts.js';
import {collectionOrder, collectionAssets, periods, bookingAnalytics} from './dashboard-stats.js';
import {
  load,
  persist,
  uid,
  today,
  money,
  paymentLabel,
  total,
  paid,
  balance,
  terms,
  newBooking,
  applyPackage,
} from './data-store.js';
import {
  occasionService,
  packageService,
  albumService,
  miniEventService,
  bookingService,
  bookingEventService,
  miniBookingService,
  paymentService,
  reportService,
  managementService,
} from './services/studio.service.js';
import { customerService } from './services/customer.service.js';
import { loadStudioData } from './services/studio-sync.js';
import { normalizeCustomer } from './data-store.js';
import { teamPage } from './team-management.js';
import {icon} from './icons.js';
import {paginateSheets} from './sheet-pagination.js';
import {moveToTrash, restoreFromTrash, purge, emptyTrash, typeName, TRASH_TYPES} from './trash.js';
import {miniTimeText, itemsFromEvent, miniTotal, miniPaid, miniBalance, miniStatus, miniPaymentLabel, nextMiniRef, miniPaymentError, normalizeMiniBooking} from './mini-events.js';
import {SCOPES, eventPhase, filterByScope, inMonth, monthStats, scopeCounts, sortEvents} from './calendar-stats.js';
import {phoneError, phoneListError, emailError, nameError, dateError, timeOrderError} from './form-validators.js';
import {RANGES, BASIS, filterBookings, summarize, toCsv, paginate, rangeDates} from './booking-reports.js';
import {SIDEBAR_TONES, DEFAULT_TONE, isHex, normalizeTone, customSidebarVars} from './sidebar-theme.js';
import {
  login,
  logout,
  getMe,
  getCurrentUser,
  changePassword,
  validateNewPassword,
  strength,
  MIN_LENGTH,
} from './auth.js';
const $ = (s) => document.querySelector(s);
let state = load(),
  page = 'Dashboard',
  filter = 'All',
  query = '',
  tablePage = 1,
  collapsed = window.innerWidth < 800,
  logged = false,
  draft = null,
  step = 0,
  month = new Date(),
  modal = '',
  selectedId = '',
  packageDraft = null,
  customerDraft = null;
let focusMode = false,
  albumDraft = null,
  trashFilter = 'All',
  miniDraft = null,
  miniPayDraft = null,
  miniBookingDraft = null,
  occasionDraft = null,
  previewDraft = null,
  previewReturnScroll = 0,
  calendarScope = 'All',
  calendarSelected = today(),
  calendarOccasion = 'All';
// 2.7.1: older mini bookings get items, payments and a reference number.
state.miniBookings = (state.miniBookings || []).map((b) => normalizeMiniBooking(b, state.miniEvents));
for (const b of state.miniBookings) if (!b.ref) b.ref = nextMiniRef(state.miniBookings);
const occasionNames = () => {
  const archived = new Set(
    (state.backendTrash || [])
      .filter(row => row.entity_type === 'occasions')
      .map(row => row.label)
  );

  return (state.occasions || []).filter(
    name => !archived.has(name)
  );
};

const availablePackages = () => {
  const activeOccasions = new Set(occasionNames());

  return state.packages.filter(
    p => activeOccasions.has(p.occasion)
  );
};

const historicalOccasionNames = () => [
  ...new Set([
    ...occasionNames(),
    ...state.bookings.map(b => b.occasion).filter(Boolean)
  ])
];
const isWedding = (o) => (state.weddingOccasions || ['Wedding']).includes(o);
let dashboardPeriod = 'Last 6 Months',
  profileOpen = false,
  toneOpen = false,
  profileDraft = null,
  reportState = {range: 'All time', from: '', to: '', basis: 'created', occasion: 'All', status: 'All', pay: false};
/** Newest first: by creation date, then by the order records were added (later = newer). */
const newestFirst = (list) =>
  list
    .map((x, i) => [x, i])
    .sort((a, b) => String(b[0].date || '').localeCompare(String(a[0].date || '')) || b[1] - a[1])
    .map(([x]) => x);
const statusSelect = (b) =>
  bookingStatusControl(b, 'main');

const statuses = BOOKING_STATUSES;

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
  );
const opt = (a, v) => a.map((x) => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
const badge = (s) =>
  `<span class="badge ${['Active', 'Confirmed', 'Completed', 'Fully paid'].includes(s) ? 'green' : ['Cancelled', 'Inactive'].includes(s) ? 'red' : ''}">${esc(s)}</span>`;
const btn = (label, action, id = '', ic = '', cls = 'secondary') =>
  `<button type="button" class="btn ${cls}" aria-label="${esc(label || action)}" title="${esc(label || action)}" data-act="${action}" data-id="${esc(id)}">${ic ? icon(ic) : ''}${label}</button>`;
const field = (label, key, value = '', type = 'text', scope = 'b', more = '') =>
  `<label class="field"><span>${label}</span><input type="${type}" data-${scope}="${key}" value="${esc(value)}" ${type === 'number' ? 'min="0" step="0.01"' : ''} ${more}></label>`;
const TEL = 'inputmode="tel" autocomplete="tel" maxlength="22"';
const MAIL = 'inputmode="email" autocomplete="email" maxlength="120" spellcheck="false"';
const NAME = 'maxlength="80" autocomplete="name"';
const select = (label, key, items, value, scope = 'b') =>
  `<label class="field"><span>${label}</span><select data-${scope}="${key}">${opt(items, value)}</select></label>`;
const area = (label, key, value, scope = 'b') =>
  `<label class="field wide"><span>${label}</span><textarea data-${scope}="${key}" rows="3">${esc(value)}</textarea></label>`;
const head = (tag, title, desc, action = '') =>
  `<div class="page-head"><div><div class="eyebrow">${tag}</div><h1>${title}</h1><p>${desc}</p></div>${action}</div>`;
const empty = (text) =>
  `<div class="empty">${icon('camera')}<h3>${text}</h3><p>Records will appear here when you add them.</p></div>`;
const card = (title, body, extra = '') =>
  `<section class="card"><div class="card-head"><h2>${title}</h2>${extra}</div>${body}</section>`;
function notify(text) {
  const success = /saved|deleted|signed in|logged out/i.test(text);
  const error =
    /incorrect|unable|could not|required|enter |check charges|choose |select a package|cannot/i.test(text);
  if (error) {
    studioAlert({title: 'Check details', text, kind: 'error'});
    return;
  }
  const el = $('#toast');
  el.innerHTML = `<span class="toast-mark">${success ? '✓' : 'i'}</span><span>${esc(text)}</span>`;
  el.classList.add('show');
  clearTimeout(notify.t);
  notify.t = setTimeout(() => el.classList.remove('show'), 3500);
}

let backendReady = false;
let writing = false;

const trashServices = {
  customers: ['customer', customerService],
  occasions: ['occasion', occasionService],
  packages: ['package', packageService],
  albums: ['album', albumService],
  mini_events: ['miniEvent', miniEventService],
  bookings: ['booking', bookingService],
  mini_bookings: ['miniBooking', miniBookingService],
};

function deletedRecords() {
  const remote = (state.backendTrash || []).map(row => ({
    id: 'server:' + row.entity_type + ':' + row.id,
    serverId: row.id,
    entity: row.entity_type,
    type: trashServices[row.entity_type]?.[0] || row.entity_type,
    label: row.label || row.id,
    deletedAt: row.deleted_at,
    remote: true,
  }));

  return [...remote, ...(state.trash || [])];
}

function requireReady() {
  if (!backendReady || !logged) {
    throw new Error('Reconnect to the server and sign in again.');
  }
}

async function synchronizeStudio() {
  backendReady = false;

  const images = new Map(
    state.albums.map(a => [a.id, a.image])
  );

  await loadStudioData(state);

  const removed = new Set(
    (state.backendTrash || [])
      .filter(r => r.entity_type === 'occasions')
      .map(r => r.label)
  );

  state.occasions = state.occasions.filter(
    n => !removed.has(n)
  );

  state.weddingOccasions = [
    ...new Set(state.weddingOccasions || [])
  ];

  for (const p of state.packages) {
    if (typeof p.isActive === 'boolean') {
      p.active = p.isActive;
    }
  }

  for (const a of state.albums) {
    if (!a.image) {
      a.image = images.get(a.id) || '';
    }
  }

  for (const b of state.bookings) {
    if (
      b.uiCharges &&
      Math.abs(total(b.uiCharges) - total(b)) < 0.005
    ) {
      Object.assign(b, b.uiCharges);
    }

    for (const e of b.events || []) {
      if (e.status === 'Cancelled') {
        e.selected = false;
      }
    }
  }

  for (const b of state.miniBookings) {
    const items = Array.isArray(b.uiItems)
      ? b.uiItems
      : b.items || [];

    b.items = items.map(it =>
      typeof it === 'string'
        ? {
            text: it,
            included: true,
            custom: false
          }
        : it
    );

    if (
      b.uiCharges &&
      Math.abs(miniTotal(b.uiCharges) - miniTotal(b)) < 0.005
    ) {
      Object.assign(b, b.uiCharges);
    }
  }

  backendReady = true;
}

async function restoreRecord(id) {
  const row = deletedRecords().find(x => x.id === id);

  if (!row) {
    throw new Error('Record not found.');
  }

  if (!row.remote) {
    const result = restoreFromTrash(state, id);

    if (!result.ok) {
      throw new Error(result.reason);
    }

    save();
    return;
  }

  const service = trashServices[row.entity]?.[1];

  if (typeof service?.restore !== 'function') {
    throw new Error(
      'Server restore is not available for this record type.'
    );
  }

  requireReady();

  await service.restore(row.serverId);
  await synchronizeStudio();
}

const num = v => Number(v || 0);

const sameAmount = (a, b) =>
  Math.abs(num(a) - num(b)) < 0.005;

const reject = message => {
  throw Object.assign(
    new Error(message),
    {keepDraft: true}
  );
};

const contacts = [
  'name',
  'phone',
  'whatsapp',
  'email',
  'address'
];

const contactData = b =>
  Object.fromEntries(
    contacts.map(k => [
      k,
      String(b[k] || '').trim()
    ])
  );

const sameContacts = (a, b) =>
  contacts.every(k =>
    String(a[k] || '').trim() ===
    String(b[k] || '').trim()
  );

async function bookingCustomer(b) {
  const known =
    state.customers.find(c => c.id === b.customerId) ||
    state.customers.find(c =>
      String(c.name || '').trim() ===
        String(b.name || '').trim() &&
      String(c.phone || '').trim() ===
        String(b.phone || '').trim()
    );

  const data = contactData({...known, ...b});

  if (known && sameContacts(known, data)) {
    return known.id;
  }

  if (known) {
    const result = await customerService.update(
      known.id,
      data
    );

    if (!result?.id) {
      throw new Error(
        'Customer update returned no ID.'
      );
    }

    return result.id;
  }

  const result = await customerService.create(data);

  if (!result?.id) {
    throw new Error(
      'Customer creation returned no ID.'
    );
  }

  state.customers.push(result);

  return result.id;
}

function checkPaymentChanges(before, after) {
  for (const p of before || []) {
    const q = (after || []).find(
      x => x.id === p.id
    );

    if (
      !q ||
      !sameAmount(q.amount, p.amount) ||
      ['date', 'method', 'ref'].some(
        k =>
          String(q[k] || '') !==
          String(p[k] || '')
      )
    ) {
      reject(
        'Recorded payments cannot be edited or removed. Add a new payment instead.'
      );
    }
  }
}

async function postPayments(type, id, before, after) {
  checkPaymentChanges(before, after);

  const ids = new Set(
    (before || []).map(p => p.id)
  );

  for (const p of after || []) {
    if (ids.has(p.id)) continue;

    await paymentService.create(type, id, {
      request_id: p.id,
      amount: num(p.amount),
      payment_date: p.date,
      payment_method: p.method || 'Cash',
      reference: p.ref || '',
      notes: p.notes || '',
    });
  }
}

function agreementDetails(b) {
  const keys = [
    'start',
    'end',
    'photoStart',
    'photoEnd',
    'brideLocation',
    'brideTime',
    'groomLocation',
    'groomTime',
    'receptionLocation',
    'receptionTime',
    'additional',
    'contents',
    'consent',
    'clientSignature',
    'ownerSignature',
    'clientDate',
    'ownerDate'
  ];

  return {
    ...Object.fromEntries(
      keys.map(k => [k, b[k]])
    ),

    uiCharges: {
      price: num(b.price),
      travel: num(b.travel),
      locationFee: num(b.locationFee),
      extraFee: num(b.extraFee)
    }
  };
}

function eventPayload(e, b) {
  return {
    label: e.label,

    event_date: e.date || b.eventDate,

    ...(e.start
      ? {start_time: e.start}
      : {}),

    ...(e.end
      ? {end_time: e.end}
      : {}),

    location: e.location || b.location || '',
    notes: e.notes || ''
  };
}

async function updateEvents(b, old) {
  for (const e of b.events || []) {
    const previous = (old.events || []).find(
      x => x.id && x.id === e.id
    );

    if (
      e.selected &&
      previous?.status === 'Cancelled'
    ) {
      reject(
        'A cancelled event cannot be reopened. Add a new event.'
      );
    }
  }

  for (const e of b.events || []) {
    const previous = (old.events || []).find(
      x => x.id && x.id === e.id
    );

    if (e.selected) {
      if (previous) {
        await bookingEventService.update(
          previous.id,
          withTeamPayload(eventPayload(e, b), e)
        );
      } else {
        await bookingEventService.create(
          b.id,
          withTeamPayload(eventPayload(e, b), e)
        );
      }
    } else if (
      previous &&
      previous.status !== 'Cancelled'
    ) {
      await bookingEventService.cancel(
        previous.id
      );
    }
  }

  for (const previous of old.events || []) {
    if (
      previous.id &&
      previous.status !== 'Cancelled' &&
      !b.events.some(e => e.id === previous.id)
    ) {
      await bookingEventService.cancel(
        previous.id
      );
    }
  }
}

async function finishWrite(text) {
  closeModal();
  await synchronizeStudio();
  render();
  notify(text);
}

async function commitBooking(
  print = false,
  quick = false
) {
  if (!validateBooking(quick ? step : 2)) {
    return;
  }

  requireReady();

  const b = structuredClone(draft);

  const old = state.bookings.find(
    x => x.id === b.id
  );

  checkPaymentChanges(
    old?.payments,
    b.payments
  );

  const selected = state.packages.find(
    p => p.id === b.package?.id
  );

  const occ = backendOccasion(b.occasion);
  const album = b.album || null;

  const details = agreementDetails(b);

  const contract_terms = {
    terms: b.terms || [],
    termMode: b.termMode || ''
  };

  const fields = {
    event_date: b.eventDate,
    location: b.location || '',
    notes: b.notes || '',
    details,
    contract_terms
  };

  let serverId;

  if (old) {
    if (!old.packageId) {
      reject(
        'This local booking must be migrated before editing.'
      );
    }

    if (
      !sameAmount(total(b), total(old)) ||
      b.package?.id !== old.package?.id ||
      b.occasion !== old.occasion ||
      (album?.id || '') !== (old.album?.id || '') ||
      b.customerId !== old.customerId ||
      !sameContacts(b, old) ||
      b.date !== old.date
    ) {
      reject(
        'The server currently allows editing event details, notes and contracts, not linked customer/package or agreed total.'
      );
    }

    if (
      b.events.some(e =>
        e.selected &&
        old.events.some(x =>
          x.id &&
          x.id === e.id &&
          x.status === 'Cancelled'
        )
      )
    ) {
      reject(
        'A cancelled event cannot be reopened. Add a new event.'
      );
    }

    if (!await prepareBookingTeams(
        b,
        old,
        eventPayload
      )) {
        return;
      }

      serverId = old.id;

    await bookingService.update(
      serverId,
      fields
    );

    await updateEvents(b, old);

    if (b.status !== old.status) {
      await bookingService.updateStatus(
        serverId,
        b.status
      );
    }
  } else {
    if (
      !selected?.occasionId ||
      !occ ||
      selected.occasionId !== occ.id
    ) {
      reject(
        'Save the selected package to the server first.'
      );
    }

    if (
      album &&
      !Object.hasOwn(album, 'imageKey')
    ) {
      reject(
        'Save the selected album to the server first.'
      );
    }

    const discount =
      num(selected.price) - total(b);

    const additionalCharges = Math.max(
      0,
      Math.round(-discount * 100) / 100
    );

    if (!await prepareBookingTeams(
        b,
        null,
        eventPayload
      )) {
        return;
      }

      const customerId = await bookingCustomer(b);

    const response = await bookingService.create({
      ...fields,

      customer_id: customerId,
      occasion_id: occ.id,
      package_id: selected.id,

      ...(album
        ? {album_id: album.id}
        : {}),

      booking_date: b.date,
      discount: Math.max(0, Math.round(discount * 100) / 100),
      additional_charges: additionalCharges,

      events: b.events
        .filter(e => e.selected)
        .map(e => withTeamPayload(eventPayload(e, b), e))
    });

    serverId = response.data?.id;

    if (!serverId) {
      throw new Error(
        'Booking creation returned no ID. Refresh before retrying.'
      );
    }

    if (
      !sameAmount(
        response.data.total_amount,
        total(b)
      )
    ) {
      throw new Error(
        'Booking was created but server total differs. No payments were submitted.'
      );
    }

    if (
      b.status &&
      b.status !== response.data.status
    ) {
      await bookingService.updateStatus(
        serverId,
        b.status
      );
    }
  }

  await postPayments(
    'booking',
    serverId,
    old?.payments,
    b.payments
  );

  await finishWrite(
    'Booking saved successfully'
  );

  if (!quick) {
    route('Bookings');
  }

  const saved = state.bookings.find(
    x => x.id === serverId
  );

  if (print && saved) {
    printDoc(
      agreement(saved),
      {fit: true}
    );
  }
}

async function saveMiniBooking(record) {
  requireReady();

  const old = state.miniBookings.find(
    x => x.id === record.id
  );

  const card = miniById(record.eventId);

  checkPaymentChanges(
    old?.payments,
    record.payments
  );

  const fields = {
    event_date: record.date,
    start_time: record.start,

    ...(record.end
      ? {end_time: record.end}
      : {}),

    location: record.location || '',
    notes: record.extraNote || '',

    details: {
      uiItems: record.items,
      album: record.album,
      extraNote: record.extraNote,

      uiCharges: {
        price: num(record.price),
        extra: num(record.extra)
      }
    }
  };

  let serverId;

  if (old) {
    if (!old.updatedAt) {
      reject(
        'Migrate this local mini booking before editing.'
      );
    }

    if (
      !sameAmount(
        miniTotal(record),
        miniTotal(old)
      ) ||
      record.eventId !== old.eventId ||
      record.name !== old.name ||
      record.phone !== old.phone
    ) {
      reject(
        'The server currently allows editing mini booking dates, locations and notes, not linked customer/card or total.'
      );
    }

    if (!isTerminalBooking(old.status)) {

        const selectedTeam = await chooseBookingTeam({
          type: 'mini',
          id: old.id,
          title: 'Assign Team - Mini Booking',
          date: record.date,
          start: record.start,
          end: record.end
        });

        if (!selectedTeam) return;

        fields.details = withTeamPayload(
          fields,
          {
            _studioSelectedTeam: selectedTeam
          }
        ).details;

      }

      serverId = old.id;

    await miniBookingService.update(
      serverId,
      fields
    );
  } else {
    if (
      !card ||
      !Object.hasOwn(card, 'imageKey')
    ) {
      reject(
        'Save the mini event to the server first.'
      );
    }

    const selectedTeam = await chooseBookingTeam({
        type: 'mini',
        title: 'Assign Team - Mini Booking',
        date: record.date,
        start: record.start,
        end: record.end
      });

      if (!selectedTeam) return;

      fields.details = withTeamPayload(
        fields,
        {
          _studioSelectedTeam: selectedTeam
        }
      ).details;

      const discount =
      num(card.price) - miniTotal(record);

    const additionalCharges = Math.max(
      0,
      Math.round(-discount * 100) / 100
    );

    const customerId =
      await bookingCustomer(record);

    const response =
      await miniBookingService.create({
        ...fields,

        customer_id: customerId,
        mini_event_id: card.id,

        discount: Math.max(0, Math.round(discount * 100) / 100),
        additional_charges: additionalCharges
      });

    serverId = response.data?.id;

    if (!serverId) {
      throw new Error(
        'Mini booking creation returned no ID. Refresh before retrying.'
      );
    }

    if (
      !sameAmount(
        response.data.total_amount,
        miniTotal(record)
      )
    ) {
      throw new Error(
        'Mini booking was created but server total differs. No payments were submitted.'
      );
    }
  }

  await postPayments(
    'mini',
    serverId,
    old?.payments,
    record.payments
  );

  await finishWrite(
    'Mini booking saved successfully'
  );
}

async function savePaymentDraft(type, b) {
  requireReady();

  const old = (
    type === 'booking'
      ? state.bookings
      : state.miniBookings
  ).find(x => x.id === b.id);

  if (
    !old ||
    (
      type === 'booking'
        ? !old.packageId
        : !old.updatedAt
    )
  ) {
    reject(
      'Migrate this local booking before recording payments.'
    );
  }

  if (old.status === 'Cancelled') {
    reject(
      'Cannot add payments to a cancelled booking.'
    );
  }

  if (
    !sameAmount(
      type === 'booking'
        ? total(old)
        : miniTotal(old),

      type === 'booking'
        ? total(b)
        : miniTotal(b)
    )
  ) {
    reject(
      'The agreed total cannot be changed from the payment screen.'
    );
  }

  await postPayments(
    type,
    b.id,
    old.payments,
    b.payments
  );

  await finishWrite(
    'Payments saved successfully'
  );
}

function printablePayments(type, b) {
  const old = (
    type === 'booking'
      ? state.bookings
      : state.miniBookings
  ).find(x => x.id === b?.id);

  if (
    !old ||
    old.payments.length !== b.payments.length
  ) {
    return false;
  }

  try {
    checkPaymentChanges(
      old.payments,
      b.payments
    );

    return sameAmount(
      type === 'booking'
        ? total(old)
        : miniTotal(old),

      type === 'booking'
        ? total(b)
        : miniTotal(b)
    );
  } catch {
    return false;
  }
}

async function serverWrite(button, fn) {
  if (writing || button.disabled) {
    return;
  }

  writing = true;
  button.disabled = true;

  try {
    requireReady();
    await fn();
  } catch (error) {
    console.error(error);

    if (error.keepDraft) {
      notify(
        'Unable to complete operation: ' +
        error.message
      );

      return;
    }

    closeModal();

    try {
      await synchronizeStudio();
    } catch (refreshError) {
      console.error(refreshError);
    }

    render();

    notify(
      'Unable to complete operation: ' +
      error.message +
      ' Please check the refreshed records before retrying.'
    );
  } finally {
    button.disabled = false;
    writing = false;
  }
}

function backendOccasion(name) {
  return (state.backendOccasions || []).find(
    (row) =>
      row.name.toLowerCase() ===
      String(name).trim().toLowerCase()
  );
}

async function ensureBackendOccasion(name) {
  const existing = backendOccasion(name);

  if (existing) return existing;

  const response = await occasionService.create({
    name: String(name).trim(),
    is_wedding: isWedding(name),
    is_active: true,
  });

  const row = response.data;

  if (!row?.id) {
    throw new Error('Invalid occasion response.');
  }

  state.backendOccasions ||= [];
  state.backendOccasions.push(row);

  return row;
}



const catalogImageCache = new Map();

async function readCatalogImage(type, id) {
  const key = type + ':' + id;
  const cached = catalogImageCache.get(key);

  if (cached && cached.expires > Date.now()) {
    return cached.url;
  }

  const result = await storageService.get(type, id);

  const url = result.url || '';

  if (url) {
    catalogImageCache.set(key, {
      url,
      expires: Date.now() + 45 * 60 * 1000
    });
  }

  return url;
}

function validCloudImage(value) {
  if (typeof value !== 'string') return false;

  try {
    const url = new URL(value);

    return url.protocol === 'https:' &&
      url.hostname.endsWith('.r2.cloudflarestorage.com') &&
      !url.username &&
      !url.password &&
      !/["'<>\\s]/.test(value);
  } catch {
    return false;
  }
}

async function hydrateCatalogImages() {
  state.occasionImages ||= {};

  const jobs = [];

  for (const row of state.backendOccasions || []) {
    if (!row.image_key) continue;

    jobs.push(async () => {
      const image = await readCatalogImage('occasions', row.id);

      Object.defineProperty(state.occasionImages, row.name, {
        value: image,
        writable: true,
        enumerable: true,
        configurable: true
      });
    });
  }

  for (const row of state.albums || []) {
    if (!row.imageKey) continue;

    jobs.push(async () => {
      row.image = await readCatalogImage('albums', row.id);
    });
  }

  for (let i = 0; i < jobs.length; i += 5) {
    const results = await Promise.allSettled(
      jobs.slice(i, i + 5).map(run => run())
    );

    for (const result of results) {
      if (result.status === 'rejected') {
        console.warn('Catalog image unavailable:', result.reason.message);
      }
    }
  }
}

async function uploadCatalogImage(type, row, image) {
  if (typeof image !== 'string' ||
      !image.startsWith('data:image/')) {
    return image || '';
  }

  try {
    const result = await storageService.upload(
      type,
      row.id,
      image
    );

    row.image_key = result.image_key;
    catalogImageCache.set(type + ':' + row.id, {
      url: result.url,
      expires: Date.now() + 45 * 60 * 1000
    });

    return result.url;
  } catch (error) {
    console.error('Image upload failed:', error);
    notify('Record saved, but image upload failed. Edit the record to retry.');
    return image;
  }
}

async function catalogWrite(button, action) {
  if (button.disabled || writing) return;
  writing = true;
  button.disabled = true;
  try {
    requireReady();
    await action();
  } catch (error) {
    console.error('Catalog operation failed:', error);

    notify(
      'Unable to complete operation: ' +
      (error.message || 'Unknown error')
    );
  } finally {
    button.disabled = false;
    writing = false;
  }
}
function save() {
  try {
    persist(state);
    return true;
  } catch {
    notify('Unable to save: browser storage is full or disabled.');
    return false;
  }
}
function route(p) {
  profileOpen = false;
  toneOpen = false;
  page = p;
  calendarScope = 'All';
  calendarOccasion = 'All';
  filter = 'All';
  query = '';
  tablePage = 1;
  if (window.innerWidth < 800) collapsed = true;
  render();
}
function nav() {
  const groups = [
    [
      'WORKSPACE',
      [
        ['Dashboard', 'dashboard'],
        ['Bookings', 'file'],
        ['Manage Packages', 'box'],
        ['Occasions', 'calendar'],
        ['Mini Events', 'spark'],
        ['Albums', 'album'],
        ['Customers', 'users'],
         ['Team Management', 'teamPage'],
        ['Calendar', 'calendar'],
      ],
    ],
    [
      'FINANCE',
      [
        ['Payments', 'wallet'],
        ['Bills & Receipts', 'print'],
      ],
    ],
    [
      'STUDIO',
      [
        ['Contract Form', 'file'],
        ['Reports', 'chart'],
        ['Settings', 'settings'],
        ['Deleted Records', 'trash'],
      ],
    ],
  ];
  const group = ([title, items]) =>
    `<div class="nav-group"><small>${title}</small>${items
      .map(
        ([name, ic]) =>
          `<button data-act="nav" data-id="${name}" data-tooltip="${name}" aria-label="${name}" ${page === name ? 'aria-current="page"' : ''} class="nav-item ${page === name ? 'active' : ''}"><span class="nav-ico">${icon(ic)}</span><span class="nav-label">${name}</span></button>`,
      )
      .join('')}</div>`;
  const profile = getProfile();
  return `<aside class="sidebar" id="studio-sidebar" aria-label="Studio navigation"><div class="brand"><span class="brand-mark" aria-hidden="true"><img src="./icon-192.png" alt=""></span><span class="brand-text"><b class="brand-name">SUSI Photography</b><small>Studio management</small></span></div><nav class="navs">${groups.map(group).join('')}</nav><div class="side-bottom"><div class="side-user">${avatarHtml(profile)}<span class="side-user-text"><b>${esc(profile.name)}</b><small>${esc(profile.role)}</small></span></div><button type="button" class="nav-item nav-logout" data-act="logout" data-tooltip="Logout" aria-label="Logout"><span class="nav-ico">${icon('logout')}</span><span class="nav-label">Logout</span></button></div></aside>`;
}


/* ---------- Sign-in / forgot password ---------- */
let loginView = 'login'; // 'login' | 'forgot'
let loginNotice = '';


function loginPanel() {
  const remembered = rememberedUser();
  const notice = `<div class="lux-error" id="login-error" role="alert">${icon('alert')}<span></span></div>${loginNotice ? `<div class="lux-ok">${icon('check')}<span>${esc(loginNotice)}</span></div>` : ''}`;
 if (loginView === 'forgot') {
  return `
    <section class="lux-panel">
      <div class="lux-icon" aria-hidden="true">
        <img src="./icon-192.png" alt="">
      </div>

      <div class="lux-kicker">ACCOUNT RECOVERY</div>

      <h1>Reset <em>password</em></h1>

      <p>
        Please contact the system administrator
        to reset your account password.
      </p>

      <button
        type="button"
        class="lux-link"
        data-act="login-back"
      >
        ${icon('arrow')} Back to sign in
      </button>
    </section>
  `;
}
  
  return `<section class="lux-panel"><div class="lux-icon" aria-hidden="true"><img src="./icon-192.png" alt=""></div><div class="lux-kicker">PRIVATE ADMIN WORKSPACE</div><h1>Welcome <em>Back</em></h1><p>Manage photography packages, events and client agreements in one place.</p><form id="login-form" novalidate>${notice}<label class="field"><span>${icon('mail')} Email</span><div class="lux-input"><input data-login="u" type="email" inputmode="email" value="${esc(remembered || '')}" autocomplete="username" required placeholder="you@example.com"></div></label><label class="field"><span>${icon('file')} Password</span><div class="lux-input"><input data-login="p" type="password" autocomplete="current-password" required placeholder="Enter your password"><button type="button" class="pass-eye" data-act="password-toggle" aria-label="Show password" aria-pressed="false">${icon('eye')}</button></div></label><div class="lux-row"><label class="lux-remember"><input type="checkbox" data-login="r" ${remembered ? 'checked' : ''}> Remember email</label><button type="button" class="lux-link inline" data-act="login-forgot">Forgot password?</button></div><span class="lux-caps" id="login-caps">${icon('alert')} Caps Lock is on</span><button class="lux-submit" type="submit">${icon('logout')} Sign In ${icon('arrow')}</button></form></section>`;
}

/* ---------- Sidebar colour ---------- */
const SIDE_VARS = Object.keys(customSidebarVars('#000000'));
/** Sets html[data-side] (preset) or inline CSS variables (custom colour). */
function applySidebar() {
  const root = document.documentElement;
  state.sidebar = normalizeTone(state.sidebar);
  SIDE_VARS.forEach((k) => root.style?.removeProperty(k));
  if (isHex(state.sidebar)) {
    root.dataset.side = 'custom';
    Object.entries(customSidebarVars(state.sidebar)).forEach(([k, v]) => root.style?.setProperty(k, v));
  } else root.dataset.side = state.sidebar;
}
/** Keep every picker on the page (Settings + top-bar menu) in sync without a full render. */
function syncTonePickers() {
  if (!document.querySelectorAll) return;
  const custom = isHex(state.sidebar);
  document.querySelectorAll('.tone[data-id]').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.id === state.sidebar)));
  document.querySelectorAll('.tone.custom').forEach((el) => {
    el.classList.toggle('on', custom);
    el.setAttribute('aria-pressed', String(custom));
  });
}
function tonePicker() {
  const cur = normalizeTone(state.sidebar);
  const custom = isHex(cur);
  return `<div class="tone-grid" role="group" aria-label="Sidebar colour">${SIDEBAR_TONES.map((t) => `<button type="button" class="tone" data-act="sidebar-tone" data-id="${t.id}" aria-pressed="${cur === t.id}"><span class="tone-swatch" style="--a:${t.a};--b:${t.b};--c:${t.accent}"></span>${t.label}</button>`).join('')}<label class="tone custom ${custom ? 'on' : ''}" aria-pressed="${custom}" data-tooltip="Pick any colour"><span class="tone-swatch"></span>Custom<input type="color" data-tone-color value="${custom ? cur : '#8a5f1d'}" aria-label="Custom sidebar colour"></label></div>`;
}
function toneMenu() {
  return `<div class="palette-wrap"><button type="button" class="btn icon-btn" data-act="tone-menu" aria-expanded="${toneOpen}" aria-label="Sidebar colour" data-tooltip="Sidebar colour">${icon('palette')}</button>${toneOpen ? `<div class="profile-menu tone-menu"><h3>Sidebar colour</h3>${tonePicker()}</div>` : ''}</div>`;
}
/** Tables turn into stacked cards on narrow boxes (CSS @container); this feeds them the labels. */
function labelTables() {
  if (!document.querySelectorAll) return;
  document.querySelectorAll('.table-wrap table').forEach((table) => {
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    table.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => td.setAttribute('data-label', heads[i] || '')));
    table.classList.toggle('has-actions', !!table.querySelector('tbody .row-actions'));
  });
}


function updateStudioDOM(html) {
  const app = $('#app');
  const current = app.querySelector('.shell');

  if (!current) {
    app.innerHTML = html;
    return;
  }

  const template = document.createElement('template');
  template.innerHTML = html;

  const next = template.content.querySelector('.shell');

  if (!next) {
    app.innerHTML = html;
    return;
  }

  const selectors = [
    '#studio-sidebar',
    '.topbar',
    '.main-content'
  ];

  const pairs = selectors.map(selector => [
    current.querySelector(selector),
    next.querySelector(selector)
  ]);

  if (pairs.some(([oldNode, newNode]) =>
      !oldNode || !newNode)) {
    app.innerHTML = html;
    return;
  }

  if (current.className !== next.className) {
    current.className = next.className;
  }

  for (const [oldNode, newNode] of pairs) {
    if (oldNode.outerHTML !== newNode.outerHTML) {
      oldNode.replaceWith(newNode);
    }
  }
}

function render() {
  const keepY = logged ? window.scrollY : 0;
  const keepSidebarY = logged ? ($('.navs')?.scrollTop ?? 0) : 0;
  document.documentElement.dataset.theme = state.theme;
  applySidebar();
  document.body.classList.toggle('is-login', !logged);
  if (!logged) {
    $('#app').innerHTML =
      `<main class="lux-login"><div class="viewfinder" aria-hidden="true"><i></i><i></i><i></i><i></i><span class="vf-rec">REC · STUDIO</span><span class="vf-af"></span><span class="vf-exp">1/125 · f/1.8 · ISO 100</span></div><div class="login-theme">${themeSwitch()}</div><div class="lux-brand"><div class="lux-brand-lockup"><img class="lux-logo" src="./art/susi-logo-white.png" alt="SUSI"><em>Photography</em><span>STUDIO MANAGEMENT SYSTEM</span><i></i></div><div class="lux-slogan">Capture<br><span>Life’s Special</span><em>Moments</em></div><div class="lux-chips"><span>${icon('calendar')} Bookings &amp; calendar</span><span>${icon('file')} Contracts &amp; PDFs</span><span>${icon('chart')} Reports</span></div></div>${loginPanel()}</main>`;
    return;
  }
  updateStudioDOM(
    `<div class="${['shell', collapsed && 'collapsed', focusMode && 'focus-mode'].filter(Boolean).join(' ')}">${nav()}<div class="overlay" data-act="toggle-side"></div><main class="workspace"><header class="topbar"><div class="top-left"><button type="button" class="btn icon-btn sidebar-toggle" data-act="toggle-side" aria-label="${collapsed ? 'Expand sidebar' : 'Collapse sidebar'}" aria-expanded="${!collapsed}" aria-controls="studio-sidebar" data-tooltip="${collapsed ? 'Expand sidebar' : 'Collapse sidebar'}">${icon('menu')}</button><span>Studio / <b>${esc(page)}</b></span></div><div class="top-right"><span class="today">${new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'})}</span>${bellButton()}${fullscreenButton()}${toneMenu()}${themeSwitch()}${profileMenu()}</div></header><div class="main-content ${page === 'Dashboard' ? 'dashboard-content' : ''}">${({Dashboard: dashboard, Bookings: bookings, 'Manage Packages': packages, Occasions: occasionPage, 'Mini Events': miniEventsPage, Albums: albumsPage, 'Deleted Records': trashPage, Customers: customers, Calendar: calendar, Payments: payments, 'Bills & Receipts': bills, Reports: reports, Settings: settings, 'Contract Form': contractForm}[page] || dashboard)()}</div><footer>© SUSI Photography • Studio management workspace</footer></main></div>`);
  labelTables();

const sidebarNav = $('.navs');

if (sidebarNav) {
  sidebarNav.scrollTop = keepSidebarY;

  const activeItem = sidebarNav.querySelector('.nav-item.active');

  if (activeItem && sidebarNav.clientHeight > 0) {
    const navRect = sidebarNav.getBoundingClientRect();
    const itemRect = activeItem.getBoundingClientRect();

    if (itemRect.top < navRect.top) {
      sidebarNav.scrollTop -= navRect.top - itemRect.top;
    } else if (itemRect.bottom > navRect.bottom) {
      sidebarNav.scrollTop += itemRect.bottom - navRect.bottom;
    }
  }
}

if (keepY) window.scrollTo(0, keepY);
if (modal) renderModal();
}

const REMEMBER_KEY = 'susi-remember-user';
function rememberedUser() {
  try {
    const v = localStorage.getItem(REMEMBER_KEY) || '';
    return v.includes('@') ? v : '';
  } catch {
    return '';
  }
}
/** Round profile picture, or the first letter of the name when no photo was uploaded. */
const avatarHtml = (p, cls = '') =>
  p.photo
    ? `<span class="avatar has-photo ${cls}"><img src="${esc(p.photo)}" alt=""></span>`
    : `<span class="avatar ${cls}">${esc((p.name.trim()[0] || 'A').toUpperCase())}</span>`;
/** Crops a picture to a centred square and shrinks it so it fits comfortably in browser storage. */
function squarePhoto(file, size) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable'));
    };
    img.src = url;
  });
}
function fitImage(file, max = 800) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable'));
    };
    img.src = url;
  });
}
function getProfile() {
  return {name: 'Administrator', role: 'Studio Administrator', email: '', phone: '', lastLogin: '', prevLogin: '', ...state.profile};
}
function fullscreenButton() {
  if (document.fullscreenEnabled === false) return '';
  const on = Boolean(document.fullscreenElement);
  return `<button type="button" class="btn icon-btn fullscreen-btn" data-act="fullscreen" aria-label="${on ? 'Exit full screen' : 'Full screen'}" data-tooltip="${on ? 'Exit full screen' : 'Full screen'}">${icon(on ? 'compress' : 'expand')}</button>`;
}
function themeSwitch() {
  const dark = state.theme === 'dark';
  return `<button type="button" class="theme-switch" role="switch" aria-checked="${dark}" aria-label="Dark mode" data-tooltip="Switch to ${dark ? 'light' : 'dark'} mode" data-act="theme"><span class="ts-track" aria-hidden="true"><span class="ts-icon ts-sun">${icon('sun')}</span><span class="ts-icon ts-moon">${icon('moon')}</span><span class="ts-knob"></span></span></button>`;
}
function profileMenu() {
  const p = getProfile();
  return `<div class="profile-wrap"><button class="profile-trigger" type="button" aria-expanded="${profileOpen}" aria-label="Administrator menu" data-act="profile-menu">${avatarHtml(p)}<span class="admin-label"><b>${esc(p.name)}</b><small>${esc(p.role)}</small></span><span class="profile-chevron" aria-hidden="true">⌄</span></button>${profileOpen ? `<div class="profile-menu"><div class="profile-info"><b>${esc(p.name)}</b><small>${esc(p.role)}</small>${p.email ? `<small>${esc(p.email)}</small>` : '<small>No email added</small>'}</div><button data-act="profile-edit">${icon('users')} My profile</button><button data-act="logout" class="profile-logout">${icon('logout')} Logout</button></div>` : ''}</div>`;
}
function contractForm() {
  return (
    head(
      'STUDIO DOCUMENTS',
      'Contract form',
      'Preview and download the original SUSI Photography agreement.',
      `<a class="btn primary" href="./documents/SUSI-Contract-Form.pdf" download="SUSI-Contract-Form.pdf">${icon('file')} Download PDF</a>`,
    ) +
    `<div class="contract-layout"><section class="card contract-preview"><div class="card-head"><h2>${icon('file')} Original contract</h2><a class="btn" href="./documents/SUSI-Contract-Form.pdf" target="_blank" rel="noopener">${icon('eye')} Open PDF</a></div><div class="contract-paper">${originalContract()}</div></section><aside class="card contract-details"><div class="contract-icon">${icon('file')}</div><h2>Client contract</h2><p class="muted">Original agreement • A4 • 1 page</p><p>The original wording, headings, consent options and signature spaces are preserved. Download the blank form to print and complete by hand.</p><a class="btn primary" href="./documents/SUSI-Contract-Form.pdf" download="SUSI-Contract-Form.pdf">${icon('file')} Download PDF</a><a class="btn" href="./documents/SUSI-Contract-Form.pdf" target="_blank" rel="noopener">${icon('print')} Open for printing</a><button class="btn" data-act="nav" data-id="Bookings">${icon('arrow')} Go to booking agreements</button><p class="contract-note">The original template references birthday photography and a 40% deposit. Individual booking agreements continue to use their selected payment policy.</p></aside></div>`
  );
}
function profileEditor() {
  return `<div class="profile-editor-head">${avatarHtml(profileDraft)}<div><h3>${esc(profileDraft.name || 'Administrator')}</h3><p class="muted">${esc(profileDraft.role || 'Studio Administrator')}</p><div class="photo-actions"><label class="btn secondary photo-pick">${icon('upload')} ${profileDraft.photo ? 'Change photo' : 'Upload photo'}<input type="file" id="profile-photo" accept="image/png,image/jpeg,image/webp" hidden></label>${profileDraft.photo ? btn('Remove', 'profile-photo-clear', '', 'trash', 'secondary danger') : ''}</div></div></div><div class="form-grid">${field('Display name', 'name', profileDraft.name, 'text', 'profile')}${field('Role / title', 'role', profileDraft.role, 'text', 'profile')}${field('Email', 'email', profileDraft.email, 'email', 'profile', MAIL)}${field('Phone', 'phone', profileDraft.phone, 'tel', 'profile', TEL)}</div><p class="hint">Stored only in this browser. Your password is changed in Settings → Security.</p><div class="modal-foot">${btn('Cancel', 'close-modal')}${btn('Save profile', 'save-profile', '', 'check', 'primary')}</div>`;
}

function stat(n, t, i, sub = '') {
  return `<div class="stat"><div class="stat-icon">${icon(i)}</div><div><strong>${n}</strong><span>${t}</span>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
}
function activeBookings() {
  return state.bookings.filter((b) => !['Cancelled', 'Completed'].includes(b.status));
}
const dayKey = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
function reminderItems(key) {
  const events = allEvents()
    .filter((e) => e.date === key)
    .map((e) => ({kind: 'Booking', title: `${e.label} – ${e.booking.name}`, time: [e.start, e.end].filter(Boolean).join(' – ') || 'Time not set', place: e.location || '', phone: e.booking.phone, act: 'view-booking', id: e.booking.id}));
  const minis = state.miniBookings
    .filter((m) => m.date === key)
    .map((m) => ({kind: 'Mini event', title: `${m.eventName} – ${m.name}`, time: miniTimeText(m), place: m.location || '', phone: m.phone, act: 'edit-mini-booking', id: m.id}));
  return [...events, ...minis];
}
const reminderCount = () => reminderItems(dayKey(0)).length + reminderItems(dayKey(1)).length;
function bellButton() {
  const n = reminderCount();
  return `<button type="button" class="btn icon-btn bell-btn" data-act="reminders" aria-label="Notifications${n ? `: ${n} today or tomorrow` : ''}" data-tooltip="Today &amp; tomorrow">${icon('bell')}${n ? `<b class="bell-badge">${n}</b>` : ''}</button>`;
}
function remindersView() {
  const section = (label, key) => {
    const items = reminderItems(key);
    return `<div class="section-label">${label} <small class="muted">${esc(niceDate(key))}</small></div>${
      items.length
        ? items.map((x) => `<div class="inset reminder"><div><span class="occasion-pill">${x.kind}</span><b>${esc(x.title)}</b><small>${icon('clock')} ${esc(x.time)}${x.place ? ` · ${icon('calendar')} ${esc(x.place)}` : ''}${x.phone ? ` · ${esc(x.phone)}` : ''}</small></div>${btn('View', x.act, x.id, 'file', 'secondary')}</div>`).join('')
        : empty('Nothing scheduled')
    }`;
  };
  return `${section('Tomorrow', dayKey(1))}${section('Today', dayKey(0))}<div class="modal-foot">${btn('Close', 'close-modal', '', '', 'primary')}</div>`;
}
function allEvents() {
  return state.bookings
    .filter((b) => b.status !== 'Cancelled')
    .flatMap((b) =>
      (b.events || [])
        .filter((e) => e.selected)
        .map((e) => ({...e, date: e.date || (e.label.endsWith('Function') ? b.eventDate : ''), booking: b})),
    );
}
function collectionImage(o) {
  const uploaded = Object.hasOwn(state.occasionImages || {}, o) ? state.occasionImages[o] : '';
  if (validCloudImage(uploaded)) return uploaded;
  return typeof uploaded === 'string' &&
    (/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(uploaded) ||
      /^\.\/collections\/(wedding|engagement|puberty|birthday)\.webp$/.test(uploaded))
    ? uploaded
    : Object.hasOwn(collectionAssets, o)
      ? './collections/' + collectionAssets[o] + '.webp'
      : './art/agreement-satin.webp';
}
function niceDate(value) {
  if (!value) return 'TBD';
  const d = new Date(value + 'T12:00:00');
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString('en-GB', {day: '2-digit', month: 'short', year: 'numeric'});
}
function dashCard(title, ic, body, extra = '', cls = '') {
  return `<section class="card dash-card ${cls}"><div class="card-head"><h2>${icon(ic)} ${title}</h2>${extra}</div>${body}</section>`;
}
function dashLink(label, action, id = '') {
  return `<button class="dash-link" data-act="${action}" data-id="${esc(id)}">${label} ${icon('arrow')}</button>`;
}
function chartView() {
  const {buckets, groups, total, daily} = bookingAnalytics(
    state.bookings,
    dashboardPeriod,
    new Date(),
    occasionNames(),
  );
  const colors = ['#9b5029', '#ac84d8', '#64b887', '#6296dc', '#a99b92'];
  let max = Math.max(4, ...buckets.map((b) => b.count || 0));
  const tick = Math.ceil(max / 4);
  max = tick * 4;
  const W = 600,
    H = 190,
    L = 31,
    R = 15,
    T = 11,
    B = 29;
  const x = (i) => L + (W - L - R) * (buckets.length === 1 ? 0 : i / (buckets.length - 1));
  const y = (n) => H - B - ((H - T - B) * n) / max;
  const points = buckets.map((b, i) => (b.count === null ? null : [x(i), y(b.count), b])).filter(Boolean);
  const line = points.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(2)} ${b.toFixed(2)}`).join(' ');
  const todayPoint = points.at(-1); // the last non-future bucket is the current day / month
  const todayLabel = new Date().toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'});
  const todayMark = todayPoint
    ? `<line x1="${todayPoint[0]}" y1="${T}" x2="${todayPoint[0]}" y2="${H - B}" class="today-line"/><circle cx="${todayPoint[0]}" cy="${todayPoint[1]}" r="9" class="today-pulse"/><circle cx="${todayPoint[0]}" cy="${todayPoint[1]}" r="5.5" class="today-dot"/><g class="today-tag" transform="translate(${Math.min(Math.max(todayPoint[0], 66), W - 66)} ${T + 2})"><rect x="-62" y="-13" width="124" height="25" rx="12.5"/><text y="5" text-anchor="middle">Today · ${new Date().getDate()} ${new Date().toLocaleDateString('en-GB', {month: 'short'})}</text></g>`
    : '';
  const area = points.length ? `${line} L${points.at(-1)[0]} ${H - B} L${points[0][0]} ${H - B} Z` : '';
  let angle = 0;
  const segments = groups.map((g, i) => {
    let from = angle;
    angle += total ? (g.count / total) * 360 : 0;
    return `${colors[i % colors.length]} ${from}deg ${angle}deg`;
  });
  const gradient = total ? `conic-gradient(${segments.join(',')})` : 'var(--line)';
  return `<div class="chart-layout"><div class="trend-chart"><div class="chart-sub"><span>Bookings created · today is ${todayLabel}</span><b>${total} in period</b></div><svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Booking counts by ${daily ? 'day' : 'month'}"><defs><linearGradient id="bookingFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d59961" stop-opacity=".48"/><stop offset="1" stop-color="#d59961" stop-opacity=".04"/></linearGradient></defs>${Array.from({length: 5}, (_, i) => `<line x1="${L}" y1="${y(i * tick)}" x2="${W - R}" y2="${y(i * tick)}" class="chart-gridline"/><text x="${L - 7}" y="${y(i * tick) + 4}" text-anchor="end">${i * tick}</text>`).join('')}${area ? `<path d="${area}" fill="url(#bookingFill)"/><path d="${line}" class="trend-line"/>` : ''}${points.map(([a, b, v]) => `<circle cx="${a}" cy="${b}" r="3.5" class="trend-dot"><title>${esc(v.key)}: ${v.count} bookings</title></circle>`).join('')}${todayMark}${buckets.map((b, i) => (!daily || i % 5 === 0 || i === buckets.length - 1 ? `<text x="${x(i)}" y="${H - 7}" text-anchor="middle">${b.label}</text>` : '')).join('')}</svg>${!total ? '<div class="chart-empty">No bookings in this period</div>' : ''}</div><div class="donut-panel"><h3>Bookings by occasion</h3><div class="donut-content"><div class="booking-donut" style="background:${gradient}" role="img" aria-label="${total} total bookings"><div><strong>${total}</strong><small>Total bookings</small></div></div><div class="donut-legend">${groups.map((g, i) => `<div><i style="background:${colors[i % colors.length]}"></i><span>${esc(g.name)}</span><b>${g.count} <small>(${total ? ((g.count / total) * 100).toFixed(0) : 0}%)</small></b></div>`).join('')}</div></div></div></div>`;
}
function recentTable(rows) {
  if (!rows.length) return empty('No bookings yet');
  return `<div class="table-wrap recent-table"><table><thead><tr><th>Actions</th><th>Reference / Client</th><th>Occasion</th><th>Package</th><th>Event date</th><th>Status</th></tr></thead><tbody>${rows.map((b) => `<tr><td><div class="row-actions">${btn('', 'view-booking', b.id, 'eye', 'icon-btn')}${btn('', 'edit-booking', b.id, 'edit', 'icon-btn')}${btn('', 'print-booking', b.id, 'print', 'icon-btn')}</div></td><td><b>${esc(b.name)}</b><small>${esc(b.ref)} · ${esc(b.phone || '')}</small></td><td>${esc(b.occasion)}</td><td><span class="package-pill">${esc(b.package?.name || '—')}</span></td><td>${esc(niceDate(b.eventDate))}</td><td>${statusSelect(b)}</td></tr>`).join('')}</tbody></table></div>`;
}
function overviewStat(n, label, ic, id) {
  return `<button type="button" class="stat overview-stat" data-tone="${id}" data-act="overview-stat" data-id="${id}" aria-label="${esc(label)}: ${n}. Open details"><span class="stat-orb" aria-hidden="true"><i class="orb-ring"></i><i class="orb-ring"></i><span class="stat-icon">${icon(ic)}</span></span><span class="overview-arrow" aria-hidden="true">${icon('arrow')}</span><span class="overview-value"><strong data-count="${n}" data-count-key="${id}">${n}</strong><span>${label}</span></span></button>`;
}
function dashboard() {
  const events = allEvents();
  const ev = sortEvents(scopedEvents('Upcoming'));
  const matchingEvents = ev.filter((e) => matchesRecord(query, e.booking, e.label, e.booking.occasion));
  const recent = state.bookings
    .filter((b) => matchesRecord(query, b, b.occasion, b.package?.name))
    .sort(
      (a, b) =>
        (b.date || '').localeCompare(a.date || '') || state.bookings.indexOf(b) - state.bookings.indexOf(a),
    )
    .slice(0, 5);
  const collections = `<div class="collection-grid">${occasionNames()
    .map(
      (o, i) =>
        `<button class="collection-tile" data-act="category" data-id="${esc(o)}"><img src="${collectionImage(o)}" alt=""/><span class="collection-caption"><span class="collection-symbol">${icon(['heart', 'heart', 'camera', 'box'][i % 4])}</span><span><b>${esc(o)}</b><small>${state.packages.filter((p) => p.occasion === o).length} packages</small></span><span class="collection-arrow">${icon('arrow')}</span></span></button>`,
    )
    .join('')}</div>`;
  const miniUp = state.miniBookings
    .filter((m) => m.date >= today() && matchesRecord(query, m, m.eventName))
    .sort((x, y) => x.date.localeCompare(y.date) || (x.start || '').localeCompare(y.start || ''));
  const miniRow = (m) =>
    `<button class="dash-event" data-act="edit-mini-booking" data-id="${esc(m.id)}"><span class="dash-mini-ico">${icon('spark')}</span><span class="dash-event-info"><b>${esc(m.eventName)} – ${esc(m.name)}</b><small>${icon('calendar')} ${esc(niceDate(m.date))} · ${esc(miniTimeText(m))}</small></span><span class="occasion-pill">Mini event</span></button>`;
  const upcoming = matchingEvents.length || miniUp.length
    ? [...matchingEvents.map((e) => ({date: e.date || '9999', html: null, e})), ...miniUp.map((m) => ({date: m.date, html: miniRow(m)}))]
        .sort((x, y) => String(x.date).localeCompare(String(y.date)))
        .slice(0, 5)
        .map((it) => it.html ?? it.e)
        .map(
          (e) =>
            typeof e === 'string' ? e :
            `<button class="dash-event" data-act="view-booking" data-id="${esc(e.booking.id)}"><img src="${collectionImage(e.booking.occasion)}" alt=""/><span class="dash-event-info"><b>${esc(e.label)} – ${esc(e.booking.name)}</b><small>${icon('calendar')} ${esc(niceDate(e.date))} · ${esc(e.start || 'Time TBD')}</small></span><span class="occasion-pill ${Object.hasOwn(collectionAssets, e.booking.occasion) ? collectionAssets[e.booking.occasion] : ''}">${esc(e.booking.occasion)}</span></button>`,
        )
        .join('')
    : empty('No upcoming events');
  const recentMini = [...state.miniBookings].filter((m) => matchesRecord(query, m, m.eventName)).reverse().slice(0, 5);
  const miniTable = recentMini.length
    ? `<div class="table-wrap"><table><thead><tr><th>Customer</th><th>Mini event</th><th>Date</th><th>Total</th><th>Status</th></tr></thead><tbody>${recentMini.map((m) => `<tr class="click-row" data-act="edit-mini-booking" data-id="${esc(m.id)}"><td><b>${esc(m.name)}</b><small>${esc(m.ref)}</small></td><td>${esc(m.eventName)}</td><td>${esc(niceDate(m.date))}</td><td>${money(miniTotal(m))}</td><td>${badge(miniStatus(m))}</td></tr>`).join('')}</tbody></table></div>`
    : empty('No mini bookings yet');
  const quick = `<div class="quick-grid">${[
    ['New Booking', 'new-booking', 'calendar', ''],
    ['Add Package', 'new-package', 'box', ''],
    ['Add Customer', 'new-customer', 'users', ''],
    ['Contract Form', 'nav', 'file', 'Contract Form'],
  ]
    .map(
      ([label, act, ic, id]) =>
        `<button class="quick-tile" data-act="${act}" data-id="${id}">${icon(ic)}<b>${label}</b></button>`,
    )
    .join('')}</div>`;
  return `<div class="dashboard-board"><div class="dash-stats-wrap"><button type="button" class="stats-nav is-prev" data-act="stats-scroll" data-id="-1" aria-label="Scroll left">${icon('arrow')}</button><button type="button" class="stats-nav is-next" data-act="stats-scroll" data-id="1" aria-label="Scroll right">${icon('arrow')}</button><div class="stats dash-stats">${overviewStat(state.customers.length, 'Total customers', 'users', 'customers')}${overviewStat(state.bookings.length, 'Total bookings', 'file', 'bookings')}${overviewStat(ev.length, 'Upcoming events', 'calendar', 'upcoming')}${overviewStat(scopedEvents('Completed').length, 'Completed events', 'check', 'completed')}${overviewStat(state.bookings.filter((b) => b.status === 'Pending').length, 'Pending bookings', 'clock', 'pending')}${overviewStat(state.miniBookings.filter((m) => m.date >= today()).length, 'Upcoming mini events', 'spark', 'miniup')}</div></div>${dashCard('Occasion Collections', 'box', collections, dashLink('View all packages', 'nav', 'Manage Packages'), 'collections-card')}<div class="dashboard-middle">${dashCard('Booking Overview', 'chart', chartView(), `<div class="period-tabs" aria-label="Booking overview period">${periods.map((p) => `<button data-act="dash-period" data-id="${p}" class="${dashboardPeriod === p ? 'active' : ''}" aria-pressed="${dashboardPeriod === p}">${p}</button>`).join('')}</div>`, 'analytics-card')}${dashCard('Upcoming Events', 'calendar', upcoming, dashLink('View all', 'nav', 'Calendar'), 'upcoming-card')}</div><div class="dashboard-bottom">${dashCard('Recent Bookings', 'file', recentTable(recent), `<div class="record-search-actions">${searchBox()}${dashLink('View all bookings', 'nav', 'Bookings')}</div>`, 'recent-card')}${dashCard('Quick Actions', 'bolt', quick, '', 'quick-card')}</div>${dashCard('Recent Mini Events', 'spark', miniTable, dashLink('View all', 'nav', 'Mini Events'), 'mini-dash-card')}</div>`;
}
function searchBox() {
  return `<div class="search record-search">${icon('search')}<input id="search" aria-label="Search name or phone number" placeholder="Search name, phone or WhatsApp…" value="${esc(query)}"></div>`;
}
function filters(items) {
  return `<div class="filterbar"><div class="tabs">${items.map((t) => `<button class="${filter === t ? 'active' : ''}" data-act="filter" data-id="${esc(t)}">${esc(t)}</button>`).join('')}</div><div class="search">${icon('search')}<input id="search" placeholder="${page === 'Manage Packages' ? 'Search packages…' : 'Search name, phone or WhatsApp…'}" aria-label="Search records" value="${esc(query)}"></div></div>`;
}
function matches(...v) {
  return v.join(' ').toLowerCase().includes(query.toLowerCase());
}
function paginated(a) {
  let max = Math.max(1, Math.ceil(a.length / 10));
  tablePage = Math.min(tablePage, max);
  return {
    rows: a.slice((tablePage - 1) * 10, tablePage * 10),
    html: `<div class="pagination"><span>${a.length} records · Page ${tablePage} of ${max}</span><div>${btn('Previous', 'prev-page')}${btn('Next', 'next-page', max)}</div></div>`,
  };
}
function packages() {
  let list = availablePackages().filter(
    (p) => (filter === 'All' || p.occasion === filter) && matches(p.name, p.occasion, p.price),
  );
  return (
    head(
      'COLLECTIONS',
      'Manage packages',
      'Create, update and view your photography collections.',
      `<div class="row-actions">${btn('Add occasion', 'new-occasion', '', 'plus')}${btn('Add new package', 'new-package', '', 'plus', 'primary')}</div>`,
    ) +
    `<div class="stats">${stat(availablePackages().length, 'Total packages', 'box', 'Across all occasions')}${stat(availablePackages().filter((p) => p.active).length, 'Active packages', 'check', 'Available for booking')}${stat(occasionNames().length, 'Occasions', 'calendar', 'Studio categories')}${stat(availablePackages().filter((p) => !p.active).length, 'Inactive packages', 'clock', 'Hidden from new bookings')}</div><section class="card">${filters(['All', ...occasionNames()])}<div class="package-grid">${list.length ? list.map((p) => `<article class="package-card"><div class="package-media"><div class="package-glow"></div><img class="collection-cover-img" src="${collectionImage(p.occasion)}" alt="" loading="lazy"><div class="grid-cover-brand"><img src="./art/susi-logo-white.png" alt="SUSI"><small>PHOTOGRAPHY</small></div><div class="package-tag">${badge(p.active ? 'Active' : 'Inactive')}</div></div><div class="package-info"><div class="eyebrow">${esc(p.occasion)}</div><h3>${esc(p.name)}</h3><div class="price">${money(p.price)}</div><p>${p.contents.length} contents · ${p.events.length} events</p><div class="package-actions">${btn('View', 'view-package', p.id, 'eye')}${btn('', 'edit-package', p.id, 'edit', 'icon-btn')}${btn('', 'delete-package', p.id, 'trash', 'icon-btn danger')}</div></div></article>`).join('') : empty('No matching packages')}</div></section>`
  );
}
function occasionPage() {
  return (
    head(
      'COLLECTIONS',
      'Manage occasions',
      'Add event categories and create photography packages for each occasion.',
      btn('Add occasion', 'new-occasion', '', 'plus', 'primary'),
    ) +
    `<div class="occasion-admin-grid">${occasionNames()
      .map(
        (o) =>
          `<article class="card occasion-admin"><img src="${collectionImage(o)}" alt=""><div><h2>${esc(o)}</h2><p>${state.packages.filter((p) => p.occasion === o).length} packages</p><div class="row-actions">${btn('View packages', 'category', o, 'box')}${btn('Add package', 'occasion-package', o, 'plus', 'primary')}${btn('Edit', 'edit-occasion', o, 'edit')}${btn('Delete', 'delete-occasion', o, 'trash', 'secondary danger')}</div></div></article>`,
      )
      .join('')}</div>`
  );
}
/* ---------- Albums: catalog with pictures the customer can choose from ---------- */
const safeImage = (u) =>
  typeof u === 'string' &&
  (/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(u) ||
   validCloudImage(u)) ? u : '';
const albumById = (id) => state.albums.find((x) => x.id === id);
const albumMeta = (x) => [x.size, x.sheets, x.finish].filter(Boolean).join(' · ');
const albumSnapshot = (x) => ({id: x.id, name: x.name, size: x.size || '', sheets: x.sheets || '', finish: x.finish || '', image: x.image || ''});
function albumsPage() {
  const cards = state.albums.length
    ? `<div class="album-grid">${state.albums
        .map(
          (x) =>
            `<article class="card album-card"><div class="album-img">${safeImage(x.image) ? `<img src="${safeImage(x.image)}" alt="${esc(x.name)}" loading="lazy">` : `<span class="album-ph">${icon('album')}</span>`}</div><div class="album-body"><h2>${esc(x.name)}</h2><p class="muted">${esc(albumMeta(x)) || 'No details added'}</p><div class="mini-card-foot">${btn('Edit', 'edit-album', x.id, 'edit', 'secondary')}${btn('', 'delete-album', x.id, 'trash', 'icon-btn danger')}</div></div></article>`,
        )
        .join('')}</div>`
    : card(`${icon('album')} No albums yet`, `<p class="muted">Add the albums you offer with a picture, size, number of sheets and finish. Your customer can then choose one when you create a booking, and it is printed on the package page of the agreement.</p>${btn('Add your first album', 'new-album', '', 'plus', 'primary')}`);
  return (
    head('CATALOG', 'Albums', 'The albums customers can choose from. The picture appears in the booking and on the agreement.', btn('Add album', 'new-album', '', 'plus', 'primary')) +
    `<div class="stats">${stat(state.albums.length, 'Albums in catalog', 'album', 'Customers pick one per booking')}${stat(state.bookings.filter((b) => b.album).length, 'Bookings with an album', 'file', 'All time')}</div>` +
    cards
  );
}
function albumEditor() {
  const x = albumDraft;
  const finishes = ['', 'Matt', 'Glossy', 'Matt or Glossy', 'Leather cover', 'Linen cover'];
  return `<div class="form-grid album-form"><div class="field wide"><span>Album picture</span><div class="album-upload"><div class="album-img">${safeImage(x.image) ? `<img src="${safeImage(x.image)}" alt="">` : `<span class="album-ph">${icon('album')}</span>`}</div><div class="photo-actions"><label class="btn secondary photo-pick">${icon('upload')} ${x.image ? 'Change picture' : 'Upload picture'}<input type="file" id="album-image" accept="image/png,image/jpeg,image/webp" hidden></label>${x.image ? btn('Remove', 'album-image-clear', '', 'trash', 'secondary danger') : ''}</div></div></div>${field('Album name *', 'name', x.name, 'text', 'al', 'maxlength="60" placeholder="e.g. Classic Box Album"')}${field('Size', 'size', x.size, 'text', 'al', 'maxlength="30" placeholder="e.g. 12×24"')}${field('Sheets / pages', 'sheets', x.sheets, 'text', 'al', 'maxlength="40" placeholder="e.g. 20 sheets (40 pages)"')}<label class="field"><span>Finish</span><select data-al="finish">${finishes.map((f) => `<option value="${esc(f)}" ${f === x.finish ? 'selected' : ''}>${f || 'Not specified'}</option>`).join('')}</select></label></div><div class="modal-foot">${btn('Cancel', 'close-modal')}${btn('Save album', 'save-album', '', 'check', 'primary')}</div>`;
}
/** Album chooser inside the booking dialog (one album or none). */
function albumPicker(b) {
  if (!state.albums.length)
    return `<div class="section-label">Album</div><p class="muted">No albums in the catalog yet. ${btn('Add albums', 'goto-albums', '', 'album', 'secondary')}</p>`;
  const sel = b.album?.id || '';
  const opt = (id, inner) => `<label class="album-opt ${sel === id ? 'is-selected' : ''}"><input type="radio" name="album-choice" data-album="${esc(id)}" ${sel === id ? 'checked' : ''}>${inner}</label>`;
  return `<div class="section-label">Album <small class="muted">Optional — the customer picks one.</small></div><div class="album-pick">${opt('', `<span class="album-img"><span class="album-ph">${icon('x')}</span></span><b>No album</b><small>Not chosen</small>`)}${state.albums.map((x) => opt(x.id, `<span class="album-img">${safeImage(x.image) ? `<img src="${safeImage(x.image)}" alt="" loading="lazy">` : `<span class="album-ph">${icon('album')}</span>`}</span><b>${esc(x.name)}</b><small>${esc(albumMeta(x))}</small>`)).join('')}</div>`;
}

/* ---------- Deleted records (recycle bin) ---------- */
const stamp = (iso) => new Date(iso).toLocaleString('en-GB', {day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'});
function trashDetailView(id) {
  const x = (state.trash || []).find((t) => t.id === id);
  if (!x) return empty('This record is no longer in Deleted records.');
  const r = x.data;
  const banner = `<div class="trash-banner">${icon('trash')}<div><b>${esc(typeName(x.type))} — deleted ${esc(stamp(x.deletedAt))}</b><small>This is how it looked. Restore it to use it again.</small></div></div>`;
  const foot = `<div class="modal-foot">${btn('Close', 'close-modal')}${btn('Restore', 'restore-trash-close', x.id, 'check', 'primary')}</div>`;
  let body = '';
  switch (x.type) {
    case 'booking':
      body = `<div class="preview-paper">${agreement(r)}</div>`;
      break;
    case 'miniBooking':
      body = `<div class="preview-paper">${miniBillDoc(r)}</div>`;
      break;
    case 'package':
      body = packageView(r);
      break;
    case 'miniEvent':
      body = `<article class="card mini-card"><div class="mini-card-top"><span class="mini-ico">${icon('spark')}</span><div><h2>${esc(r.name)}</h2><strong class="mini-price">${money(r.price)}</strong></div></div><ul class="mini-details">${(r.details || []).map((d) => `<li>${icon('check')}<span>${esc(d)}</span></li>`).join('')}</ul></article>`;
      break;
    case 'album':
      body = `<article class="card album-card"><div class="album-img">${safeImage(r.image) ? `<img src="${safeImage(r.image)}" alt="">` : `<span class="album-ph">${icon('album')}</span>`}</div><div class="album-body"><h2>${esc(r.name)}</h2><p class="muted">${esc(albumMeta(r)) || 'No details added'}</p></div></article>`;
      break;
    case 'customer':
      body = `<dl class="detail-list">${[['Name', r.name], ['Phone', r.phone], ['WhatsApp', r.whatsapp], ['Email', r.email], ['Address', r.address]].filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
      break;
    case 'occasion':
      body = `<div class="collection-grid trash-occasion"><div class="collection-tile"><img src="${safeImage(r.image) || collectionImage(r.name)}" alt=""><span class="collection-caption"><span><b>${esc(r.name)}</b><small>${r.wedding ? 'Counts as a wedding occasion' : 'Occasion'}</small></span></span></div></div>`;
      break;
  }
  return `${banner}<div class="trash-body">${body}</div>${foot}`;
}
function trashPage() {
  const all = deletedRecords();
  const counts = Object.fromEntries(TRASH_TYPES.map((t) => [t, all.filter((x) => x.type === t).length]));
  const rows = all.filter((x) => (trashFilter === 'All' || x.type === trashFilter) && matchesRecord(query, {name: x.label}, typeName(x.type)));
  const tabs = ['All', ...TRASH_TYPES.filter((t) => counts[t])]
    .map((t) => `<button data-act="trash-filter" data-id="${t}" class="${trashFilter === t ? 'active' : ''}">${t === 'All' ? 'All' : typeName(t)}<small>${t === 'All' ? all.length : counts[t]}</small></button>`)
    .join('');
  const table = rows.length
    ? `<div class="table-wrap"><table><thead><tr><th>Actions</th><th>Type</th><th>Record</th><th>Deleted</th></tr></thead><tbody>${rows
        .map((x) => `<tr><td><div class="row-actions">${x.remote ? '' : btn('View', 'view-trash', x.id, 'file', 'secondary')}${!x.remote || typeof trashServices[x.entity]?.[1]?.restore === 'function' ? btn('Restore', 'restore-trash', x.id, 'check', 'secondary') : '<small>Server restore unavailable</small>'}${x.remote ? '' : btn('Delete forever', 'purge-trash', x.id, 'trash', 'secondary danger')}</div></td><td><span class="occasion-pill">${esc(typeName(x.type))}</span></td><td><b>${esc(x.label)}</b></td><td>${esc(stamp(x.deletedAt))}</td></tr>`)
        .join('')}</tbody></table></div>`
    : empty(all.length ? 'Nothing matches this filter' : 'No deleted records. Anything you delete will wait here so you can bring it back.');
  return (
    head('SAFETY NET', 'Deleted records', 'Restore deleted records. Permanent removal is available only for old local records.', all.some(x => !x.remote) ? btn(trashFilter === 'All' ? 'Empty all' : `Empty ${typeName(trashFilter).toLowerCase()} list`, 'empty-trash', '', 'trash', 'secondary danger') : '') +
    `<div class="stats">${stat(all.length, 'Deleted records', 'trash', 'Waiting here')}${TRASH_TYPES.filter((t) => counts[t]).slice(0, 3).map((t) => stat(counts[t], typeName(t) + (counts[t] === 1 ? '' : 's'), 'file', 'Can be restored')).join('')}</div>` +
    card(`${icon('trash')} Deleted records`, `<div class="filterbar"><div class="tabs">${tabs}</div><div class="search">${icon('search')}<input id="search" placeholder="Search deleted records" value="${esc(query)}"></div></div>${table}`)
  );
}

/* ---------- Mini events: small shoots sold as ready-made cards ---------- */
const miniById = (id) => state.miniEvents.find((m) => m.id === id);
function miniEventsPage() {
  const events = state.miniEvents;
  const sold = [...state.miniBookings].reverse(); // newest first
  const value = state.miniBookings.reduce((n, x) => n + miniTotal(x), 0);
  const cards = events.length
    ? `<div class="mini-grid">${events
        .map(
          (m) =>
            `<article class="card mini-card"><div class="mini-card-top"><span class="mini-ico">${icon('spark')}</span><div><h2>${esc(m.name)}</h2><strong class="mini-price">${money(m.price)}</strong></div></div><ul class="mini-details">${(m.details || []).map((x) => `<li>${icon('check')}<span>${esc(x)}</span></li>`).join('') || '<li class="muted">No details added</li>'}</ul><div class="mini-card-foot">${btn('Book now', 'book-mini', m.id, 'calendar', 'primary')}${btn('', 'edit-mini', m.id, 'edit', 'icon-btn')}${btn('', 'delete-mini', m.id, 'trash', 'icon-btn danger')}</div></article>`,
        )
        .join('')}</div>`
    : empty('No mini events yet');
  const rows = sold.length
    ? `<div class="table-wrap"><table><thead><tr><th>Actions</th><th>Customer</th><th>Date</th><th>Mini event</th><th>Total</th><th>Paid</th><th>Balance</th><th>Booking Status</th><th>Payment Status</th></tr></thead><tbody>${sold
        .map(
          (x) =>
            `<tr><td><div class="row-actions">${btn('', 'mini-pay', x.id, 'wallet', 'icon-btn')}${btn('', 'print-mini-bill', x.id, 'print', 'icon-btn')}${btn('', 'edit-mini-booking', x.id, 'edit', 'icon-btn')}${btn('', 'delete-mini-booking', x.id, 'trash', 'icon-btn danger')}</div></td><td><b>${esc(x.name)}</b><small>${esc(x.ref)} · ${esc(x.phone)}</small></td><td>${esc(x.date)}<small>${esc(miniTimeText(x))}</small></td><td>${esc(x.eventName)}${x.location ? `<small>${esc(x.location)}</small>` : ''}${x.album ? `<small>Album: ${esc(x.album.name)}</small>` : ''}</td><td>${money(miniTotal(x))}</td><td>${money(miniPaid(x))}</td><td>${money(miniBalance(x))}</td><td>${bookingStatusControl(x, 'mini')}</td><td>${badge(miniStatus(x))}</td></tr>`,
        )
        .join('')}</tbody></table></div>`
    : empty('No mini bookings yet');
  return (
    head(
      'SMALL FUNCTIONS',
      'Mini events',
      'Ready-made cards for small shoots. Add your own, list what is included and book a customer in seconds.',
      btn('Add mini event', 'new-mini', '', 'plus', 'primary'),
    ) +
    `<div class="stats">${stat(events.length, 'Mini events', 'spark', 'Cards you can book')}${stat(state.miniBookings.length, 'Mini bookings', 'file', 'All time')}${stat(money(value), 'Mini booking value', 'wallet', `${money(state.miniBookings.reduce((n, x) => n + miniPaid(x), 0))} received`)}</div>` +
    cards +
    card(`${icon('file')} Mini bookings & bills`, rows)
  );
}
function miniEventEditor() {
  const m = miniDraft;
  return `<div class="form-grid">${field('Mini event name *', 'name', m.name, 'text', 'me', 'maxlength="60" placeholder="e.g. Birthday"')}<label class="field"><span>Price *</span><div class="money-input"><span>Rs.</span><input type="number" min="0" step="1" data-me="price" value="${esc(m.price)}" inputmode="decimal"></div></label><label class="field wide"><span>What is included (one item per line)</span><textarea data-me="detailsText" rows="6" placeholder="1.30 hour&#10;Soft copy&#10;40 hard copies&#10;1 minute video clip">${esc(m.detailsText)}</textarea></label></div><p class="hint">Each line becomes a tick on the card, for example: 1.30 hour, Soft copy, 40 hard copies, 1 minute video clip.</p><div class="modal-foot">${btn('Cancel', 'close-modal')}${btn('Save mini event', 'save-mini', '', 'check', 'primary')}</div>`;
}
function miniBookingEditor() {
  const x = miniBookingDraft;
  const options = state.miniEvents.map((m) => `<option value="${esc(m.id)}" ${m.id === x.eventId ? 'selected' : ''}>${esc(m.name)} — ${money(m.price)}</option>`).join('');
  const moneyBox = (label, key, value, hint = '') =>
    `<label class="field"><span>${label}</span><div class="money-input"><span>Rs.</span><input type="number" min="0" step="1" data-mb="${key}" value="${esc(value)}" inputmode="decimal" placeholder="0"></div>${hint ? `<small class="hint">${hint}</small>` : ''}</label>`;
  const items = x.items.length
    ? `<ul class="mini-checks">${x.items.map((it, i) => `<li><label class="check ${it.included ? '' : 'is-off'}"><input type="checkbox" data-mi="${i}" ${it.included ? 'checked' : ''}><span>${esc(it.text)}</span></label>${it.custom ? btn('', 'mini-remove-item', i, 'trash', 'icon-btn danger') : ''}</li>`).join('')}</ul>`
    : '<p class="muted">This card has no included items yet.</p>';
  return `<div class="form-grid"><label class="field wide"><span>Mini event *</span><select data-mb="eventId">${options}</select></label>${field('Customer name *', 'name', x.name, 'text', 'mb', NAME)}${field('Phone number *', 'phone', x.phone, 'tel', 'mb', TEL)}<div class="wide">${field('Address / location', 'location', x.location || '', 'text', 'mb', 'maxlength="140" placeholder="Where the shoot will take place"')}</div>${field('Date *', 'date', x.date, 'date', 'mb')}${field('Start time *', 'start', x.start, 'time', 'mb')}${field('End time', 'end', x.end, 'time', 'mb')}${moneyBox('Additional payment', 'extra', x.extra, 'Travel, extra hours, anything on top of the price.')}${field('Additional payment for', 'extraNote', x.extraNote, 'text', 'mb', 'maxlength="60" placeholder="e.g. Travel"')}</div>${albumPicker(x)}<div class="section-label">What is included <small class="muted">Untick anything the customer does not want.</small></div>${items}<div class="inline-add"><input type="text" data-mb="newItem" value="${esc(x.newItem || '')}" maxlength="80" placeholder="Add another item, e.g. Extra album page">${btn('Add item', 'mini-add-item', '', 'plus')}</div>${x.created ? '' : `<div class="section-label">Payment at booking time <small class="muted">Optional — leave empty if nothing is paid yet.</small></div><div class="form-grid">${moneyBox('Paid now', 'payNow', x.payNow ?? '', 'Amount the customer pays while booking.')}<label class="field"><span>Payment method</span><select data-mb="payMethod">${['Cash', 'Bank transfer', 'Card', 'Online'].map((m) => `<option ${m === (x.payMethod || 'Cash') ? 'selected' : ''}>${m}</option>`).join('')}</select></label></div>`}<div class="summary mini-summary"><div><small>Price (from the card)</small><strong>${money(x.price)}</strong></div><div><small>Total</small><strong id="mb-total">${money(miniTotal(x))}</strong></div></div><div class="modal-foot">${btn('Cancel', 'close-modal')}${btn('Save booking', 'save-mini-booking', '', 'check', 'primary')}</div>`;
}
/** Payments dialog for one mini booking: 1st payment, 2nd payment, ..., Final payment. */
function miniPaymentEditor() {
  const x = miniPayDraft;
  const rows = x.payments.length
    ? x.payments.map((p, i) => `<div class="inset installment"><div class="section-label">${miniPaymentLabel(x, i)} <span class="row-actions">${btn('Receipt', 'print-mini-receipt', i, 'print')}${btn('Remove', 'remove-mini-payment', i, 'trash', 'secondary danger')}</span></div><div class="form-grid">${field('Amount', i + '.amount', p.amount, 'number', 'mp')}${field('Date', i + '.date', p.date, 'date', 'mp')}${select('Method', i + '.method', ['Cash', 'Bank transfer', 'Card', 'Cheque', 'Other'], p.method, 'mp')}${field('Reference / notes', i + '.ref', p.ref, 'text', 'mp')}</div></div>`).join('')
    : empty('No payments recorded');
  return `<div class="installment-summary"><span><b>${esc(x.name)}</b> · ${esc(x.eventName)} · ${esc(x.ref)}</span></div><div class="summary mini-pay-summary" tabindex="-1"><div><small>Total</small><strong id="mp-total">${money(miniTotal(x))}</strong></div><div><small>Total paid</small><strong id="mp-paid">${money(miniPaid(x))}</strong></div><div><small>Balance due</small><strong id="mp-balance">${money(miniBalance(x))}</strong></div></div><div class="section-label">Payments ${btn('Add payment', 'add-mini-payment', '', 'plus')}</div>${rows}<div class="modal-foot">${btn('Cancel', 'close-modal')}${btn('Print bill', 'print-mini-bill-draft', '', 'print')}${btn('Save payments', 'save-mini-payment', '', 'check', 'primary')}</div>`;
}
function updateMiniSummary() {
  const x = miniPayDraft;
  if (!x) return;
  for (const [id, v] of [['mp-total', miniTotal(x)], ['mp-paid', miniPaid(x)], ['mp-balance', miniBalance(x)]]) {
    const el = $('#' + id);
    if (el) el.textContent = money(v);
  }
}
/** One-page printable bill for a mini booking. */
function miniBillDoc(b) {
  const included = b.items.map((it) => `<li class="${it.included ? '' : 'is-off'}">${icon(it.included ? 'check' : 'alert')}<span>${esc(it.text)}${it.included ? '' : ' (not included)'}</span></li>`).join('');
  const ledger = `<div class="doc-ledger"><div><span>${esc(b.eventName)}</span><b>${money(b.price)}</b></div>${b.extra ? `<div><span>Additional payment${b.extraNote ? ' — ' + esc(b.extraNote) : ''}</span><b>${money(b.extra)}</b></div>` : ''}<div class="is-total"><span>Total</span><b>${money(miniTotal(b))}</b></div><div><span>Total paid</span><b>${money(miniPaid(b))}</b></div><div class="is-due"><span>Balance due</span><b>${money(miniBalance(b))}</b></div></div>`;
  const table = b.payments.length ? `<table class="doc-table"><thead><tr><th>Payment</th><th>Date</th><th>Method</th><th>Amount</th></tr></thead><tbody>${b.payments.map((p, i) => `<tr><td>${miniPaymentLabel(b, i)}</td><td>${esc(p.date)}</td><td>${esc(p.method)}</td><td>${money(p.amount)}</td></tr>`).join('')}</tbody></table>` : '';
  return `<article class="doc-page">${printHead('Mini event bill', {ref: b.ref, date: (b.created || '').slice(0, 10)}, 'Billing')}${docGrid(line('Client', b.name) + line('Phone', b.phone) + line('Mini event', b.eventName) + line('Event date', b.date) + (b.location ? line('Location', b.location) : '') + (b.album ? line('Album', [b.album.name, albumMeta(b.album)].filter(Boolean).join(' · ')) : '') + line('Event time', miniTimeText(b)) + line('Status', miniStatus(b)))}${b.album ? `<div class="doc-album">${safeImage(b.album.image) ? `<img src="${safeImage(b.album.image)}" alt="">` : ''}<div><small>Selected album</small><b>${esc(b.album.name)}</b><span>${esc(albumMeta(b.album))}</span></div></div>` : ''}${docSection('What is included', 'check')}<ul class="doc-list">${included || '<li>—</li>'}</ul>${docSection('Payment summary', 'wallet')}${ledger}${table}${printFooter()}</article>`;
}
function rowActions(b) {
  return `<div class="row-actions">${btn('', 'view-booking', b.id, 'eye', 'icon-btn')}${btn('', 'edit-booking', b.id, 'edit', 'icon-btn')}${btn('', 'print-booking', b.id, 'print', 'icon-btn')}${btn('', 'delete-booking', b.id, 'trash', 'icon-btn danger')}</div>`;
}
function bookingTable(list, paging = true) {
  if (!list.length) return empty('No bookings found');
  let p = paging ? paginated(list) : {rows: list, html: ''};
  return `<div class="table-wrap"><table><thead><tr><th>Actions</th><th>Reference / Client</th><th>Occasion</th><th>Package</th><th>Event date</th><th>Status</th></tr></thead><tbody>${p.rows.map((b) => `<tr><td>${rowActions(b)}</td><td><b>${esc(b.name)}</b><small>${esc(b.ref)} · ${esc(b.phone || '')}</small></td><td>${esc(b.occasion)}</td><td>${esc(b.package?.name)}</td><td>${esc(b.eventDate || 'TBD')}</td><td>${statusSelect(b)}</td></tr>`).join('')}</tbody></table></div>${p.html}`;
}
function bookings() {
  return (
    head(
      'APPLICATIONS',
      'Bookings & contracts',
      'Create a client booking, customize its package and print the agreement.',
      btn('New booking', 'new-booking', '', 'plus', 'primary'),
    ) +
    `<section class="card">${filters(['All', ...statuses])}${bookingTable(newestFirst(state.bookings.filter((b) => (filter === 'All' || b.status === filter) && matchesRecord(query, b, b.occasion, b.package?.name))))}</section>`
  );
}
function customers() {
  let a = [...state.customers].reverse().filter((c) => matchesRecord(query, c));
  let p = paginated(a);
  return (
    head(
      'CLIENT DIRECTORY',
      'Customers',
      'Manage contact details and reuse them in booking forms.',
      btn('Add customer', 'new-customer', '', 'plus', 'primary'),
    ) +
    `<section class="card">${filters(['All'])}${a.length ? `<div class="table-wrap"><table><thead><tr><th>Actions</th><th>Client name</th><th>Phone</th><th>WhatsApp</th><th>Email</th><th>Bookings</th></tr></thead><tbody>${p.rows.map((c) => `<tr><td><div class="row-actions">${btn('', 'edit-customer', c.id, 'edit', 'icon-btn')}${btn('', 'delete-customer', c.id, 'trash', 'icon-btn danger')}</div></td><td><b>${esc(c.name)}</b><small>${esc(c.address)}</small></td><td>${esc(c.phone)}</td><td>${esc(c.whatsapp)}</td><td>${esc(c.email)}</td><td>${state.bookings.filter((b) => b.customerId === c.id).length}</td></tr>`).join('')}</tbody></table></div>${p.html}` : empty('No customers yet')}</section>`
  );
}
function calendarEvents() {
  const miniRecords = state.miniBookings || [];

  const miniIds = new Set(
    miniRecords.map(item => item.id)
  );

  const mainEvents = allEvents()
    .filter(event =>
      event.date &&
      event.booking &&
      event.booking.status !== 'Cancelled' &&
      event.status !== 'Cancelled' &&
      !miniIds.has(event.booking.id)
    )
    .map(event => ({
      ...event,

      calendarType: 'main',

      booking: {
        ...event.booking,

        status: event.status === 'Completed'
          ? 'Completed'
          : event.booking.status
      }
    }));

  const miniEvents = miniRecords
    .filter(item =>
      item.date &&
      item.status !== 'Cancelled'
    )
    .map(item => ({
      id: item.id,

      calendarType: 'mini',

      date: item.date,
      start: item.start || '',
      end: item.end || '',

      label: item.eventName || 'Mini Event',

      location: item.location || '',

      booking: {
        ...item,

        occasion: 'Mini Events',

        status: item.status || 'Pending'
      }
    }));

  return [
    ...mainEvents,
    ...miniEvents
  ];
}

function calendarOccasionNames() {
  return [...new Set([
    ...occasionNames(),

    ...calendarEvents()
      .map(event => event.booking.occasion)
      .filter(Boolean),

    'Mini Events'
  ])];
}

const scopedEvents = (scope) =>
  filterByScope(calendarEvents(), scope, today());
function focusCalendar(scope) {
  calendarScope = scope;
  const dates = scopedEvents(scope)
    .map((e) => e.date)
    .filter(Boolean)
    .sort();
  calendarSelected = dates.length ? (scope === 'Completed' ? dates.at(-1) : dates[0]) : today();
  month = new Date(calendarSelected + 'T12:00:00');
  render();
}
const calendarTones = ['#aa6a40', '#8a64b0', '#438878', '#557cb7', '#b77940', '#a45b74'];
function calendarTone(o) {
  if (o === 'Mini Events') {
    return '#168b91';
  }
  return calendarTones[Math.max(0, occasionNames().indexOf(o)) % calendarTones.length];
}
function dateKey(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function moveCalendar(delta) {
  month = new Date(month.getFullYear(), month.getMonth() + delta, 1);
  calendarSelected = dateKey(month.getFullYear(), month.getMonth(), 1);
  render();
}
function calendar() {
  const y = month.getFullYear(),
    m = month.getMonth(),
    first = new Date(y, m, 1).getDay(),
    count = new Date(y, m + 1, 0).getDate(),
    prefix = dateKey(y, m, 1).slice(0, 7),
    todayKey = today(),
    monthName = month.toLocaleDateString('en-GB', {month: 'long', year: 'numeric'});
  // Summary cards: the whole studio for the month on screen, independent of tabs, search and filters.
  const stats = monthStats(calendarEvents(), prefix, todayKey);
  const visible = calendarEvents().filter(
    (e) =>
      e.date &&
      (calendarOccasion === 'All' || e.booking.occasion === calendarOccasion) &&
      matchesRecord(query, e.booking, e.label, e.booking.occasion),
  );
  const monthAll = sortEvents(visible.filter((e) => inMonth(e, prefix)));
  const counts = scopeCounts(monthAll, todayKey);
  const monthEvents = filterByScope(monthAll, calendarScope, todayKey);
  const ev = sortEvents(filterByScope(visible, calendarScope, todayKey));
  const dayEvents = ev.filter((e) => e.date === calendarSelected);
  const selectedLabel = niceDate(calendarSelected);
  const controls = `<div class="tabs calendar-scope" role="group" aria-label="Show events">${SCOPES.map((x) => `<button data-act="calendar-scope" data-id="${x}" class="${calendarScope === x ? 'active' : ''}" aria-pressed="${calendarScope === x}">${x}<small>${counts[x]}</small></button>`).join('')}</div>`;
  const phaseLabel = {upcoming: 'Upcoming', completed: 'Completed'};
  const eventList = monthEvents.length
    ? `<div class="month-events">${monthEvents
        .map((e) => {
          const phase = eventPhase(e, todayKey);
          const d = new Date(e.date + 'T12:00:00');
          return `<button class="month-event is-${phase}" data-act="${e.calendarType === 'mini' ? 'edit-mini-booking' : 'view-booking'}" data-id="${esc(e.booking.id)}" style="--event-tone:${calendarTone(e.booking.occasion)}"><span class="me-date"><b>${d.getDate()}</b><small>${d.toLocaleDateString('en-GB', {weekday: 'short'})}</small></span><span class="me-info"><strong>${esc(e.label)}</strong><span>${esc(e.booking.name)} · ${esc(e.booking.phone || '')}</span></span><span class="me-meta"><span>${icon('clock')} ${esc(e.start || 'Time TBD')}</span><span>${icon('pin')} ${esc(e.location || e.booking.location || 'Location TBD')}</span></span><span class="me-tags"><span class="occasion-pill">${esc(e.booking.occasion)}</span><span class="phase-pill ${phase}">${phaseLabel[phase]}</span></span></button>`;
        })
        .join('')}</div>`
    : `<div class="agenda-empty">${icon('calendar')}<strong>No ${calendarScope === 'All' ? '' : calendarScope.toLowerCase() + ' '}events in ${esc(monthName)}</strong><span>Events appear here automatically when you book them with a date.</span></div>`;
  const grid = Array.from({length: Math.ceil((first + count) / 7) * 7}, (_, i) => {
    const n = i - first + 1;
    if (n < 1 || n > count) return '<div class="calendar-blank" aria-hidden="true"></div>';
    const d = dateKey(y, m, n),
      events = monthEvents.filter((e) => e.date === d);
    return `<div data-act="calendar-day" data-id="${d}" class="studio-day ${events.length ? 'has-events' : ''} ${d === today() ? 'is-today' : ''} ${d === calendarSelected ? 'is-selected' : ''}"><button class="studio-day-number" data-act="calendar-day" data-id="${d}" aria-pressed="${d === calendarSelected}" aria-label="${esc(niceDate(d))}, ${events.length} events"><span>${n}</span>${d === today() ? '<i class="today-dot" aria-hidden="true"></i>' : ''}${events.length ? `<small>${events.length}</small>` : ''}</button><div class="studio-day-events">${events
      .slice(0, 2)
      .map(
        (e) =>
          `<button class="studio-event-chip" style="--event-tone:${calendarTone(e.booking.occasion)}" data-act="${e.calendarType === 'mini' ? 'edit-mini-booking' : 'view-booking'}" data-id="${esc(e.booking.id)}" title="${esc(e.label + ' · ' + e.booking.name + ' · ' + (e.start || 'TBD') + ' · ' + (e.location || 'Location TBD'))}"><i></i><span><b>${esc(e.start || 'TBD')}</b> ${esc(e.label)}</span></button>`,
      )
      .join(
        '',
      )}${events.length > 2 ? `<button class="studio-more" data-act="calendar-day" data-id="${d}">+${events.length - 2} more</button>` : ''}</div></div>`;
  }).join('');
  const agenda = dayEvents.length
    ? dayEvents
        .map(
          (e) =>
            `<button class="agenda-event" data-act="${e.calendarType === 'mini' ? 'edit-mini-booking' : 'view-booking'}" data-id="${esc(e.booking.id)}" style="--event-tone:${calendarTone(e.booking.occasion)}"><span class="agenda-img"><img src="${collectionImage(e.booking.occasion)}" alt=""></span><span class="agenda-info"><small>${esc(e.booking.occasion)} · ${esc(e.start || 'Time TBD')}</small><strong>${esc(e.label)}</strong><span>${esc(e.booking.name)} · ${esc(e.booking.phone || '')}</span><span>${esc(e.location || e.booking.location || 'Location TBD')}</span></span>${icon('arrow')}</button>`,
        )
        .join('')
    : `<div class="agenda-empty">${icon('calendar')}<strong>No events on this date</strong><span>Select another day to see its schedule.</span></div>`;
  return (
    head(
      'SCHEDULE',
      'Studio calendar',
      'Plan your photography sessions and explore your upcoming events.',
      `<div class="record-search-actions">${controls}${searchBox()}</div>`,
    ) +
    `<div class="calendar-summary"><div>${icon('calendar')}<span><small>Events this month</small><strong>${stats.total}</strong></span></div><div>${icon('clock')}<span><small>Upcoming this month</small><strong>${stats.upcoming}</strong></span></div><div>${icon('check')}<span><small>Completed this month</small><strong>${stats.completed}</strong></span></div></div><div class="studio-calendar-layout"><section class="card studio-calendar-card"><div class="studio-calendar-toolbar"><div><span class="eyebrow">MONTHLY SCHEDULE</span><h2>${monthName}</h2></div><div class="studio-calendar-controls"><label><span class="sr-only">Filter by occasion</span><select data-calendar-occasion aria-label="Filter by occasion">${opt(['All', ...calendarOccasionNames()], calendarOccasion)}</select></label>${btn('‹', 'month-prev')}${btn('Today', 'month-now')}${btn('›', 'month-next')}</div></div><div class="studio-calendar-grid">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div class="studio-weekday">${d}</div>`).join('')}${grid}</div><div class="studio-calendar-legend">${calendarOccasionNames()
      .map((o) => `<span><i style="background:${calendarTone(o)}"></i>${esc(o)}</span>`)
      .join(
        '',
      )}</div></section><aside class="card studio-agenda"><div class="agenda-head"><div class="agenda-cover" aria-hidden="true">${icon('camera')}<span>STUDIO SCHEDULE</span></div><span class="eyebrow">DAILY AGENDA</span><h2>${esc(selectedLabel)}</h2><span class="agenda-count">${dayEvents.length} scheduled ${dayEvents.length === 1 ? 'event' : 'events'}</span></div><div class="agenda-timeline">${agenda}</div></aside></div><section class="card month-events-card"><div class="card-head"><h2>${icon('calendar')} ${calendarScope === 'All' ? 'All events' : calendarScope + ' events'} · ${esc(monthName)}</h2><span class="muted">${monthEvents.length} ${monthEvents.length === 1 ? 'event' : 'events'}</span></div>${eventList}</section>`
  );
}
function paymentStatus(b) {
  return paid(b) >= total(b) ? 'Fully paid' : paid(b) > 0 ? 'Partially paid' : 'Unpaid';
}
function payments() {
  let a = newestFirst(state.bookings.filter((b) => matchesRecord(query, b, b.occasion, b.package?.name)));
  return (
    head('BILLING', 'Payments', 'Record payments and view balances per client.') +
    `<section class="card">${filters(['All'])}${a.length ? `<div class="table-wrap"><table><thead><tr><th>Actions</th><th>Client</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>${a.map((b) => `<tr><td>${btn('Manage', 'manage-payment', b.id, 'wallet')}</td><td><b>${esc(b.name)}</b><small>${esc(b.ref)} · ${esc(b.phone || '')}</small></td><td>${money(total(b))}</td><td>${money(paid(b))}</td><td>${money(balance(b))}</td><td>${badge(paymentStatus(b))}</td></tr>`).join('')}</tbody></table></div>` : empty('No payments yet')}</section>`
  );
}
function bills() {
  const rows = newestFirst(state.bookings.filter((b) => matchesRecord(query, b, b.occasion, b.package?.name)));
  return (
    head('DOCUMENTS', 'Bills & receipts', 'Print client booking summaries and individual payment receipts.') +
    card(
      'Client documents',
      filters(['All']) +
        (rows.length
          ? `<div class="table-wrap"><table><thead><tr><th>Client</th><th>Reference</th><th>Balance</th><th>Documents</th></tr></thead><tbody>${rows.map((b) => `<tr><td>${esc(b.name)}<small>${esc(b.phone)}</small></td><td>${esc(b.ref)}</td><td>${money(balance(b))}</td><td><div class="row-actions">${btn('Bill', 'print-bill', b.id, 'print')}${btn('Agreement', 'print-booking', b.id, 'file')}${btn('Receipts', 'manage-payment', b.id, 'wallet')}</div></td></tr>`).join('')}</tbody></table></div>`
          : empty('No matching documents')),
    ) +
    (state.miniBookings.length
      ? card(
          `${icon('spark')} Mini event bills`,
          `<div class="table-wrap"><table><thead><tr><th>Client</th><th>Reference</th><th>Mini event</th><th>Balance</th><th>Documents</th></tr></thead><tbody>${[...state.miniBookings].reverse().map((x) => `<tr><td>${esc(x.name)}<small>${esc(x.phone)}</small></td><td>${esc(x.ref)}</td><td>${esc(x.eventName)}</td><td>${money(miniBalance(x))}</td><td><div class="row-actions">${btn('Bill', 'print-mini-bill', x.id, 'print')}${btn('Payments', 'mini-pay', x.id, 'wallet')}</div></td></tr>`).join('')}</tbody></table></div>`,
        )
      : '')
  );
}
const reportList = () => newestFirst(filterBookings(state.bookings, reportState));
function reportScope() {
  const [from, to] = rangeDates(reportState.range, new Date(), reportState.from, reportState.to);
  const period = reportState.range === 'All time' ? 'All time' : `${from || '…'} to ${to || '…'}`;
  return [
    ['Period', `${period} (${BASIS[reportState.basis].toLowerCase()})`],
    ['Occasion', reportState.occasion],
    ['Status', reportState.status],
  ];
}
function reportControls() {
  const r = reportState;
  const sel = (key, label, items, labels = {}) =>
    `<label class="field"><span>${label}</span><select data-rep="${key}">${items.map((x) => `<option value="${esc(x)}" ${x === r[key] ? 'selected' : ''}>${esc(labels[x] || x)}</option>`).join('')}</select></label>`;
  return `<div class="report-controls"><div class="tabs" role="group" aria-label="Report period">${RANGES.map((x) => `<button type="button" class="${r.range === x ? 'active' : ''}" aria-pressed="${r.range === x}" data-act="report-range" data-id="${x}">${x}</button>`).join('')}</div><div class="report-fields">${r.range === 'Custom' ? `<label class="field"><span>From</span><input type="date" data-rep="from" value="${esc(r.from)}"></label><label class="field"><span>To</span><input type="date" data-rep="to" value="${esc(r.to)}"></label>` : ''}${sel('basis', 'Date based on', Object.keys(BASIS), BASIS)}${sel('occasion', 'Occasion', ['All', ...historicalOccasionNames()])}${sel('status', 'Status', ['All', ...statuses])}<label class="check-row report-pay"><input type="checkbox" data-rep="pay" ${r.pay ? 'checked' : ''}> Include payment columns</label></div></div>`;
}
function reportTable(list) {
  if (!list.length) return empty('No bookings match these filters');
  const pay = reportState.pay;
  return `<div class="table-wrap report-table"><table><thead><tr><th>Booking</th><th>Occasion</th><th>Package</th><th>Event date</th><th>Location</th><th>Status</th><th>Booked on</th>${pay ? '<th>Total</th><th>Paid</th><th>Balance</th>' : ''}</tr></thead><tbody>${list.map((b) => `<tr><td><b>${esc(b.name)}</b><small>${esc(b.ref)} · ${esc(b.phone || '')}</small></td><td>${esc(b.occasion)}</td><td>${esc(b.package?.name || '—')}</td><td>${esc(b.eventDate || '—')}</td><td>${esc(b.location || '—')}</td><td>${badge(b.status)}</td><td>${esc(b.date || '—')}</td>${pay ? `<td>${money(total(b))}</td><td>${money(paid(b))}</td><td>${money(balance(b))}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}
function reports() {
  const list = reportList();
  const sum = summarize(list);
  const pay = reportState.pay;
  const bars = (map, names) =>
    names.map((n) => `<div class="bar-row"><b>${esc(n)}</b><div><i style="width:${sum.count ? ((map[n] || 0) / sum.count) * 100 : 0}%"></i></div><span>${map[n] || 0}</span></div>`).join('');
  return (
    head(
      'STUDIO ACTIVITY',
      'Booking reports',
      'Filter bookings, review the list, then download a CSV for Excel or print a PDF report.',
      `<div class="row-actions">${btn('Download CSV', 'report-csv', '', 'file')}${btn('Print / Save PDF', 'report-print', '', 'print', 'primary')}</div>`,
    ) +
    card('Report filters', reportControls()) +
    `<div class="stats">${stat(sum.count, 'Bookings in report', 'file', `of ${state.bookings.length} total`)}${stat(sum.upcoming, 'Upcoming events', 'calendar', 'Not completed or cancelled')}${stat(sum.byStatus.Completed || 0, 'Completed', 'check')}${stat(sum.byStatus.Cancelled || 0, 'Cancelled', 'clock')}${pay ? stat(money(sum.value), 'Booking value', 'wallet') + stat(money(sum.collected), 'Collected', 'check') + stat(money(sum.outstanding), 'Outstanding', 'clock') : ''}</div>` +
    `<div class="dashboard-middle report-split">${card('Bookings by occasion', bars(sum.byOccasion, [...new Set([...occasionNames(), ...Object.keys(sum.byOccasion)])]))}${card('Booking status', statuses.map((x) => `<div class="event-row">${badge(x)}<b>${sum.byStatus[x] || 0}</b></div>`).join(''))}</div>` +
    card(`Booking list <small class="muted">· newest first · ${list.length} of ${state.bookings.length}</small>`, reportTable(list))
  );
}
function reportPrint() {
  const list = reportList();
  const sum = summarize(list);
  const pay = reportState.pay;
  const pages = paginate(list);
  const now = new Date();
  const cols = `<th>Client</th><th>Occasion</th><th>Package</th><th>Event date</th><th>Status</th>${pay ? '<th class="r">Total</th><th class="r">Balance</th>' : ''}`;
  const rowsHtml = (rows) =>
    `<table class="doc-table"><thead><tr>${cols}</tr></thead><tbody>${rows.map((b) => `<tr><td><b>${esc(b.name)}</b><small>${esc(b.ref)} · ${esc(b.phone || '')}</small></td><td>${esc(b.occasion)}</td><td>${esc(b.package?.name || '—')}</td><td>${esc(b.eventDate || '—')}</td><td>${esc(b.status)}</td>${pay ? `<td class="r">${money(total(b))}</td><td class="r">${money(balance(b))}</td>` : ''}</tr>`).join('')}</tbody></table>`;
  const tiles = [
    [sum.count, 'Bookings'],
    [sum.upcoming, 'Upcoming'],
    [sum.byStatus.Completed || 0, 'Completed'],
    [sum.byStatus.Cancelled || 0, 'Cancelled'],
  ];
  const summary = `<div class="doc-sumgrid">${tiles.map(([n, l]) => `<div><b>${n}</b><span>${l}</span></div>`).join('')}</div>${pay ? `<div class="doc-ledger"><div><span>Booking value</span><b>${money(sum.value)}</b></div><div><span>Collected</span><b>${money(sum.collected)}</b></div><div class="is-due"><span>Outstanding</span><b>${money(sum.outstanding)}</b></div></div>` : ''}`;
  const meta = {ref: 'BOOKING REPORT', date: now.toISOString().slice(0, 10)};
  return pages
    .map(
      (rows, i) =>
        `<article class="doc-page">${printHead('Booking report', meta, 'Studio report')}${i === 0 ? docGrid(reportScope().map(([k, v]) => line(k, v)).join('')) + docSection('Summary', 'chart') + summary : ''}${docSection(i === 0 ? `Bookings (${list.length})` : 'Bookings (continued)', 'file')}${list.length ? rowsHtml(rows) : '<p class="muted">No bookings match these filters.</p>'}${printFooter(i + 1, pages.length)}</article>`,
    )
    .join('');
}
function downloadFile(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function passwordField(label, key, autocomplete) {
  return `<label class="field"><span>${label}</span><div class="pw-input"><input type="password" data-pw="${key}" autocomplete="${autocomplete}" placeholder="${label}"><button type="button" class="pass-eye" data-act="pw-toggle" aria-label="Show ${label.toLowerCase()}" aria-pressed="false">${icon('eye')}</button></div></label>`;
}

function settings() {
  const user = getCurrentUser();

  return (
    head(
      'PREFERENCES',
      'Studio settings',
      'Manage printed contact information, your password and workspace theme.'
    ) +

    card(
      'Business information',
      `
      <div class="form-grid">
        ${field(
          'Studio name',
          'name',
          state.settings.name,
          'text',
          's',
          'maxlength="80"'
        )}

        ${field(
          'Email',
          'email',
          state.settings.email,
          'email',
          's',
          MAIL
        )}

        ${field(
          'Phone numbers',
          'phone',
          state.settings.phone,
          'text',
          's',
          'inputmode="tel" maxlength="80" placeholder="+94 77 123 4567, +94 77 765 4321"'
        )}
      </div>

      ${btn(
        'Save settings',
        'save-settings',
        '',
        'check',
        'primary'
      )}
      `
    ) +

    card(
      'Security',
      `
      <p class="muted">
        Your account is protected by secure
        server-side authentication.
      </p>

      <div class="form-grid pw-grid">
        ${passwordField(
          'Current password',
          'current',
          'current-password'
        )}

        ${passwordField(
          'New password',
          'next',
          'new-password'
        )}

        ${passwordField(
          'Confirm new password',
          'confirm',
          'new-password'
        )}
      </div>

      <div
        class="pw-meter"
        id="pw-meter"
        data-level="0"
        aria-hidden="true"
      >
        <i></i>
        <i></i>
        <i></i>
        <i></i>
      </div>

      <p class="hint" id="pw-hint">
        Use at least ${MIN_LENGTH} characters,
        including uppercase and lowercase letters,
        a number and a special character.
      </p>

      <p
        class="inline-error"
        id="pw-error"
        role="alert"
      ></p>

      ${btn(
        'Update password',
        'change-password',
        '',
        'check',
        'primary'
      )}

      <p class="hint">
        You will need to sign in again after
        changing your password.
      </p>
      `
    ) +

    card(
      'Sign-in email & recovery',
      `
      <p class="muted">
        Sign in with
        <b>${esc(user?.email || 'Unavailable')}</b>.
      </p>

      <div class="form-grid">
        <label class="field">
          <span>Sign-in email</span>

          <input
            type="email"
            value="${esc(user?.email || '')}"
            readonly
          >
        </label>
      </div>

      <p class="hint">
        Contact the system administrator to change
        your sign-in email or recover your account.
      </p>
      `
    ) +

    card(
      'Appearance',
      `
      <p class="muted">
        Theme: ${state.theme}.
        Pick the colour of the sidebar below —
        it is remembered on this device.
      </p>

      ${btn('Switch theme', 'theme', '', 'sun')}

      <h3 class="tone-title">Sidebar colour</h3>

      ${tonePicker()}
      `
    )
  );
}
const stages = ['Information', 'Selected package', 'Contract'];
function packageChoices(b) {
  const available = availablePackages().filter((p) => p.occasion === b.occasion && p.active);
  if (b.package && !available.some((p) => p.id === b.package.id)) available.unshift(b.package);
  return `<section class="package-picker" id="booking-package-picker" tabindex="-1"><div class="picker-heading"><div><h3>Choose a collection *</h3><p class="muted">View the package, customize its contents and events, then select it.</p></div><span class="badge">${available.length} collections</span></div><div class="choice-grid premium-choices">${available.map((p, i) => `<article class="choice premium-choice ${b.package?.id === p.id ? 'chosen' : ''}" style="--delay:${Math.min(i, 8) * 45}ms"><div class="choice-art"><img src="${collectionImage(p.occasion)}" alt=""><span class="choice-icon">${icon('box')}</span>${b.package?.id === p.id ? '<span class="selected-tag">✓ Selected</span>' : ''}</div><div class="choice-body"><small>${esc(p.occasion)}</small><h4>${esc(p.name)}</h4><strong>${money(p.price)}</strong><span class="choice-meta">${p.contents.length} items · ${p.events.length} events</span><button type="button" class="btn ${b.package?.id === p.id ? 'primary' : 'secondary'}" data-act="preview-package" data-id="${esc(p.id)}">${icon('eye')} ${b.package?.id === p.id ? 'Review / customize' : 'View & customize'}</button></div></article>`).join('')}</div>${available.length ? '' : '<p class="hint">No active package for this occasion. Add one in Manage Packages.</p>'}</section>`;
}
function bookingPackagePreview() {
  const v = previewDraft,
    p = v.package;
  return `<div class="preview-selection"><div class="selected-banner preview-banner"><img class="selected-art" src="${collectionImage(p.occasion)}" alt=""><div><div class="eyebrow">${esc(p.occasion)} COLLECTION</div><h2>${esc(p.name)} Package</h2><p>${money(p.price)} · Initial booking ${money(p.deposit)}</p></div></div><p class="hint">Customize for this client only. The original package is not changed. Unchecking items does not automatically change the price.</p><div class="form-split"><section class="inset"><h3>${icon('box')} Package contents</h3>${v.contents.map((c, i) => `<label class="check-row"><input type="checkbox" data-preview-content="${i}" ${c.selected ? 'checked' : ''}><span>${esc(c.label)}</span></label>`).join('')}<div class="inline-add"><input id="preview-new-content" aria-label="Custom content" placeholder="Add custom content">${btn('Add', 'preview-add', 'content', 'plus')}</div></section><section class="inset"><h3>${icon('calendar')} Included events</h3>${v.events.map((e, i) => `<label class="check-row"><input type="checkbox" data-preview-event="${i}" ${e.selected ? 'checked' : ''}><span>${esc(e.label)}</span></label>`).join('')}<div class="inline-add"><input id="preview-new-event" aria-label="Custom event" placeholder="Add custom event">${btn('Add', 'preview-add', 'event', 'plus')}</div></section></div><section class="inset"><h3>Package terms</h3><p>Non-refundable initial booking fee. Four months for album and video finalization; delivery may change due to payment or post-shoot delays.</p><p>Additional sheet: ${money(p.sheet)}${p.extra != null ? ' · Extra pen drive: ' + money(p.extra) : ''}</p>${p.note ? `<p class="warning">${esc(p.note)}</p>` : ''}</section><div class="modal-foot">${btn('Back', 'close-modal')}${btn('Select this package', 'confirm-preview', '', 'check', 'primary')}</div></div>`;
}
function returnToBooking() {
  previewDraft = null;
  modal = 'booking';
  renderModal();
  $('.dialog').scrollTop = previewReturnScroll;
  $('.premium-choice.chosen button')?.focus({preventScroll: true});
}
function bookingEditor() {
  let b = draft;
  const steps = `<div class="steps">${stages.map((s, i) => `<button class="${i === step ? 'active' : i < step ? 'done' : ''}" data-act="step" data-id="${i}" ${i === step ? 'aria-current="step"' : ''}><i>${i < step ? '✓' : i + 1}</i><span>${s}</span></button>`).join('')}</div>`;
  let body = '';
  if (step === 0) {
    body = `<div class="section-label">Client information</div><div class="form-grid">${field('Booking reference', 'ref', b.ref, 'text', 'b', 'readonly')}${field('Booking date', 'date', b.date, 'date')}${select('Occasion', 'occasion', [...new Set([...occasionNames(), ...(state.bookings.some(x => x.id === b.id) ? [b.occasion] : [])])], b.occasion)}${select('Booking status', 'status', statuses, b.status)}<label class="field wide"><span>Existing customer (optional)</span><select data-b="customerId"><option value="">New customer</option>${state.customers.map((c) => `<option value="${esc(c.id)}" ${b.customerId === c.id ? 'selected' : ''}>${esc(c.name + ' · ' + c.phone)}</option>`).join('')}</select></label>${field('Client name *', 'name', b.name, 'text', 'b', NAME)}${field('Phone *', 'phone', b.phone, 'tel', 'b', TEL)}${field('WhatsApp', 'whatsapp', b.whatsapp, 'tel', 'b', TEL)}${field('Email', 'email', b.email, 'email', 'b', MAIL)}${area('Address', 'address', b.address)}</div><div class="section-label">${esc(b.occasion)} information</div><div class="form-grid">${field('Function date *', 'eventDate', b.eventDate, 'date')}${field('Function location & address', 'location', b.location)}${isWedding(b.occasion) ? `${field('Bride shoot location & address', 'brideLocation', b.brideLocation)}${field('Bride shoot start time', 'brideTime', b.brideTime, 'time')}${field('Groom shoot location & address', 'groomLocation', b.groomLocation)}${field('Groom shoot start time', 'groomTime', b.groomTime, 'time')}${field('Reception location', 'receptionLocation', b.receptionLocation)}${field('Reception time (max. 2.5 hours)', 'receptionTime', b.receptionTime, 'time')}` : ''}${field('Function start time', 'start', b.start, 'time')}${field('Function end time', 'end', b.end, 'time')}${field('Photography start time', 'photoStart', b.photoStart, 'time')}${field('Photography end time', 'photoEnd', b.photoEnd, 'time')}${area('Additional services / instructions', 'additional', b.additional)}</div><div class="section-label">Payment details</div>${packageChoices(b)}${b.package ? paymentEditor(b) : '<p class="hint">Select the collection to enter payment details.</p>'}`;
  }
  if (step === 1) {
    body = `<div class="section-label">Selected package details</div><p class="muted">Untick any contents or events the client does not need. Changes apply to this booking only.</p>${b.package ? `<div class="selected-banner"><img class="selected-art" src="${collectionImage(b.occasion)}" alt=""><div><div class="eyebrow">SELECTED COLLECTION</div><h2>${esc(b.occasion + ' ' + b.package.name)}</h2><p>Original price ${money(b.package.price)} · Agreed price ${money(b.price)} · Initial booking ${money(b.package.deposit)}</p></div></div>${b.package.note ? `<div class="warning">${esc(b.package.note)}</div>` : ''}<div class="form-split"><section class="inset"><h3>${icon('box')} Package contents</h3>${b.contents.map((c, i) => `<label class="check-row"><input type="checkbox" data-content="${i}" ${c.selected ? 'checked' : ''}><span>${esc(c.label)}</span></label>`).join('')}${btn('Add custom content', 'add-content', '', 'plus')}</section><section class="inset" id="included-event-fields" tabindex="-1"><h3>${icon('calendar')} Included events</h3>${b.events.map((e, i) => `<label class="check-row"><input type="checkbox" data-event-check="${i}" ${e.selected ? 'checked' : ''}><span>${esc(e.label)}</span></label>`).join('')}${btn('Add custom event', 'add-event', '', 'plus')}<p class="muted">${b.events.filter((e) => e.selected).length} of ${b.events.length} selected</p></section></div>${albumPicker(b)}<div class="section-label">Selected event schedules</div>${b.events.map((e, i) => (e.selected ? `<section class="inset event-form"><h3>${esc(e.label)}</h3><div class="form-grid">${field('Date', i + '.date', e.date, 'date', 'ev')}${field('Location', i + '.location', e.location, 'text', 'ev')}${field('Start time', i + '.start', e.start, 'time', 'ev')}${field('End time', i + '.end', e.end, 'time', 'ev')}</div></section>` : '')).join('')}${area('Customization notes', 'notes', b.notes)}<p class="hint">Deselected events are recorded in the printed agreement. Price is not automatically reduced.</p>` : empty('Choose a package to continue')}`;
  }
  if (step === 2) {
    body = `<div class="section-label">Agreement & consent</div><div class="warning">Confirm the booking fee policy with the client. The original form states 40%; a package may specify a fixed deposit. The original form also contains occasion-specific wording.</div><div class="form-grid"><label class="field wide"><span>Booking fee policy</span><select data-b="termMode"><option value="" ${!b.termMode ? 'selected' : ''}>Not selected (original contract wording)</option><option value="contract" ${b.termMode === 'contract' ? 'selected' : ''}>Original contract — 40% / 30% / final balance</option><option value="poster" ${b.termMode === 'poster' ? 'selected' : ''}>Package deposit — ${money(b.package?.deposit)} (addendum)</option></select></label></div>${terms(b.package, b.termMode === 'poster' ? 'poster' : 'contract').map((t, i) => `<section class="agreement-clause"><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></section>`).join('')}<fieldset class="consent-radio"><legend>Facebook photos & video</legend>${['Yes', 'No'].map((v) => `<label><input type="radio" name="facebook-consent" data-b="consent" value="${v}" ${b.consent === v ? 'checked' : ''}> ${v}</label>`).join('')}</fieldset><div class="form-grid">${field('Client signature / typed name', 'clientSignature', b.clientSignature)}${field('Date', 'clientDate', b.clientDate, 'date')}${field('Proprietor signature / typed name', 'ownerSignature', b.ownerSignature)}${field('Date', 'ownerDate', b.ownerDate, 'date')}</div><p class="hint">Leave signatures blank for handwritten signing. Typed names are not verified digital signatures.</p><details class="review-details"><summary>Preview all 3 printable pages</summary><div class="preview-paper">${agreement(b)}</div></details>`;
  }
  const editing = state.bookings.some((x) => x.id === b.id);
  return (
    `<div class="booking-mast"><div><img class="mast-logo" src="./art/susi-logo-black.png" alt="SUSI"><small>PHOTOGRAPHY</small></div><h1>${[esc(b.occasion) + ' booking', 'Selected package', 'Contract'][step]}<small>${['INFORMATION FORM', 'PACKAGE DETAILS', 'CONTRACT FORM'][step]}</small></h1></div>` +
    steps +
    `<div class="wizard-content">${body}</div><div class="modal-foot wizard-foot">${step ? btn('Back', 'step', '' + (step - 1)) : btn('Cancel', 'close-modal')}<div class="row-actions">${editing && step < 2 ? btn('Save changes', 'save-quick', '', 'check', 'primary') : ''}${step === 2 ? btn(editing ? 'Save changes' : 'Save booking', 'save-booking', '', 'check', 'primary') + btn('Save & print', 'save-print', '', 'print', editing ? 'secondary' : 'primary') : btn(step === 0 ? 'Continue to package' : 'Continue to contract', 'step', '' + (step + 1), 'arrow', editing ? 'secondary' : 'primary')}</div></div>`
  );
}
function paymentEditor(b) {
  return `<div class="form-grid">${field('Collection price (agreed)', 'price', b.price, 'number')}${field('Travel & accommodation charges', 'travel', b.travel, 'number')}${field('Photography location charges', 'locationFee', b.locationFee, 'number')}${field('Additional service charges', 'extraFee', b.extraFee, 'number')}</div><div class="installment-summary"><span>1st payment <b id="sum-first">${money(b.payments[0]?.amount)}</b></span><span>2nd payment <b id="sum-second">${money(b.payments[1]?.amount)}</b></span></div><div class="summary" tabindex="-1"><div><small>Grand total</small><strong id="sum-total">${money(total(b))}</strong></div><div><small>Total paid</small><strong id="sum-paid">${money(paid(b))}</strong></div><div><small>Balance due</small><strong id="sum-balance">${money(balance(b))}</strong></div></div><div class="section-label">Payments ${btn('Add payment', 'add-payment', '', 'plus')}</div>${b.payments.length ? b.payments.map((p, i) => `<div class="inset installment"><div class="section-label">${paymentLabel(i + 1)} ${btn('Remove', 'remove-payment', i, 'trash', 'secondary danger')}</div><div class="form-grid">${field('Amount', i + '.amount', p.amount, 'number', 'pay')}${field('Date', i + '.date', p.date, 'date', 'pay')}${select('Method', i + '.method', ['Cash', 'Bank transfer', 'Card', 'Cheque', 'Other'], p.method, 'pay')}${field('Reference / notes', i + '.ref', p.ref, 'text', 'pay')}</div>${modal === 'payment' ? btn('Print receipt', 'print-receipt', i, 'print') : ''}</div>`).join('') : empty('No installments recorded')}`;
}
function packageEditor() {
  const p = packageDraft;
  const money = (label, key, value, hint = '') =>
    `<label class="field"><span>${label}</span><div class="money-input"><i>Rs.</i><input type="number" min="0" step="0.01" inputmode="decimal" data-p="${key}" value="${esc(value)}" placeholder="0"></div>${hint ? `<small class="hint">${hint}</small>` : ''}</label>`;
  const list = (label, key, value, hint, ic) =>
    `<label class="field pkg-list"><span>${icon(ic)} ${label}</span><textarea data-p="${key}" rows="7" placeholder="${hint}">${esc(value)}</textarea><small class="hint">One item per line.</small></label>`;
  const editing = state.packages.some((x) => x.id === p.id);
  return `<div class="pkg-editor"><div class="pkg-hero"><span class="pkg-hero-ico">${icon('box')}</span><div><h3>${editing ? 'Edit package' : 'Create a new package'}</h3><p>${editing ? 'Changes apply to new bookings. Existing bookings keep the package they were booked with.' : 'Choose the occasion, set the prices, then list what the client receives.'}</p></div></div>
<section class="pkg-section"><h4><b>1</b> Basics</h4><div class="form-grid pkg-basics">${select('Occasion', 'occasion', occasionNames(), p.occasion, 'p')}${field('Package name *', 'name', p.name, 'text', 'p', 'maxlength="60" placeholder="e.g. Gold"')}${select('Status', 'active', ['Active', 'Inactive'], p.active ? 'Active' : 'Inactive', 'p')}</div></section>
<section class="pkg-section"><h4><b>2</b> Pricing</h4><div class="form-grid pkg-prices">${money('Collection price *', 'price', p.price)}${money('Initial booking payment', 'deposit', p.deposit, 'Non-refundable, paid to reserve the date.')}${money('Additional album sheet', 'sheet', p.sheet)}${money('Extra pen drive', 'extra', p.extra ?? '', 'Leave blank if not offered.')}</div></section>
<section class="pkg-section"><h4><b>3</b> What is included</h4><div class="pkg-two">${list('Package contents', 'contents', p.contents.join('\n'), '01 Photographer\n01 Videographer\n12×24 album …', 'box')}${list('Included events', 'events', p.events.join('\n'), 'Wedding Function\nPost Shoot', 'calendar')}</div></section>
<div class="modal-foot">${btn('Cancel', 'close-modal')}${btn('Save package', 'save-package', '', 'check', 'primary')}</div></div>`;
}
function packageView(p, printing = false) {
  return `<div class="lux-package"><aside class="package-cover" style="--cover:url('${collectionImage(p.occasion)}')"><div class="cover-brand"><img src="./art/susi-logo-white.png" alt="SUSI"><span>Photography</span></div><div class="cover-medallion"><span class="cover-emblem">${icon('box')}</span><i></i><img src="${collectionImage(p.occasion)}" alt=""></div><div class="cover-caption"><span>${esc(p.occasion.toUpperCase())} COLLECTION</span><h2>${esc(p.name)}</h2></div></aside><div class="package-detail"><div class="package-top"><div><div class="eyebrow">${esc(p.occasion)} · ${badge(p.active ? 'Active' : 'Inactive')}</div><h1>${esc(p.name)} <em>Package</em></h1></div><div class="price-plaque"><div><small>Package price</small><strong>${money(p.price)}</strong></div><div><small>Initial booking</small><strong>${money(p.deposit)}</strong></div></div></div><div class="form-split"><section class="inset lux-inset"><h3>${icon('box')} Package contents</h3><ul class="checklist">${p.contents.map((x) => `<li>${icon('check')}${esc(x)}</li>`).join('')}</ul></section><section class="inset lux-inset"><h3>${icon('calendar')} Included events</h3><ul class="checklist">${p.events.map((x) => `<li>${icon('check')}${esc(x)}</li>`).join('')}</ul></section></div><section class="inset lux-inset terms-inset"><h3>${icon('file')} Package terms</h3><p>Non-refundable initial booking fee. Four months for album and video finalization; delivery may change due to payment or post-shoot delays.</p><div class="charge-pills"><span>Additional sheet <b>${money(p.sheet)}</b></span>${p.extra != null ? `<span>Extra pen drive <b>${money(p.extra)}</b></span>` : ''}</div></section>${printing ? '' : `<div class="modal-foot package-view-actions">${btn('Edit package', 'edit-package', p.id, 'edit')}${btn('Print / Save PDF', 'print-package', p.id, 'print', 'primary')}</div>`}</div></div>`;
}
function packagePrint(p) {
  const list = (items) => items.map((x) => `<div class="doc-check"><i>✓</i><span>${esc(x)}</span></div>`).join('');
  const head = {ref: p.occasion.toUpperCase() + ' COLLECTION', date: new Date().toISOString().slice(0, 10)};
  return `<article class="doc-page doc-package">${printHead(p.name + ' package', head, 'Package sheet')}<div class="doc-banner"><img src="${collectionImage(p.occasion)}" alt=""><div><small>${esc(p.occasion)} collection</small><h2>${esc(p.name)}</h2><p><span>Package price <b>${money(p.price)}</b></span><span>Initial booking <b>${money(p.deposit)}</b></span></p></div></div>${p.note ? `<p class="doc-notes">${esc(p.note)}</p>` : ''}<div class="doc-columns"><section><h3>${icon('box')} Package contents</h3>${list(p.contents)}</section><section><h3>${icon('calendar')} Included events</h3>${list(p.events)}</section></div><section class="doc-term"><h3>Package terms</h3><p>Non-refundable initial booking fee. Four months for album and video finalization; delivery may change due to payment or post-shoot delays.</p><p>Additional album sheet: <b>${money(p.sheet)}</b>${p.extra != null ? ` · Extra pen drive video: <b>${money(p.extra)}</b>` : ''}</p></section>${printFooter()}</article>`;
}
function customerEditor() {
  let c = customerDraft;
  return `<div class="form-grid">${field('Client name *', 'name', c.name, 'text', 'c', NAME)}${field('Phone *', 'phone', c.phone, 'tel', 'c', TEL)}${field('WhatsApp', 'whatsapp', c.whatsapp, 'tel', 'c', TEL)}${field('Email', 'email', c.email, 'email', 'c', MAIL)}${area('Address', 'address', c.address, 'c')}</div><div class="modal-foot">${btn('Cancel', 'close-modal')}${btn('Save customer', 'save-customer', '', 'check', 'primary')}</div>`;
}
/* ---------- Printable documents (agreement, bill, receipt) ---------- */
const docField = (k, v, cls = '') =>
  `<div class="doc-field ${cls}"><b>${k}</b><span>${esc(v || '—')}</span></div>`;
const line = (k, v) => docField(k, v, k.toLowerCase() === 'balance due' ? 'is-balance' : '');
const docSection = (title, ic) => `<h2 class="doc-section">${icon(ic)}<span>${title}</span></h2>`;
const docGrid = (html) => `<div class="doc-grid">${html}</div>`;
function printHead(title, b, kicker = 'Studio document') {
  return `<header class="doc-head"><div class="doc-brand"><img class="doc-logo" src="./art/susi-logo-black.png" alt="SUSI"><em>Photography</em></div><div class="doc-title"><small>${esc(kicker)}</small><h1>${esc(title)}</h1><p><b>${esc(b.ref)}</b>${b.date ? `<i></i>${esc(b.date)}` : ''}</p></div></header>`;
}
function printFooter(pageNo = 0, pageTotal = 0) {
  return `<footer class="doc-foot"><span>${icon('camera')} ${esc(state.settings.name)}</span><span>${icon('mail')} ${esc(state.settings.email)}</span><span>${icon('phone')} ${esc(state.settings.phone)}</span>${pageNo ? `<span class="doc-page-no">Page ${pageNo} of ${pageTotal}</span>` : ''}</footer>`;
}
const docTerm = (t) => `<section class="doc-term"><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></section>`;
/** Clauses, Facebook consent, signature lines and sign-off — shared by the booking agreement and the blank form. */
function contractBody(clauses, b) {
  const radio = (v) => `<span class="doc-radio ${b.consent === v ? 'on' : ''}"></span> ${v.toUpperCase()}`;
  return `${clauses.map(docTerm).join('')}<section class="doc-consent"><h3>Facebook photos &amp; video</h3><p>${radio('Yes')} ${radio('No')}</p></section><div class="doc-signatures"><div><span>${esc(b.clientSignature)}</span><i></i><small>Client’s signature</small><small>Date: ${esc(b.clientDate || '................................')}</small></div><div><span>${esc(b.ownerSignature)}</span><i></i><small>Proprietor’s signature</small><small>Date: ${esc(b.ownerDate || '................................')}</small></div></div><p class="doc-sign-brand">SUSI PHOTOGRAPHY</p>`;
}
/** The blank client contract (Contract Form page and downloadable PDF). */
function originalContract() {
  const blank = {ref: 'BLANK FORM', date: '', consent: '', clientSignature: '', ownerSignature: '', clientDate: '', ownerDate: ''};
  return `<article class="doc-page doc-original">${printHead('Client contract', blank, 'Photography services agreement')}${contractBody(terms(null, 'contract'), blank)}${printFooter()}</article>`;
}
function agreement(b) {
  // Always print the studio's original contract wording; never a stored or reworded copy.
  const clauses = terms(b.package, b.termMode === 'poster' ? 'poster' : 'contract');
  const hidden = ['delivery and additional charges', 'agreed package payment policy — addendum'];
  const core = clauses.filter((t) => !hidden.includes(t.title.toLowerCase()));
  const extras = clauses.filter((t) => !core.includes(t));
  const term = docTerm;
  const check = (x, noun) =>
    `<div class="doc-check ${x.selected ? '' : 'is-off'}"><i>${x.selected ? '✓' : ''}</i><span>${esc(x.label)}${x.selected ? '' : ' (excluded)'}</span></div>`;
  const weddingFields = isWedding(b.occasion)
    ? line('Bride shoot location & address', b.brideLocation) +
      line('Bride shoot start time', b.brideTime) +
      line('Groom shoot location & address', b.groomLocation) +
      line('Groom shoot start time', b.groomTime) +
      line('Reception location', b.receptionLocation) +
      line('Reception time (max. 2.5 hours)', b.receptionTime)
    : '';
  const scheduleRows = b.events
    .filter((e) => e.selected)
    .map(
      (e) =>
        `<tr><td>${esc(e.label)}</td><td>${esc(e.date || 'TBD')}</td><td>${esc([e.start, e.end].filter(Boolean).join(' – ') || 'TBD')}</td><td>${esc(e.location || 'TBD')}</td></tr>`,
    )
    .join('');
  const page1 = `<article class="doc-page">${printHead(b.occasion + ' booking', b, 'Information form')}${docSection('Client information', 'users')}${docGrid(line('Client name', b.name) + line('Function date', b.eventDate) + line('Phone', b.phone) + line('WhatsApp', b.whatsapp) + line('Email', b.email) + line('Address', b.address))}${docSection(esc(b.occasion) + ' information', 'calendar')}${docGrid(line('Function location & address', b.location) + weddingFields + line('Function start / end', [b.start, b.end].filter(Boolean).join(' – ')) + line('Photography start / end', [b.photoStart, b.photoEnd].filter(Boolean).join(' – ')) + line('Additional services', b.additional))}${docSection('Payment details · ' + esc(b.package?.name || ''), 'wallet')}${paymentLines(b)}${printFooter(1, 3)}</article>`;
  const page2 = `<article class="doc-page">${printHead('Selected package', b, 'Package details')}<div class="doc-banner"><img src="${collectionImage(b.occasion)}" alt=""><div><small>${esc(b.occasion)} collection</small><h2>${esc(b.package?.name || '—')}</h2><p><span>Original price <b>${money(b.package?.price)}</b></span><span>Agreed price <b>${money(b.price)}</b></span></p></div></div><div class="doc-columns"><section><h3>${icon('box')} Package contents</h3>${b.contents.map((c) => check(c)).join('')}</section><section><h3>${icon('calendar')} Included events</h3>${b.events.map((e) => check(e)).join('')}</section></div>${b.album ? `<div class="doc-album">${safeImage(b.album.image) ? `<img src="${safeImage(b.album.image)}" alt="">` : ''}<div><small>Selected album</small><b>${esc(b.album.name)}</b><span>${esc(albumMeta(b.album)) || ''}</span></div></div>` : ''}${docSection('Event schedule', 'calendar')}<table class="doc-table"><thead><tr><th>Event</th><th>Date</th><th>Time</th><th>Location</th></tr></thead><tbody>${scheduleRows}</tbody></table>${docSection('Customization notes', 'edit')}<p class="doc-notes">${esc(b.notes || 'None')}</p>${extras.map(term).join('')}${printFooter(2, 3)}</article>`;
  const page3 = `<article class="doc-page">${printHead('Contract', b, 'Photography services agreement')}${contractBody(core, b)}${printFooter(3, 3)}</article>`;
  return page1 + page2 + page3;
}
function paymentLines(b) {
  const summary = [
    ['Collection price', money(b.price)],
    ['Travel & accommodation', money(b.travel)],
    ['Location charges', money(b.locationFee)],
    ['Additional service charges', money(b.extraFee)],
  ]
    .map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`)
    .join('');
  return `<div class="doc-ledger">${summary}<div class="is-total"><span>Grand total</span><b>${money(total(b))}</b></div><div><span>Total paid</span><b>${money(paid(b))}</b></div><div class="is-due"><span>Balance due</span><b>${money(balance(b))}</b></div></div>${b.payments.length ? `<table class="doc-table"><thead><tr><th>Payment</th><th>Date</th><th>Method</th><th>Amount</th></tr></thead><tbody>${b.payments.map((p, i) => `<tr><td>${paymentLabel(i + 1)}</td><td>${esc(p.date)}</td><td>${esc(p.method)}</td><td>${money(p.amount)}</td></tr>`).join('')}</tbody></table>` : ''}`;
}
function printDoc(html, opts = {}) {
  const root = $('#print-area');
  root.innerHTML = html;
  const images = [...(root.querySelectorAll?.('img') || [])];
  const pending = images.filter((im) => !im.complete);
  const go = () => {
    paginateSheets(root, opts); // opts.fit: shrink to the sheet; otherwise a heading never stays alone at the bottom
    window.print();
  };
  // wait for images AND web fonts, so the measured heights are the final ones
  Promise.all([...pending.map((im) => im.decode().catch(() => {})), document.fonts?.ready]).then(go);
}
/** Show a document inside a dialog preview, split into A4 sheets the same way the printout is. */
function showSheets(el, html) {
  el.innerHTML = html;
  const run = () => paginateSheets(el, {fit: true});
  const pending = [...(el.querySelectorAll?.('img') || [])].filter((im) => !im.complete);
  Promise.all([...pending.map((im) => im.decode().catch(() => {})), document.fonts?.ready]).then(run);
}
function renderModal() {
  const oldScroll = $('.dialog')?.scrollTop || 0;
  let title = '',
    content = '',
    wide = true;
  let p = state.packages.find((p) => p.id === selectedId),
    b = state.bookings.find((b) => b.id === selectedId);
  if (modal === 'occasion-edit') {
    title = occasionDraft.original ? 'Edit occasion' : 'Add occasion';
    wide = false;
    content = `<div class="occasion-form">${field('Occasion name *', 'name', occasionDraft.name, 'text', 'occasion', 'maxlength="60" placeholder="e.g. Anniversary"')}<label class="occasion-upload"><img src="${occasionDraft.image || (Object.hasOwn(collectionAssets, occasionDraft.original) ? './collections/' + collectionAssets[occasionDraft.original] + '.webp' : './art/agreement-satin.webp')}" alt="Occasion image preview"><span>${icon('camera')} Upload occasion image<small>PNG, JPEG or WebP · resized automatically</small></span><input type="file" id="occasion-upload" accept="image/png,image/jpeg,image/webp"></label>${occasionDraft.image ? btn('Use default image', 'clear-occasion-image', '', 'trash') : ''}</div><div class="modal-foot">${btn('Cancel', 'close-modal')}${btn('Save occasion', 'save-occasion', '', 'check', 'primary')}</div>`;
  } else if (modal === 'booking-package-preview') {
    title = 'Review & customize package';
    content = bookingPackagePreview();
  } else if (modal === 'profile') {
    title = 'My profile';
    content = profileEditor();
    wide = false;
  } else if (modal === 'booking') {
    title = 'New / edit booking';
    content = bookingEditor();
  } else if (modal === 'package-edit') {
    title = 'Package details';
    content = packageEditor();
  } else if (modal === 'package-view' && p) {
    title = 'View package';
    content = packageView(p);
  } else if (modal === 'customer') {
    title = 'Customer details';
    content = customerEditor();
    wide = false;
  } else if (modal === 'view-booking' && b) {
    title = 'Booking agreement';
    content = `<div class="preview-paper">${agreement(b)}</div><div class="modal-foot">${btn('Close', 'close-modal')}${btn('Print / Save PDF', 'print-booking', b.id, 'print', 'primary')}</div>`;
  } else if (modal === 'reminders') {
    title = 'Today & tomorrow';
    content = remindersView();
    wide = false;
  } else if (modal === 'trash-view') {
    title = 'Deleted record';
    content = trashDetailView(selectedId);
    wide = ['booking', 'miniBooking', 'package'].includes((state.trash || []).find((t) => t.id === selectedId)?.type);
  } else if (modal === 'album-edit' && albumDraft) {
    title = albumDraft.original ? 'Edit album' : 'Add album';
    content = albumEditor();
    wide = false;
  } else if (modal === 'mini-event' && miniDraft) {
    title = miniDraft.original ? 'Edit mini event' : 'Add mini event';
    content = miniEventEditor();
    wide = false;
  } else if (modal === 'mini-booking' && miniBookingDraft) {
    title = miniBookingDraft.created ? 'Edit mini booking' : 'Book a mini event';
    content = miniBookingEditor();
    wide = false;
  } else if (modal === 'mini-payment' && miniPayDraft) {
    title = 'Mini event payments';
    content = miniPaymentEditor();
    wide = false;
  } else if (modal === 'payment') {
    title = 'Manage payments';
    content =
      paymentEditor(draft) +
      `<div class="modal-foot">${btn('Cancel', 'close-modal')}${btn('Save payment changes', 'save-payment', '', 'check', 'primary')}</div>`;
  } else return;
  const dialog = $('.dialog');
  const kind = modal;
  if (dialog && dialog.dataset.kind === kind) {
    // Same dialog, new content (a selection changed): swap the body in place, no flash or re-animation.
    const active = document.activeElement;
    const sel = active && active.closest?.('.dialog') ? focusSelector(active) : '';
    const caret = active?.selectionStart ?? null;
    dialog.querySelector('.dialog-head h2').textContent = title;
    dialog.querySelector('.dialog-body').innerHTML = content;
    dialog.scrollTop = oldScroll;
    paginatePreviews(dialog);
    const again = sel && $(sel);
    if (again) {
      again.focus({preventScroll: true});
      if (caret !== null && again.setSelectionRange) try { again.setSelectionRange(caret, caret); } catch { /* not a text input */ }
    }
    return;
  }
  $('#modal').innerHTML =
    `<div class="modal-backdrop"><section role="dialog" aria-modal="true" aria-label="${title}" data-kind="${kind}" class="dialog ${modal === 'booking' ? 'booking-dialog' : modal === 'package-view' ? 'package-dialog' : ''} ${wide ? 'wide-dialog' : ''}"><header class="dialog-head"><div><div class="eyebrow">SUSI STUDIO WORKSPACE</div><h2>${title}</h2></div>${btn('', 'close-modal', '', 'close', 'icon-btn')}</header><div class="dialog-body">${content}</div></section></div>`;
  document.body.classList.add('modal-open');
  $('.dialog').scrollTop = oldScroll;
  paginatePreviews($('.dialog'));
}
function paginatePreviews(scope) {
  // dialog previews show the booking agreement: always exactly its three sheets, compacted to fit
  for (const el of scope?.querySelectorAll?.('.preview-paper') || []) {
    const pending = [...el.querySelectorAll('img')].filter((im) => !im.complete);
    paginateSheets(el, {fit: true});
    if (pending.length || document.fonts?.status === 'loading')
      Promise.all([...pending.map((im) => im.decode().catch(() => {})), document.fonts?.ready]).then(() => paginateSheets(el, {fit: true}));
  }
}
/** A selector that finds the same control again after its container was rebuilt. */
function focusSelector(el) {
  if (el.id) return `#${el.id}`;
  for (const [k, v] of Object.entries(el.dataset || {})) return `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`;
  return '';
}
function openModal(m, id = '') {
  modal = m;
  selectedId = id;
  renderModal();
  $('.dialog').scrollTop = 0;
}
function closeModal() {
  previewDraft = null;
  occasionDraft = null;
  modal = '';
  $('#modal').innerHTML = '';
  document.body.classList.remove('modal-open');
}
function clearInline(target) {
  if (!target?.classList) return;
  const box =
    target.closest?.('.field,.package-picker,.consent-radio,.inset,.summary,.occasion-upload,.inline-add') ||
    target;
  box.classList.remove('invalid-field');
  box.querySelector?.('.inline-error')?.remove();
  target.removeAttribute?.('aria-invalid');
}
function inlineError(selector, message, atStep = step) {
  if (modal === 'booking' && step !== atStep) {
    step = atStep;
    renderModal();
  }
  const target = $(selector);
  if (!target) return false;
  const box =
    target.closest?.('.field,.package-picker,.consent-radio,.inset,.summary,.occasion-upload,.inline-add') ||
    target;
  box.classList?.add('invalid-field');
  target.setAttribute?.('aria-invalid', 'true');
  if (box.querySelector) {
    box.querySelector('.inline-error')?.remove();
    const error = document.createElement('small');
    error.className = 'inline-error';
    error.textContent = message;
    error.setAttribute('role', 'alert');
    box.append(error);
  }
  target.scrollIntoView?.({behavior: 'smooth', block: 'center'});
  (target.matches?.('input,select,textarea,button,[tabindex]')
    ? target
    : target.querySelector?.('input,button,select')
  )?.focus({preventScroll: true});
  return false;
}
function validateBooking(i) {
  const b = draft;
  const bad = (key, msg, at = 0) => (msg ? inlineError(`[data-b="${key}"]`, msg, at) || true : false);
  const checks = [
    ['name', nameError(b.name, 'client name')],
    ['phone', phoneError(b.phone, true)],
    ['whatsapp', phoneError(b.whatsapp)],
    ['email', emailError(b.email)],
    ['eventDate', dateError(b.eventDate, true).replace('Select a date.', 'Select the function date.')],
    ['date', dateError(b.date)],
    ['end', timeOrderError(b.start, b.end, 'Function end time')],
    ['photoEnd', timeOrderError(b.photoStart, b.photoEnd, 'Photography end time')],
  ];
  for (const [key, msg] of checks) if (bad(key, msg)) return false;
  if (!b.package) return inlineError('#booking-package-picker', 'Select a package to continue.', 0);
  if (!validatePayment(b, true)) return false;
  if (i >= 1 && !b.events.some((e) => e.selected))
    return inlineError('#included-event-fields', 'Select at least one event.', 1);
  if (i >= 1)
    for (const [n, e] of b.events.entries()) {
      if (!e.selected) continue;
      const msg = dateError(e.date) || timeOrderError(e.start, e.end, 'End time');
      if (msg) return inlineError(`[data-ev="${n}.${dateError(e.date) ? 'date' : 'end'}"]`, `${e.label}: ${msg}`, 1);
    }
  if (i >= 2 && !['Yes', 'No'].includes(b.consent))
    return inlineError('.consent-radio', 'Select Yes or No.', 2);
  return true;
}
function validatePayment(b, inline = false) {
  const fail = (selector, msg) => (inline ? inlineError(selector, msg, 0) : (notify(msg), false));
  for (const k of ['price', 'travel', 'locationFee', 'extraFee'])
    if (!Number.isFinite(Number(b[k])) || Number(b[k]) < 0)
      return fail(`[data-b="${k}"]`, 'Enter a valid non-negative amount.');
  for (const [i, p] of b.payments.entries()) {
    if (!Number.isFinite(Number(p.amount)) || Number(p.amount) <= 0)
      return fail(`[data-pay="${i}.amount"]`, 'Enter a payment greater than zero.');
    if (!p.date) return fail(`[data-pay="${i}.date"]`, 'Select a payment date.');
  }
  if (paid(b) > total(b)) return fail('.summary', 'Payments cannot exceed the grand total.');
  return true;
}

function updateSummary() {
  if (!draft) return;
  for (let [k, v] of [
    ['total', total(draft)],
    ['paid', paid(draft)],
    ['balance', balance(draft)],
    ['first', draft.payments[0]?.amount || 0],
    ['second', draft.payments[1]?.amount || 0],
  ]) {
    let el = $('#sum-' + k);
    if (el) el.textContent = money(v);
  }
}
const splitLines = (v) =>
  v
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
/* Occasion collections: scroll sideways with the mouse wheel or by dragging (no visible scrollbar). */
document.addEventListener(
  'wheel',
  (e) => {
    const row = e.target.closest?.('.collection-grid');
    if (!row || row.scrollWidth <= row.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    row.scrollLeft += e.deltaY;
    e.preventDefault();
  },
  {passive: false},
);
{
  let drag = null;
  document.addEventListener('pointerdown', (e) => {
    const row = e.pointerType === 'mouse' && e.button === 0 ? e.target.closest?.('.collection-grid') : null;
    if (row && row.scrollWidth > row.clientWidth) drag = {row, x: e.clientX, left: row.scrollLeft, moved: false};
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      drag.row.classList.add('is-dragging');
    }
    if (drag.moved) drag.row.scrollLeft = drag.left - dx;
  });
  const end = () => {
    if (drag?.moved) {
      const row = drag.row;
      setTimeout(() => row.classList.remove('is-dragging'), 0);
    }
    drag = null;
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
}
document.addEventListener('beforeinput', (e) => {
  const t = e.target;
  if (t?.getAttribute?.('inputmode') !== 'tel' || e.inputType?.startsWith('delete') || !e.data) return;
  const ok = t.maxLength === 80 ? /^[\d+\-()\s,;/]*$/ : /^[\d+\-()\s]*$/;
  if (!ok.test(e.data)) {
    e.preventDefault();
    t.classList?.add('input-rejected');
    setTimeout(() => t.classList?.remove('input-rejected'), 700);
  }
});
document.addEventListener('input', (e) => {
  let t = e.target,
    d = t.dataset;
  clearInline(t);
  if (t.getAttribute?.('inputmode') === 'tel') {
    // Phone fields never accept letters: keep digits, + - ( ) and spaces (the studio contact line also allows , ; /).
    const allowed = t.maxLength === 80 ? /[^\d+\-()\s,;/]/g : /[^\d+\-()\s]/g;
    if (allowed.test(t.value)) {
      t.value = t.value.replace(allowed, '');
      t.classList?.add('input-rejected');
      setTimeout(() => t.classList?.remove('input-rejected'), 700);
    }
  }
  if (d.forgot === 'next') $('#forgot-meter')?.setAttribute('data-level', t.value ? Math.max(1, strength(t.value)) : 0);
  if (d.toneColor !== undefined) {
    // live preview while the colour wheel is dragged; saved on 'change'
    state.sidebar = normalizeTone(t.value);
    applySidebar();
    return;
  }
  if (d.pw !== undefined) {
    // Settings → Security: live strength meter, clear any previous error.
    if (d.pw === 'next') $('#pw-meter')?.setAttribute('data-level', t.value ? Math.max(1, strength(t.value)) : 0);
    const error = $('#pw-error');
    if (error) error.textContent = '';
    return;
  }
  if (d.pay !== undefined || ['price', 'travel', 'locationFee', 'extraFee'].includes(d.b))
    clearInline($('.summary'));
  if (t.id === 'search') {
    query = t.value;
    tablePage = 1;
    render();
    let f = $('#search');
    f.focus();
    f.setSelectionRange(query.length, query.length);
    return;
  }
  if (d.b !== undefined && draft && (t.type !== 'radio' || t.checked)) {
    let k = d.b;
    draft[k] = t.type === 'number' ? Number(t.value) : t.value;
    if (['eventDate', 'start', 'end', 'location'].includes(k)) {
      let m = draft.events.find((x) => x.label.endsWith('Function')) || draft.events[0];
      if (m) m[k === 'eventDate' ? 'date' : k] = t.value;
    }
    updateSummary();
  }
  if (d.ev !== undefined && draft) {
    let [i, k] = d.ev.split('.');
    draft.events[i][k] = t.value;
    if (draft.events[i] === (draft.events.find((x) => x.label.endsWith('Function')) || draft.events[0]))
      draft[k === 'date' ? 'eventDate' : k] = t.value;
  }
  if (d.pay !== undefined && draft) {
    let [i, k] = d.pay.split('.');
    draft.payments[i][k] = t.type === 'number' ? Number(t.value) : t.value;
    updateSummary();
  }
  if (d.term !== undefined && draft) draft.terms[d.term].text = t.value;
  if (d.p !== undefined && packageDraft) {
    let k = d.p;
    packageDraft[k] = ['contents', 'events'].includes(k)
      ? splitLines(t.value)
      : k === 'active'
        ? t.value === 'Active'
        : t.type === 'number'
          ? k === 'extra' && t.value === ''
            ? null
            : Number(t.value)
          : t.value;
  }
  if (d.c !== undefined && customerDraft) customerDraft[d.c] = t.value;
  if (d.me !== undefined && miniDraft) miniDraft[d.me] = t.value;
  if (d.al !== undefined && albumDraft) {
    albumDraft[d.al] = t.value;
    return;
  }
  if (d.mb !== undefined && miniBookingDraft) {
    miniBookingDraft[d.mb] = t.type === 'number' ? (t.value === '' ? '' : Number(t.value)) : t.value;
    if (d.mb === 'eventId') {
      const m = miniById(t.value);
      if (m) Object.assign(miniBookingDraft, {eventName: m.name, price: m.price, items: itemsFromEvent(m)});
      renderModal();
    } else if (['price', 'extra'].includes(d.mb)) {
      const total = $('#mb-total');
      if (total) total.textContent = money(miniTotal(miniBookingDraft));
    }
  }
  if (d.mi !== undefined && miniBookingDraft) {
    miniBookingDraft.items[Number(d.mi)].included = t.checked;
    t.closest?.('.check')?.classList.toggle('is-off', !t.checked);
  }
  if (d.mp !== undefined && miniPayDraft) {
    const [i, k] = d.mp.split('.');
    miniPayDraft.payments[i][k] = t.type === 'number' ? Number(t.value) : t.value;
    updateMiniSummary();
  }
  if (d.s !== undefined) state.settings[d.s] = t.value;
  if (d.occasion !== undefined && occasionDraft) occasionDraft[d.occasion] = t.value;
  if (d.profile !== undefined && profileDraft) profileDraft[d.profile] = t.value;
});
document.addEventListener(
  'toggle',
  (e) => {
    if (e.target.matches?.('.review-details') && e.target.open && draft)
      showSheets(e.target.querySelector('.preview-paper'), agreement(draft));
  },
  true,
);
/** Check a contact field as soon as the user leaves it, so mistakes show before Save. */
const LIVE_RULES = {
  name: (v, scope) => nameError(v, scope === 'profile' ? 'display name' : scope === 's' ? 'studio name' : 'client name'),
  phone: (v, scope) => (scope === 's' ? phoneListError(v) : phoneError(v, scope !== 'profile')),
  whatsapp: (v) => phoneError(v),
  email: (v, scope) => emailError(v, scope === 's'),
};
document.addEventListener('focusout', (e) => {
  const t = e.target;
  const d = t?.dataset;
  if (!d || !t.closest?.('.dialog, .main-content')) return;
  const scope = ['b', 'c', 'profile', 's', 'mb'].find((k) => d[k] !== undefined);
  const rule = scope && LIVE_RULES[d[scope]];
  if (!rule) return;
  clearInline(t);
  const msg = rule(t.value, scope);
  if (!msg) return;
  const box = t.closest('.field') || t;
  box.classList.add('invalid-field');
  t.setAttribute('aria-invalid', 'true');
  const error = document.createElement('small');
  error.className = 'inline-error';
  error.textContent = msg;
  error.setAttribute('role', 'alert');
  box.append(error);
});
document.addEventListener('change', async (e) => {
  let t = e.target,
    d = t.dataset;
  clearInline(t);
  if (d.album !== undefined && t.name === 'album-choice' && (draft || miniBookingDraft)) {
    const x = albumById(d.album);
    const target = modal === 'mini-booking' && miniBookingDraft ? miniBookingDraft : draft;
    target.album = x ? albumSnapshot(x) : null;
    renderModal();
    return;
  }
  if (t.id === 'album-image' && albumDraft) {
    const file = t.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) {
      notify('Choose a PNG, JPG or WebP picture under 12 MB.');
      return;
    }
    try {
      albumDraft.image = await fitImage(file, 800);
      renderModal();
    } catch {
      notify('That picture could not be read. Try another one.');
    }
    return;
  }
  if (t.id === 'profile-photo' && profileDraft) {
    const file = t.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > 8 * 1024 * 1024) {
      notify('Choose a PNG, JPG or WebP picture under 8 MB.');
      return;
    }
    try {
      profileDraft.photo = await squarePhoto(file, 256);
      renderModal();
    } catch {
      notify('That picture could not be read. Try another one.');
    }
    return;
  }
  if (d.statusId !== undefined) {
    const target = state.bookings.find(
      x => x.id === d.statusId
    );

    const next = t.value;

    if (
      !target ||
      !statuses.includes(next) ||
      target.status === next
    ) {
      return;
    }

    if (
      next === 'Cancelled' &&
      !(await confirmAction('Cancel this booking?'))
    ) {
      render();
      return;
    }

    await serverWrite(t, async () => {
      if (!target.packageId) {
        throw new Error(
          'Migrate this local booking first.'
        );
      }

      await bookingService.updateStatus(
        target.id,
        next
      );

      await finishWrite(
        'Booking status saved'
      );
    });

    return;
  }
  if (d.rep !== undefined) {
    reportState[d.rep] = t.type === 'checkbox' ? t.checked : t.value;
    render();
    return;
  }
  if (d.toneColor !== undefined) {
    state.sidebar = normalizeTone(t.value);
    save();
    applySidebar();
    syncTonePickers();
    return;
  }
  if (d.calendarOccasion !== undefined) {
    calendarOccasion = t.value;
    render();
    return;
  }
  if (d.previewContent !== undefined && previewDraft) {
    previewDraft.contents[d.previewContent].selected = t.checked;
    return;
  }
  if (d.previewEvent !== undefined && previewDraft) {
    previewDraft.events[d.previewEvent].selected = t.checked;
    return;
  }
  if (t.id === 'occasion-upload' && t.files?.[0] && occasionDraft) {
    const pending = occasionDraft;
    const f = t.files[0];
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) {
      inlineError('#occasion-upload', 'Choose a PNG, JPEG or WebP image.');
      return;
    }
    try {
      const bm = await createImageBitmap(f);
      const cv = document.createElement('canvas');
      const scale = Math.min(1, 840 / bm.width, 600 / bm.height);
      cv.width = Math.max(1, Math.round(bm.width * scale));
      cv.height = Math.max(1, Math.round(bm.height * scale));
      cv.getContext('2d').drawImage(bm, 0, 0, cv.width, cv.height);
      const data = cv.toDataURL('image/webp', 0.78);
      bm.close?.();
      if (occasionDraft === pending && modal === 'occasion-edit') {
        pending.image = data;
        renderModal();
      }
    } catch {
      if (occasionDraft === pending) inlineError('#occasion-upload', 'Could not open this image.');
    }
    return;
  }
  if (d.content !== undefined) {
    draft.contents[d.content].selected = t.checked;
    return;
  }
  if (d.eventCheck !== undefined) {
    draft.events[d.eventCheck].selected = t.checked;
    renderModal();
    return;
  }
  if (d.b === 'occasion') {
    if (draft.package?.occasion !== draft.occasion) {
      draft.package = null;
      draft.contents = [];
      draft.events = [];
      draft.terms = [];
      draft.termMode = '';
      draft.price = 0;
    }
    renderModal();
  }
  if (d.b === 'customerId' && t.value) {
    let c = state.customers.find((c) => c.id === t.value);
    if (c) {
      for (let k of ['name', 'phone', 'whatsapp', 'email', 'address']) draft[k] = c[k];
      renderModal();
    }
  }
  if (d.b === 'consent' && t.checked) {
    renderModal();
  }
  if (d.b === 'termMode') {
    draft.terms = t.value ? terms(draft.package, t.value) : [];
    renderModal();
  }
});
let loginPending = false;

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'login-form') {
    e.preventDefault();

    if (loginPending) return;

    const email = $('[data-login=u]').value.trim();
    const password = $('[data-login=p]').value;

    if (!email) {
      return loginError(
        'Enter your email address.',
        '[data-login=u]'
      );
    }

    if (emailError(email, true)) {
      return loginError(
        'Enter a valid email address.',
        '[data-login=u]'
      );
    }

    if (!password) {
      return loginError(
        'Enter your password.',
        '[data-login=p]'
      );
    }

    const rememberEmail = $('[data-login=r]')?.checked;
    const submitButton = e.target.querySelector(
      'button[type="submit"]'
    );

    loginPending = true;

    if (submitButton) {
      submitButton.disabled = true;
    }

    try {
      const user = await login(email, password);

      if (user.role !== 'admin') {
        await logout();

        return loginError(
          'Administrator access is required.'
        );
      }

      try {
        if (rememberEmail) {
          localStorage.setItem(REMEMBER_KEY, email);
        } else {
          localStorage.removeItem(REMEMBER_KEY);
        }
      } catch {
        /* Private mode: nothing to remember */
      }

      loginNotice = '';
      logged = true;

      state.profile = {
        ...getProfile(),
        name: user.fullName,
        email: user.email,
        role: user.role,
        prevLogin: getProfile().lastLogin,
        lastLogin: new Date().toISOString(),
      };

      save();

      collapsed = window.innerWidth < 800;

      render();

      notify('Signed in successfully');
await loadCustomersFromBackend();
    } catch (error) {
      logged = false;

      loginError(
        error.message ||
        'Unable to sign in. Please try again.'
      );

    } finally {
      loginPending = false;

      if (submitButton) {
        submitButton.disabled = false;
      }
    }

  } else if (e.target.id === 'forgot-form') {
    e.preventDefault();

    loginError(
      'Password recovery is currently unavailable. Please contact the system administrator.',
      '[data-forgot=email]'
    );
  }
});
/** Inline sign-in error: stays in the panel, shakes it, and returns focus to the password. */
function loginError(text, focusSelector = '[data-login=p]') {
  const box = $('#login-error');
  if (box) {
    box.querySelector?.('span') && (box.querySelector('span').textContent = text);
    box.classList.add('show');
  }
  $('.lux-ok')?.remove();
  const panel = $('.lux-panel');
  panel?.classList.remove('shake');
  if (panel) void panel.offsetWidth;
  panel?.classList.add('shake');
  const target = $(focusSelector);
  if (target) {
    if (focusSelector === '[data-login=p]') target.value = '';
    target.focus();
  }
}
document.addEventListener('keydown', (e) => {
  if (!logged && e.target?.dataset?.login === 'p' && e.getModifierState) $('#login-caps')?.classList.toggle('show', e.getModifierState('CapsLock'));
  if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
    if (modal) {
      const close = $('.dialog-head [data-act=close-modal]');
      close?.click();
    } else if (profileOpen) {
      profileOpen = false;
      render();
      $('.profile-trigger')?.focus();
    } else if (toneOpen) {
      toneOpen = false;
      render();
      $('[data-act=tone-menu]')?.focus();
    }
  }
});
document.addEventListener('click', async (e) => {
  let t = e.target.closest('[data-act]');
  if (profileOpen && !e.target.closest('.profile-wrap')) {
    profileOpen = false;
    $('.profile-menu')?.remove();
    $('.profile-trigger')?.setAttribute('aria-expanded', 'false');
  }
  if (toneOpen && !e.target.closest('.palette-wrap')) {
    toneOpen = false;
    $('.tone-menu')?.remove();
    $('[data-act=tone-menu]')?.setAttribute('aria-expanded', 'false');
  }
  if (!t || writing) return;
  let a = t.dataset.act,
    id = t.dataset.id;
  let p = state.packages.find((x) => x.id === id),
    b = state.bookings.find((x) => x.id === id);
  switch (a) {
    case 'login-forgot':
    case 'login-back':
      loginView = a === 'login-forgot' ? 'forgot' : 'login';
      loginNotice = '';
      render();
      $(loginView === 'forgot' ? '[data-forgot=email]' : '[data-login=u]')?.focus();
      break;
    case 'password-toggle': {
      const f = $('[data-login=p]');
      const show = f.type === 'password';
      f.type = show ? 'text' : 'password';
      t.setAttribute('aria-pressed', String(show));
      t.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      break;
    }
    case 'print-package':
      if (p) printDoc(packagePrint(p));
      break;
    case 'nav': {
      route(id);

      if (id === 'Deleted Records') {
        await loadCustomersFromBackend();
      }
      break;
    }
    case 'report-range':
      if (RANGES.includes(id)) {
        reportState.range = id;
        render();
      }
      break;
    case 'report-csv':
      downloadFile(`SUSI-booking-report-${today()}.csv`, toCsv(reportList(), reportState.pay), 'text/csv;charset=utf-8');
      notify('Report saved as CSV');
      break;
    case 'report-print':
      if (!reportList().length) notify('No bookings match these filters.');
      else printDoc(reportPrint());
      break;
    case 'tone-menu':
      toneOpen = !toneOpen;
      profileOpen = false;
      render();
      $('[data-act=tone-menu]')?.focus();
      break;
    case 'sidebar-tone':
      state.sidebar = normalizeTone(id);
      save();
      applySidebar();
      syncTonePickers();
      break;
    case 'profile-menu':
      toneOpen = false;
      profileOpen = !profileOpen;
      render();
      $('.profile-trigger')?.focus();
      break;
    case 'profile-edit':
      profileOpen = false;
      profileDraft = getProfile();
      render();
      openModal('profile');
      break;
    case 'save-profile': {
      for (const [key, msg] of [
        ['name', nameError(profileDraft.name, 'display name')],
        ['email', emailError(profileDraft.email)],
        ['phone', phoneError(profileDraft.phone)],
      ])
        if (msg) {
          inlineError(`[data-profile="${key}"]`, msg);
          return;
        }
      state.profile = {
        ...getProfile(),
        name: profileDraft.name.trim(),
        role: (profileDraft.role || '').trim() || 'Studio Administrator',
        email: profileDraft.email.trim(),
        phone: (profileDraft.phone || '').trim(),
        photo: profileDraft.photo || '',
      };
      if (save()) {
        closeModal();
        render();
        notify('Profile saved');
      }
      break;
    }
    case 'dash-period':
      if (periods.includes(id)) {
        dashboardPeriod = id;
        render();
      }
      break;
    case 'set-theme':
      if (['light', 'dark'].includes(id)) {
        state.theme = id;
        save();
        render();
      }
      break;
    case 'contracts':
      route('Bookings');
      notify('Select the print action beside a booking to print its contract.');
      break;
    case 'category':
      route('Manage Packages');
      filter = id;
      render();
      break;
    case 'fullscreen':
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await (document.documentElement.requestFullscreen?.() ?? document.documentElement.webkitRequestFullscreen?.());
      } catch {
        notify('Full screen is not available here. Press F11 on your keyboard instead.');
      }
      break;
    case 'stats-scroll':
      $('.dash-stats')?.scrollBy({left: Number(id) * 320, behavior: 'smooth'});
      break;
    case 'theme': {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      save();
      if (!logged) {
        // Login screen: flip the theme in place so typed values and focus are untouched.
        document.documentElement.dataset.theme = state.theme;
        const dark = state.theme === 'dark';
        t.setAttribute('aria-checked', String(dark));
        t.setAttribute('data-tooltip', `Switch to ${dark ? 'light' : 'dark'} mode`);
        break;
      }
      render();
      $('.theme-switch')?.classList.add('switching');
      break;
    }
    case 'toggle-side': {
      collapsed = !collapsed;
      $('.shell')?.classList.toggle('collapsed', collapsed);
      const toggle = $('.sidebar-toggle');
      if (toggle) {
        toggle.setAttribute('aria-expanded', String(!collapsed));
        toggle.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
        toggle.setAttribute('data-tooltip', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
      }
      break;
    }
   case 'logout':
  if (!(await confirmAction('Sign out of the studio workspace?'))) break;

  profileOpen = false;

  try {
    await logout();
    notify('Logged out successfully');
  } catch (error) {
    notify('Signed out locally. Server logout could not be confirmed.');
  } finally {
    backendReady = false;
    logged = false;
    closeModal();
    render();
  }

  break;
    case 'filter':
      filter = id;
      tablePage = 1;
      render();
      break;
    case 'prev-page':
      tablePage = Math.max(1, tablePage - 1);
      render();
      break;
    case 'next-page':
      tablePage = Math.min(Number(id), tablePage + 1);
      render();
      break;
    case 'overview-stat':
      if (id === 'customers') route('Customers');
      else if (id === 'minis' || id === 'miniup') route('Mini Events');
      else if (id === 'bookings' || id === 'pending') {
        route('Bookings');
        if (id === 'pending') {
          filter = 'Pending';
          render();
        }
      } else if (id === 'upcoming' || id === 'completed') {
        route('Calendar');
        focusCalendar(id === 'upcoming' ? 'Upcoming' : 'Completed');
      }
      break;
    case 'calendar-scope':
      if (SCOPES.includes(id)) {
        calendarScope = id;
        render();
      }
      break;
    case 'new-occasion':
      occasionDraft = {original: '', name: '', image: ''};
      openModal('occasion-edit');
      break;
    case 'edit-occasion':
      if (occasionNames().includes(id)) {
        occasionDraft = {
          original: id,
          name: id,
          image:
            Object.hasOwn(state.occasionImages || {}, id) || Object.hasOwn(collectionAssets, id)
              ? collectionImage(id)
              : '',
        };
        openModal('occasion-edit', id);
      }
      break;
    case 'clear-occasion-image':
      if (occasionDraft) {
        occasionDraft.image = '';
        renderModal();
      }
      break;
    case 'save-occasion': {
  if (!occasionDraft || t.disabled) break;

  const { original, image } = occasionDraft;
  const name = occasionDraft.name.trim();

  if (
    !name ||
    name.length > 60 ||
    name.toLowerCase() === 'all' ||
    occasionNames().some(
      (o) =>
        o !== original &&
        o.toLowerCase() === name.toLowerCase()
    )
  ) {
    inlineError(
      '[data-occasion="name"]',
      'Enter a unique occasion name (up to 60 characters).'
    );

    break;
  }

  await catalogWrite(t, async () => {
    const existing = original
      ? backendOccasion(original)
      : null;



    const payload = {
      name,
      is_wedding: original
        ? isWedding(original)
        : name.toLowerCase() === 'wedding',
      is_active: existing?.is_active !== false,
    };

    const response = existing
      ? await occasionService.update(
          existing.id,
          payload
        )
      : await occasionService.create(payload);

    const row = response.data;

    if (!row?.id) {
      throw new Error('Invalid occasion response.');
    }

    state.backendOccasions ||= [];

    state.backendOccasions =
      state.backendOccasions.filter(
        (o) => o.id !== row.id
      );

    const cloudImage = await uploadCatalogImage(
      'occasions', row, image
    );

    state.backendOccasions.push(row);

    state.occasions = [
      ...new Set([
        ...state.occasions.filter(
          (o) => o !== original
        ),
        row.name,
      ]),
    ];

    state.weddingOccasions = (
      state.weddingOccasions || []
    ).filter((o) => o !== original);

    if (row.is_wedding) {
      state.weddingOccasions.push(row.name);
    }

    if (original && original !== row.name) {
      state.packages = state.packages.map((p) =>
        p.occasion === original
          ? { ...p, occasion: row.name }
          : p
      );

      state.bookings = state.bookings.map((b) =>
        b.occasion === original
          ? { ...b, occasion: row.name }
          : b
      );
    }

    state.occasionImages ||= {};

    if (original) {
      delete state.occasionImages[original];
    }

    if (image) {
      Object.defineProperty(
        state.occasionImages,
        row.name,
        {
          value: cloudImage,
          enumerable: true,
          writable: true,
          configurable: true,
        }
      );
    }

    save();
    closeModal();
    render();

    notify('Occasion saved successfully');
  });

  break;
}
    case 'delete-occasion': {
      if (!occasionNames().includes(id)) break;

      await catalogWrite(t, async () => {
        const existing = backendOccasion(id);

        if (!existing) {
          notify('Cannot find this occasion on the server.');
          return;
        }

        const confirmed = await confirmAction(
          'Move this occasion to Deleted Records? ' +
          'Associated packages will be hidden from new bookings. ' +
          'Existing bookings, payments and contracts will be preserved.'
        );

        if (!confirmed) return;

        await occasionService.remove(existing.id);

        await synchronizeStudio();

        if (filter === id) filter = 'All';

        if (calendarOccasion === id) {
          calendarOccasion = 'All';
        }

        render();

        notify('Occasion deleted successfully');
      });

      break;
    }

    case 'occasion-package':
  route('Manage Packages');
  filter = id;
  render();
  
    case 'new-package':
      if (!occasionNames().length) {
        occasionDraft = {original: '', name: '', image: ''};
        openModal('occasion-edit');
        break;
      }
      packageDraft = {
        id: uid(),
        occasion: occasionNames().includes(filter) ? filter : occasionNames()[0],
        name: '',
        price: 0,
        deposit: 0,
        sheet: 0,
        extra: null,
        contents: [],
        events: [],
        image: '',
        active: true,
        note: '',
        source: '',
      };
      openModal('package-edit');
      break;
    case 'edit-package':
      if (p) {
        packageDraft = structuredClone(p);
        openModal('package-edit', id);
      }
      break;
    case 'view-package':
      openModal('package-view', id);
      break;
   case 'save-package': {
  const x = packageDraft;

  if (!x || t.disabled) break;

  if (!x.name.trim()) {
    inlineError('[data-p="name"]', 'Enter a package name.');
    break;
  }

  if (!Number.isFinite(x.price) || x.price <= 0) {
    inlineError('[data-p="price"]', 'Enter a price above zero.');
    break;
  }

  if (
    !Number.isFinite(x.deposit) ||
    x.deposit < 0 ||
    x.deposit > x.price
  ) {
    inlineError('[data-p="deposit"]', 'Enter a valid deposit.');
    break;
  }

  if (
    [x.sheet, x.extra ?? 0].some(
      (v) => !Number.isFinite(v) || v < 0
    )
  ) {
    notify('Enter valid non-negative prices.');
    break;
  }

  if (!x.contents.length || !x.events.length) {
    notify('Add at least one content item and one event.');
    break;
  }

  await catalogWrite(t, async () => {
    const existing = state.packages.find(
      (row) => row.id === x.id
    );



    const occasion = await ensureBackendOccasion(
      x.occasion
    );

    const payload = {
      occasion_id: occasion.id,
      name: x.name.trim(),
      price: Number(x.price),
      description: x.description || '',

      is_active: x.active !== false,

      details: {
        deposit: Number(x.deposit),
        sheet: Number(x.sheet),
        extra: x.extra ?? null,
        contents: x.contents,
        events: x.events,
      },
    };

    const response = existing?.occasionId
      ? await packageService.update(x.id, payload)
      : await packageService.create(payload);

    const row = response.data;

    if (!row?.id) {
      throw new Error('Invalid package response.');
    }

    const record = {
      ...structuredClone(x),

      id: row.id,
      occasionId: occasion.id,
      name: row.name,
      price: Number(row.price),
      active: row.is_active !== false,
      isActive: row.is_active !== false,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };

    state.packages = state.packages.filter(
      (p) => p.id !== x.id
    );

    state.packages.push(record);

    closeModal();
    render();

    notify('Package saved successfully');
  });

  break;
}
    case 'reminders':
      openModal('reminders');
      break;
    case 'view-trash':
      openModal('trash-view', id);
      break;
    case 'new-album':
      albumDraft = {original: '', id: uid(), name: '', size: '', sheets: '', finish: '', image: ''};
      openModal('album-edit');
      break;
    case 'edit-album': {
      const x = albumById(id);
      if (!x) break;
      albumDraft = {original: x.id, ...structuredClone(x)};
      openModal('album-edit');
      break;
    }
    case 'album-image-clear':
      if (albumDraft) {
        albumDraft.image = '';
        renderModal();
      }
      break;
   case 'save-album': {
  if (!albumDraft || t.disabled) break;

  const nm = nameError(
    albumDraft.name,
    'album name'
  );

  if (nm) {
    inlineError('[data-al="name"]', nm);
    break;
  }

  await catalogWrite(t, async () => {
    const existing = state.albums.find(
      (row) => row.id === albumDraft.id
    );



    const payload = {
      name: albumDraft.name.trim(),
      size: (albumDraft.size || '').trim(),
      sheets: (albumDraft.sheets || '').trim(),
      finish: albumDraft.finish || '',
    };

    const response = existing && Object.hasOwn(existing,'imageKey')
      ? await albumService.update(existing.id, payload)
      : await albumService.create(payload);

    const row = response.data;

    if (!row?.id) {
      throw new Error('Invalid album response.');
    }

    const record = {
      id: row.id,
      name: row.name,
      size: row.size || '',
      sheets: row.sheets || '',
      finish: row.finish || '',

      image: await uploadCatalogImage('albums', row, albumDraft.image),
      imageKey: row.image_key || null,
    };

    state.albums = state.albums.filter(
      (x) => x.id !== albumDraft.id
    );

    state.albums.push(record);

    closeModal();
    render();

    notify('Album saved successfully');
  });

  break;
}
    case 'delete-album': {
  const album = albumById(id);

  if (!album || t.disabled) break;

  await catalogWrite(t, async () => {
    if (!Object.hasOwn(album, 'imageKey')) {
      notify('Cannot delete a local-only album until migration.');
      return;
    }

    const confirmed = await confirmAction(
      'Delete this album? Existing bookings retain their saved copy.'
    );

    if (!confirmed) return;

    await albumService.remove(id);

    state.albums = state.albums.filter(
      (row) => row.id !== id
    );

    save();
    render();

    notify('Album moved to Deleted records');
  });

  break;
}
    case 'goto-albums':
      closeModal();
      route('Albums');
      render();
      break;
    case 'trash-filter':
      trashFilter = id;
      render();
      break;
    case 'restore-trash': {
      await serverWrite(t, async () => {
        await restoreRecord(id);
        render();
        notify('Record restored');
      });
      break;
    }
    case 'restore-trash-close': {
      await serverWrite(t, async () => {
        await restoreRecord(id);
        closeModal();
        render();
        notify('Record restored');
      });
      break;
    }
    case 'purge-trash':
      if (id.startsWith('server:')) break;
      if (await confirmAction('Delete this record forever? This cannot be undone.')) {
        purge(state, id);
        save();
        render();
        notify('Deleted forever');
      }
      break;
    case 'empty-trash': {
      const n = (state.trash || []).filter((x) => trashFilter === 'All' || x.type === trashFilter).length;
      if (n && (await confirmAction(`Delete ${n} record${n === 1 ? '' : 's'} forever? This cannot be undone.`))) {
        emptyTrash(state, trashFilter);
        trashFilter = 'All';
        save();
        render();
        notify('Deleted records emptied');
      }
      break;
    }
    case 'delete-package': {
  if (!p || t.disabled) break;

  await catalogWrite(t, async () => {
    if (!p.occasionId) {
      notify('Cannot delete a local-only package until migration.');
      return;
    }

    const confirmed = await confirmAction(
      'Delete this package? Existing bookings retain their saved copy.'
    );

    if (!confirmed) return;

    await packageService.remove(id);

    state.packages = state.packages.filter(
      (row) => row.id !== id
    );

    save();
    render();

    notify('Package moved to Deleted records');
  });

  break;
}
    case 'new-booking':
      if (!occasionNames().length) {
        occasionDraft = {original: '', name: '', image: ''};
        openModal('occasion-edit');
        break;
      }
      draft = newBooking();
      draft.occasion = occasionNames()[0];
      step = 0;
      openModal('booking');
      break;
    case 'edit-booking':
      if (b) {
        draft = structuredClone(b);
        step = 0;
        openModal('booking', id);
      }
      break;
    case 'step': {
      let next = Number(id);
      if (next > step) {
        if (!validateBooking(step)) break;
        next = Math.min(next, step + 1);
      }
      step = next;
      renderModal();
      $('.dialog').scrollTop = 0;
      break;
    }
    case 'preview-package': {
      if (!draft) break;
      const chosen = draft.package?.id === id;
      const source = chosen ? draft.package : p;
      if (!source) break;
      previewReturnScroll = $('.dialog').scrollTop;
      previewDraft = {
        package: structuredClone(source),
        contents: chosen
          ? structuredClone(draft.contents)
          : source.contents.map((label) => ({label, selected: true})),
        events: chosen
          ? structuredClone(draft.events)
          : source.events.map((label) => ({
              label,
              selected: true,
              date: '',
              start: '',
              end: '',
              location: '',
            })),
      };
      modal = 'booking-package-preview';
      renderModal();
      $('.dialog').scrollTop = 0;
      break;
    }
    case 'preview-add': {
      if (!previewDraft) break;
      const f = $('#preview-new-' + id),
        label = f.value.trim();
      if (!label) {
        inlineError('#preview-new-' + id, 'Enter a name.');
        break;
      }
      if (id === 'content') previewDraft.contents.push({label, selected: true});
      else previewDraft.events.push({label, selected: true, date: '', start: '', end: '', location: ''});
      renderModal();
      $('#preview-new-' + id)?.focus({preventScroll: true});
      break;
    }
    case 'confirm-preview': {
      if (!previewDraft) break;
      if (!previewDraft.events.some((e) => e.selected)) {
        inlineError('.preview-selection .form-split section:last-child', 'Select at least one event.');
        break;
      }
      if (draft.package?.id !== previewDraft.package.id) applyPackage(draft, previewDraft.package);
      draft.contents = structuredClone(previewDraft.contents);
      draft.events = structuredClone(previewDraft.events);
      let main = draft.events.find((e) => e.label.endsWith('Function')) || draft.events[0];
      if (main) {
        main.date = draft.eventDate;
        main.start = draft.start;
        main.end = draft.end;
        main.location = draft.location;
      }
      returnToBooking();
      break;
    }
    case 'add-content': {
      let v = await askName('Additional content name');
      if (v?.trim()) {
        draft.contents.push({label: v.trim(), selected: true});
        renderModal();
      }
      break;
    }
    case 'add-event': {
      let v = await askName('Additional event name');
      if (v?.trim()) {
        draft.events.push({label: v.trim(), selected: true, date: '', start: '', end: '', location: ''});
        renderModal();
      }
      break;
    }
    case 'add-payment':
      draft.payments.push({id: uid(), amount: '', date: today(), method: 'Cash', ref: ''});
      renderModal();
      break;
    case 'remove-payment':
      if (await confirmAction('Remove this payment entry?')) {
        draft.payments.splice(Number(id), 1);
        renderModal();
      }
      break;
    case 'save-quick':
      await serverWrite(
        t,
        () => commitBooking(false, true)
      );
      break;

    case 'save-booking':
      await serverWrite(
        t,
        () => commitBooking()
      );
      break;

    case 'save-print':
      await serverWrite(
        t,
        () => commitBooking(true)
      );
      break;
    case 'view-booking':
      openModal('view-booking', id);
      break;
    case 'print-booking':
      if (b) printDoc(agreement(b), {fit: true}); // always exactly three sheets
      break;
    case 'delete-booking': {
      if (!b) break;

      if (!b.packageId) {
        if (
          await confirmAction(
            'Move this old local booking to Deleted Records?'
          )
        ) {
          moveToTrash(state, 'booking', id);
          save();
          render();
        }
      } else if (
        await confirmAction(
          'Cancel this server booking? Its payment history will be retained.'
        )
      ) {
        await serverWrite(t, async () => {
          await bookingService.updateStatus(
            id,
            'Cancelled'
          );

          await finishWrite(
            'Booking cancelled'
          );
        });
      }
      break;
    }
    case 'manage-payment':
      if (b) {
        draft = structuredClone(b);
        openModal('payment', id);
      }
      break;
    case 'save-payment': {
      if (draft && validatePayment(draft)) {
        await serverWrite(
          t,
          () => savePaymentDraft('booking', draft)
        );
      }
      break;
    }
    case 'print-bill':
      if (b)
        printDoc(
          `<article class="doc-page">${printHead('Client bill', b, 'Billing')}${docGrid(line('Client', b.name) + line('Package', b.occasion + ' ' + b.package?.name))}${docSection('Payment summary', 'wallet')}${paymentLines(b)}${printFooter()}</article>`,
        );
      break;
    case 'print-receipt': {
      let q = draft.payments[Number(id)];
      if (!printablePayments('booking',draft)) { notify('Save payments before printing.'); break; }
      if (q && q.receiptNumber && validatePayment(draft))
        printDoc(
          `<article class="doc-page">${printHead('Payment receipt', draft, 'Receipt')}${docGrid(line('Client', draft.name) + line('Payment', paymentLabel(Number(id) + 1)) + line('Payment date', q.date) + line('Method', q.method) + line('Reference', q.ref) + line('Amount received', money(q.amount)) + line('Total paid', money(paid(draft))) + line('Balance due', money(balance(draft))))}${printFooter()}</article>`,
        );
      break;
    }
   case 'new-customer':
  customerDraft = {
    id: '',
    name: '',
    phone: '',
    email: '',
    whatsapp: '',
    address: '',
  };

  openModal('customer');
  break;

case 'edit-customer': {
  const customer = state.customers.find(
    (c) => c.id === id
  );

  if (!customer) {
    notify('Customer not found.');
    break;
  }

  customerDraft = structuredClone(customer);

  openModal('customer', id);
  break;
}

case 'save-customer': {
  if (!customerDraft || t.disabled || writing || !backendReady) break;

  for (const [key, msg] of [
    [
      'name',
      nameError(customerDraft.name, 'client name'),
    ],
    [
      'phone',
      phoneError(customerDraft.phone, true),
    ],
    [
      'whatsapp',
      phoneError(customerDraft.whatsapp),
    ],
    [
      'email',
      emailError(customerDraft.email),
    ],
  ]) {
    if (msg) {
      inlineError(`[data-c="${key}"]`, msg);
      return;
    }
  }

  t.disabled = true;

  try {
    const editing = Boolean(customerDraft.id);

    const customer = editing
      ? await customerService.update(
          customerDraft.id,
          customerDraft
        )
      : await customerService.create(
          customerDraft
        );

    if (!customer.id) {
      throw new Error('Invalid customer response.');
    }

    if (editing) {
      state.customers = state.customers.map(
        (c) =>
          c.id === customerDraft.id
            ? customer
            : c
      );
    } else {
      state.customers.push(customer);
    }

    closeModal();
    render();

    notify(
      editing
        ? 'Customer updated successfully'
        : 'Customer created successfully'
    );

  } catch (error) {
    console.error('Customer save failed:', error);

    notify(
      error.message || 'Unable to save customer.'
    );

  } finally {
    t.disabled = false;
  }

  break;
}

case 'delete-customer': {
  if (t.disabled || writing || !backendReady) break;

  t.disabled = true;

  try {
    const confirmed = await confirmAction(
      'Delete customer from directory? Existing booking details are retained.'
    );

    if (!confirmed) break;

    await customerService.remove(id);

    state.customers = state.customers.filter(
      (c) => c.id !== id
    );

    save();
    render();

    notify('Customer moved to Deleted records');

  } catch (error) {
    console.error('Customer deletion failed:', error);

    notify(
      error.message || 'Unable to delete customer.'
    );

  } finally {
    t.disabled = false;
  }

  break;
}
    case 'new-mini':
      miniDraft = {original: '', id: uid(), name: '', price: '', detailsText: ''};
      openModal('mini-event');
      break;
    case 'edit-mini': {
      const m = miniById(id);
      if (!m) break;
      miniDraft = {original: m.id, id: m.id, name: m.name, price: m.price, detailsText: (m.details || []).join('\n')};
      openModal('mini-event');
      break;
    }
   case 'save-mini': {
  if (!miniDraft || t.disabled) break;

  const price = Number(miniDraft.price);

  const lines = String(miniDraft.detailsText || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

  const problems = [
    [
      'name',
      nameError(miniDraft.name, 'mini event name'),
    ],
    [
      'price',
      miniDraft.price === '' ||
      !Number.isFinite(price) ||
      price < 0
        ? 'Enter the price (0 or more).'
        : '',
    ],
    [
      'detailsText',
      lines.length > 12
        ? 'Use 12 lines or fewer.'
        : lines.some((x) => x.length > 80)
          ? 'Keep each line under 80 characters.'
          : '',
    ],
  ];

  for (const [key, msg] of problems) {
    if (msg) {
      inlineError(`[data-me="${key}"]`, msg);
      return;
    }
  }

  await catalogWrite(t, async () => {
    const existing = state.miniEvents.find(
      (row) => row.id === miniDraft.id
    );



    const payload = {
      name: miniDraft.name.trim(),
      price,
      items: lines,
    };

    const response = existing && Object.hasOwn(existing,'imageKey')
      ? await miniEventService.update(
          existing.id,
          payload
        )
      : await miniEventService.create({
          ...payload,
          description: '',
          details: {},
          is_active: true,
        });

    const row = response.data;

    if (!row?.id) {
      throw new Error('Invalid mini event response.');
    }

    const record = {
      id: row.id,
      name: row.name,
      price: Number(row.price),
      description: row.description || '',
      details: row.items || [],
      items: row.items || [],
      image: '',
      imageKey: row.image_key || null,
      isActive: row.is_active !== false,
    };

    state.miniEvents = state.miniEvents.filter(
      (m) => m.id !== miniDraft.id
    );

    state.miniEvents.push(record);

    closeModal();
    render();

    notify('Mini event saved successfully');
  });

  break;
}
   case 'delete-mini': {
  const event = miniById(id);

  if (!event || t.disabled) break;

  await catalogWrite(t, async () => {
    if (!Object.hasOwn(event, 'imageKey')) {
      notify('Cannot delete a local-only mini event until migration.');
      return;
    }

    const confirmed = await confirmAction(
      'Delete this mini event card? Existing mini bookings are kept.'
    );

    if (!confirmed) return;

    await miniEventService.remove(id);

    state.miniEvents = state.miniEvents.filter(
      (row) => row.id !== id
    );

    save();
    render();

    notify('Mini event moved to Deleted records');
  });

  break;
}
    case 'book-mini': {
      const m = miniById(id);
      if (!m) break;
      miniBookingDraft = {album: null, payNow: '', payMethod: 'Cash', id: uid(), created: '', ref: '', eventId: m.id, eventName: m.name, name: '', phone: '', date: '', start: '', end: '', price: m.price, extra: 0, extraNote: '', items: itemsFromEvent(m), payments: [], newItem: ''};
      openModal('mini-booking');
      break;
    }
    case 'edit-mini-booking': {
      const x = state.miniBookings.find((r) => r.id === id);
      if (!x) break;
      miniBookingDraft = {...structuredClone(x), newItem: ''};
      openModal('mini-booking');
      break;
    }
    case 'save-mini-booking': {
      const x = miniBookingDraft;
      const price = Number(x.price);
      const problems = [
        ['eventId', miniById(x.eventId) ? '' : 'Choose a mini event.'],
        ['name', nameError(x.name, 'customer name')],
        ['phone', phoneError(x.phone, true)],
        ['date', dateError(x.date, true)],
        ['start', x.start ? '' : 'Select the start time.'],
        ['end', timeOrderError(x.start, x.end, 'End time')],
        ['price', x.price === '' || !Number.isFinite(price) || price < 0 ? 'Enter the price (0 or more).' : ''],
        ['extra', x.extra === '' || !Number.isFinite(Number(x.extra)) || Number(x.extra) < 0 ? 'Enter 0 or more.' : ''],
        ['payNow', x.created || x.payNow === '' || x.payNow === undefined || (Number.isFinite(Number(x.payNow)) && Number(x.payNow) > 0 && Number(x.payNow) <= price + Number(x.extra || 0)) ? '' : 'Enter an amount above 0 and not more than the total.'],
      ];
      for (const [key, msg] of problems)
        if (msg) {
          inlineError(`[data-mb="${key}"]`, msg);
          return;
        }
      const firstPay = !x.created && Number(x.payNow) > 0 ? [{id: uid(), amount: Number(x.payNow), date: today(), method: x.payMethod || 'Cash', ref: ''}] : [];
      const record = {album: x.album || null, location: (x.location || '').trim(), id: x.id, ref: x.ref || nextMiniRef(state.miniBookings), created: x.created || new Date().toISOString(), eventId: x.eventId, eventName: miniById(x.eventId).name, name: x.name.trim(), phone: x.phone.trim(), date: x.date, start: x.start, end: x.end || '', price, extra: Number(x.extra) || 0, extraNote: (x.extraNote || '').trim(), items: x.items, payments: (x.payments || []).length ? x.payments : firstPay};
      if (miniPaid(record) > miniTotal(record)) {
        inlineError('[data-mb="price"]', 'The total is now less than the payments already received.');
        return;
      }
      await serverWrite(
        t,
        () => saveMiniBooking(record)
      );
      break;
    }
    case 'delete-mini-booking': {
      const row = state.miniBookings.find(
        x => x.id === id
      );

      if (!row) break;

      if (!row.updatedAt) {
        if (
          await confirmAction(
            'Move this old local mini booking to Deleted Records?'
          )
        ) {
          moveToTrash(
            state,
            'miniBooking',
            id
          );

          save();
          render();
        }
      } else if (
        await confirmAction(
          'Cancel this mini booking? Payment history will be retained.'
        )
      ) {
        await serverWrite(t, async () => {
          await miniBookingService.cancel(id);

          await finishWrite(
            'Mini booking cancelled'
          );
        });
      }
      break;
    }
    case 'mini-add-item': {
      const text = (miniBookingDraft.newItem || '').trim();
      if (!text) {
        inlineError('[data-mb="newItem"]', 'Type the item first.');
        return;
      }
      miniBookingDraft.items.push({text, included: true, custom: true});
      miniBookingDraft.newItem = '';
      renderModal();
      break;
    }
    case 'mini-remove-item':
      miniBookingDraft.items.splice(Number(id), 1);
      renderModal();
      break;
    case 'mini-pay': {
      const x = state.miniBookings.find((r) => r.id === id);
      if (!x) break;
      miniPayDraft = structuredClone(x);
      openModal('mini-payment');
      break;
    }
    case 'add-mini-payment':
      miniPayDraft.payments.push({id: uid(), amount: '', date: today(), method: 'Cash', ref: ''});
      renderModal();
      break;
    case 'remove-mini-payment':
      if (await confirmAction('Remove this payment entry?')) {
        miniPayDraft.payments.splice(Number(id), 1);
        renderModal();
      }
      break;
    case 'save-mini-payment': {
      const problem = miniPaymentError(miniPayDraft);
      if (problem) {
        if (problem.key) inlineError(`[data-mp="${problem.key}"]`, problem.msg);
        else notify(problem.msg);
        return;
      }
      await serverWrite(
        t,
        () => savePaymentDraft(
          'mini',
          miniPayDraft
        )
      );
      break;
    }
    case 'print-mini-bill': {
      const x = state.miniBookings.find((r) => r.id === id);
      if (x) printDoc(miniBillDoc(x));
      break;
    }
    case 'print-mini-bill-draft':
      if (miniPayDraft && !miniPaymentError(miniPayDraft)) printDoc(miniBillDoc(miniPayDraft));
      else notify('Fix the highlighted payment first.');
      break;
    case 'print-mini-receipt': {
      const q = miniPayDraft?.payments[Number(id)];
      if (!printablePayments('mini',miniPayDraft)) { notify('Save payments before printing.'); break; }
      if (q && q.receiptNumber && !miniPaymentError(miniPayDraft))
        printDoc(
          `<article class="doc-page">${printHead('Payment receipt', {ref: miniPayDraft.ref, date: (miniPayDraft.created || '').slice(0, 10)}, 'Receipt')}${docGrid(line('Client', miniPayDraft.name) + line('Mini event', miniPayDraft.eventName) + line('Payment', miniPaymentLabel(miniPayDraft, Number(id))) + line('Payment date', q.date) + line('Method', q.method) + line('Reference', q.ref) + line('Amount received', money(q.amount)) + line('Total paid', money(miniPaid(miniPayDraft))) + line('Balance due', money(miniBalance(miniPayDraft))))}${printFooter()}</article>`,
        );
      else notify('Fix the highlighted payment first.');
      break;
    }
    case 'profile-photo-clear':
      if (profileDraft) {
        profileDraft.photo = '';
        renderModal();
      }
      break;
    case 'calendar-day':
      calendarSelected = id;
      render();
      break;
    case 'month-prev':
      moveCalendar(-1);
      break;
    case 'month-next':
      moveCalendar(1);
      break;
    case 'month-now':
      month = new Date();
      calendarSelected = today();
      render();
      break;
    case 'pw-toggle': {
      const input = t.parentElement.querySelector('input');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      t.setAttribute('aria-pressed', String(show));
      break;
    }
  case 'change-password': {
  const val = (k) =>
    $(`[data-pw="${k}"]`)?.value || '';

  const current = val('current');
  const next = val('next');
  const confirm = val('confirm');

  const errorBox = $('#pw-error');

  if (errorBox) {
    errorBox.textContent = '';
  }

  const problem = validateNewPassword(
    current,
    next,
    confirm
  );

  if (problem) {
    if (errorBox) {
      errorBox.textContent = problem;
    }

    break;
  }

  if (t.disabled) break;

  t.disabled = true;

  try {
    await changePassword(current, next);

    logged = false;
    profileOpen = false;
    loginView = 'login';

    loginNotice =
      'Password updated. Sign in with your new password.';

    closeModal();
    render();

  } catch (error) {
    if (errorBox) {
      errorBox.textContent =
        error.message || 'Unable to update password.';
    }
  } finally {
    t.disabled = false;
  }

  break;
}
    case 'save-settings': {
  for (const [key, msg] of [
    ['name', nameError(state.settings.name, 'studio name')],
    ['email', emailError(state.settings.email, true)],
    ['phone', phoneListError(state.settings.phone)],
  ]) {
    if (msg) {
      inlineError(`[data-s="${key}"]`, msg);
      return;
    }
  }

  await catalogWrite(t, async () => {
    const response = await managementService.updateSettings({
      name: state.settings.name.trim(),
      email: state.settings.email.trim(),
      phone: state.settings.phone.trim(),
      address: state.settings.address || '',
    });

    const row = response.data;

    if (!row) {
      throw new Error('Invalid settings response.');
    }

    state.settings = {
      ...state.settings,
      name: row.name,
      email: row.email || '',
      phone: row.phone || '',
      address: row.address || '',
    };

    save();
    render();

    notify('Settings saved successfully');
  });

  break;
}
    case 'close-modal':
      if (modal === 'booking-package-preview') {
        returnToBooking();
        break;
      }
      closeModal();
      break;
  }
});
async function loadCustomersFromBackend() {
  try {
    await synchronizeStudio();
    await hydrateCatalogImages();
    render();

    return true;
  } catch (error) {
    console.error(
      'Studio synchronization failed:',
      error
    );

    backendReady = false;

    notify(
      'Unable to synchronize studio data.'
    );

    return false;
  }
}
async function initializeSession() {
  collapsed = window.innerWidth < 800;

  try {
    const user = await getMe();

   if (!user) {
  logged = false;
  return;
}

if (user.role !== 'admin') {
  await logout();
  logged = false;
  return;
}

    state.profile = {
      ...getProfile(),
      name: user.fullName,
      email: user.email,
      role: user.role,
    };

    logged = true;
    await loadCustomersFromBackend();

  } catch {
    logged = false;

  } finally {
    render();
  }
}

render();
initializeSession();

const mobileLayout = window.matchMedia('(max-width: 799px)');
mobileLayout.addEventListener('change', (e) => {
  if (logged) {
    collapsed = e.matches;
    render();
  }
});


/* Keep the full-screen button in step when full screen is left with Esc / F11. */
document.addEventListener('fullscreenchange', () => {
  const b = document.querySelector('.fullscreen-btn');
  if (!b) return;
  const on = Boolean(document.fullscreenElement);
  b.innerHTML = icon(on ? 'compress' : 'expand');
  b.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
  b.dataset.tooltip = on ? 'Exit full screen' : 'Full screen';
});


/* Mini booking status management */
document.addEventListener('change', async event => {

  const t = event.target;

  if (!t.matches?.('[data-mini-status-id]')) {
    return;
  }

  const target = state.miniBookings.find(
    item => item.id === t.dataset.miniStatusId
  );

  if (!target || t.disabled) {
    return;
  }

  const next = t.value;
  const previous = target.status || 'Pending';

  t.value = previous;

  if (!BOOKING_STATUSES.includes(next)) {
    return;
  }

  if (next === previous) {
    return;
  }

  if (
    next === 'Cancelled' &&
    !await confirmAction(
      'Cancel this mini booking? Payment history will be retained.'
    )
  ) {
    return;
  }

  await serverWrite(t, async () => {

    if (!target.updatedAt) {
      reject(
        'Migrate this local mini booking before updating its status.'
      );
    }

    await miniBookingService.updateStatus(
      target.id,
      next
    );

    await finishWrite(
      'Mini booking status saved'
    );

  });

});

