// public/js/bookings.js
const PAGE_SIZE = 10;

const elements = {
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

function readPageFromUrl() {
  const rawPage = Number.parseInt(
    new URLSearchParams(window.location.search).get('page') || '1',
    10
  );
  return Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
}

function writePageToUrl(page) {
  const params = new URLSearchParams(window.location.search);
  if (page > 1) {
    params.set('page', String(page));
  } else {
    params.delete('page');
  }
  params.delete('limit');

  const queryString = params.toString();
  const nextUrl = queryString
    ? `${window.location.pathname}?${queryString}`
    : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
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

async function loadPage(page) {
  writePageToUrl(page);
  setStatus({ loading: true, error: '', empty: false });
  if (elements.list) elements.list.replaceChildren();
  if (elements.pagination) elements.pagination.hidden = true;

  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
  });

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
      page,
      limit: PAGE_SIZE,
      totalItems: bookings.length,
      totalPages: bookings.length > 0 ? 1 : 0,
    };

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

let currentPage = readPageFromUrl();

if (elements.prevBtn) {
  elements.prevBtn.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage -= 1;
      loadPage(currentPage);
    }
  });
}

if (elements.nextBtn) {
  elements.nextBtn.addEventListener('click', () => {
    currentPage += 1;
    loadPage(currentPage);
  });
}

window.addEventListener('popstate', () => {
  currentPage = readPageFromUrl();
  loadPage(currentPage);
});

loadPage(currentPage);
