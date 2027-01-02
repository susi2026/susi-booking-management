import {
  teamService,
  studioDateTime,
  attachTeamMembers
} from './services/team.service.js';

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

export function isTerminalBooking(status) {
  return [
    'Cancelled',
    'Completed'
  ].includes(status);
}

/* ==========================================
   TEAM SELECTION DIALOG
========================================== */

export async function chooseBookingTeam({
  type,
  id,
  title = 'Assign Team Members',
  date,
  start,
  end,
  reserved = []
}) {
  const starts_at = studioDateTime(date, start);
  const ends_at = studioDateTime(date, end);

  if (Date.parse(ends_at) <= Date.parse(starts_at)) {
    throw new Error(
      'Event end time must be after start time.'
    );
  }

  const [response, existingResponse] = await Promise.all([
    teamService.availability({
      starts_at,
      ends_at,
      type,
      booking_id: id || undefined
    }),

    id
      ? teamService.assignments(type, id)
      : Promise.resolve({ data: [] })
  ]);

  const members = (response.data || []).map(member => ({
    ...member,

    available:
      member.available &&
      !reserved.some(item =>
        item.team_member_id === member.id &&
        Date.parse(item.starts_at) < Date.parse(ends_at) &&
        Date.parse(item.ends_at) > Date.parse(starts_at)
      )
  }));

  const selected = new Map();

  for (const assignment of existingResponse.data || []) {
    const member = members.find(
      item => item.id === assignment.team_member_id
    );

    if (member?.available) {
      selected.set(member.id, {
        team_member_id: member.id,
        assigned_role: assignment.assigned_role || null
      });
    }
  }

  return new Promise(resolve => {

    const dialog = document.createElement('dialog');

    dialog.className =
      'studio-team booking-team-dialog';

    dialog.setAttribute(
      'aria-label',
      'Assign team members'
    );

    let finished = false;

    function finish(value) {
      if (finished) return;

      finished = true;

      dialog.close();
      dialog.remove();

      resolve(value);
    }

    function render() {
      const availableCount = members.filter(
        member => member.available
      ).length;

      dialog.innerHTML = `
        <div class="booking-team-heading">

          <div>
            <h2>${esc(title)}</h2>

            <p>
              ${esc(date)} · ${esc(start)} – ${esc(end)}
            </p>

          </div>

          <button
            type="button"
            class="team-button secondary"
            data-team-close
            aria-label="Close team selection"
          >
            ×
          </button>

        </div>

        <div class="team-stats">

          <div class="team-stat">
            <span>Total Members</span>
            <strong>${members.length}</strong>
          </div>

          <div class="team-stat">
            <span>Available</span>
            <strong class="team-green">
              ${availableCount}
            </strong>
          </div>

          <div class="team-stat">
            <span>Selected</span>
            <strong>${selected.size}</strong>
          </div>

        </div>

        <div class="booking-team-list">

          ${members.map(member => {

            const checked = selected.has(member.id);

            const role =
              selected.get(member.id)?.assigned_role ||
              member.roles?.[0] ||
              '';

            const roles = [...new Set([
              ...(member.roles || []),
              ...(role ? [role] : [])
            ])];

            return `
              <div class="booking-team-row ${
                !member.available ? 'unavailable' : ''
              }">

                <input
                  type="checkbox"
                  data-team-member="${esc(member.id)}"
                  aria-label="Select ${esc(member.full_name)}"
                  ${checked ? 'checked' : ''}
                  ${!member.available ? 'disabled' : ''}
                >

                <div class="team-avatar">
                  ${esc(
                    member.full_name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map(word => word.charAt(0))
                      .join('')
                      .toUpperCase()
                  )}
                </div>

                <div class="booking-team-name">

                  <strong>
                    ${esc(member.full_name)}
                  </strong>

                  <small>
                    ${esc(
                      (member.roles || []).join(', ') ||
                      'Team Member'
                    )}
                  </small>

                </div>

                <span class="team-badge ${
                  member.available
                    ? 'is-active'
                    : 'is-inactive'
                }">

                  ${member.available
                    ? 'Available'
                    : 'Booked / Unavailable'}

                </span>

                ${member.available && checked ? `
                  <select
                    data-team-role="${esc(member.id)}"
                    aria-label="Assigned role"
                  >

                    <option value="">Select role</option>

                    ${roles.map(value => `
                      <option
                        value="${esc(value)}"
                        ${value === role ? 'selected' : ''}
                      >
                        ${esc(value)}
                      </option>
                    `).join('')}

                  </select>
                ` : ''}

              </div>
            `;
          }).join('')}

          ${!members.length ? `
            <div class="team-empty">
              Add team members in Team Management first.
            </div>
          ` : ''}

        </div>

        <div class="booking-team-footer">

          <span>
            ${selected.size} team member(s) selected
          </span>

          <div class="team-form-actions">

            <button
              type="button"
              class="team-button secondary"
              data-team-close
            >
              Cancel
            </button>

            <button
              type="button"
              class="team-button primary"
              data-team-confirm
              ${!selected.size ? 'disabled' : ''}
            >
              Confirm Team
            </button>

          </div>

        </div>
      `;
    }

    dialog.addEventListener('change', event => {
      event.stopPropagation();

      const input = event.target;

      if (input.matches('[data-team-member]')) {

        const member = members.find(
          item => item.id === input.dataset.teamMember
        );

        if (!member?.available) return;

        if (input.checked) {

          selected.set(member.id, {
            team_member_id: member.id,

            assigned_role:
              member.roles?.[0] || null
          });

        } else {

          selected.delete(member.id);

        }

        render();

      } else if (input.matches('[data-team-role]')) {

        const assignment = selected.get(
          input.dataset.teamRole
        );

        if (assignment) {
          assignment.assigned_role =
            input.value || null;
        }

      }
    });

    dialog.addEventListener('click', event => {
      event.stopPropagation();

      if (event.target.closest('[data-team-close]')) {
        finish(null);
      }

      if (
        event.target.closest('[data-team-confirm]') &&
        selected.size
      ) {
        finish([...selected.values()]);
      }
    });

    dialog.addEventListener('keydown', event => {
      event.stopPropagation();
    });

    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      finish(null);
    });

    dialog.addEventListener('close', () => {
      finish(null);
    });

    render();

    document.body.appendChild(dialog);

    dialog.showModal();

  });
}

/* ==========================================
   MAIN BOOKING TEAM PREPARATION
========================================== */

export async function prepareBookingTeams(
  booking,
  previous,
  payloadFactory
) {
  if (
    isTerminalBooking(booking.status) ||
    isTerminalBooking(previous?.status)
  ) {
    return true;
  }

  const events = (booking.events || [])
    .filter(event =>
      event.selected &&
      !isTerminalBooking(event.status)
    );

  const requiresAssignment = [
    'Confirmed',
    'In Progress'
  ].includes(booking.status);

  if (requiresAssignment && !events.length) {
    throw new Error(
      'Add at least one scheduled event before confirmation.'
    );
  }

  const reserved = [];

  for (const event of events) {

    const payload = payloadFactory(event, booking);

    const date = payload.event_date;
    const start = payload.start_time;
    const end = payload.end_time;

    if (!date || !start || !end) {

      if (requiresAssignment) {
        throw new Error(
          `Set a date, start time and end time for ${event.label}.`
        );
      }

      // Allow incomplete Pending booking drafts.
      continue;
    }

    const previousEvent = previous?.events?.find(
      item => item.id && item.id === event.id
    );

    const selected = await chooseBookingTeam({
      type: 'main',
      id: previousEvent?.id,

      title: `Assign Team — ${event.label || 'Event'}`,

      date,
      start,
      end,
      reserved
    });

    if (!selected) return false;

    event._studioSelectedTeam = selected;

    for (const member of selected) {

      reserved.push({
        ...member,
        starts_at: studioDateTime(date, start),
        ends_at: studioDateTime(date, end)
      });

    }
  }

  return true;
}

/* ==========================================
   BACKEND PAYLOAD
========================================== */

export function withTeamPayload(payload, source) {
  const details = {
    ...(payload.details || {})
  };

  delete details._studioSelectedTeam;

  return {
    ...payload,

    details: attachTeamMembers(
      details,
      source?._studioSelectedTeam
    )
  };
}