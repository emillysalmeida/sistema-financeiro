import React from 'react';
import { X } from 'lucide-react';
import { formatCurrencyBRL } from '../../utils/formatters';
import { useFaline } from '../../context/FalineContext';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-border-soft/80 bg-surface p-4 shadow-xs transition-colors dark:border-zinc-800 dark:bg-zinc-900 ${className}`}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none min-h-[44px]';
  const variants = {
    primary: 'bg-faline-deep text-white hover:bg-faline-deep/90 shadow-xs',
    secondary:
      'bg-faline-beige/40 text-faline-coffee hover:bg-faline-beige/60 dark:bg-zinc-800 dark:text-faline-cream dark:hover:bg-zinc-700',
    ghost:
      'bg-transparent text-faline-deep hover:bg-faline-blue/15 dark:text-faline-blue dark:hover:bg-faline-blue/10',
    danger: 'bg-status-danger text-white hover:bg-status-danger/90',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-sm min-h-[38px]',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-5 py-3 text-base',
  };

  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-faline-cream p-5 shadow-xl sm:rounded-3xl dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-faline-coffee dark:text-faline-cream">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-10 w-10 items-center justify-center rounded-full text-faline-taupe hover:bg-faline-beige/30 dark:text-zinc-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function CurrencyText({
  cents,
  className = '',
  showSign = false,
}: {
  cents: number;
  className?: string;
  showSign?: boolean;
}) {
  const { settings } = useFaline();
  const hidden = settings?.hideValues ?? false;
  const formatted = formatCurrencyBRL(Math.abs(cents), hidden);
  if (hidden) return <span className={className}>{formatted}</span>;
  const prefix = cents < 0 ? '-' : showSign && cents > 0 ? '+' : '';
  return (
    <span className={className}>
      {prefix}
      {formatted}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-faline-beige bg-surface/60 px-6 py-10 text-center dark:border-zinc-700 dark:bg-zinc-900/50">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-faline-blue/20 text-faline-deep dark:text-faline-blue">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-faline-coffee dark:text-faline-cream">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-faline-taupe dark:text-zinc-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
