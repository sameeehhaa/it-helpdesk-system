import { AxiosError, AxiosHeaders } from 'axios';
import { ApiError, getErrorMessage, toApiError } from './errors';

function axiosErrorWith(status: number, data: unknown) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, null, {
    status,
    statusText: '',
    headers: {},
    config,
    data,
  });
}

describe('toApiError', () => {
  it('reads the standard error envelope', () => {
    const error = toApiError(
      axiosErrorWith(404, {
        success: false,
        message: 'Ticket not found',
        error: { code: 'TICKET_NOT_FOUND', details: null },
      }),
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(404);
    expect(error.code).toBe('TICKET_NOT_FOUND');
    expect(error.message).toBe('Ticket not found');
  });

  it('maps validation details to field errors', () => {
    const error = toApiError(
      axiosErrorWith(422, {
        success: false,
        message: 'Request validation failed',
        error: {
          code: 'VALIDATION_ERROR',
          details: [
            { field: 'email', message: 'Invalid email', type: 'value_error' },
            { field: 'password', message: 'Too weak', type: 'value_error' },
          ],
        },
      }),
    );
    expect(error.fieldErrors).toEqual({ email: 'Invalid email', password: 'Too weak' });
  });

  it('gives a friendly message for server errors without an envelope', () => {
    expect(toApiError(axiosErrorWith(502, '<html>Bad gateway</html>')).message).toMatch(/server encountered an error/i);
  });

  it('detects network errors', () => {
    const error = toApiError(new AxiosError('Network Error', 'ERR_NETWORK'));
    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.status).toBe(0);
    expect(error.message).toMatch(/unable to reach the server/i);
  });

  it('detects timeouts', () => {
    expect(toApiError(new AxiosError('timeout', 'ECONNABORTED')).code).toBe('TIMEOUT');
  });

  it('handles unknown values', () => {
    expect(getErrorMessage('boom')).toBe('An unexpected error occurred');
  });
});
