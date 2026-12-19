import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, DollarSign, Download, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import StatCard from '../components/StatCard';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function ReportsPage() {
  const toast = useToast();
  const [period, setPeriod] = useState('monthly');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reportTab, setReportTab] = useState('most_borrowed');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ period });
      if (startDate) params.set('start_date', startDate);
      if (endDate) params.set('end_date', endDate);
      const res = await api.get(`/circulation/reports/?${params.toString()}`);
      setReport(res.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to generate library report.'));
    } finally {
      setLoading(false);
    }
  }, [period, startDate, endDate, toast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const exportCsv = () => {
    if (!report) return;
    let headers = [];
    let rows = [];
    if (reportTab === 'most_borrowed') {
      headers = ['Title', 'ISBN', 'Author', 'Category', 'Period Borrows', 'Total Borrows'];
      rows = (report.most_borrowed_books || []).map((b) => [
        b.title,
        b.isbn,
        b.author__name,
        b.category__name,
        b.borrow_count,
        b.total_borrow_count,
      ]);
    } else if (reportTab === 'overdue') {
      headers = ['Book', 'Student', 'Student ID', 'Due Date', 'Overdue Days', 'Estimated Fine'];
      rows = (report.overdue_books || []).map((o) => [
        o.book_title,
        o.student_name,
        o.student_code,
        o.due_date,
        o.overdue_days,
        o.estimated_fine,
      ]);
    } else if (reportTab === 'students') {
      headers = ['Student ID', 'Name', 'Department', 'Period Borrows', 'Total Borrows', 'Active', 'Fines Paid'];
      rows = (report.student_borrowing_report || []).map((s) => [
        s.student_id,
        `${s.user__first_name} ${s.user__last_name}`,
        s.department,
        s.issues_in_period,
        s.total_issues,
        s.active_issues,
        s.fines_paid,
      ]);
    } else {
      headers = ['Student', 'Book', 'Issued Date', 'Amount', 'Paid', 'Status'];
      rows = (report.fine_collection_report || []).map((f) => [
        `${f.student_name} (${f.student_code})`,
        f.book_title,
        f.issued_date,
        f.amount,
        f.paid_amount,
        f.status,
      ]);
    }

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `library_${reportTab}_${period}_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = report?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900">
            Analytics &amp; Library Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Daily, weekly, and monthly circulation, overdue, student borrowing, and fine reports.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={!report}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-4 w-4 text-blue-600" />
          Export CSV
        </button>
      </div>

      {/* Period & Date Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex rounded-xl bg-slate-100 p-1">
          {[
            { key: 'daily', label: 'Daily' },
            { key: 'weekly', label: 'Weekly' },
            { key: 'monthly', label: 'Monthly' },
          ].map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                setStartDate('');
                setEndDate('');
                setPeriod(p.key);
              }}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                period === p.key && !startDate ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500">Custom Range:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-blue-600"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-blue-600"
          />
          {report && (
            <span className="ml-2 text-slate-500">
              Showing {formatDate(report.start_date)} – {formatDate(report.end_date)}
            </span>
          )}
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-sm text-slate-500">Generating report...</div>
      ) : (
        report && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="Books Issued"
                value={summary.books_issued ?? 0}
                subtitle="Within selected period"
                icon={BookOpen}
                accent="blue"
              />
              <StatCard
                title="Books Returned"
                value={summary.books_returned ?? 0}
                subtitle="Processed returns"
                icon={TrendingUp}
                accent="emerald"
              />
              <StatCard
                title="Currently Overdue"
                value={summary.currently_overdue ?? 0}
                subtitle="Active overdue loans"
                icon={AlertTriangle}
                accent={summary.currently_overdue > 0 ? 'rose' : 'emerald'}
              />
              <StatCard
                title="Fines Collected"
                value={formatCurrency(summary.fines_collected)}
                subtitle={`${formatCurrency(summary.fines_assessed)} assessed in period`}
                icon={DollarSign}
                accent="amber"
              />
            </div>

            {/* Activity Chart */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 font-display text-base font-bold text-navy-900">
                Circulation Activity Trend
              </h2>
              <div className="h-64 w-full">
                {(report.daily_trend || []).length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">
                    No activity recorded in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={report.daily_trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="issued"
                        name="Issued"
                        stroke="#0f2547"
                        fill="#0f2547"
                        fillOpacity={0.15}
                      />
                      <Area
                        type="monotone"
                        dataKey="returned"
                        name="Returned"
                        stroke="#2563eb"
                        fill="#2563eb"
                        fillOpacity={0.15}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Detailed Report Tabs */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 px-4 py-3">
                {[
                  { key: 'most_borrowed', label: 'Most Borrowed Books' },
                  { key: 'overdue', label: `Overdue Books (${report.overdue_books?.length || 0})` },
                  { key: 'students', label: 'Student Borrowing Report' },
                  { key: 'fines', label: 'Fine Collection Report' },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setReportTab(t.key)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      reportTab === t.key
                        ? 'bg-navy-900 text-white'
                        : 'text-slate-600 hover:bg-white hover:text-navy-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto">
                {reportTab === 'most_borrowed' && (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-white text-xs font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Title &amp; ISBN</th>
                        <th className="px-4 py-3">Author</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Period Borrows</th>
                        <th className="px-4 py-3">Lifetime Borrows</th>
                        <th className="px-4 py-3">Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(report.most_borrowed_books || []).map((b) => (
                        <tr key={b.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-navy-900">{b.title}</p>
                            <p className="text-xs text-slate-400">{b.isbn}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">{b.author__name}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{b.category__name}</td>
                          <td className="px-4 py-3 font-semibold text-blue-700 tabular-nums">
                            {b.borrow_count}
                          </td>
                          <td className="px-4 py-3 font-semibold text-navy-900 tabular-nums">
                            {b.total_borrow_count}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums">
                            {b.available_copies}/{b.total_copies}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {reportTab === 'overdue' && (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-white text-xs font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Book</th>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Due Date</th>
                        <th className="px-4 py-3">Overdue Days</th>
                        <th className="px-4 py-3">Estimated Fine</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(report.overdue_books || []).map((o) => (
                        <tr key={o.id}>
                          <td className="px-4 py-3 font-semibold text-navy-900">{o.book_title}</td>
                          <td className="px-4 py-3 text-xs">
                            {o.student_name} ({o.student_code})
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums">{formatDate(o.due_date)}</td>
                          <td className="px-4 py-3 font-semibold text-rose-600 tabular-nums">
                            {o.overdue_days} days
                          </td>
                          <td className="px-4 py-3 font-bold text-rose-600 tabular-nums">
                            {formatCurrency(o.estimated_fine)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {reportTab === 'students' && (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-white text-xs font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Department</th>
                        <th className="px-4 py-3">Period Borrows</th>
                        <th className="px-4 py-3">Total Borrows</th>
                        <th className="px-4 py-3">Active / Overdue</th>
                        <th className="px-4 py-3">Fines Paid</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(report.student_borrowing_report || []).map((s) => (
                        <tr key={s.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-navy-900">
                              {s.user__first_name} {s.user__last_name}
                            </p>
                            <p className="text-xs text-slate-400">{s.student_id}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">{s.department || '—'}</td>
                          <td className="px-4 py-3 font-semibold text-blue-700 tabular-nums">
                            {s.issues_in_period}
                          </td>
                          <td className="px-4 py-3 font-semibold text-navy-900 tabular-nums">
                            {s.total_issues}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums">
                            {s.active_issues} active /{' '}
                            <span className="text-rose-600">{s.overdue_count} overdue</span>
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-emerald-700 tabular-nums">
                            {formatCurrency(s.fines_paid)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {reportTab === 'fines' && (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-white text-xs font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Book &amp; Reason</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Assessed</th>
                        <th className="px-4 py-3">Collected</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(report.fine_collection_report || []).map((f) => (
                        <tr key={f.id}>
                          <td className="px-4 py-3 text-xs font-semibold text-navy-900">
                            {f.student_name} ({f.student_code})
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-slate-900">{f.book_title}</p>
                            <p className="text-slate-400">{f.reason}</p>
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums">
                            {formatDate(f.issued_date)}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold tabular-nums">
                            {formatCurrency(f.amount)}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-emerald-700 tabular-nums">
                            {formatCurrency(f.paid_amount)}
                          </td>
                          <td className="px-4 py-3">
                            <Badge value={f.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
