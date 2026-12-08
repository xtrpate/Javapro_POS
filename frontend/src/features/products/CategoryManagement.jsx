import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import PageHeading from '../../components/common/PageHeading.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import api from '../../services/api.js';

function getError(error) {
  return error.response?.data?.error?.message || 'Could not complete the category request.';
}
export default function CategoryManagement() {
  const [categories, setCategories] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [editing, setEditing] = useState(null),
    [formOpen, setFormOpen] = useState(false),
    [name, setName] = useState(''),
    [description, setDescription] = useState(''),
    [saving, setSaving] = useState(false);
  const [reloadIndex, setReloadIndex] = useState(0);
  useEffect(() => {
    let cancelled = false;
    async function fetchCategories() {
      try {
        const response = await api.get('/categories', { params: { page: 1, limit: 100 } });
        if (!cancelled) {
          setError('');
          setCategories(response.data.data.items);
        }
      } catch (e) {
        if (!cancelled) setError(getError(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchCategories();
    return () => {
      cancelled = true;
    };
  }, [reloadIndex]);
  function start(category = null) {
    setEditing(category);
    setFormOpen(true);
    setName(category?.name || '');
    setDescription(category?.description || '');
  }
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { name, description: description.trim() || null };
      if (editing) await api.patch(`/categories/${editing.id}`, payload);
      else await api.post('/categories', payload);
      setFormOpen(false);
      setEditing(null);
      setReloadIndex((current) => current + 1);
    } catch (e) {
      setError(getError(e));
    } finally {
      setSaving(false);
    }
  }
  async function toggle(category) {
    setError('');
    try {
      await api.patch(`/categories/${category.id}/status`, { isActive: !category.isActive });
      setReloadIndex((current) => current + 1);
    } catch (e) {
      setError(getError(e));
    }
  }
  return (
    <>
      <PageHeading
        title="Categories"
        description="Group products for catalog browsing. Deactivate categories to retain product references."
      />
      <div className="mb-5 flex justify-end">
        <button
          onClick={() => start()}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white"
        >
          <Plus size={17} /> Add category
        </button>
      </div>
      {error && (
        <div className="mb-4">
          <ErrorState message={error} />
        </div>
      )}
      {formOpen && (
        <form
          onSubmit={submit}
          className="mb-5 rounded-xl border border-blue-200 bg-white p-5 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">{editing ? 'Edit category' : 'New category'}</h2>
            <button type="button" aria-label="Close form" onClick={() => setFormOpen(false)}>
              <X size={18} />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              Category name
              <input
                required
                maxLength="100"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="text-sm">
              Description
              <textarea
                rows="2"
                maxLength="5000"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              disabled={saving}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm text-white disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save category'}
            </button>
          </div>
        </form>
      )}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-5">
            <LoadingState label="Loading categories..." />
          </div>
        ) : categories.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No categories yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((category) => (
                  <tr key={category.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{category.name}</p>
                      {category.description && (
                        <p className="mt-1 max-w-xl text-xs text-slate-500">
                          {category.description}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">{category.productCount}</td>
                    <td className="px-4 py-3">{category.isActive ? 'Active' : 'Inactive'}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => start(category)}
                        className="mr-3 text-blue-700 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => toggle(category)}
                        className="text-slate-600 hover:underline"
                      >
                        {category.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
