import { isAxiosError } from 'axios';
import type { ApiErrorBody, ValidationDetail } from '../types/api';

/** Normalised error thrown by every API call. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(message: string, status: number, code: string, details: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field -> message map for 422 validation errors (for inline form errors). */
  get fieldErrors(): Record<string, string> {
    if (this.status !== 422 || !Array.isArray(this.details)) return {};
    const result: Record<string, string> = {};
    for (const item of this.details as ValidationDetail[]) {
      if (item?.field && !result[item.field]) result[item.field] = item.message;
    }
    return result;
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as ApiErrorBody).success === false &&
    typeof (value as ApiErrorBody).message === 'string'
  );
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isAxiosError(error)) {
    if (error.response) {
      const { status, data } = error.response;
      if (isErrorBody(data)) {
        return new ApiError(data.message, status, data.error?.code ?? 'ERROR', data.error?.details);
      }
      return new ApiError(
        status >= 500 ? 'The server encountered an error. Please try again later.' : 'Request failed',
        status,
        'HTTP_ERROR',
      );
    }
    if (error.code === 'ECONNABORTED') {
      return new ApiError('The request timed out. Please try again.', 0, 'TIMEOUT');
    }
    return new ApiError(
      'Unable to reach the server. Check your connection and try again.',
      0,
      'NETWORK_ERROR',
    );
  }
  return new ApiError('An unexpected error occurred', 0, 'UNKNOWN_ERROR');
}

export function getErrorMessage(error: unknown): string {
  return toApiError(error).message;
}
