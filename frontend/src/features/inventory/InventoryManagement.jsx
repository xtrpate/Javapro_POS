import { useEffect, useMemo, useState } from 'react';
import { Boxes, History, PackagePlus, RefreshCw, Search, X } from 'lucide-react';
import PageHeading from '../../components/common/PageHeading.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import api from '../../services/api.js';

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100';
const labels = { OUT_OF_STOCK: 'Out of stock', LOW_STOCK: 'Low stock', IN_STOCK: 'In stock' };
const badge = {
  OUT_OF_STOCK: 'bg-red-100 text-red-800',
  LOW_STOCK: 'bg-amber-100 text-amber-800',
  IN_STOCK: 'bg-emerald-100 text-emerald-800',
};
function errorMessage(error) {
  return error.response?.data?.error?.message || 'Could not complete the inventory request.';
}

export default function InventoryManagement() {
  const [items, setItems] = useState([]),
    [categories, setCategories] = useState([]);
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState(''),
    [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0),
    [selected, setSelected] = useState(null),
    [movements, setMovements] = useState([]),
    [historyBusy, setHistoryBusy] = useState(false);
  const [adjusting, setAdjusting] = useState(null),
    [form, setForm] = useState({
      movementType: 'opening_stock',
      quantity: '',
      direction: 'increase',
      reason: '',
      referenceNumber: '',
    }),
    [requestKey, setRequestKey] = useState(null),
    [saving, setSaving] = useState(false);
  const pageCount = Math.max(1, Math.ceil(total / 20));
  const expected = useMemo(() => {
    const quantity = Number(form.quantity);
    if (!adjusting || !Number.isInteger(quantity) || quantity <= 0) return null;
    return (
      adjusting.stockQuantity +
      (form.movementType === 'stock_out' ||
      (form.movementType === 'adjustment' && form.direction === 'decrease')
        ? -quantity
        : quantity)
    );
  }, [adjusting, form]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const params = { page, limit: 20, search: search.trim() };
        if (categoryId) params.categoryId = Number(categoryId);
        if (status) params.status = status;
        const [inventory, categoryResponse] = await Promise.all([
          api.get('/inventory', { params }),
          api.get('/categories', { params: { page: 1, limit: 100, is_active: 1 } }),
        ]);
        if (!cancelled) {
          setItems(inventory.data.data.items);
          setTotal(inventory.data.data.total);
          setCategories(categoryResponse.data.data.items);
          setError('');
        }
      } catch (requestError) {
        if (!cancelled) setError(errorMessage(requestError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page, search, status, categoryId, refresh]);

  async function showHistory(product) {
    setSelected(product);
    setHistoryBusy(true);
    setMovements([]);
    setError('');
    try {
      const response = await api.get(`/inventory/products/${product.id}/movements`, {
        params: { page: 1, limit: 100 },
      });
      setMovements(response.data.data.items);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setHistoryBusy(false);
    }
  }
  function openAdjustment(
    product,
    movementType = product.stockQuantity === 0 ? 'opening_stock' : 'stock_in',
  ) {
    setAdjusting(product);
    setForm({ movementType, quantity: '', direction: 'increase', reason: '', referenceNumber: '' });
    setNotice('');
    setError('');
  }
  async function submitAdjustment(event) {
    event.preventDefault();
    if (saving || !adjusting || expected === null) return;
    if (expected < 0) {
      setError('The resulting stock cannot be negative.');
      return;
    }
    const typeLabel = form.movementType.replaceAll('_', ' ');
    if (
      !window.confirm(
        `Confirm ${typeLabel} of ${form.quantity} ${adjusting.unit} for ${adjusting.name}? Stock will change from ${adjusting.stockQuantity} to ${expected}.`,
      )
    )
      return;
    const payload = {
      productId: adjusting.id,
      movementType: form.movementType,
      quantity: Number(form.quantity),
      ...(form.movementType === 'adjustment' ? { direction: form.direction } : {}),
      reason: form.reason.trim(),
      referenceNumber: form.referenceNumber.trim() || null,
    };
    const fingerprint = JSON.stringify(payload);
    const idempotencyKey =
      requestKey?.fingerprint === fingerprint ? requestKey.key : crypto.randomUUID();
    setRequestKey({ fingerprint, key: idempotencyKey });
    setSaving(true);
    setError('');
    try {
      const result = await api.post('/inventory/adjustments', { ...payload, idempotencyKey });
      setNotice(`Stock updated. New quantity: ${result.data.data.movement.newStock}.`);
      setAdjusting(null);
      setRequestKey(null);
      setRefresh((value) => value + 1);
      if (selected?.id === adjusting.id)
        await showHistory({ ...adjusting, stockQuantity: expected });
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeading
        title="Inventory Management"
        description="Monitor stock levels and keep a traceable history of authorized stock changes."
      />
      {error && (
        <div className="mb-4">
          <ErrorState message={error} />
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {notice}
        </div>
      )}
      <section className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-[1fr_220px_220px_auto]">
          <label className="relative">
            <span className="sr-only">Search inventory</span>
            <Search className="absolute left-3 top-3 text-slate-400" size={17} />
            <input
              className={`${inputClass} mt-0 pl-9`}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search SKU, barcode, or product"
            />
          </label>
          <select
            aria-label="Filter category"
            className={`${inputClass} mt-0`}
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter stock status"
            className={`${inputClass} mt-0`}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All stock statuses</option>
            <option value="IN_STOCK">In stock</option>
            <option value="LOW_STOCK">Low stock</option>
            <option value="OUT_OF_STOCK">Out of stock</option>
          </select>
          <button
            onClick={() => setRefresh((value) => value + 1)}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50"
          >
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <LoadingState />
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <Boxes className="mx-auto mb-3 text-slate-400" />
            <p className="font-medium">No inventory items found</p>
            <p className="mt-1 text-sm text-slate-500">Try changing your search or filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Available</th>
                  <th className="px-4 py-3">Reorder at</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {item.sku}
                        {item.isActive ? '' : ' · Inactive'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{item.categoryName || '—'}</td>
                    <td className="px-4 py-3 font-semibold">
                      {item.stockQuantity}{' '}
                      <span className="font-normal text-slate-500">{item.unit}</span>
                    </td>
                    <td className="px-4 py-3">{item.reorderLevel}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge[item.stockStatus]}`}
                      >
                        {labels[item.stockStatus]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          onClick={() => openAdjustment(item)}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <PackagePlus size={14} /> Change stock
                        </button>
                        <button
                          onClick={() => showHistory(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-white"
                        >
                          <History size={14} /> History
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm">
          <span className="text-slate-500">
            {total} product{total === 1 ? '' : 's'}
          </span>
          <div className="flex items-center gap-3">
            <button
              disabled={page <= 1}
              onClick={() => setPage((n) => n - 1)}
              className="rounded-md border px-3 py-1.5 disabled:opacity-40"
            >
              Previous
            </button>
            <span>
              Page {page} of {pageCount}
            </span>
            <button
              disabled={page >= pageCount}
              onClick={() => setPage((n) => n + 1)}
              className="rounded-md border px-3 py-1.5 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {adjusting && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="adjust-title"
            className="max-h-[95vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 id="adjust-title" className="text-lg font-bold">
                  Change stock
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {adjusting.name} · {adjusting.stockQuantity} {adjusting.unit} available
                </p>
              </div>
              <button
                aria-label="Close"
                onClick={() => setAdjusting(null)}
                className="rounded p-1 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitAdjustment} className="space-y-4">
              <label className="block text-sm font-medium">
                Operation
                <select
                  className={inputClass}
                  value={form.movementType}
                  onChange={(e) => {
                    setForm({ ...form, movementType: e.target.value });
                  }}
                >
                  {adjusting.stockQuantity === 0 && (
                    <option value="opening_stock">Opening stock</option>
                  )}
                  <option value="stock_in">Stock in</option>
                  <option value="stock_out">Stock out</option>
                  <option value="adjustment">Manual adjustment</option>
                </select>
              </label>
              {form.movementType === 'adjustment' && (
                <label className="block text-sm font-medium">
                  Direction
                  <select
                    className={inputClass}
                    value={form.direction}
                    onChange={(e) => {
                      setForm({ ...form, direction: e.target.value });
                    }}
                  >
                    <option value="increase">Increase</option>
                    <option value="decrease">Decrease</option>
                  </select>
                </label>
              )}
              <label className="block text-sm font-medium">
                Quantity (whole units)
                <input
                  required
                  min="1"
                  max="2147483647"
                  step="1"
                  type="number"
                  className={inputClass}
                  value={form.quantity}
                  onChange={(e) => {
                    setForm({ ...form, quantity: e.target.value });
                  }}
                />
              </label>
              <label className="block text-sm font-medium">
                Reason
                <input
                  required
                  maxLength="5000"
                  className={inputClass}
                  value={form.reason}
                  onChange={(e) => {
                    setForm({ ...form, reason: e.target.value });
                  }}
                  placeholder="Explain why this stock is changing"
                />
              </label>
              <label className="block text-sm font-medium">
                Reference number <span className="font-normal text-slate-500">(optional)</span>
                <input
                  maxLength="150"
                  className={inputClass}
                  value={form.referenceNumber}
                  onChange={(e) => {
                    setForm({ ...form, referenceNumber: e.target.value });
                  }}
                />
              </label>
              <div
                className={`rounded-lg p-3 text-sm ${expected !== null && expected < 0 ? 'bg-red-50 text-red-800' : 'bg-blue-50 text-blue-900'}`}
              >
                Expected stock after operation:{' '}
                <strong>{expected === null ? '—' : `${expected} ${adjusting.unit}`}</strong>
                <p className="mt-1 text-xs opacity-80">
                  Preview only. The server verifies the quantity while locking the product record.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAdjusting(null)}
                  className="rounded-lg border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  disabled={saving || expected === null || expected < 0 || !form.reason.trim()}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Review and confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-title"
            className="max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-xl bg-white shadow-xl"
          >
            <div className="flex items-start justify-between border-b p-5">
              <div>
                <h2 id="history-title" className="text-lg font-bold">
                  Movement history
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selected.name} · {selected.sku}
                </p>
              </div>
              <button
                aria-label="Close"
                onClick={() => setSelected(null)}
                className="rounded p-1 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            {historyBusy ? (
              <LoadingState />
            ) : movements.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No stock movements recorded yet.
              </div>
            ) : (
              <div className="max-h-[65vh] overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Change</th>
                      <th className="px-4 py-3">Previous → New</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3">User</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {movements.map((movement) => (
                      <tr key={movement.id}>
                        <td className="whitespace-nowrap px-4 py-3">{movement.createdAt}</td>
                        <td className="px-4 py-3">{movement.movementType.replaceAll('_', ' ')}</td>
                        <td
                          className={`px-4 py-3 font-semibold ${movement.quantityChange < 0 ? 'text-red-700' : 'text-emerald-700'}`}
                        >
                          {movement.quantityChange > 0 ? '+' : ''}
                          {movement.quantityChange}
                        </td>
                        <td className="px-4 py-3">
                          {movement.previousStock} → {movement.newStock}
                        </td>
                        <td className="max-w-xs px-4 py-3">{movement.reason || '—'}</td>
                        <td className="px-4 py-3">{movement.username || movement.userId}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
