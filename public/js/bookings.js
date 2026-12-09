// public/js/bookings.js
const PAGE_SIZE = 10;

const elements = {
  form: document.getElementById('bookings-filter-form'),
  ticketClass: document.getElementById('filter-ticket-class'),
  startDate: document.getElementById('filter-start-date'),
  endDate: document.getElementById('filter-end-date'),
  clearBtn: document.getElementById('clear-filters-btn'),
  activeFilters: document.getElementById('bookings-active-filters'),
  loading: document.getElementById('bookings-loading'),
  error: document.getElementById('bookings-error'),
  empty: document.getElementById('bookings-empty'),
  list: document.getElementById('bookings-list'),
  pagination: document.getElementById('bookings-pagination'),
  prevBtn: document.getElementById('prev-btn'),
  nextBtn: document.getElementById('next-btn'),
  paginationInfo: document.getElementById('pagination-info'),
  template: document.getElementById('booking-card-template'),
};

function readStateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const rawPage = Number.parseInt(params.get('page') || '1', 10);
  const rawLimit = Number.parseInt(params.get('limit') || String(PAGE_SIZE), 10);

  return {
    page: Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1,
    limit: Number.isSafeInteger(rawLimit) && rawLimit > 0 ? rawLimit : PAGE_SIZE,
    ticketClass: (params.get('ticketClass') || '').trim(),
    startDate: (params.get('startDate') || '').trim(),
    endDate: (params.get('endDate') || '').trim(),
  };
}

function writeStateToUrl(state) {
  const params = new URLSearchParams();
  if (state.page > 1) params.set('page', String(state.page));
  if (state.limit !== PAGE_SIZE) params.set('limit', String(state.limit));
  if (state.ticketClass) params.set('ticketClass', state.ticketClass);
  if (state.startDate) params.set('startDate', state.startDate);
  if (state.endDate) params.set('endDate', state.endDate);

  const queryString = params.toString();
  const nextUrl = queryString
    ? `${window.location.pathname}?${queryString}`
    : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}

function syncInputsFromState(state) {
  if (elements.ticketClass) elements.ticketClass.value = state.ticketClass;
  if (elements.startDate) elements.startDate.value = state.startDate;
  if (elements.endDate) elements.endDate.value = state.endDate;
}

function renderActiveFiltersSummary(filters = {}) {
  if (!elements.activeFilters) return;
  const parts = [];
  if (filters.ticketClass) parts.push(`Class: ${filters.ticketClass}`);
  if (filters.startDate) parts.push(`From: ${filters.startDate}`);
  if (filters.endDate) parts.push(`To: ${filters.endDate}`);
  elements.activeFilters.textContent = parts.length > 0
    ? `Active filters — ${parts.join(' | ')}`
    : 'Showing all bookings (newest first).';
}

function formatRefValue(value) {
  if (!value) return '-';
  if (typeof value === 'object') {
    return value.title || value.name || value.code || value.id || value._id || '-';
  }
  return String(value);
}

function renderBookingCard(booking) {
  const clone = elements.template.content.cloneNode(true);
  const setField = (fieldName, text) => {
    const target = clone.querySelector(`[data-field="${fieldName}"]`);
    if (target) target.textContent = text ?? '-';
  };

  setField('id', booking.id || booking._id || '-');
  setField('tripId', formatRefValue(booking.tripId));
  setField('scheduleId', formatRefValue(booking.scheduleId));
  setField('ticketClass', booking.ticketClass || '-');
  setField('selectedDay', booking.selectedDay || '-');
  setField('createdAt', booking.createdAt || '-');

  const passengersList = clone.querySelector('[data-field="passengers"]');
  if (passengersList) {
    passengersList.replaceChildren();
    const passengers = Array.isArray(booking.passengers) ? booking.passengers : [];
    if (passengers.length === 0) {
      const li = document.createElement('li');
      li.textContent = 'No passenger details listed';
      passengersList.appendChild(li);
    } else {
      passengers.forEach((passenger) => {
        const li = document.createElement('li');
        const fullName = [passenger.firstName, passenger.lastName]
          .filter(Boolean)
          .join(' ')
          .trim();
        li.textContent = passenger.email
          ? `${fullName || 'Passenger'} (${passenger.email})`
          : fullName || 'Passenger';
        passengersList.appendChild(li);
      });
    }
  }

  return clone;
}

function setStatus({ loading = false, error = '', empty = false }) {
  if (elements.loading) elements.loading.hidden = !loading;
  if (elements.error) {
    elements.error.hidden = !error;
    elements.error.textContent = error;
  }
  if (elements.empty) elements.empty.hidden = !empty;
}

function renderPagination(meta) {
  if (!elements.pagination) return;
  const { page, totalPages, totalItems } = meta;

  if (totalItems === 0 || totalPages <= 0) {
    elements.pagination.hidden = true;
    return;
  }

  elements.pagination.hidden = false;
  if (elements.paginationInfo) {
    elements.paginationInfo.textContent = `Page ${page} of ${totalPages} (${totalItems} total)`;
  }
  if (elements.prevBtn) elements.prevBtn.disabled = page <= 1;
  if (elements.nextBtn) elements.nextBtn.disabled = page >= totalPages;
}

async function loadBookings(state) {
  writeStateToUrl(state);
  setStatus({ loading: true, error: '', empty: false });
  if (elements.list) elements.list.replaceChildren();
  if (elements.pagination) elements.pagination.hidden = true;

  const params = new URLSearchParams({
    page: String(state.page),
    limit: String(state.limit),
  });
  if (state.ticketClass) params.set('ticketClass', state.ticketClass);
  if (state.startDate) params.set('startDate', state.startDate);
  if (state.endDate) params.set('endDate', state.endDate);

  try {
    const response = await fetch(`/api/bookings?${params.toString()}`, {
      credentials: 'same-origin',
    });
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.message || `Request failed with status ${response.status}`);
    }

    const bookings = Array.isArray(payload.data) ? payload.data : [];
    const meta = payload.meta || {
      page: state.page,
      limit: state.limit,
      totalItems: bookings.length,
      totalPages: bookings.length > 0 ? 1 : 0,
      filters: {},
    };

    renderActiveFiltersSummary(meta.filters);
    setStatus({ loading: false, error: '', empty: bookings.length === 0 });
    if (bookings.length > 0 && elements.list && elements.template) {
      const fragment = document.createDocumentFragment();
      bookings.forEach((booking) => fragment.appendChild(renderBookingCard(booking)));
      elements.list.appendChild(fragment);
    }
    renderPagination(meta);
  } catch (error) {
    setStatus({
      loading: false,
      error: error.message || 'Unable to load bookings.',
      empty: false,
    });
  }
}

let currentState = readStateFromUrl();
syncInputsFromState(currentState);

if (elements.form) {
  elements.form.addEventListener('submit', (event) => {
    event.preventDefault();
    currentState = {
      ...currentState,
      page: 1,
      ticketClass: elements.ticketClass ? elements.ticketClass.value.trim() : '',
      startDate: elements.startDate ? elements.startDate.value.trim() : '',
      endDate: elements.endDate ? elements.endDate.value.trim() : '',
    };
    loadBookings(currentState);
  });
}

if (elements.clearBtn) {
  elements.clearBtn.addEventListener('click', () => {
    currentState = {
      ...currentState,
      page: 1,
      ticketClass: '',
      startDate: '',
      endDate: '',
    };
    syncInputsFromState(currentState);
    loadBookings(currentState);
  });
}

if (elements.prevBtn) {
  elements.prevBtn.addEventListener('click', () => {
    if (currentState.page > 1) {
      currentState = { ...currentState, page: currentState.page - 1 };
      loadBookings(currentState);
    }
  });
}

if (elements.nextBtn) {
  elements.nextBtn.addEventListener('click', () => {
    currentState = { ...currentState, page: currentState.page + 1 };
    loadBookings(currentState);
  });
}

window.addEventListener('popstate', () => {
  currentState = readStateFromUrl();
  syncInputsFromState(currentState);
  loadBookings(currentState);
});

loadBookings(currentState);
