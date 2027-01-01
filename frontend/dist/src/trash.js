/* Deleted records ("recycle bin"). Nothing is lost when something is deleted: the record moves here,
   from where it can be restored or removed for good. Pure functions on the state object; no DOM. */

const LISTS = {
  booking: {list: 'bookings', name: 'Booking'},
  customer: {list: 'customers', name: 'Customer'},
  package: {list: 'packages', name: 'Package'},
  miniEvent: {list: 'miniEvents', name: 'Mini event'},
  miniBooking: {list: 'miniBookings', name: 'Mini booking'},
  album: {list: 'albums', name: 'Album'},
  occasion: {name: 'Occasion'},
};
export const TRASH_TYPES = Object.keys(LISTS);
export const typeName = (type) => LISTS[type]?.name || 'Record';

export function labelOf(type, r) {
  switch (type) {
    case 'booking': return `${r.name || 'Client'} — ${r.occasion || ''}${r.ref ? ` (${r.ref})` : ''}`;
    case 'customer': return `${r.name || 'Customer'}${r.phone ? ` · ${r.phone}` : ''}`;
    case 'package': return `${r.occasion || ''} · ${r.name || 'Package'}`;
    case 'miniEvent': return r.name || 'Mini event';
    case 'miniBooking': return `${r.name || 'Client'} — ${r.eventName || ''}${r.ref ? ` (${r.ref})` : ''}`;
    case 'album': return `${r.name || 'Album'}${r.size ? ` · ${r.size}` : ''}`;
    case 'occasion': return r.name;
    default: return 'Record';
  }
}

const newId = () => `trash-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Moves one record into the bin. Returns the bin entry, or null when it was not found. */
export function moveToTrash(state, type, id, now = new Date()) {
  const def = LISTS[type];
  if (!def) return null;
  state.trash ||= [];
  let data;
  if (type === 'occasion') {
    if (!(state.occasions || []).includes(id)) return null;
    data = {
      name: id,
      image: state.occasionImages?.[id] ?? '',
      wedding: (state.weddingOccasions || []).includes(id),
      index: state.occasions.indexOf(id),
    };
    state.occasions = state.occasions.filter((o) => o !== id);
    state.weddingOccasions = (state.weddingOccasions || []).filter((o) => o !== id);
    if (state.occasionImages) delete state.occasionImages[id];
  } else {
    const list = state[def.list] || [];
    const index = list.findIndex((r) => r.id === id);
    if (index < 0) return null;
    data = structuredClone(list[index]);
    state[def.list] = list.filter((r) => r.id !== id);
  }
  const entry = {id: newId(), type, label: labelOf(type, data), deletedAt: now.toISOString(), data};
  state.trash.unshift(entry);
  return entry;
}

/** Puts a record back. Returns {ok:true} or {ok:false, reason}. */
export function restoreFromTrash(state, trashId) {
  const entry = (state.trash || []).find((t) => t.id === trashId);
  if (!entry) return {ok: false, reason: 'That record is no longer in Deleted records.'};
  const def = LISTS[entry.type];
  if (entry.type === 'occasion') {
    const d = entry.data;
    if ((state.occasions || []).includes(d.name)) return {ok: false, reason: 'An occasion with this name already exists.'};
    state.occasions.splice(Math.min(d.index ?? state.occasions.length, state.occasions.length), 0, d.name);
    if (d.wedding) state.weddingOccasions = [...(state.weddingOccasions || []), d.name];
    if (d.image) (state.occasionImages ||= {})[d.name] = d.image;
  } else {
    const list = (state[def.list] ||= []);
    if (list.some((r) => r.id === entry.data.id)) return {ok: false, reason: 'This record already exists again.'};
    if (entry.type === 'package' && !(state.occasions || []).includes(entry.data.occasion))
      return {ok: false, reason: `Restore the “${entry.data.occasion}” occasion first.`};
    list.push(structuredClone(entry.data));
  }
  state.trash = state.trash.filter((t) => t.id !== trashId);
  return {ok: true};
}

export function purge(state, trashId) {
  const before = (state.trash || []).length;
  state.trash = (state.trash || []).filter((t) => t.id !== trashId);
  return state.trash.length < before;
}

/** Removes everything, or only one type, for good. Returns how many were removed. */
export function emptyTrash(state, type = 'All') {
  const before = (state.trash || []).length;
  state.trash = (state.trash || []).filter((t) => type !== 'All' && t.type !== type);
  return before - state.trash.length;
}
