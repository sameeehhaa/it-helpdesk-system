/**
 * Client-side validation mirroring the backend rules for fast feedback.
 * The backend re-validates everything; these never replace it.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const LIMITS = {
  fullName: { min: 2, max: 120 },
  password: { min: 8, max: 128 },
  title: { min: 5, max: 200 },
  description: { min: 10, max: 5000 },
  resolution: { min: 5, max: 5000 },
  comment: { min: 1, max: 2000 },
  department: { max: 100 },
} as const;

export type Errors<T extends string = string> = Partial<Record<T, string>>;

export function validateEmail(value: string): string | undefined {
  if (!value.trim()) return 'Email is required';
  if (!EMAIL_PATTERN.test(value.trim())) return 'Enter a valid email address';
  return undefined;
}

export function validateRequiredLength(
  label: string,
  value: string,
  { min, max }: { min: number; max: number },
): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return `${label} is required`;
  if (trimmed.length < min) return `${label} must be at least ${min} characters`;
  if (trimmed.length > max) return `${label} must be at most ${max} characters`;
  return undefined;
}

export interface PasswordRule {
  label: string;
  met: boolean;
}

export function passwordRules(password: string): PasswordRule[] {
  return [
    { label: `At least ${LIMITS.password.min} characters`, met: password.length >= LIMITS.password.min },
    { label: 'An uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'A lowercase letter', met: /[a-z]/.test(password) },
    { label: 'A number', met: /\d/.test(password) },
    { label: 'A special character', met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function validatePassword(password: string): string | undefined {
  if (!password) return 'Password is required';
  if (password.length > LIMITS.password.max) return 'Password is too long';
  const missing = passwordRules(password).filter((rule) => !rule.met);
  if (missing.length) return 'Password does not meet the requirements';
  return undefined;
}

export function hasErrors(errors: Errors): boolean {
  return Object.values(errors).some(Boolean);
}
