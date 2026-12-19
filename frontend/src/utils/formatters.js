export function formatCurrency(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(num);
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const STATUS_STYLES = {
  // Issue statuses
  ISSUED: 'bg-blue-50 text-blue-700 border-blue-200',
  RETURNED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OVERDUE: 'bg-rose-50 text-rose-700 border-rose-200',
  LOST: 'bg-slate-100 text-slate-700 border-slate-300',
  // Availability
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  LOW_STOCK: 'bg-amber-50 text-amber-700 border-amber-200',
  UNAVAILABLE: 'bg-rose-50 text-rose-700 border-rose-200',
  // Reservations
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  APPROVED: 'bg-blue-50 text-blue-700 border-blue-200',
  FULFILLED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  EXPIRED: 'bg-slate-100 text-slate-600 border-slate-200',
  // Fines
  UNPAID: 'bg-rose-50 text-rose-700 border-rose-200',
  PARTIAL: 'bg-amber-50 text-amber-700 border-amber-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  WAIVED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  // Roles
  ADMIN: 'bg-navy-900 text-white border-navy-900',
  LIBRARIAN: 'bg-blue-50 text-blue-700 border-blue-200',
  STUDENT: 'bg-slate-100 text-slate-700 border-slate-200',
  // Transactions
  ISSUE: 'bg-blue-50 text-blue-700 border-blue-200',
  RETURN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RESERVATION: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  FINE_ASSESSED: 'bg-amber-50 text-amber-700 border-amber-200',
  FINE_PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FINE_WAIVED: 'bg-slate-100 text-slate-700 border-slate-200',
};
