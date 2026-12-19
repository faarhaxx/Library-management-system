import { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/formatters';

const INITIAL_LIB_FORM = {
  username: '',
  email: '',
  password: '',
  first_name: '',
  last_name: '',
  phone: '',
  address: '',
  employee_id: '',
  department: 'General Circulation',
  shift: 'FULL_DAY',
  is_active_staff: true,
  notes: '',
};

export default function LibrariansPage() {
  const toast = useToast();
  const [librarians, setLibrarians] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_LIB_FORM);
  const [saving, setSaving] = useState(false);

  const fetchLibrarians = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search.trim()) params.set('search', search.trim());
      if (shiftFilter) params.set('shift', shiftFilter);
      const res = await api.get(`/accounts/librarians/?${params.toString()}`);
      setLibrarians(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load librarians.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, shiftFilter, toast]);

  useEffect(() => {
    const t = setTimeout(fetchLibrarians, 200);
    return () => clearTimeout(t);
  }, [fetchLibrarians]);

  const openCreate = () => {
    setEditing(null);
    setForm(INITIAL_LIB_FORM);
    setFormOpen(true);
  };

  const openEdit = (lib) => {
    setEditing(lib);
    setForm({
      username: lib.username,
      email: lib.email,
      password: '',
      first_name: lib.first_name,
      last_name: lib.last_name,
      phone: lib.phone || '',
      address: lib.address || '',
      employee_id: lib.employee_id,
      department: lib.department || 'General Circulation',
      shift: lib.shift || 'FULL_DAY',
      is_active_staff: lib.is_active_staff,
      notes: lib.notes || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      if (editing && !payload.password) delete payload.password;
      if (editing) {
        await api.patch(`/accounts/librarians/${editing.id}/`, payload);
        toast.success('Librarian updated.');
      } else {
        await api.post('/accounts/librarians/', payload);
        toast.success('Librarian added.');
      }
      setFormOpen(false);
      fetchLibrarians();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save librarian record.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (lib) => {
    if (!window.confirm(`Remove librarian ${lib.full_name} (${lib.employee_id})?`)) return;
    try {
      await api.delete(`/accounts/librarians/${lib.id}/`);
      toast.success('Librarian removed.');
      fetchLibrarians();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not remove librarian.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900">Librarian Staff</h1>
          <p className="mt-1 text-sm text-slate-600">
            Administer librarian staff accounts, shift schedules, and permissions.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
        >
          <Plus className="h-4 w-4" />
          Add Librarian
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
            placeholder="Search by name, employee ID, email..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-600"
          />
        </div>
        <select
          value={shiftFilter}
          onChange={(e) => {
            setPage(1);
            setShiftFilter(e.target.value);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-700 outline-none focus:border-blue-600"
        >
          <option value="">All Shifts</option>
          <option value="MORNING">Morning</option>
          <option value="AFTERNOON">Afternoon</option>
          <option value="FULL_DAY">Full Day</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading librarians...</div>
        ) : librarians.length === 0 ? (
          <div className="p-12 text-center">
            <ShieldCheck className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 font-semibold text-navy-900">No librarians found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Librarian</th>
                  <th className="px-4 py-3.5">Contact</th>
                  <th className="px-4 py-3.5">Department</th>
                  <th className="px-4 py-3.5">Shift</th>
                  <th className="px-4 py-3.5">Hired</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {librarians.map((lib) => (
                  <tr key={lib.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{lib.full_name}</p>
                      <p className="font-mono text-xs text-blue-700">{lib.employee_id}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>{lib.email}</p>
                      <p>{lib.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{lib.department}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {lib.shift.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {formatDate(lib.hire_date)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        value={lib.is_active_staff ? 'AVAILABLE' : 'CANCELLED'}
                        label={lib.is_active_staff ? 'Active' : 'Inactive'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(lib)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(lib)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Librarian Account' : 'Add New Librarian'}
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
                Employee ID (optional)
              </label>
              <input
                type="text"
                value={form.employee_id}
                onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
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
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Shift
              </label>
              <select
                value={form.shift}
                onChange={(e) => setForm({ ...form, shift: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              >
                <option value="MORNING">Morning (08:00 - 14:00)</option>
                <option value="AFTERNOON">Afternoon (14:00 - 20:00)</option>
                <option value="FULL_DAY">Full Day (09:00 - 17:00)</option>
              </select>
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
              checked={form.is_active_staff}
              onChange={(e) => setForm({ ...form, is_active_staff: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Active Staff Member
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
              {saving ? 'Saving...' : editing ? 'Update Librarian' : 'Add Librarian'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
