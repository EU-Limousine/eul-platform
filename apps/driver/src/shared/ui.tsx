import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

/** The few building blocks every driver screen uses. Big touch targets (at least 48 px). */
export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' }) {
  const look =
    variant === 'primary'
      ? 'bg-gold text-navy-900 font-semibold hover:brightness-105'
      : 'border border-navy-600 text-on-dark hover:bg-navy-800';
  return <button {...props} className={`min-h-12 w-full rounded-full px-5 text-base disabled:opacity-50 ${look} ${className}`} />;
}

export function Field({ label, hint, error, id, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null; id: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-on-dark-muted">
        {label}
      </label>
      <input
        id={id}
        {...props}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className="min-h-12 w-full rounded-lg border border-navy-600 bg-navy-850 px-4 text-lg text-on-dark placeholder:text-navy-600 focus:border-gold focus:outline-none"
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-on-dark-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-[#ff9b9e]">
          {error}
        </p>
      )}
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-navy-700 bg-navy-850 p-5 ${className}`}>{children}</section>;
}

export function Brand() {
  return (
    <div className="text-center">
      <img src="/icons/icon-192.png" alt="" className="mx-auto h-16 w-16 rounded-2xl" />
      <p className="mt-3 font-display text-2xl font-semibold">EU Limousine</p>
    </div>
  );
}
