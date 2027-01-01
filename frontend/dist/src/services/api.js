const API_BASE_URL = (
  ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://127.0.0.1:4100/api/v1'
    : 'https://susi-booking-management.susidigital20.workers.dev/api/v1'
);
let session = null;
let refreshPromise = null;

export class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message);

    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function setSession(value) {
  session = value;
}

export function getSession() {
  return session;
}

export function clearSession() {
  session = null;
}

async function request(
  path,
  {
    method = 'GET',
    body,
    authenticated = true,
    retry = true
  } = {}
) {
  const headers = {
    Accept: 'application/json'
  };

  const multipart = body instanceof FormData;

  if (body !== undefined && !multipart) {
    headers['Content-Type'] = 'application/json';
  }

  if (authenticated && session?.accessToken) {
    headers.Authorization =
      `Bearer ${session.accessToken}`;
  }

  let response;

  try {
    response = await fetch(
      `${API_BASE_URL}${path}`,
      {
        method,
        headers,
        cache: 'no-store',
        body: body === undefined
          ? undefined
          : multipart ? body : JSON.stringify(body)
      }
    );
  } catch {
    throw new ApiError(
      'Unable to connect to the studio server.',
      0
    );
  }

  const result = await response.json().catch(
    () => null
  );

  if (
    response.status === 401 &&
    authenticated &&
    retry &&
    session?.refreshToken
  ) {
    await refreshSession();

    return request(path, {
      method,
      body,
      authenticated,
      retry: false
    });
  }

  if (!response.ok || result?.success === false) {
    if (
      authenticated &&
      [401, 403].includes(response.status)
    ) {
      if (response.status === 401) {
        clearSession();

        window.dispatchEvent(
          new Event('susi:session-expired')
        );
      }
    }

    throw new ApiError(
      result?.message || 'Request failed.',
      response.status,
      result?.errors || null
    );
  }

  return result;
}

export async function refreshSession() {
  if (refreshPromise) return refreshPromise;

  if (!session?.refreshToken) {
    throw new ApiError(
      'Please sign in again.',
      401
    );
  }

  const refreshToken = session.refreshToken;

  refreshPromise = (async () => {
    try {
      const result = await request(
        '/auth/refresh',
        {
          method: 'POST',
          authenticated: false,
          retry: false,
          body: { refreshToken }
        }
      );

      if (session?.refreshToken !== refreshToken) {
        throw new ApiError('Session changed.', 401);
      }

      setSession(result.data.session);

      return result.data.session;

    } catch (error) {
      if (
        session?.refreshToken === refreshToken &&
        [401, 403].includes(error.status)
      ) {
        clearSession();

        window.dispatchEvent(
          new Event('susi:session-expired')
        );
      }

      throw error;

    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export const api = {
  get(path, options = {}) {
    return request(path, {
      ...options,
      method: 'GET'
    });
  },

  post(path, body, options = {}) {
    return request(path, {
      ...options,
      method: 'POST',
      body
    });
  },

  patch(path, body, options = {}) {
    return request(path, {
      ...options,
      method: 'PATCH',
      body
    });
  },

  put(path, body, options = {}) {
    return request(path, {
      ...options,
      method: 'PUT',
      body
    });
  },

  delete(path, options = {}) {
    return request(path, {
      ...options,
      method: 'DELETE'
    });
  }
};