import { STATUS_STYLES } from '../utils/formatters';

export default function Badge({ value, label, className = '' }) {
  const key = String(value || '').toUpperCase();
  const style = STATUS_STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  const text = label || String(value || '—').replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight ${style} ${className}`}
    >
      {text}
    </span>
  );
}
