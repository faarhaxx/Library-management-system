import { useCallback, useEffect, useState } from 'react';
import { BookMarked, Search } from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import Pagination from '../components/Pagination';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function MyBooksPage() {
  const toast = useToast();
  const [issues, setIssues] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchMyBooks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/circulation/issues/?${params.toString()}`);
      setIssues(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load your borrowing records.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, toast]);

  useEffect(() => {
    const t = setTimeout(fetchMyBooks, 200);
    return () => clearTimeout(t);
  }, [fetchMyBooks]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy-900">
          My Borrowed Books &amp; History
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Track currently issued books, return deadlines, and past borrowing history.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {[
            { key: '', label: 'All History' },
            { key: 'ACTIVE', label: 'Currently Borrowed' },
            { key: 'OVERDUE', label: 'Overdue' },
            { key: 'RETURNED', label: 'Returned' },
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

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by book title or ISBN..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading your books...</div>
        ) : issues.length === 0 ? (
          <div className="p-12 text-center">
            <BookMarked className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 font-semibold text-navy-900">No borrowing records found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Book</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Issued</th>
                  <th className="px-4 py-3.5">Due Deadline</th>
                  <th className="px-4 py-3.5">Returned On</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Fine</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {issues.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{item.book_title}</p>
                      <p className="text-xs text-slate-500">
                        {item.author_name} · {item.book_isbn}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.category_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {formatDate(item.issue_date)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-navy-900 tabular-nums">
                      {formatDate(item.due_date)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {item.book_return ? formatDate(item.book_return.return_date) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={item.status} />
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      {item.book_return ? (
                        Number(item.book_return.fine_amount) > 0 ? (
                          <span className="font-semibold text-rose-600">
                            {formatCurrency(item.book_return.fine_amount)}
                          </span>
                        ) : (
                          <span className="text-slate-400">$0.00</span>
                        )
                      ) : item.overdue_days > 0 ? (
                        <span className="font-semibold text-rose-600">
                          Est. {formatCurrency(item.estimated_fine)} ({item.overdue_days}d)
                        </span>
                      ) : (
                        <span className="text-emerald-600">On time</span>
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
    </div>
  );
}
