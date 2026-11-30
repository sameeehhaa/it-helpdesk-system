import type { SortOrder } from './api';

export type Role = 'employee' | 'it_staff' | 'admin';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  department: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserSummary {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  department: string | null;
}

export interface StaffWorkload extends UserSummary {
  active_tickets: number;
}

export interface TokenData {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: User;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  department?: string | null;
}

export interface UserCreatePayload extends RegisterPayload {
  role: Role;
}

export interface UserUpdatePayload {
  full_name?: string;
  email?: string;
  role?: Role;
  department?: string | null;
}

export interface ProfileUpdatePayload {
  full_name?: string;
  department?: string | null;
}

export interface UserListParams {
  page?: number;
  page_size?: number;
  search?: string;
  role?: Role;
  is_active?: boolean;
  sort_by?: 'created_at' | 'full_name' | 'email' | 'role';
  sort_order?: SortOrder;
}
