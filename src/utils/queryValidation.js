const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class ApiError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

export const ValidationError = ApiError;

function parsePositiveInt(rawValue, fieldName, { defaultValue, max }) {
  if (rawValue === undefined || rawValue === '') {
    return defaultValue;
  }

  const str = String(rawValue).trim();
  if (!/^\d+$/.test(str)) {
    throw new ApiError(`${fieldName} must be a positive integer.`, 400);
  }

  const num = Number.parseInt(str, 10);
  if (!Number.isSafeInteger(num) || num < 1) {
    throw new ApiError(`${fieldName} must be at least 1.`, 400);
  }

  if (max !== undefined && num > max) {
    throw new ApiError(`${fieldName} must not exceed ${max}.`, 400);
  }

  return num;
}

export function parsePagination(query = {}) {
  const page = parsePositiveInt(query.page, 'page', { defaultValue: 1 });
  const limit = parsePositiveInt(query.limit, 'limit', { defaultValue: 10, max: 100 });
  return { page, limit };
}

function parseIsoDateOnly(rawDate, fieldName) {
  const value = String(rawDate).trim();
  if (!ISO_DATE_RE.test(value)) {
    throw new ApiError(`${fieldName} must be a valid date in YYYY-MM-DD format.`);
  }

  const utcDate = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(utcDate.getTime()) ||
    utcDate.toISOString().slice(0, 10) !== value
  ) {
    throw new ApiError(`${fieldName} is not a valid calendar date.`);
  }

  return { isoDate: value, utcDate };
}

function addOneUtcDayIso(utcDate) {
  const next = new Date(utcDate);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

export function parseBookingFilters(query = {}, allowedTicketClasses = null) {
  const filters = {};
  const mongoFilter = {};

  if (query.ticketClass !== undefined && String(query.ticketClass).trim() !== '') {
    const ticketClass = String(query.ticketClass).trim();
    if (Array.isArray(allowedTicketClasses) && allowedTicketClasses.length > 0) {
      const matched = allowedTicketClasses.find(
        (value) => String(value).toLowerCase() === ticketClass.toLowerCase()
      );
      if (!matched) {
        throw new ApiError(
          `Invalid ticketClass "${ticketClass}". Allowed values: ${allowedTicketClasses.join(', ')}.`
        );
      }
      filters.ticketClass = matched;
      mongoFilter.ticketClass = matched;
    } else {
      filters.ticketClass = ticketClass;
      mongoFilter.ticketClass = ticketClass;
    }
  }

  let startObj = null;
  let endObj = null;

  if (query.startDate !== undefined && String(query.startDate).trim() !== '') {
    startObj = parseIsoDateOnly(query.startDate, 'startDate');
    filters.startDate = startObj.isoDate;
  }

  if (query.endDate !== undefined && String(query.endDate).trim() !== '') {
    endObj = parseIsoDateOnly(query.endDate, 'endDate');
    filters.endDate = endObj.isoDate;
  }

  if (startObj && endObj && startObj.isoDate > endObj.isoDate) {
    throw new ApiError('startDate cannot be after endDate.');
  }

  if (startObj || endObj) {
    const createdAtRange = {};
    if (startObj) {
      createdAtRange.$gte = `${startObj.isoDate}T00:00:00.000Z`;
    }
    if (endObj) {
      createdAtRange.$lt = `${addOneUtcDayIso(endObj.utcDate)}T00:00:00.000Z`;
    }
    mongoFilter.createdAt = createdAtRange;
  }

  return { filters, mongoFilter };
}