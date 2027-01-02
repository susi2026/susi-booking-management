export const BOOKING_STATUSES = [
  'Pending',
  'Confirmed',
  'In Progress',
  'Completed',
  'Cancelled'
];

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

const statusClass = status =>
  String(status)
    .toLowerCase()
    .replace(/[^a-z]+/g, '-');

const descriptions = {
  Pending: 'Awaiting confirmation',
  Confirmed: 'Booking confirmed',
  'In Progress': 'Photography session underway',
  Completed: 'Booking completed',
  Cancelled: 'Booking cancelled'
};

export function bookingStatusControl(
  booking,
  type = 'main'
) {
  const status = booking.status || 'Pending';

  const options = BOOKING_STATUSES.includes(status)
    ? BOOKING_STATUSES
    : [status, ...BOOKING_STATUSES];

  return `
    <span class="studio-status-control">

      <button
        type="button"
        class="studio-status-trigger ${esc(statusClass(status))}"
        data-studio-status
        aria-label="Change booking status for ${esc(booking.name)}"
        aria-haspopup="menu"
        aria-expanded="false"
      >
        <i class="studio-status-dot"></i>

        <span>${esc(status)}</span>

        <i class="studio-status-chevron"></i>
      </button>

      <select
        hidden
        class="studio-status-native"
        ${type === 'mini'
          ? 'data-mini-status-id'
          : 'data-status-id'}="${esc(booking.id)}"
        aria-hidden="true"
        tabindex="-1"
      >

        ${options.map(value => `
          <option
            value="${esc(value)}"
            ${value === status ? 'selected' : ''}
          >
            ${esc(value)}
          </option>
        `).join('')}

      </select>

    </span>
  `;
}

let currentMenu = null;
let currentTrigger = null;

function closeStatusMenu(focus = false) {
  const trigger = currentTrigger;

  currentMenu?.remove();

  if (trigger) {
    trigger.setAttribute('aria-expanded', 'false');

    if (focus && trigger.isConnected) {
      trigger.focus();
    }
  }

  currentMenu = null;
  currentTrigger = null;
}

function openStatusMenu(trigger) {

  if (currentTrigger === trigger) {
    closeStatusMenu();
    return;
  }

  closeStatusMenu();

  const select = trigger.parentElement.querySelector(
    '.studio-status-native'
  );

  if (!select || select.disabled) return;

  const menu = document.createElement('div');

  menu.className = 'studio-status-menu';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Booking status');

  for (const status of BOOKING_STATUSES) {

    const item = document.createElement('button');

    item.type = 'button';

    item.className =
      `studio-status-item ${statusClass(status)}`;

    item.setAttribute('role', 'menuitemradio');

    item.setAttribute(
      'aria-checked',
      String(select.value === status)
    );

    item.innerHTML = `
      <i class="studio-status-dot"></i>

      <span class="studio-status-item-text">
        <strong>${esc(status)}</strong>
        <small>${esc(descriptions[status])}</small>
      </span>

      ${select.value === status
        ? '<span class="studio-status-check">✓</span>'
        : ''}
    `;

    item.addEventListener('click', event => {
      event.stopPropagation();

      closeStatusMenu(true);

      if (
        !select.isConnected ||
        select.disabled ||
        select.value === status
      ) {
        return;
      }

      select.value = status;

      select.dispatchEvent(
        new Event('change', {
          bubbles: true
        })
      );
    });

    menu.appendChild(item);
  }

  document.body.appendChild(menu);

  currentMenu = menu;
  currentTrigger = trigger;

  trigger.setAttribute('aria-expanded', 'true');

  const rect = trigger.getBoundingClientRect();
  const width = Math.min(250, window.innerWidth - 24);

  menu.style.width = `${width}px`;

  const left = Math.max(
    12,
    Math.min(
      rect.left,
      window.innerWidth - width - 12
    )
  );

  menu.style.left = `${left}px`;

  let top = rect.bottom + 8;

  if (top + menu.offsetHeight > window.innerHeight - 12) {
    top = Math.max(
      12,
      rect.top - menu.offsetHeight - 8
    );
  }

  menu.style.top = `${top}px`;

  const selected = menu.querySelector(
    '[aria-checked="true"]'
  );

  (selected || menu.firstElementChild)?.focus();
}

document.addEventListener('click', event => {

  const trigger = event.target.closest(
    '[data-studio-status]'
  );

  if (trigger) {
    event.stopPropagation();
    openStatusMenu(trigger);
    return;
  }

  if (
    currentMenu &&
    !currentMenu.contains(event.target)
  ) {
    closeStatusMenu();
  }

});

document.addEventListener('keydown', event => {

  if (!currentMenu) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeStatusMenu(true);
    return;
  }

  if (event.key === 'Tab') {
    closeStatusMenu();
    return;
  }

  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) {
    return;
  }

  event.preventDefault();

  const buttons = [
    ...currentMenu.querySelectorAll('button')
  ];

  const index = buttons.indexOf(
    document.activeElement
  );

  const direction = event.key === 'ArrowDown'
    ? 1
    : -1;

  const next =
    (index + direction + buttons.length) %
    buttons.length;

  buttons[next]?.focus();

});

window.addEventListener('resize', () => {
  closeStatusMenu();
});

document.addEventListener('scroll', event => {
  if (
    currentMenu &&
    !currentMenu.contains(event.target)
  ) {
    closeStatusMenu();
  }
}, true);