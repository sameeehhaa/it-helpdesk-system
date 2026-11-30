import type { Toast } from '../../context/toast-context';
import { Icon } from './Icon';

const STYLES = {
  success: { box: 'border-emerald-200 bg-white', icon: 'text-emerald-600', name: 'check' as const },
  error: { box: 'border-red-200 bg-white', icon: 'text-red-600', name: 'alert' as const },
  info: { box: 'border-blue-200 bg-white', icon: 'text-blue-700', name: 'info' as const },
};

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: Toast[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 sm:items-end"
    >
      {toasts.map((toast) => {
        const style = STYLES[toast.type];
        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border p-3 shadow-lg ${style.box}`}
          >
            <Icon name={style.name} className={`mt-0.5 h-5 w-5 shrink-0 ${style.icon}`} />
            <p className="flex-1 text-sm text-slate-800">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded p-0.5 text-slate-400 hover:text-slate-600"
              aria-label="Dismiss notification"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
