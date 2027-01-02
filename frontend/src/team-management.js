import {
  teamService,
  studioDateTime
} from './services/team.service.js';

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDate(value) {
  if (!value) return '—';

  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Colombo',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

const initials = name =>
  String(name || 'Team')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(word => word.charAt(0).toUpperCase())
    .join('');

async function allPages(run) {
  const records = [];
  let page = 1;

  while (true) {
    const response = await run(page);

    records.push(...(response.data || []));

    if (page >= (response.pagination?.totalPages || 1)) {
      break;
    }

    page++;
  }

  return records;
}

/* ==========================================
   PAGE ENTRY
========================================== */

export function teamPage() {
  queueMicrotask(() => {
    const root = document.getElementById(
      'studio-team-page'
    );

    if (root && !root.dataset.mounted) {
      root.dataset.mounted = 'true';
      mountTeamPage(root);
    }
  });

  return `
    <section
      id="studio-team-page"
      class="studio-team"
    >
      <div class="team-loading">
        Loading team management...
      </div>
    </section>
  `;
}

/* ==========================================
   TEAM MANAGEMENT
========================================== */

function mountTeamPage(root) {

  let members = [];
  let archivedMembers = [];
  let availability = [];
  let schedules = [];

  let tab = 'members';
  let archived = false;
  let panel = null;
  let busy = false;
  let loading = false;
  let requestId = 0;

  let search = '';

  let period = {
    date: today(),
    start: '09:00',
    end: '17:00'
  };

  let schedulePeriod = {
    from: today(),
    to: addDays(today(), 7)
  };

  function feedback(message, success = false) {
    if (!root.isConnected) return;

    const box = root.querySelector('.team-feedback');

    if (!box) return;

    box.textContent = message;

    box.className = `
      team-feedback
      ${success ? 'team-success' : 'team-error'}
    `;

    box.hidden = false;
  }

  function statusBadge(active) {
    return `
      <span class="team-badge ${
        active ? 'is-active' : 'is-inactive'
      }">
        ${active ? 'Active' : 'Inactive'}
      </span>
    `;
  }

  function renderMembers() {
    const source = archived
      ? archivedMembers
      : members;

    const rows = source.filter(member =>
      [
        member.full_name,
        member.phone,
        member.email,
        ...(member.roles || [])
      ].join(' ').toLowerCase()
        .includes(search.toLowerCase())
    );

    return `
      <div class="team-toolbar">

        <input
          class="team-input team-search"
          data-team-search
          placeholder="Search team members..."
          value="${esc(search)}"
        >

        <button
          type="button"
          class="team-button secondary"
          data-team-action="toggle-archived"
        >
          ${archived ? 'Active Records' : 'Archived Members'}
        </button>

      </div>

      <div class="team-grid">

        ${rows.map(member => `
          <article class="team-card">

            <div class="team-member-header">

              <div class="team-avatar">
                ${esc(initials(member.full_name))}
              </div>

              <div class="team-member-name">
                <h3>${esc(member.full_name)}</h3>
                ${statusBadge(
                  member.is_active && !member.deleted_at
                )}
              </div>

            </div>

            <div class="team-roles">
              ${(member.roles || []).map(role => `
                <span>${esc(role)}</span>
              `).join('') || '<span>Role not assigned</span>'}
            </div>

            <div class="team-contact">
              <div>${esc(member.phone || 'No phone number')}</div>
              <div>${esc(member.email || 'No email address')}</div>
            </div>

            ${member.notes ? `
              <p class="team-notes">
                ${esc(member.notes)}
              </p>
            ` : ''}

            <div class="team-card-actions">

              ${archived ? `
                <button
                  type="button"
                  class="team-button secondary"
                  data-team-action="restore"
                  data-id="${esc(member.id)}"
                >
                  Restore
                </button>
              ` : `
                <button
                  type="button"
                  class="team-button secondary"
                  data-team-action="edit"
                  data-id="${esc(member.id)}"
                >
                  Edit
                </button>

                ${member.is_active ? `
                  <button
                    type="button"
                    class="team-button secondary"
                    data-team-action="leave"
                    data-id="${esc(member.id)}"
                  >
                    Set Leave
                  </button>
                ` : ''}

                <button
                  type="button"
                  class="team-button danger"
                  data-team-action="archive"
                  data-id="${esc(member.id)}"
                >
                  Archive
                </button>
              `}

            </div>

          </article>
        `).join('')}

      </div>

      ${!rows.length ? `
        <div class="team-empty">
          ${search
            ? 'No matching team members.'
            : archived
              ? 'No archived team members.'
              : 'No team members added yet.'}
        </div>
      ` : ''}
    `;
  }

  function renderAvailability() {
    const availableCount = availability.filter(
      member => member.available
    ).length;

    return `
      <form data-team-form="availability" class="team-filter">

        <label>
          Event date
          <input
            type="date"
            name="date"
            value="${esc(period.date)}"
            required
          >
        </label>

        <label>
          Start time
          <input
            type="time"
            name="start"
            value="${esc(period.start)}"
            required
          >
        </label>

        <label>
          End time
          <input
            type="time"
            name="end"
            value="${esc(period.end)}"
            required
          >
        </label>

        <button class="team-button primary" type="submit">
          Check Availability
        </button>

      </form>

      <div class="team-stats">

        <div class="team-stat">
          <span>Total Active Members</span>
          <strong>${availability.length}</strong>
        </div>

        <div class="team-stat">
          <span>Available</span>
          <strong class="team-green">
            ${availableCount}
          </strong>
        </div>

        <div class="team-stat">
          <span>Booked / Unavailable</span>
          <strong class="team-red">
            ${availability.length - availableCount}
          </strong>
        </div>

      </div>

      <div class="team-grid">

        ${availability.map(member => `
          <article class="team-card">

            <div class="team-member-header">

              <div class="team-avatar">
                ${esc(initials(member.full_name))}
              </div>

              <div class="team-member-name">
                <h3>${esc(member.full_name)}</h3>

                <span class="team-badge ${
                  member.available
                    ? 'is-active'
                    : 'is-inactive'
                }">

                  ${member.available
                    ? 'Available'
                    : 'Unavailable'}

                </span>
              </div>

            </div>

            <div class="team-roles">
              ${(member.roles || [])
                .map(role => `<span>${esc(role)}</span>`)
                .join('')}
            </div>

            ${member.available ? `
              <button
                type="button"
                class="team-button secondary"
                data-team-action="leave"
                data-id="${esc(member.id)}"
              >
                Set Unavailable
              </button>
            ` : ''}

          </article>
        `).join('')}

      </div>

      ${!availability.length ? `
        <div class="team-empty">
          No active team members found.
        </div>
      ` : ''}
    `;
  }

  function renderSchedule() {
    return `
      <form data-team-form="schedule" class="team-filter">

        <label>
          From
          <input
            type="date"
            name="from"
            value="${esc(schedulePeriod.from)}"
            required
          >
        </label>

        <label>
          To
          <input
            type="date"
            name="to"
            value="${esc(schedulePeriod.to)}"
            required
          >
        </label>

        <button class="team-button primary" type="submit">
          View Schedule
        </button>

      </form>

      <div class="team-table-wrap">

        <table class="team-table">

          <thead>
            <tr>
              <th>Team Member</th>
              <th>Assignment</th>
              <th>Start</th>
              <th>End</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>

            ${schedules.map(item => `
              <tr>

                <td>
                  <strong>
                    ${esc(
                      item.team_members?.full_name ||
                      'Team member'
                    )}
                  </strong>

                  <small>
                    ${esc(item.assigned_role || '')}
                  </small>
                </td>

                <td>
                  ${esc(item.schedule_type)}

                  <small>
                    ${esc(item.reason || '')}
                  </small>
                </td>

                <td>${esc(formatDate(item.starts_at))}</td>

                <td>${esc(formatDate(item.ends_at))}</td>

                <td>
                  <span class="team-badge ${
                    item.status === 'Active'
                      ? 'is-active'
                      : 'is-inactive'
                  }">
                    ${esc(item.status)}
                  </span>
                </td>

                <td>

                  ${item.schedule_type === 'Unavailable' &&
                    item.status === 'Active' ? `
                    <button
                      type="button"
                      class="team-button danger"
                      data-team-action="cancel-leave"
                      data-id="${esc(item.id)}"
                    >
                      Cancel Leave
                    </button>
                  ` : '—'}

                </td>

              </tr>
            `).join('')}

          </tbody>

        </table>

        ${!schedules.length ? `
          <div class="team-empty">
            No schedules found for this period.
          </div>
        ` : ''}

      </div>
    `;
  }

  function renderPanel() {
    if (!panel) return '';

    if (panel.type === 'leave') {
      return `
        <div class="team-form-card">

          <h2>
            Set Unavailability —
            ${esc(panel.member.full_name)}
          </h2>

          <form data-team-form="leave">

            <div class="team-form-grid">

              <label>
                Start date
                <input
                  name="startDate"
                  type="date"
                  value="${esc(period.date)}"
                  required
                >
              </label>

              <label>
                Start time
                <input
                  name="startTime"
                  type="time"
                  value="${esc(period.start)}"
                  required
                >
              </label>

              <label>
                End date
                <input
                  name="endDate"
                  type="date"
                  value="${esc(period.date)}"
                  required
                >
              </label>

              <label>
                End time
                <input
                  name="endTime"
                  type="time"
                  value="${esc(period.end)}"
                  required
                >
              </label>

              <label class="team-full">
                Reason
                <input
                  name="reason"
                  placeholder="Personal leave, holiday..."
                  maxlength="300"
                  required
                >
              </label>

              <label class="team-full">
                Notes
                <textarea
                  name="notes"
                  maxlength="3000"
                ></textarea>
              </label>

            </div>

            <div class="team-form-actions">

              <button
                type="button"
                class="team-button secondary"
                data-team-action="close-panel"
              >
                Cancel
              </button>

              <button class="team-button primary" type="submit">
                Save Unavailability
              </button>

            </div>

          </form>

        </div>
      `;
    }

    const member = panel.member || {};

    return `
      <div class="team-form-card">

        <h2>
          ${member.id ? 'Edit Team Member' : 'Add Team Member'}
        </h2>

        <form data-team-form="member">

          <div class="team-form-grid">

            <label>
              Full name
              <input
                name="full_name"
                value="${esc(member.full_name)}"
                minlength="2"
                maxlength="150"
                required
              >
            </label>

            <label>
              Phone
              <input
                type="tel"
                name="phone"
                value="${esc(member.phone)}"
                maxlength="30"
              >
            </label>

            <label>
              Email
              <input
                type="email"
                name="email"
                value="${esc(member.email)}"
              >
            </label>

            <label>
              Roles
              <input
                name="roles"
                value="${esc((member.roles || []).join(', '))}"
                placeholder="Photographer, Videographer"
              >
              <small>Separate multiple roles with commas.</small>
            </label>

            <label>
              Status
              <select name="is_active">
                <option
                  value="true"
                  ${member.is_active !== false ? 'selected' : ''}
                >
                  Active
                </option>

                <option
                  value="false"
                  ${member.is_active === false ? 'selected' : ''}
                >
                  Inactive
                </option>

              </select>
            </label>

            <label class="team-full">
              Notes
              <textarea
                name="notes"
                maxlength="3000"
              >${esc(member.notes)}</textarea>
            </label>

          </div>

          <div class="team-form-actions">

            <button
              type="button"
              class="team-button secondary"
              data-team-action="close-panel"
            >
              Cancel
            </button>

            <button class="team-button primary" type="submit">
              Save Team Member
            </button>

          </div>

        </form>

      </div>
    `;
  }

  function render() {
    if (!root.isConnected) return;

    root.innerHTML = `
      <div class="team-heading">

        <div>
          <h1>Team Management</h1>
          <p>
            Manage your studio team, availability
            and photography assignments.
          </p>
        </div>

        <button
          type="button"
          class="team-button primary"
          data-team-action="add"
        >
          + Add Team Member
        </button>

      </div>

      <div class="team-tabs">

        ${[
          ['members', 'Team Members'],
          ['availability', 'Availability'],
          ['schedule', 'Team Schedule']
        ].map(([key, label]) => `
          <button
            type="button"
            class="${tab === key ? 'active' : ''}"
            data-team-action="tab"
            data-id="${key}"
          >
            ${label}
          </button>
        `).join('')}

      </div>

      <div class="team-feedback" role="status" hidden></div>

      ${renderPanel()}

      ${loading ? `
        <div class="team-loading">
          Loading...
        </div>
      ` : `
        <div class="team-page-content">
          ${tab === 'members'
            ? renderMembers()
            : tab === 'availability'
              ? renderAvailability()
              : renderSchedule()}
        </div>
      `}
    `;
  }

  async function load() {
    const id = ++requestId;

    loading = true;
    render();

    try {
      if (tab === 'members') {

        const rows = await allPages(page =>
          archived
            ? teamService.archived({ page })
            : teamService.list({ page })
        );

        if (id !== requestId) return;

        if (archived) {
          archivedMembers = rows;
        } else {
          members = rows;
        }

      } else if (tab === 'availability') {

        const response = await teamService.availability({
          starts_at: studioDateTime(
            period.date,
            period.start
          ),

          ends_at: studioDateTime(
            period.date,
            period.end
          )
        });

        if (id !== requestId) return;

        availability = response.data || [];

      } else {

        const rows = await allPages(page =>
          teamService.schedule({
            page,

            from: studioDateTime(
              schedulePeriod.from,
              '00:00'
            ),

            to: studioDateTime(
              addDays(schedulePeriod.to, 1),
              '00:00'
            )
          })
        );

        if (id !== requestId) return;

        schedules = rows;

      }

      loading = false;
      render();

    } catch (error) {
      if (id !== requestId) return;

      loading = false;

      if (tab === 'members') {
        if (archived) archivedMembers = [];
        else members = [];
      } else if (tab === 'availability') {
        availability = [];
      } else {
        schedules = [];
      }

      render();
      feedback(error.message || 'Unable to load team data.');
    }
  }

  async function perform(button, operation) {
    if (busy) return;

    busy = true;

    const buttons = [...root.querySelectorAll('button')];

    const previous = buttons.map(item => item.disabled);

    buttons.forEach(item => {
      item.disabled = true;
    });

    try {
      await operation();

    } catch (error) {
      feedback(error.message || 'Unable to complete the request.');

    } finally {
      busy = false;

      buttons.forEach((item, index) => {
        if (item.isConnected) {
          item.disabled = previous[index];
        }
      });
    }
  }

  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-team-action]');

    if (!button || !root.contains(button) || busy) {
      return;
    }

    const action = button.dataset.teamAction;
    const id = button.dataset.id;

    if (action === 'tab') {
      tab = id;
      panel = null;
      search = '';
      await load();
      return;
    }

    if (action === 'add') {
      panel = {
        type: 'member',
        member: {}
      };

      render();
      return;
    }

    if (action === 'close-panel') {
      panel = null;
      render();
      return;
    }

    if (action === 'toggle-archived') {
      archived = !archived;
      search = '';
      panel = null;
      await load();
      return;
    }

    if (action === 'edit' || action === 'leave') {

      const member = [
        ...members,
        ...availability
      ].find(item => item.id === id);

      if (!member) return;

      panel = {
        type: action === 'edit' ? 'member' : 'leave',
        member
      };

      render();
      return;
    }

    if (action === 'archive') {
      if (!window.confirm('Archive this team member?')) {
        return;
      }

      await perform(button, async () => {
        await teamService.remove(id);
        await load();
        feedback('Team member archived successfully.', true);
      });
    }

    if (action === 'restore') {
      await perform(button, async () => {
        await teamService.restore(id);
        await load();
        feedback('Team member restored successfully.', true);
      });
    }

    if (action === 'cancel-leave') {
      if (!window.confirm('Cancel this leave period?')) {
        return;
      }

      await perform(button, async () => {
        await teamService.cancelUnavailable(id);
        await load();
        feedback('Leave cancelled successfully.', true);
      });
    }
  });

  root.addEventListener('input', event => {
    if (!event.target.matches('[data-team-search]')) {
      return;
    }

    search = event.target.value;

    const content = root.querySelector('.team-page-content');

    if (!content) return;

    const position = event.target.selectionStart;

    content.innerHTML = renderMembers();

    const nextInput = content.querySelector(
      '[data-team-search]'
    );

    nextInput?.focus();
    nextInput?.setSelectionRange(position, position);
  });

  root.addEventListener('submit', async event => {
    const form = event.target;

    const type = form.dataset.teamForm;

    if (!type) return;

    event.preventDefault();
    event.stopPropagation();

    if (busy) return;

    const values = Object.fromEntries(
      new FormData(form)
    );

    await perform(event.submitter, async () => {

      if (type === 'member') {

        const data = {
          full_name: values.full_name.trim(),
          phone: values.phone.trim(),
          email: values.email.trim(),
          notes: values.notes.trim(),

          roles: [...new Set(
            values.roles.split(',')
              .map(role => role.trim())
              .filter(Boolean)
          )],

          is_active: values.is_active === 'true'
        };

        if (panel.member.id) {
          await teamService.update(
            panel.member.id,
            data
          );
        } else {
          await teamService.create(data);
        }

        panel = null;
        tab = 'members';
        archived = false;

        await load();

        feedback(
          'Team member saved successfully.',
          true
        );

      } else if (type === 'leave') {

        await teamService.setUnavailable({

          team_member_id: panel.member.id,

          starts_at: studioDateTime(
            values.startDate,
            values.startTime
          ),

          ends_at: studioDateTime(
            values.endDate,
            values.endTime
          ),

          reason: values.reason.trim(),

          notes: values.notes.trim()
        });

        panel = null;

        await load();

        feedback(
          'Unavailability saved successfully.',
          true
        );

      } else if (type === 'availability') {

        if (
          values.end <= values.start
        ) {
          throw new Error(
            'End time must be after start time.'
          );
        }

        period = values;
        await load();

      } else if (type === 'schedule') {

        if (values.to < values.from) {
          throw new Error(
            'End date must not be before start date.'
          );
        }

        schedulePeriod = values;
        await load();

      }

    });
  });

  load();
}