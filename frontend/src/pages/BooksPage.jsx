import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  Edit3,
  Eye,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const INITIAL_BOOK_FORM = {
  title: '',
  isbn: '',
  author: '',
  category: '',
  publisher: '',
  publication_year: '',
  edition: '',
  language: 'English',
  pages: '',
  total_copies: 1,
  shelf_location: '',
  description: '',
  cover_image: null,
};

export default function BooksPage() {
  const { isAdmin, isStaff, isStudent } = useAuth();
  const toast = useToast();

  const [books, setBooks] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('');
  const [ordering, setOrdering] = useState('newest');

  const [categories, setCategories] = useState([]);
  const [authors, setAuthors] = useState([]);

  const [selectedBook, setSelectedBook] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [bookForm, setBookForm] = useState(INITIAL_BOOK_FORM);
  const [coverPreview, setCoverPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [reserveModalBook, setReserveModalBook] = useState(null);
  const [reserveNotes, setReserveNotes] = useState('');
  const [reserving, setReserving] = useState(false);

  const fetchMetadata = useCallback(async () => {
    try {
      const [catRes, authRes] = await Promise.all([
        api.get('/catalog/categories/?page_size=100'),
        api.get('/catalog/authors/?page_size=100'),
      ]);
      setCategories(catRes.data.results || catRes.data);
      setAuthors(authRes.data.results || authRes.data);
    } catch {
      // Handled gracefully if metadata fails
    }
  }, []);

  const fetchBooks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), ordering });
      if (search.trim()) params.set('search', search.trim());
      if (categoryFilter) params.set('category', categoryFilter);
      if (availabilityFilter) params.set('availability', availabilityFilter);

      const res = await api.get(`/catalog/books/?${params.toString()}`);
      setBooks(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load books.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryFilter, availabilityFilter, ordering, toast]);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBooks();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchBooks]);

  const openCreateModal = () => {
    setEditingBook(null);
    setBookForm({
      ...INITIAL_BOOK_FORM,
      author: authors[0]?.id || '',
      category: categories[0]?.id || '',
    });
    setCoverPreview(null);
    setFormOpen(true);
  };

  const openEditModal = (book) => {
    setEditingBook(book);
    setBookForm({
      title: book.title || '',
      isbn: book.isbn || '',
      author: book.author || '',
      category: book.category || '',
      publisher: book.publisher || '',
      publication_year: book.publication_year || '',
      edition: book.edition || '',
      language: book.language || 'English',
      pages: book.pages || '',
      total_copies: book.total_copies || 1,
      shelf_location: book.shelf_location || '',
      description: book.description || '',
      cover_image: null,
    });
    setCoverPreview(book.cover_image_url || null);
    setFormOpen(true);
  };

  const handleSaveBook = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', bookForm.title);
      fd.append('isbn', bookForm.isbn);
      fd.append('author', bookForm.author);
      fd.append('category', bookForm.category);
      fd.append('publisher', bookForm.publisher);
      if (bookForm.publication_year) fd.append('publication_year', bookForm.publication_year);
      fd.append('edition', bookForm.edition);
      fd.append('language', bookForm.language);
      if (bookForm.pages) fd.append('pages', bookForm.pages);
      fd.append('total_copies', bookForm.total_copies);
      fd.append('shelf_location', bookForm.shelf_location);
      fd.append('description', bookForm.description);
      if (bookForm.cover_image instanceof File) {
        fd.append('cover_image', bookForm.cover_image);
      }

      if (editingBook) {
        await api.patch(`/catalog/books/${editingBook.id}/`, fd);
        toast.success('Book updated successfully.');
      } else {
        await api.post('/catalog/books/', fd);
        toast.success('Book added to catalog.');
      }
      setFormOpen(false);
      fetchBooks();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save book.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteBook = async (book) => {
    if (!window.confirm(`Delete "${book.title}" permanently?`)) return;
    try {
      await api.delete(`/catalog/books/${book.id}/`);
      toast.success('Book deleted.');
      if (selectedBook?.id === book.id) setSelectedBook(null);
      fetchBooks();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not delete book.'));
    }
  };

  const handleReserveSubmit = async (e) => {
    e.preventDefault();
    if (!reserveModalBook) return;
    setReserving(true);
    try {
      await api.post('/circulation/reservations/', {
        book: reserveModalBook.id,
        notes: reserveNotes,
      });
      toast.success(`Reservation requested for "${reserveModalBook.title}".`);
      setReserveModalBook(null);
      setReserveNotes('');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not place reservation.'));
    } finally {
      setReserving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900">Book Catalog</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse, search, and filter library titles by title, author, category, or ISBN.
          </p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800"
          >
            <Plus className="h-4 w-4" />
            Add New Book
          </button>
        )}
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by title, author, ISBN, category..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-4 text-sm outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-600/15"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setPage(1);
            setCategoryFilter(e.target.value);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-600"
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          value={availabilityFilter}
          onChange={(e) => {
            setPage(1);
            setAvailabilityFilter(e.target.value);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-600"
        >
          <option value="">All Availability</option>
          <option value="available">Available Only</option>
          <option value="unavailable">Unavailable</option>
        </select>

        <select
          value={ordering}
          onChange={(e) => setOrdering(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-600"
        >
          <option value="newest">Newest Added</option>
          <option value="title">Title (A–Z)</option>
          <option value="-title">Title (Z–A)</option>
          <option value="available">Most Available</option>
        </select>

        <div className="flex rounded-xl border border-slate-200 p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`rounded-lg p-1.5 ${
              viewMode === 'grid' ? 'bg-navy-900 text-white' : 'text-slate-500 hover:text-navy-900'
            }`}
            title="Grid View"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`rounded-lg p-1.5 ${
              viewMode === 'table' ? 'bg-navy-900 text-white' : 'text-slate-500 hover:text-navy-900'
            }`}
            title="Table View"
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-base font-semibold text-navy-900">No books matched your filters</p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing the search query or selecting another category.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="space-y-4">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {books.map((book) => (
              <div
                key={book.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-blue-200 hover:shadow-md"
              >
                <div className="relative h-52 w-full overflow-hidden bg-navy-900/5">
                  {book.cover_image_url ? (
                    <img
                      src={book.cover_image_url}
                      alt={book.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-navy-900 to-navy-700 p-4 text-center text-white">
                      <BookOpen className="h-8 w-8 text-blue-300" />
                      <p className="mt-2 line-clamp-2 font-display text-sm font-bold">{book.title}</p>
                    </div>
                  )}
                  <div className="absolute right-3 top-3">
                    <Badge value={book.availability_status} />
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs font-semibold text-blue-600">{book.category_name}</p>
                  <h3 className="mt-1 line-clamp-2 font-display text-base font-bold text-navy-900">
                    {book.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">by {book.author_name}</p>

                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span>ISBN: {book.isbn}</span>
                    <span className="font-semibold text-navy-900">
                      {book.available_copies}/{book.total_copies} avail
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setSelectedBook(book)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:bg-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Details
                    </button>
                    {isStudent && (
                      <button
                        type="button"
                        onClick={() => setReserveModalBook(book)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        Reserve
                      </button>
                    )}
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => openEditModal(book)}
                        className="rounded-xl border border-slate-200 p-1.5 text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"
                        title="Edit Book"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteBook(book)}
                        className="rounded-xl border border-slate-200 p-1.5 text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"
                        title="Delete Book"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200">
            <Pagination count={count} page={page} onPageChange={setPage} />
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Book</th>
                  <th className="px-4 py-3.5">ISBN</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Shelf</th>
                  <th className="px-4 py-3.5">Copies</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {books.map((book) => (
                  <tr key={book.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{book.title}</p>
                      <p className="text-xs text-slate-500">{book.author_name}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600 tabular-nums">
                      {book.isbn}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{book.category_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{book.shelf_location || '—'}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-navy-900 tabular-nums">
                      {book.available_copies} / {book.total_copies}
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={book.availability_status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedBook(book)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-slate-100"
                        >
                          View
                        </button>
                        {isStudent && (
                          <button
                            type="button"
                            onClick={() => setReserveModalBook(book)}
                            className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            Reserve
                          </button>
                        )}
                        {isStaff && (
                          <button
                            type="button"
                            onClick={() => openEditModal(book)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-blue-50"
                          >
                            Edit
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteBook(book)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination count={count} page={page} onPageChange={setPage} />
        </div>
      )}

      {/* Book Detail Modal */}
      <Modal
        open={Boolean(selectedBook)}
        onClose={() => setSelectedBook(null)}
        title={selectedBook?.title || 'Book Details'}
        subtitle={selectedBook ? `by ${selectedBook.author_name}` : ''}
        maxWidth="max-w-2xl"
      >
        {selectedBook && (
          <div className="space-y-5">
            <div className="flex flex-col gap-5 sm:flex-row">
              <div className="h-56 w-40 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-navy-900/5">
                {selectedBook.cover_image_url ? (
                  <img
                    src={selectedBook.cover_image_url}
                    alt={selectedBook.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center bg-navy-900 text-blue-200">
                    <BookOpen className="h-10 w-10" />
                  </div>
                )}
              </div>
              <div className="flex-1 space-y-2.5 text-sm">
                <div className="flex items-center gap-2">
                  <Badge value={selectedBook.availability_status} />
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">
                    {selectedBook.available_copies} of {selectedBook.total_copies} copies available
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                  <div>
                    <span className="text-slate-400">ISBN:</span>{' '}
                    <span className="font-semibold text-slate-800">{selectedBook.isbn}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Category:</span>{' '}
                    <span className="font-semibold text-slate-800">{selectedBook.category_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Publisher:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      {selectedBook.publisher || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Year / Edition:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      {selectedBook.publication_year || '—'} {selectedBook.edition ? `(${selectedBook.edition})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Language:</span>{' '}
                    <span className="font-semibold text-slate-800">{selectedBook.language}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Shelf Location:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      {selectedBook.shelf_location || '—'}
                    </span>
                  </div>
                </div>
                <p className="pt-2 text-sm leading-relaxed text-slate-600">
                  {selectedBook.description || 'No synopsis provided for this title.'}
                </p>
              </div>
            </div>

            {isStudent && (
              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setReserveModalBook(selectedBook);
                    setSelectedBook(null);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <CalendarPlus className="h-4 w-4" />
                  Reserve This Book
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Add / Edit Book Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingBook ? 'Edit Book Details' : 'Add New Book'}
        subtitle="Enter ISBN, catalog metadata, copy quantity, and optional cover image"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveBook} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Book Title *
              </label>
              <input
                type="text"
                required
                value={bookForm.title}
                onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                ISBN *
              </label>
              <input
                type="text"
                required
                value={bookForm.isbn}
                onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Total Copies *
              </label>
              <input
                type="number"
                min={1}
                required
                value={bookForm.total_copies}
                onChange={(e) => setBookForm({ ...bookForm, total_copies: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Author *
              </label>
              <select
                required
                value={bookForm.author}
                onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              >
                <option value="">Select Author</option>
                {authors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Category *
              </label>
              <select
                required
                value={bookForm.category}
                onChange={(e) => setBookForm({ ...bookForm, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Publisher
              </label>
              <input
                type="text"
                value={bookForm.publisher}
                onChange={(e) => setBookForm({ ...bookForm, publisher: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Publication Year
              </label>
              <input
                type="number"
                min={1000}
                max={2100}
                value={bookForm.publication_year}
                onChange={(e) => setBookForm({ ...bookForm, publication_year: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Edition
              </label>
              <input
                type="text"
                value={bookForm.edition}
                onChange={(e) => setBookForm({ ...bookForm, edition: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Shelf Location
              </label>
              <input
                type="text"
                placeholder="e.g. CS-A12"
                value={bookForm.shelf_location}
                onChange={(e) => setBookForm({ ...bookForm, shelf_location: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Description
              </label>
              <textarea
                rows={3}
                value={bookForm.description}
                onChange={(e) => setBookForm({ ...bookForm, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Cover Image
              </label>
              <div className="flex items-center gap-4">
                {coverPreview && (
                  <img
                    src={coverPreview}
                    alt="Cover preview"
                    className="h-16 w-12 rounded-lg border border-slate-200 object-cover"
                  />
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100">
                  <Upload className="h-4 w-4 text-blue-600" />
                  Choose Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setBookForm({ ...bookForm, cover_image: file });
                        setCoverPreview(URL.createObjectURL(file));
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-navy-900 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : editingBook ? 'Update Book' : 'Create Book'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reserve Book Modal (Student) */}
      <Modal
        open={Boolean(reserveModalBook)}
        onClose={() => setReserveModalBook(null)}
        title="Request Book Reservation"
        subtitle={reserveModalBook?.title}
      >
        <form onSubmit={handleReserveSubmit} className="space-y-4">
          <p className="text-sm text-slate-600">
            Reserve this title for pickup at the circulation desk. Reservations remain active for 3
            days once approved.
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={reserveNotes}
              onChange={(e) => setReserveNotes(e.target.value)}
              placeholder="e.g. Will pick up tomorrow morning"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setReserveModalBook(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reserving}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {reserving ? 'Submitting...' : 'Confirm Reservation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
