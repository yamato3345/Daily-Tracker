export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, csrfToken, signal } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(csrfToken && { 'X-CSRF-TOKEN': csrfToken }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Could not connect to the server.');
  }

  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const message = response.status === 429
      ? 'Too many attempts. Wait a minute and try again.'
      : 'Something went wrong. Please try again.';
    throw new ApiError(response.status, problem?.detail ?? message);
  }

  return response.status === 204 ? undefined : response.json();
}
