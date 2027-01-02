import { api } from './api.js';

const encode = value =>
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

function validateType(type) {
  if (!['main', 'mini'].includes(type)) {
    throw new Error('Invalid booking type.');
  }

  return type;
}

/* ==========================================
   TEAM MEMBER MANAGEMENT
========================================== */

export const teamService = {

  list(params = {}) {
    return api.get(
      `/team/members${query({
        page: 1,
        limit: 100,
        ...params
      })}`
    );
  },

  get(id) {
    return api.get(
      `/team/members/${encode(id)}`
    );
  },

  create(data) {
    return api.post(
      '/team/members',
      data
    );
  },

  update(id, data) {
    return api.patch(
      `/team/members/${encode(id)}`,
      data
    );
  },

  remove(id) {
    return api.delete(
      `/team/members/${encode(id)}`
    );
  },

  restore(id) {
    return api.post(
      `/team/members/${encode(id)}/restore`,
      {}
    );
  },

  archived(params = {}) {
    return api.get(
      `/team/members${query({
        page: 1,
        limit: 100,
        ...params,
        archived: true
      })}`
    );
  },

  availability({
    starts_at,
    ends_at,
    type,
    booking_id
  }) {
    return api.get(
      `/team/availability${query({
        starts_at,
        ends_at,
        type,
        booking_id
      })}`
    );
  },

  assignments(type, id) {
    return api.get(
      `/team/assignments/${validateType(type)}/${encode(id)}`
    );
  },

  assign(type, id, members) {
    return api.put(
      `/team/assignments/${validateType(type)}/${encode(id)}`,
      { members }
    );
  },

  schedule(params = {}) {
    return api.get(
      `/team/schedule${query({
        page: 1,
        limit: 100,
        ...params
      })}`
    );
  },

  setUnavailable(data) {
    return api.post(
      '/team/unavailability',
      data
    );
  },

  cancelUnavailable(id) {
    return api.delete(
      `/team/unavailability/${encode(id)}`
    );
  }

};

/* ==========================================
   BOOKING TEAM PAYLOAD HELPERS
========================================== */

export function normalizeTeamMembers(members = []) {
  const unique = new Map();

  for (const member of members) {
    const id = String(
      member.team_member_id || member.id || ''
    ).trim();

    if (!id) continue;

    unique.set(id, {
      team_member_id: id,
      assigned_role:
        member.assigned_role ||
        member.role ||
        null
    });
  }

  return [...unique.values()];
}

export function attachTeamMembers(
  details = {},
  members
) {
  const result = { ...details };

  delete result._studio_team_members;

  if (members !== undefined) {
    result._studio_team_members =
      normalizeTeamMembers(members);
  }

  return result;
}

/* ==========================================
   SRI LANKA DATE/TIME
========================================== */

export function studioDateTime(date, time) {
  const d = String(date || '').trim();
  const t = String(time || '').trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    throw new Error('Select a valid event date.');
  }

  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(t)) {
    throw new Error('Select a valid event time.');
  }

  const fullTime = t.length === 5
    ? `${t}:00`
    : t;

  const value = new Date(
    `${d}T${fullTime}+05:30`
  );

  if (Number.isNaN(value.getTime())) {
    throw new Error('Invalid date or time.');
  }

  return value.toISOString();
}