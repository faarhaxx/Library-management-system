import { useCallback, useEffect, useState } from 'react';
import { Edit3, FolderTree, Plus, Search, Trash2, Users } from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import Modal from '../components/Modal';
import { useToast } from '../context/ToastContext';

export default function CategoriesAuthorsPage() {
  const toast = useToast();
  const [tab, setTab] = useState('categories');
  const [search, setSearch] = useState('');
  const [categories, setCategories] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const q = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : '';
      const [catRes, authRes] = await Promise.all([
        api.get(`/catalog/categories/?page_size=100${q}`),
        api.get(`/catalog/authors/?page_size=100${q}`),
      ]);
      setCategories(catRes.data.results || catRes.data);
      setAuthors(authRes.data.results || authRes.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load catalog taxonomy.'));
    } finally {
      setLoading(false);
    }
  }, [search, toast]);

  useEffect(() => {
    const t = setTimeout(fetchData, 200);
    return () => clearTimeout(t);
  }, [fetchData]);

  const openModal = (item = null) => {
    setEditingItem(item);
    if (tab === 'categories') {
      setForm({ name: item?.name || '', description: item?.description || '' });
    } else {
      setForm({
        name: item?.name || '',
        nationality: item?.nationality || '',
        biography: item?.biography || '',
        website: item?.website || '',
      });
    }
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const endpoint = tab === 'categories' ? '/catalog/categories/' : '/catalog/authors/';
      if (editingItem) {
        await api.patch(`${endpoint}${editingItem.id}/`, form);
        toast.success(`${tab === 'categories' ? 'Category' : 'Author'} updated.`);
      } else {
        await api.post(endpoint, form);
        toast.success(`${tab === 'categories' ? 'Category' : 'Author'} created.`);
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save record.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    try {
      const endpoint = tab === 'categories' ? '/catalog/categories/' : '/catalog/authors/';
      await api.delete(`${endpoint}${item.id}/`);
      toast.success('Deleted successfully.');
      fetchData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Cannot delete record with assigned books.'));
    }
  };

  const items = tab === 'categories' ? categories : authors;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900">Categories &amp; Authors</h1>
          <p className="mt-1 text-sm text-slate-600">
            Organize library subjects and manage author profiles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
        >
          <Plus className="h-4 w-4" />
          Add {tab === 'categories' ? 'Category' : 'Author'}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              tab === 'categories' ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <FolderTree className="h-4 w-4" />
            Categories ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('authors')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              tab === 'authors' ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Users className="h-4 w-4" />
            Authors ({authors.length})
          </button>
        </div>

        <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tab}...`}
            className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">No records found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Name</th>
                  <th className="px-4 py-3.5">
                    {tab === 'categories' ? 'Description' : 'Nationality & Bio'}
                  </th>
                  <th className="px-4 py-3.5">Books</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-navy-900">{item.name}</td>
                    <td className="max-w-md px-4 py-3 text-xs text-slate-600">
                      {tab === 'categories' ? (
                        item.description || '—'
                      ) : (
                        <>
                          {item.nationality && (
                            <span className="mr-2 font-semibold text-blue-700">
                              {item.nationality}
                            </span>
                          )}
                          {item.biography || '—'}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-navy-900 tabular-nums">
                      {item.books_count ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => openModal(item)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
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
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editingItem ? 'Edit' : 'Add'} ${tab === 'categories' ? 'Category' : 'Author'}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Name *
            </label>
            <input
              type="text"
              required
              value={form.name || ''}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          {tab === 'categories' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Description
              </label>
              <textarea
                rows={3}
                value={form.description || ''}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Nationality
                </label>
                <input
                  type="text"
                  value={form.nationality || ''}
                  onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Website
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={form.website || ''}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Biography
                </label>
                <textarea
                  rows={3}
                  value={form.biography || ''}
                  onChange={(e) => setForm({ ...form, biography: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-navy-900 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
