import { passwordRules } from '../../utils/validation';
import { Icon } from './Icon';

export function PasswordChecklist({ password }: { password: string }) {
  return (
    <ul className="mt-1 grid gap-0.5 sm:grid-cols-2" aria-label="Password requirements">
      {passwordRules(password).map((rule) => (
        <li
          key={rule.label}
          className={`flex items-center gap-1.5 text-xs ${rule.met ? 'text-emerald-700' : 'text-slate-500'}`}
        >
          <Icon name={rule.met ? 'check' : 'close'} className="h-3.5 w-3.5" />
          <span>
            {rule.label}
            <span className="sr-only">{rule.met ? ' (met)' : ' (not met)'}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
