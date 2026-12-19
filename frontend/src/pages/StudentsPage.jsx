import { useCallback, useEffect, useState } from 'react';
import { Edit3, Eye, GraduationCap, Plus, Search, Trash2 } from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/formatters';

const INITIAL_STUDENT_FORM = {
  username: '',
  email: '',
  password: '',
  first_name: '',
  last_name: '',
  phone: '',
  address: '',
  student_id: '',
  department: '',
  year_of_study: 1,
  max_books_allowed: 5,
  is_active_member: true,
  notes: '',
};

export default function StudentsPage() {
  const toast = useToast();
  const [students, setStudents] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_STUDENT_FORM);
  const [saving, setSaving] = useState(false);

  const [historyData, setHistoryData] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search.trim()) params.set('search', search.trim());
      if (activeFilter) params.set('is_active', activeFilter);
      const res = await api.get(`/accounts/students/?${params.toString()}`);
      setStudents(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load student directory.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, activeFilter, toast]);

  useEffect(() => {
    const t = setTimeout(fetchStudents, 200);
    return () => clearTimeout(t);
  }, [fetchStudents]);

  const openCreate = () => {
    setEditing(null);
    setForm(INITIAL_STUDENT_FORM);
    setFormOpen(true);
  };

  const openEdit = (stu) => {
    setEditing(stu);
    setForm({
      username: stu.username,
      email: stu.email,
      password: '',
      first_name: stu.first_name,
      last_name: stu.last_name,
      phone: stu.phone || '',
      address: stu.address || '',
      student_id: stu.student_id,
      department: stu.department || '',
      year_of_study: stu.year_of_study || 1,
      max_books_allowed: stu.max_books_allowed || 5,
      is_active_member: stu.is_active_member,
      notes: stu.notes || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        year_of_study: Number(form.year_of_study),
        max_books_allowed: Number(form.max_books_allowed),
      };
      if (editing && !payload.password) {
        delete payload.password;
      }
      if (editing) {
        await api.patch(`/accounts/students/${editing.id}/`, payload);
        toast.success('Student profile updated.');
      } else {
        await api.post('/accounts/students/', payload);
        toast.success('Student registered.');
      }
      setFormOpen(false);
      fetchStudents();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save student record.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (stu) => {
    if (!window.confirm(`Delete student ${stu.full_name} (${stu.student_id})?`)) return;
    try {
      await api.delete(`/accounts/students/${stu.id}/`);
      toast.success('Student deleted.');
      fetchStudents();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Cannot delete student with active loans or fines.'));
    }
  };

  const openHistory = async (stu) => {
    setHistoryLoading(true);
    setHistoryData({ student: stu, issues: [], fines: [] });
    try {
      const res = await api.get(`/accounts/students/${stu.id}/history/`);
      setHistoryData(res.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load student borrowing history.'));
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900">Student Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage student memberships, contact details, active loans, and borrowing history.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
        >
          <Plus className="h-4 w-4" />
          Register Student
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by name, student ID, email, department..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-600"
          />
        </div>
        <select
          value={activeFilter}
          onChange={(e) => {
            setPage(1);
            setActiveFilter(e.target.value);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-700 outline-none focus:border-blue-600"
        >
          <option value="">All Memberships</option>
          <option value="true">Active Members</option>
          <option value="false">Inactive Members</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading students...</div>
        ) : students.length === 0 ? (
          <div className="p-12 text-center">
            <GraduationCap className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 font-semibold text-navy-900">No students found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Student</th>
                  <th className="px-4 py-3.5">Contact</th>
                  <th className="px-4 py-3.5">Department</th>
                  <th className="px-4 py-3.5">Active / Overdue</th>
                  <th className="px-4 py-3.5">Unpaid Fines</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{stu.full_name}</p>
                      <p className="font-mono text-xs text-blue-700">{stu.student_id}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>{stu.email}</p>
                      <p>{stu.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p>{stu.department || '—'}</p>
                      <p className="text-slate-400">Year {stu.year_of_study}</p>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      <span className="font-semibold text-navy-900">
                        {stu.active_issues_count} / {stu.max_books_allowed}
                      </span>
                      {stu.overdue_issues_count > 0 && (
                        <span className="ml-2 font-semibold text-rose-600">
                          ({stu.overdue_issues_count} overdue)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold tabular-nums">
                      {Number(stu.unpaid_fines_total) > 0 ? (
                        <span className="text-rose-600">
                          {formatCurrency(stu.unpaid_fines_total)}
                        </span>
                      ) : (
                        <span className="text-emerald-600">$0.00</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        value={stu.is_active_member ? 'AVAILABLE' : 'CANCELLED'}
                        label={stu.is_active_member ? 'Active' : 'Inactive'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => openHistory(stu)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Profile & Borrowing History"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(stu)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                          title="Edit Student"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(stu)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                          title="Delete Student"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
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

      {/* Add / Edit Student Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Student Profile' : 'Register New Student'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                First Name *
              </label>
              <input
                type="text"
                required
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Last Name *
              </label>
              <input
                type="text"
                required
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Username *
              </label>
              <input
                type="text"
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Email *
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                {editing ? 'New Password (optional)' : 'Password *'}
              </label>
              <input
                type="password"
                required={!editing}
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Student ID (optional)
              </label>
              <input
                type="text"
                value={form.student_id}
                onChange={(e) => setForm({ ...form, student_id: e.target.value })}
                placeholder="Auto-generated if blank"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Department
              </label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Year
                </label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={form.year_of_study}
                  onChange={(e) => setForm({ ...form, year_of_study: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Max Books
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={form.max_books_allowed}
                  onChange={(e) => setForm({ ...form, max_books_allowed: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Phone
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Address
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.is_active_member}
              onChange={(e) => setForm({ ...form, is_active_member: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Active Library Membership
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-navy-900 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Update Student' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Borrowing History Modal */}
      <Modal
        open={Boolean(historyData)}
        onClose={() => setHistoryData(null)}
        title={historyData?.student?.full_name || 'Student Record'}
        subtitle={
          historyData?.student
            ? `${historyData.student.student_id} · ${historyData.student.email}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {historyLoading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading borrowing history...</p>
        ) : (
          historyData && (
            <div className="space-y-5">
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Borrowing History ({historyData.issues?.length || 0})
                </h4>
                {(historyData.issues || []).length === 0 ? (
                  <p className="text-sm text-slate-500">No books borrowed yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {historyData.issues.map((issue) => (
                      <div key={issue.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                        <div>
                          <p className="font-semibold text-navy-900">{issue.book_title}</p>
                          <p className="text-slate-500">
                            Issued {formatDate(issue.issue_date)} · Due {formatDate(issue.due_date)}
                          </p>
                        </div>
                        <Badge value={issue.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Fines ({historyData.fines?.length || 0})
                </h4>
                {(historyData.fines || []).length === 0 ? (
                  <p className="text-sm text-slate-500">No fines assessed.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {historyData.fines.map((fine) => (
                      <div key={fine.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                        <div>
                          <p className="font-semibold text-navy-900">{fine.book_title}</p>
                          <p className="text-slate-500">{fine.reason}</p>
                        </div>
                        <div className="text-right">
                          <span className="mr-2 font-bold text-navy-900">
                            {formatCurrency(fine.amount)}
                          </span>
                          <Badge value={fine.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
