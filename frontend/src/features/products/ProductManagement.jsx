import { useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import PageHeading from '../../components/common/PageHeading.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import api from '../../services/api.js';

const emptyProduct = {
  categoryId: '',
  sku: '',
  barcode: '',
  name: '',
  description: '',
  unit: 'piece',
  costPrice: '0.00',
  sellingPrice: '',
  reorderLevel: '5',
  imageUrl: '',
  isActive: true,
};
const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100';

function getError(error) {
  return error.response?.data?.error?.message || 'Could not complete the product request.';
}

export default function ProductManagement() {
  const [products, setProducts] = useState([]),
    [categories, setCategories] = useState([]);
  const [search, setSearch] = useState(''),
    [activeFilter, setActiveFilter] = useState('');
  const [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [editing, setEditing] = useState(null),
    [form, setForm] = useState(emptyProduct);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0);
  const [reloadIndex, setReloadIndex] = useState(0);
  useEffect(() => {
    let cancelled = false;
    async function fetchCatalog() {
      try {
        const params = { page, limit: 20, search: search.trim() };
        if (activeFilter !== '') params.is_active = activeFilter;
        const [productResponse, categoryResponse] = await Promise.all([
          api.get('/products', { params }),
          api.get('/categories', { params: { page: 1, limit: 100 } }),
        ]);
        if (!cancelled) {
          setError('');
          setProducts(productResponse.data.data.items);
          setTotal(productResponse.data.data.total);
          setCategories(categoryResponse.data.data.items);
        }
      } catch (requestError) {
        if (!cancelled) setError(getError(requestError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchCatalog();
    return () => {
      cancelled = true;
    };
  }, [page, search, activeFilter, reloadIndex]);

  function beginEdit(product = null) {
    setEditing(product);
    setFormOpen(true);
    setForm(
      product
        ? {
            categoryId: product.categoryId == null ? '' : String(product.categoryId),
            sku: product.sku,
            barcode: product.barcode || '',
            name: product.name,
            description: product.description || '',
            unit: product.unit,
            costPrice: product.costPrice,
            sellingPrice: product.sellingPrice,
            reorderLevel: String(product.reorderLevel),
            imageUrl: product.imageUrl || '',
            isActive: product.isActive,
          }
        : emptyProduct,
    );
  }
  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    const payload = {
      ...form,
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      barcode: form.barcode.trim() || null,
      description: form.description.trim() || null,
      imageUrl: form.imageUrl.trim() || null,
      reorderLevel: Number(form.reorderLevel),
    };
    try {
      if (editing) {
        const updatePayload = { ...payload };
        delete updatePayload.isActive;
        await api.patch(`/products/${editing.id}`, updatePayload);
      } else await api.post('/products', payload);
      setEditing(null);
      setFormOpen(false);
      setReloadIndex((current) => current + 1);
    } catch (requestError) {
      setError(getError(requestError));
    } finally {
      setSaving(false);
    }
  }
  async function toggleStatus(product) {
    setError('');
    try {
      await api.patch(`/products/${product.id}/status`, { isActive: !product.isActive });
      setReloadIndex((current) => current + 1);
    } catch (requestError) {
      setError(getError(requestError));
    }
  }

  return (
    <>
      <PageHeading
        title="Products"
        description="Maintain the product catalog, pricing, and availability. Stock quantities are read-only here and will be managed in the inventory phase."
      />
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">Search products</span>
          <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search name, SKU, or barcode"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </label>
        <label className="text-sm">
          Status{' '}
          <select
            value={activeFilter}
            onChange={(e) => {
              setPage(1);
              setActiveFilter(e.target.value);
            }}
            className="ml-2 rounded-lg border border-slate-300 px-3 py-2"
          >
            <option value="">All</option>
            <option value="1">Active</option>
            <option value="0">Inactive</option>
          </select>
        </label>
        <button
          onClick={() => beginEdit()}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
        >
          <Plus size={17} /> Add product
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
            <h2 className="text-lg font-semibold">{editing ? 'Edit product' : 'New product'}</h2>
            <button type="button" aria-label="Close form" onClick={() => setFormOpen(false)}>
              <X size={18} />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm">
              Product name
              <input
                required
                maxLength="255"
                value={form.name}
                onChange={(e) => change('name', e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              SKU
              <input
                required
                maxLength="100"
                value={form.sku}
                onChange={(e) => change('sku', e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              Barcode
              <input
                maxLength="100"
                value={form.barcode}
                onChange={(e) => change('barcode', e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              Category
              <select
                value={form.categoryId}
                onChange={(e) => change('categoryId', e.target.value)}
                className={inputClass}
              >
                <option value="">Uncategorized</option>
                {categories.map((category) => (
                  <option
                    key={category.id}
                    value={category.id}
                    disabled={!category.isActive && String(category.id) !== form.categoryId}
                  >
                    {category.name}
                    {category.isActive ? '' : ' (inactive)'}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Unit
              <input
                required
                maxLength="50"
                value={form.unit}
                onChange={(e) => change('unit', e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              Cost price
              <input
                required
                inputMode="decimal"
                pattern="(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?"
                value={form.costPrice}
                onChange={(e) => change('costPrice', e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              Selling price
              <input
                required
                inputMode="decimal"
                pattern="(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?"
                value={form.sellingPrice}
                onChange={(e) => change('sellingPrice', e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              Reorder level
              <input
                required
                type="number"
                min="0"
                max="4294967295"
                step="1"
                value={form.reorderLevel}
                onChange={(e) => change('reorderLevel', e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              Image URL
              <input
                type="url"
                maxLength="500"
                value={form.imageUrl}
                onChange={(e) => change('imageUrl', e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-sm sm:col-span-2 lg:col-span-3">
              Description
              <textarea
                rows="2"
                maxLength="10000"
                value={form.description}
                onChange={(e) => change('description', e.target.value)}
                className={inputClass}
              />
            </label>
            {!editing && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => change('isActive', e.target.checked)}
                />{' '}
                Active
              </label>
            )}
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
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save product'}
            </button>
          </div>
        </form>
      )}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-5">
            <LoadingState label="Loading products..." />
          </div>
        ) : products.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No products found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock*</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((product) => (
                  <tr key={product.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{product.name}</p>
                      <p className="text-xs text-slate-500">
                        {product.sku}
                        {product.barcode ? ` · ${product.barcode}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3">{product.categoryName || '—'}</td>
                    <td className="px-4 py-3">₱{product.sellingPrice}</td>
                    <td className="px-4 py-3">{product.stockQuantity}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ${product.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}
                      >
                        {product.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        className="mr-3 text-blue-700 hover:underline"
                        onClick={() => beginEdit(product)}
                      >
                        Edit
                      </button>
                      <button
                        className="text-slate-600 hover:underline"
                        onClick={() => toggleStatus(product)}
                      >
                        {product.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>{total} product(s) · stock is not editable here</span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1 || loading}
              onClick={() => setPage(page - 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="px-2 py-1">Page {page}</span>
            <button
              disabled={loading || page * 20 >= total}
              onClick={() => setPage(page + 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
