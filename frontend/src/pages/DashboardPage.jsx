import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookCheck,
  BookOpen,
  CalendarClock,
  DollarSign,
  GraduationCap,
  Layers,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import StatCard from '../components/StatCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';

const CHART_COLORS = ['#0f2547', '#2563eb', '#3b82f6', '#0ea5e9', '#6366f1', '#14b8a6'];

export default function DashboardPage() {
  const { user, isStudent } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.get('/circulation/dashboard/');
        if (active) setData(res.data);
      } catch (err) {
        if (active) toast.error(getApiErrorMessage(err, 'Failed to load dashboard metrics.'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [toast]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;
  const stats = data.stats || {};

  if (isStudent) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-navy-900">
              Welcome back, {user?.first_name || user?.username}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Student ID: <span className="font-semibold text-navy-900">{user?.student_profile?.student_id}</span>
              {user?.student_profile?.department ? ` · ${user.student_profile.department}` : ''}
            </p>
          </div>
          <Link
            to="/books"
            className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800"
          >
            Browse Catalog
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Active Borrowed"
            value={`${stats.active_issued_books ?? 0} / ${stats.max_books_allowed ?? 5}`}
            subtitle="Books currently checked out"
            icon={BookOpen}
            accent="blue"
          />
          <StatCard
            title="Overdue Books"
            value={stats.overdue_books ?? 0}
            subtitle="Return immediately to avoid fines"
            icon={AlertTriangle}
            accent={stats.overdue_books > 0 ? 'rose' : 'emerald'}
          />
          <StatCard
            title="Unpaid Fines"
            value={formatCurrency(stats.unpaid_fines)}
            subtitle="Current outstanding balance"
            icon={DollarSign}
            accent={Number(stats.unpaid_fines) > 0 ? 'amber' : 'emerald'}
          />
          <StatCard
            title="Active Reservations"
            value={stats.active_reservations ?? 0}
            subtitle={`${stats.total_borrowed ?? 0} total lifetime loans`}
            icon={CalendarClock}
            accent="indigo"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-navy-900">
                My Current Return Deadlines
              </h2>
              <Link to="/my-books" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
                View All
              </Link>
            </div>
            {(data.active_issues || []).length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                You have no active borrowed books. Explore the catalog to reserve or borrow!
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.active_issues.map((issue) => (
                  <div key={issue.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900">{issue.book_title}</p>
                      <p className="text-xs text-slate-500">
                        Due {formatDate(issue.due_date)}
                        {issue.overdue_days > 0 && (
                          <span className="ml-2 font-semibold text-rose-600">
                            ({issue.overdue_days}d overdue · Est. {formatCurrency(issue.estimated_fine)})
                          </span>
                        )}
                      </p>
                    </div>
                    <Badge value={issue.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-navy-900">
                Recent Library Activity
              </h2>
              <Link to="/transactions" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
                Full History
              </Link>
            </div>
            {(data.recent_transactions || []).length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No recent transactions yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recent_transactions.map((tx) => (
                  <div key={tx.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{tx.description}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{formatDateTime(tx.timestamp)}</p>
                    </div>
                    <Badge value={tx.transaction_type} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Admin & Librarian Dashboard
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900">Library Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time overview of catalog inventory, circulation, overdue alerts, and fine revenue.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/circulation"
            className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-800"
          >
            Issue / Return Book
          </Link>
          <Link
            to="/reports"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-900 transition hover:bg-slate-50"
          >
            View Reports
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Total Books"
          value={stats.total_books ?? 0}
          subtitle={`${stats.total_copies ?? 0} physical copies in catalog`}
          icon={BookOpen}
          accent="navy"
        />
        <StatCard
          title="Available Books"
          value={stats.available_books ?? 0}
          subtitle={`${stats.available_copies ?? 0} copies ready on shelf`}
          icon={BookCheck}
          accent="emerald"
        />
        <StatCard
          title="Issued Books"
          value={stats.issued_books ?? 0}
          subtitle={`${stats.pending_reservations ?? 0} pending reservations`}
          icon={Layers}
          accent="blue"
        />
        <StatCard
          title="Total Students"
          value={stats.total_students ?? 0}
          subtitle="Active registered student members"
          icon={GraduationCap}
          accent="indigo"
        />
        <StatCard
          title="Overdue Books"
          value={stats.overdue_books ?? 0}
          subtitle="Active loans past return deadline"
          icon={AlertTriangle}
          accent={stats.overdue_books > 0 ? 'rose' : 'emerald'}
        />
        <StatCard
          title="Total Fines Collected"
          value={formatCurrency(stats.total_fines_collected)}
          subtitle={`${formatCurrency(stats.outstanding_fines)} outstanding balance`}
          icon={DollarSign}
          accent="amber"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-navy-900">
                Monthly Circulation Activity
              </h2>
              <p className="text-xs text-slate-500">Books issued vs. returned over recent months</p>
            </div>
          </div>
          <div className="h-72 w-full">
            {(data.monthly_circulation || []).length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No circulation data available yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthly_circulation}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 10px 25px -5px rgba(15, 37, 71, 0.1)',
                    }}
                  />
                  <Bar dataKey="issued" name="Issued" fill="#0f2547" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="returned" name="Returned" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-bold text-navy-900">Catalog by Category</h2>
            <p className="text-xs text-slate-500">Distribution of titles across subjects</p>
          </div>
          <div className="h-56 w-full">
            {(data.category_distribution || []).length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No categories found.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.category_distribution}
                    dataKey="books_count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {data.category_distribution.map((entry, idx) => (
                      <Cell key={entry.id} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 space-y-1.5">
            {(data.category_distribution || []).slice(0, 5).map((cat, idx) => (
              <div key={cat.id} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 truncate">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="truncate text-slate-700">{cat.name}</span>
                </div>
                <span className="font-semibold text-navy-900 tabular-nums">{cat.books_count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Tables: Overdue & Recent Transactions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-navy-900">Overdue Books Alert</h2>
            <Link to="/circulation?status=OVERDUE" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              Manage Overdue
            </Link>
          </div>
          {(data.overdue_issues || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Great news — no books are currently overdue.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.overdue_issues.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-900">{item.book_title}</p>
                    <p className="text-xs text-slate-500">
                      {item.student_name} ({item.student_code}) · Due {formatDate(item.due_date)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <Badge value="OVERDUE" label={`${item.overdue_days}d late`} />
                    <p className="mt-1 text-xs font-semibold text-rose-600 tabular-nums">
                      Est. {formatCurrency(item.estimated_fine)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-navy-900">Recent Transactions</h2>
            <Link to="/transactions" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              View All
            </Link>
          </div>
          {(data.recent_transactions || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No recent transactions.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recent_transactions.slice(0, 6).map((tx) => (
                <div key={tx.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">{tx.description}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {tx.reference_code} · {formatDateTime(tx.timestamp)}
                    </p>
                  </div>
                  <Badge value={tx.transaction_type} className="shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
