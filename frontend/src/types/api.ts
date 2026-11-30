/** Standard API envelopes returned by the FastAPI backend. */

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}

export interface ApiErrorBody {
  success: false;
  message: string;
  error: {
    code: string;
    details: unknown;
  };
}

export interface ValidationDetail {
  field: string;
  message: string;
  type: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export type SortOrder = 'asc' | 'desc';
