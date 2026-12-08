import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'error';
  message: string;
}

export const ToastContainer: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-full px-4 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-xl text-xs"
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />}
          {t.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />}
          {t.type === 'info' && <Info className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />}
          <span className="flex-1 leading-relaxed">{t.message}</span>
          <button
            onClick={() => onDismiss(t.id)}
            className="p-1 rounded hover:bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export const ConfirmDialog: React.FC<{
  dialog: ConfirmOptions | null;
  onClose: () => void;
}> = ({ dialog, onClose }) => {
  if (!dialog) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-6 shadow-2xl">
        <h3 className="font-display text-lg font-bold text-[var(--vx-text)]">{dialog.title}</h3>
        <p className="mt-2 text-sm text-[var(--vx-text-muted)] leading-relaxed">{dialog.message}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[var(--vx-text)] hover:opacity-90"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              dialog.onConfirm();
              onClose();
            }}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-semibold text-white ${
              dialog.destructive
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95'
            }`}
          >
            {dialog.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
