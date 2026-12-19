import { useCallback, useEffect, useState } from 'react';
import { DollarSign, Search } from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function FinesPage() {
  const { isAdmin, isStaff } = useAuth();
  const toast = useToast();

  const [fines, setFines] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [payTarget, setPayTarget] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paying, setPaying] = useState(false);

  const fetchFines = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/circulation/fines/?${params.toString()}`);
      setFines(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load fines.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, toast]);

  useEffect(() => {
    const t = setTimeout(fetchFines, 200);
    return () => clearTimeout(t);
  }, [fetchFines]);

  const openPayModal = (fine) => {
    setPayTarget(fine);
    setPayAmount(String(fine.balance));
    setPayNotes('');
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setPaying(true);
    try {
      await api.post(`/circulation/fines/${payTarget.id}/pay/`, {
        amount: payAmount,
        notes: payNotes,
      });
      toast.success('Fine payment recorded.');
      setPayTarget(null);
      fetchFines();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to process payment.'));
    } finally {
      setPaying(false);
    }
  };

  const handleWaive = async (fine) => {
    if (!window.confirm(`Waive remaining ${formatCurrency(fine.balance)} fine for ${fine.student_name}?`)) {
      return;
    }
    try {
      await api.post(`/circulation/fines/${fine.id}/waive/`, { notes: 'Waived by administrator' });
      toast.success('Fine waived.');
      fetchFines();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to waive fine.'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy-900">Fines &amp; Payments</h1>
        <p className="mt-1 text-sm text-slate-600">
          {isStaff
            ? 'Track overdue and damage fines, record payments, and manage fee waivers.'
            : 'Review your assessed library fines and payment history.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {[
            { key: '', label: 'All' },
            { key: 'UNPAID', label: 'Unpaid' },
            { key: 'PARTIAL', label: 'Partial' },
            { key: 'PAID', label: 'Paid' },
            { key: 'WAIVED', label: 'Waived' },
          ].map((t) => (
            <button
              key={t.key || 'ALL'}
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter(t.key);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === t.key ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search book, student, or reason..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading fines...</div>
        ) : fines.length === 0 ? (
          <div className="p-12 text-center">
            <DollarSign className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 font-semibold text-navy-900">No fine records found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  {isStaff && <th className="px-4 py-3.5">Student</th>}
                  <th className="px-4 py-3.5">Book &amp; Reason</th>
                  <th className="px-4 py-3.5">Assessed</th>
                  <th className="px-4 py-3.5">Total</th>
                  <th className="px-4 py-3.5">Paid</th>
                  <th className="px-4 py-3.5">Balance</th>
                  <th className="px-4 py-3.5">Status</th>
                  {isStaff && <th className="px-4 py-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fines.map((fine) => (
                  <tr key={fine.id} className="hover:bg-slate-50/70">
                    {isStaff && (
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{fine.student_name}</p>
                        <p className="text-xs text-slate-500">{fine.student_code}</p>
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{fine.book_title}</p>
                      <p className="text-xs text-slate-500">{fine.reason}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {formatDate(fine.issued_date)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(fine.amount)}
                    </td>
                    <td className="px-4 py-3 text-emerald-700 tabular-nums">
                      {formatCurrency(fine.paid_amount)}
                    </td>
                    <td className="px-4 py-3 font-bold text-rose-600 tabular-nums">
                      {formatCurrency(fine.balance)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={fine.status} />
                    </td>
                    {isStaff && (
                      <td className="px-4 py-3 text-right">
                        {(fine.status === 'UNPAID' || fine.status === 'PARTIAL') && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => openPayModal(fine)}
                              className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              Collect Payment
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleWaive(fine)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Waive
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination count={count} page={page} onPageChange={setPage} />
      </div>

      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="Record Fine Payment"
        subtitle={payTarget ? `${payTarget.student_name} — Balance: ${formatCurrency(payTarget.balance)}` : ''}
      >
        {payTarget && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Payment Amount ($) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={payTarget.balance}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Receipt / Notes
              </label>
              <textarea
                rows={2}
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="e.g. Paid via cash at desk"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paying}
                className="rounded-xl bg-navy-900 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
              >
                {paying ? 'Recording...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
