import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, CheckCircle2, Plus, RotateCcw, Search } from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function CirculationPage() {
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [issues, setIssues] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'ACTIVE');
  const [search, setSearch] = useState('');

  // Issue Modal State
  const [issueOpen, setIssueOpen] = useState(false);
  const [books, setBooks] = useState([]);
  const [students, setStudents] = useState([]);
  const [issueForm, setIssueForm] = useState({
    book: '',
    student: '',
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    notes: '',
  });
  const [issuing, setIssuing] = useState(false);

  // Return Modal State
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnForm, setReturnForm] = useState({
    return_date: new Date().toISOString().slice(0, 10),
    condition: 'GOOD',
    damage_fee: '0.00',
    notes: '',
  });
  const [returning, setReturning] = useState(false);

  const fetchIssues = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await api.get(`/circulation/issues/?${params.toString()}`);
      setIssues(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load circulation records.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, toast]);

  useEffect(() => {
    const t = setTimeout(fetchIssues, 200);
    return () => clearTimeout(t);
  }, [fetchIssues]);

  const openIssueModal = async () => {
    setIssueOpen(true);
    try {
      const [bookRes, stuRes] = await Promise.all([
        api.get('/catalog/books/?availability=available&page_size=100'),
        api.get('/accounts/students/?is_active=true&page_size=100'),
      ]);
      const bookList = bookRes.data.results || [];
      const stuList = stuRes.data.results || [];
      setBooks(bookList);
      setStudents(stuList);
      setIssueForm((prev) => ({
        ...prev,
        book: bookList[0]?.id || '',
        student: stuList[0]?.id || '',
      }));
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load available books or students.'));
    }
  };

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    setIssuing(true);
    try {
      await api.post('/circulation/issues/', {
        ...issueForm,
        book: Number(issueForm.book),
        student: Number(issueForm.student),
      });
      toast.success('Book issued successfully and inventory updated.');
      setIssueOpen(false);
      fetchIssues();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not issue book.'));
    } finally {
      setIssuing(false);
    }
  };

  const openReturnModal = (issue) => {
    setReturnTarget(issue);
    setReturnForm({
      return_date: new Date().toISOString().slice(0, 10),
      condition: 'GOOD',
      damage_fee: '0.00',
      notes: '',
    });
  };

  const computePreviewFine = () => {
    if (!returnTarget) return { days: 0, fine: 0 };
    const ret = new Date(returnForm.return_date);
    const due = new Date(returnTarget.due_date);
    const diffDays = Math.max(0, Math.floor((ret - due) / 86400000));
    const overdueFine = diffDays * 2;
    const damage = Number(returnForm.damage_fee || 0);
    return { days: diffDays, fine: overdueFine + damage };
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    if (!returnTarget) return;
    setReturning(true);
    try {
      const res = await api.post(`/circulation/issues/${returnTarget.id}/return_book/`, returnForm);
      const assessed = Number(res.data?.book_return?.fine_amount || 0);
      toast.success(
        assessed > 0
          ? `Book returned. Fine of ${formatCurrency(assessed)} recorded.`
          : 'Book returned cleanly with no fine.'
      );
      setReturnTarget(null);
      fetchIssues();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to record book return.'));
    } finally {
      setReturning(false);
    }
  };

  const preview = computePreviewFine();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900">
            Book Issue &amp; Return Desk
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Issue books to registered students, track deadlines, and process returns with automated
            overdue fine calculation.
          </p>
        </div>
        <button
          type="button"
          onClick={openIssueModal}
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800"
        >
          <Plus className="h-4 w-4" />
          Issue Book
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {[
            { key: 'ACTIVE', label: 'Active Loans' },
            { key: 'OVERDUE', label: 'Overdue' },
            { key: 'RETURNED', label: 'Returned' },
            { key: '', label: 'All Records' },
          ].map((t) => (
            <button
              key={t.key || 'ALL'}
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter(t.key);
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                statusFilter === t.key ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[230px] flex-1 sm:max-w-xs">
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

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading circulation records...</div>
        ) : issues.length === 0 ? (
          <div className="p-12 text-center">
            <ArrowLeftRight className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 font-semibold text-navy-900">No circulation records found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Book</th>
                  <th className="px-4 py-3.5">Student</th>
                  <th className="px-4 py-3.5">Issue Date</th>
                  <th className="px-4 py-3.5">Due Date</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Fine / Return</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {issues.map((issue) => (
                  <tr key={issue.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{issue.book_title}</p>
                      <p className="text-xs text-slate-500">{issue.book_isbn}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{issue.student_name}</p>
                      <p className="text-xs text-slate-500">{issue.student_code}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {formatDate(issue.issue_date)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800 tabular-nums">
                      {formatDate(issue.due_date)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={issue.status} />
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      {issue.book_return ? (
                        <div>
                          <p className="font-medium text-emerald-700">
                            Returned {formatDate(issue.book_return.return_date)}
                          </p>
                          {Number(issue.book_return.fine_amount) > 0 && (
                            <p className="text-rose-600">
                              Fine: {formatCurrency(issue.book_return.fine_amount)}
                            </p>
                          )}
                        </div>
                      ) : issue.overdue_days > 0 ? (
                        <span className="font-semibold text-rose-600">
                          {issue.overdue_days}d overdue ({formatCurrency(issue.estimated_fine)})
                        </span>
                      ) : (
                        <span className="text-slate-400">On schedule</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {issue.status === 'ISSUED' || issue.status === 'OVERDUE' ? (
                        <button
                          type="button"
                          onClick={() => openReturnModal(issue)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Accept Return
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Completed
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination count={count} page={page} onPageChange={setPage} />
      </div>

      {/* Issue Book Modal */}
      <Modal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        title="Issue Book to Student"
        subtitle="Available copy count will automatically decrement"
      >
        <form onSubmit={handleIssueSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Select Book *
            </label>
            <select
              required
              value={issueForm.book}
              onChange={(e) => setIssueForm({ ...issueForm, book: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
            >
              <option value="">Choose an available book</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.isbn}) — {b.available_copies} avail
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Select Student *
            </label>
            <select
              required
              value={issueForm.student}
              onChange={(e) => setIssueForm({ ...issueForm, student: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
            >
              <option value="">Choose registered student</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.student_id}) — {s.active_issues_count}/{s.max_books_allowed} active
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Issue Date *
              </label>
              <input
                type="date"
                required
                value={issueForm.issue_date}
                onChange={(e) => setIssueForm({ ...issueForm, issue_date: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Return Due Date *
              </label>
              <input
                type="date"
                required
                value={issueForm.due_date}
                onChange={(e) => setIssueForm({ ...issueForm, due_date: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Notes
            </label>
            <textarea
              rows={2}
              value={issueForm.notes}
              onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIssueOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={issuing}
              className="rounded-xl bg-navy-900 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {issuing ? 'Issuing...' : 'Confirm Issue'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Accept Return Modal */}
      <Modal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title="Accept Book Return"
        subtitle={
          returnTarget
            ? `${returnTarget.book_title} — borrowed by ${returnTarget.student_name}`
            : ''
        }
      >
        {returnTarget && (
          <form onSubmit={handleReturnSubmit} className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Due Date:</span>
                <span className="font-semibold text-navy-900">{formatDate(returnTarget.due_date)}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-slate-500">Estimated Overdue Days:</span>
                <span className="font-semibold text-slate-900">{preview.days} day(s)</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-slate-500">Auto-calculated Total Fine ($2/day + fee):</span>
                <span className="font-bold text-rose-600">{formatCurrency(preview.fine)}</span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Return Date *
                </label>
                <input
                  type="date"
                  required
                  value={returnForm.return_date}
                  onChange={(e) => setReturnForm({ ...returnForm, return_date: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Book Condition
                </label>
                <select
                  value={returnForm.condition}
                  onChange={(e) => setReturnForm({ ...returnForm, condition: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                >
                  <option value="GOOD">Good</option>
                  <option value="FAIR">Fair</option>
                  <option value="DAMAGED">Damaged</option>
                  <option value="LOST">Lost</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Additional Damage / Lost Fee ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={returnForm.damage_fee}
                onChange={(e) => setReturnForm({ ...returnForm, damage_fee: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Return Notes
              </label>
              <textarea
                rows={2}
                value={returnForm.notes}
                onChange={(e) => setReturnForm({ ...returnForm, notes: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={returning}
                className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {returning ? 'Processing...' : 'Confirm Return'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
