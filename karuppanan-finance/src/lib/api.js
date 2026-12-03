import { API_URL } from './config';

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// One place for every network call: timeout, JSON parsing and human-readable errors.
export async function request(path, { method = 'GET', body, token, timeoutMs = 60000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` })
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ApiError('The server is taking too long to respond. It may be waking up, so please try again in a minute.');
    }
    throw new ApiError('Cannot reach the server. Check your internet connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON body (for example a proxy error page)
  }

  if (!res.ok) {
    let message = data?.error;
    if (!message) {
      if (res.status === 404) message = 'This feature is not available on the server yet. Please update the server and try again.';
      else if (res.status >= 500) message = 'The server had a problem. Please try again in a moment.';
      else message = `Request failed (${res.status}).`;
    }
    throw new ApiError(message, res.status);
  }
  return data;
}
