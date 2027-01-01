import {
  initialMiniEvents,
  initialPackages,
  occasions,
} from './seed-data.js';

/* =====================================================
   GENERAL UTILITIES
===================================================== */

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  Date.now().toString(36) +
    Math.random().toString(36).slice(2);

export const today = () => {
  const d = new Date();

  return `${d.getFullYear()}-${String(
    d.getMonth() + 1
  ).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

/* =====================================================
   STORAGE CONFIGURATION
===================================================== */

const key = 'susi-studio-v1';

const defaults = {
  packages: initialPackages,
  occasions: [...occasions],
  occasionImages: {},
  weddingOccasions: ['Wedding'],

  bookings: [],
  customers: [],

  miniEvents: initialMiniEvents,
  miniBookings: [],

  albums: [],
  trash: [],

  theme: 'light',
  sidebar: 'espresso',

  settings: {
    name: 'SUSI Photography',
    email: 'susidigital20@gmail.com',
    phone: '+94 77 5591068, +94 77 0517625',
  },
};

/* =====================================================
   DATA NORMALIZATION
===================================================== */

function safeArray(value, fallback = []) {
  return Array.isArray(value)
    ? value
    : structuredClone(fallback);
}

function safeObject(value, fallback = {}) {
  return value &&
    typeof value === 'object' &&
    !Array.isArray(value)
    ? value
    : structuredClone(fallback);
}

function cleanPackage(p) {
  if (!p || typeof p !== 'object') {
    return p;
  }

  delete p.image;
  delete p.source;
  delete p.note;

  if (typeof p.name === 'string') {
    p.name = p.name.replace(
      ' poster)',
      ')'
    );
  }

  return p;
}

function normalizeState(value) {
  const loaded = {
    ...structuredClone(defaults),
    ...safeObject(value),
  };

  loaded.packages = safeArray(
    loaded.packages,
    initialPackages
  );

  loaded.occasions = safeArray(
    loaded.occasions,
    occasions
  );

  loaded.occasionImages = safeObject(
    loaded.occasionImages
  );

  loaded.weddingOccasions = safeArray(
    loaded.weddingOccasions,
    ['Wedding']
  );

  loaded.bookings = safeArray(
    loaded.bookings
  );

  loaded.customers = safeArray(
    loaded.customers
  );

  loaded.miniEvents = safeArray(
    loaded.miniEvents,
    initialMiniEvents
  );

  loaded.miniBookings = safeArray(
    loaded.miniBookings
  );

  loaded.albums = safeArray(
    loaded.albums
  );

  loaded.trash = safeArray(
    loaded.trash
  );

  loaded.settings = {
    ...structuredClone(defaults.settings),
    ...safeObject(loaded.settings),
  };

  loaded.profile = safeObject(
    loaded.profile
  );

  loaded.occasions = [
    ...new Set(
      [
        ...loaded.occasions,

        ...loaded.packages.map(
          (p) => p?.occasion
        ),

        ...loaded.bookings.map(
          (b) => b?.occasion
        ),
      ].filter(
        (x) =>
          typeof x === 'string' &&
          x.trim()
      )
    ),
  ];

  loaded.packages.forEach(cleanPackage);

  loaded.bookings.forEach((b) => {
    if (b?.package) {
      cleanPackage(b.package);
    }
  });

  if (
    loaded.settings.name ===
    'SUSI Digital Photography'
  ) {
    loaded.settings.name =
      'SUSI Photography';
  }

  // Remove obsolete local authentication data.
  // Authentication is now managed by the backend.

  delete loaded.settings.auth;
  delete loaded.settings.recovery;
  delete loaded.settings.password;
  delete loaded.settings.passwordHash;
  delete loaded.settings.recoveryCode;

  return loaded;
}

/* =====================================================
   LOAD AND SAVE LOCAL STATE

   Local storage is retained during the API migration.
===================================================== */

export function load() {
  try {
    const stored = localStorage.getItem(key);

    const parsed = stored
      ? JSON.parse(stored)
      : {};

    return normalizeState(parsed);
  } catch (error) {
    console.error(
      'Unable to load studio data:',
      error
    );

    return normalizeState({});
  }
}

export function persist(state) {
  if (
    !state ||
    typeof state !== 'object' ||
    Array.isArray(state)
  ) {
    throw new Error(
      'Invalid studio state.'
    );
  }

  const snapshot = structuredClone(state);

  // Never persist obsolete authentication information.

  if (snapshot.settings) {
    delete snapshot.settings.auth;
    delete snapshot.settings.recovery;
    delete snapshot.settings.password;
    delete snapshot.settings.passwordHash;
    delete snapshot.settings.recoveryCode;
  }

  localStorage.setItem(
    key,
    JSON.stringify(snapshot)
  );
}

/* =====================================================
   CUSTOMER API DATA MAPPING

   Used when connecting customers to the backend.
===================================================== */

export function normalizeCustomer(customer = {}) {
  return {
    id: String(customer.id || ''),

    name: String(
      customer.name || ''
    ).trim(),

    phone: String(
      customer.phone || ''
    ).trim(),

    whatsapp: String(
      customer.whatsapp || ''
    ).trim(),

    email: String(
      customer.email || ''
    ).trim(),

    address: String(
      customer.address || ''
    ).trim(),

    createdAt:
      customer.createdAt ||
      customer.created_at ||
      '',

    updatedAt:
      customer.updatedAt ||
      customer.updated_at ||
      '',
  };
}

export function customerPayload(customer = {}) {
  return {
    name: String(
      customer.name || ''
    ).trim(),

    phone: String(
      customer.phone || ''
    ).trim(),

    whatsapp: String(
      customer.whatsapp || ''
    ).trim(),

    email: String(
      customer.email || ''
    ).trim(),

    address: String(
      customer.address || ''
    ).trim(),
  };
}

/* =====================================================
   PAYMENT LABELS AND CALCULATIONS
===================================================== */

/**
 * 1  → 1st payment
 * 2  → 2nd payment
 * 11 → 11th payment
 * 23 → 23rd payment
 */

export function paymentLabel(n) {
  const mod100 = n % 100;

  const suffix =
    mod100 >= 11 && mod100 <= 13
      ? 'th'
      : (
          {
            1: 'st',
            2: 'nd',
            3: 'rd',
          }[n % 10] || 'th'
        );

  return `${n}${suffix} payment`;
}

export const money = (n) =>
  'Rs. ' +
  Number(n || 0).toLocaleString(
    'en-LK',
    {
      maximumFractionDigits: 2,
    }
  );

export const total = (b) =>
  Number(b.price || 0) +
  Number(b.travel || 0) +
  Number(b.locationFee || 0) +
  Number(b.extraFee || 0);

export const paid = (b) =>
  (b.payments || []).reduce(
    (s, p) =>
      s + Number(p.amount || 0),
    0
  );

export const balance = (b) =>
  total(b) - paid(b);

/* =====================================================
   ORIGINAL CONTRACT TERMS
===================================================== */

const originalTerms = [
  [
    'BOOKING FEE / DEPOSIT',
    'The booking fee is due on the signing of this agreement. Which is 40% the totalcost of the Birthday photography. It is a non-refundable retainer is  due reserve your date.\nThe remaining balance 30% is due at least 7 days before the birthday and final payment should be paid when you finalize album.No photography will be fulfilled without your payment in full.',
  ],

  [
    'CONFIRMATION',
    '“Contract for photography services” and payment of the booking fee are required to confirm the stated Birthday services from the photographer.',
  ],

  [
    'COOPERATION',
    'The Clients and the photographer consent to cheerful cooperation and communication with each other in order to achieve the best possible result within the understanding of this contract. We recommended that the photographer be provided with some one who knows most of the guests who will pont out key individuals to be photographed. The photographer may also require assistance sufficient warning of key events to give the photographer time to prepare e.g cutting the cake, speeches etc. Please note that not all guest like having their photo taken. In such cases the photographer will use his discretion but cannot be held responsible for a lack of photos of these people.',
  ],

  [
    'COPYRIGHT',
    'The copyright of photographerphs remains with the studio.The images taken by the Photographer are for personal use by the Clients  and their friends and relatives.',
  ],

  [
    'CANCELLATION AND BOOKING FEE / DEPOSIT',
    'In the event of the Clients cancellation the Event for whatever reason the booking fee is non-refundable your deposit becomes a “studio credit” and may be used toward of future session or event.',
  ],
].map(([title, text]) => ({
  title,
  text,
}));

export function terms(p, mode = 'poster') {
  const clauses =
    structuredClone(originalTerms);

  if (mode === 'contract') {
    return clauses;
  }

  return [
    ...clauses,

    {
      title:
        'Agreed package payment policy — addendum',

      text: `The parties agree that the initial non-refundable booking payment is ${money(
        p.deposit
      )}, instead of the 40% amount in the original booking fee clause. The remaining payment schedule must be agreed with the studio.`,
    },

    {
      title:
        'Delivery and additional charges',

      text: `Allow four months for album and video finalization. Delivery may change if payments or post shoots are delayed. Additional album sheet: ${money(
        p.sheet
      )}.${
        p.extra == null
          ? ''
          : ` Extra pen drive video: ${money(
              p.extra
            )}.`
      }`,
    },
  ];
}

/* =====================================================
   NEW BOOKING
===================================================== */

export function newBooking() {
  return {
    id: uid(),

    ref:
      'SUSI-' +
      today().slice(0, 4) +
      '-' +
      uid().slice(0, 8).toUpperCase(),

    date: today(),

    occasion: 'Wedding',

    status: 'Pending',

    customerId: '',

    name: '',
    address: '',
    phone: '',
    whatsapp: '',
    email: '',

    eventDate: '',
    location: '',

    start: '',
    end: '',

    photoStart: '',
    photoEnd: '',

    brideLocation: '',
    brideTime: '',

    groomLocation: '',
    groomTime: '',

    receptionLocation: '',
    receptionTime: '',

    additional: '',

    package: null,

    contents: [],
    events: [],

    notes: '',

    price: 0,
    travel: 0,
    locationFee: 0,
    extraFee: 0,

    payments: [],

    terms: [],
    termMode: '',

    consent: 'Not recorded',

    clientSignature: '',
    ownerSignature: '',

    clientDate: '',
    ownerDate: '',
  };
}

/* =====================================================
   APPLY SELECTED PACKAGE
===================================================== */

export function applyPackage(b, p) {
  if (!b || !p) {
    throw new Error(
      'Booking and package are required.'
    );
  }

  b.package = structuredClone(p);

  b.contents = safeArray(p.contents).map(
    (label) => ({
      label,
      selected: true,
    })
  );

  b.events = safeArray(p.events).map(
    (label) => ({
      label,
      selected: true,

      date: '',
      start: '',
      end: '',
      location: '',
    })
  );

  b.price = p.price;

  b.termMode = '';
  b.terms = [];
}