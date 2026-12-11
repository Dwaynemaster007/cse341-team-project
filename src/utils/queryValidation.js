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