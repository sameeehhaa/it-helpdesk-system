import { allowedTransitions } from '../constants/tickets';
import { formatDuration } from './format';
import { passwordRules, validateEmail, validatePassword, validateRequiredLength } from './validation';

describe('validation helpers', () => {
  it('validates email', () => {
    expect(validateEmail('')).toBe('Email is required');
    expect(validateEmail('foo@bar')).toBe('Enter a valid email address');
    expect(validateEmail('foo@bar.com')).toBeUndefined();
  });

  it('enforces the password policy', () => {
    expect(validatePassword('')).toBe('Password is required');
    expect(validatePassword('alllowercase1!')).toBeDefined();
    expect(validatePassword('Str0ng!Pass')).toBeUndefined();
    expect(passwordRules('Ab1!').filter((rule) => !rule.met).map((rule) => rule.label)).toEqual([
      'At least 8 characters',
    ]);
  });

  it('checks trimmed length', () => {
    const limits = { min: 5, max: 10 };
    expect(validateRequiredLength('Title', '   ', limits)).toBe('Title is required');
    expect(validateRequiredLength('Title', ' abc ', limits)).toBe('Title must be at least 5 characters');
    expect(validateRequiredLength('Title', 'x'.repeat(11), limits)).toBe('Title must be at most 10 characters');
  });
});

describe('allowedTransitions (mirrors backend rules)', () => {
  const staff = { isStaff: true, isCreator: false, hasAssignee: true };
  const creator = { isStaff: false, isCreator: true, hasAssignee: true };

  it('staff can move an assigned ticket forward', () => {
    expect(allowedTransitions('assigned', staff)).toEqual(['in_progress', 'on_hold', 'resolved', 'closed']);
  });

  it('work statuses require an assignee', () => {
    expect(allowedTransitions('reopened', { ...staff, hasAssignee: false })).toEqual(['closed']);
  });

  it('creators can only close or reopen', () => {
    expect(allowedTransitions('in_progress', creator)).toEqual([]);
    expect(allowedTransitions('resolved', creator)).toEqual(['closed', 'reopened']);
    expect(allowedTransitions('open', creator)).toEqual(['closed']);
  });

  it('other employees get no actions', () => {
    expect(allowedTransitions('resolved', { isStaff: false, isCreator: false, hasAssignee: true })).toEqual([]);
  });
});

describe('formatDuration', () => {
  it('formats short, medium and long durations', () => {
    expect(formatDuration(null)).toBe('no resolved tickets yet');
    expect(formatDuration(0.001)).toBe('1 minute');
    expect(formatDuration(0.5)).toBe('30 minutes');
    expect(formatDuration(5.25)).toBe('5.3 hours');
    expect(formatDuration(72)).toBe('3 days');
  });
});
