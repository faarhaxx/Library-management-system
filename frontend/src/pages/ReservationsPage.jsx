import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Check, Plus, Search, X } from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/formatters';

export default function ReservationsPage() {
  const { isStaff, isStudent } = useAuth();
  const toast = useToast();

  const [reservations, setReservations] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [newOpen, setNewOpen] = useState(false);
  const [books, setBooks] = useState([]);
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState({ book: '', student: '', notes: '' });
  const [creating, setCreating] = useState(false);

  const fetchReservations = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/circulation/reservations/?${params.toString()}`);
      setReservations(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load reservations.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, toast]);

  useEffect(() => {
    const t = setTimeout(fetchReservations, 200);
    return () => clearTimeout(t);
  }, [fetchReservations]);

  const openCreateModal = async () => {
    setNewOpen(true);
    try {
      const reqs = [api.get('/catalog/books/?page_size=100')];
      if (isStaff) reqs.push(api.get('/accounts/students/?is_active=true&page_size=100'));
      const [bookRes, stuRes] = await Promise.all(reqs);
      const bookList = bookRes.data.results || [];
      setBooks(bookList);
      const stuList = stuRes ? stuRes.data.results || [] : [];
      setStudents(stuList);
      setForm({ book: bookList[0]?.id || '', student: stuList[0]?.id || '', notes: '' });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load reservation options.'));
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const payload = { book: Number(form.book), notes: form.notes };
      if (isStaff && form.student) payload.student = Number(form.student);
      await api.post('/circulation/reservations/', payload);
      toast.success('Reservation created.');
      setNewOpen(false);
      fetchReservations();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not create reservation.'));
    } finally {
      setCreating(false);
    }
  };

  const handleAction = async (id, actionName, successMsg) => {
    try {
      await api.post(`/circulation/reservations/${id}/${actionName}/`);
      toast.success(successMsg);
      fetchReservations();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to ${actionName} reservation.`));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900">Book Reservations</h1>
          <p className="mt-1 text-sm text-slate-600">
            {isStudent
              ? 'Request holds on books and track pickup readiness.'
              : 'Review, approve, or fulfill student reservation requests directly into active loans.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
        >
          <Plus className="h-4 w-4" />
          New Reservation
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {[
            { key: '', label: 'All' },
            { key: 'PENDING', label: 'Pending' },
            { key: 'APPROVED', label: 'Approved' },
            { key: 'FULFILLED', label: 'Fulfilled' },
            { key: 'CANCELLED', label: 'Cancelled' },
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
            placeholder="Search book, ISBN, or student..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading reservations...</div>
        ) : reservations.length === 0 ? (
          <div className="p-12 text-center">
            <CalendarClock className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 font-semibold text-navy-900">No reservations found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Book</th>
                  {isStaff && <th className="px-4 py-3.5">Student</th>}
                  <th className="px-4 py-3.5">Requested</th>
                  <th className="px-4 py-3.5">Expires</th>
                  <th className="px-4 py-3.5">Stock</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservations.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{r.book_title}</p>
                      <p className="text-xs text-slate-500">
                        {r.author_name} · {r.book_isbn}
                      </p>
                    </td>
                    {isStaff && (
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{r.student_name}</p>
                        <p className="text-xs text-slate-500">{r.student_code}</p>
                      </td>
                    )}
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {formatDate(r.reservation_date)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800 tabular-nums">
                      {formatDate(r.expiry_date)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold tabular-nums">
                      {r.book_available_copies > 0 ? (
                        <span className="text-emerald-700">{r.book_available_copies} avail</span>
                      ) : (
                        <span className="text-rose-600">Out of stock</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={r.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {isStaff && r.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => handleAction(r.id, 'approve', 'Reservation approved.')}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                        )}
                        {isStaff &&
                          (r.status === 'PENDING' || r.status === 'APPROVED') &&
                          r.book_available_copies > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAction(r.id, 'fulfill', 'Reservation fulfilled and book issued!')
                              }
                              className="rounded-lg bg-navy-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-navy-800"
                            >
                              Fulfill &amp; Issue
                            </button>
                          )}
                        {(r.status === 'PENDING' || r.status === 'APPROVED') && (
                          <button
                            type="button"
                            onClick={() => handleAction(r.id, 'cancel', 'Reservation cancelled.')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination count={count} page={page} onPageChange={setPage} />
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Reserve a Book">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Select Book *
            </label>
            <select
              required
              value={form.book}
              onChange={(e) => setForm({ ...form, book: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
            >
              <option value="">Choose a book</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.available_copies} avail)
                </option>
              ))}
            </select>
          </div>

          {isStaff && (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Select Student *
              </label>
              <select
                required
                value={form.student}
                onChange={(e) => setForm({ ...form, student: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              >
                <option value="">Choose a student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.student_id})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setNewOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {creating ? 'Submitting...' : 'Place Reservation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
