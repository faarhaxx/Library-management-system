import { useCallback, useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import Pagination from '../components/Pagination';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export default function TransactionsPage() {
  const toast = useToast();
  const [transactions, setTransactions] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [txType, setTxType] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (txType) params.set('transaction_type', txType);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/circulation/transactions/?${params.toString()}`);
      setTransactions(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load transaction log.'));
    } finally {
      setLoading(false);
    }
  }, [page, txType, search, toast]);

  useEffect(() => {
    const t = setTimeout(fetchTransactions, 200);
    return () => clearTimeout(t);
  }, [fetchTransactions]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy-900">Transaction Ledger</h1>
        <p className="mt-1 text-sm text-slate-600">
          Complete immutable log of book issues, returns, reservations, and fine activities.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <select
          value={txType}
          onChange={(e) => {
            setPage(1);
            setTxType(e.target.value);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-700 outline-none focus:border-blue-600"
        >
          <option value="">All Transaction Types</option>
          <option value="ISSUE">Book Issued</option>
          <option value="RETURN">Book Returned</option>
          <option value="RESERVATION">Book Reserved</option>
          <option value="FINE_ASSESSED">Fine Assessed</option>
          <option value="FINE_PAID">Fine Paid</option>
          <option value="FINE_WAIVED">Fine Waived</option>
        </select>

        <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search reference code, book, student..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading transactions...</div>
        ) : transactions.length === 0 ? (
          <div className="p-12 text-center">
            <History className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 font-semibold text-navy-900">No transactions recorded</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Reference</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Description</th>
                  <th className="px-4 py-3.5">Amount</th>
                  <th className="px-4 py-3.5">Handled By</th>
                  <th className="px-4 py-3.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-navy-900">
                      {tx.reference_code}
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={tx.transaction_type} />
                    </td>
                    <td className="max-w-md px-4 py-3 text-xs text-slate-700">{tx.description}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-navy-900 tabular-nums">
                      {Number(tx.amount) > 0 ? formatCurrency(tx.amount) : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {tx.performed_by_name || 'System'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                      {formatDateTime(tx.timestamp)}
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
