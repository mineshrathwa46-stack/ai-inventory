import React, { useEffect, useState } from 'react';
import { Plus, Tag, Trash2 } from 'lucide-react';
import { api } from '../api.ts';
import { PromoCode } from '../types/index.ts';

export const PromotionsView: React.FC = () => {
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [discountType, setDiscountType] = useState<PromoCode['discountType']>('percentage');
  const [discountValue, setDiscountValue] = useState(10);
  const [customCode, setCustomCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    let active = true;
    api.getPromoCodes()
      .then((codes) => {
        if (active) setPromoCodes(codes);
      })
      .catch((error: unknown) => {
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Failed to load promo codes');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const promo = await api.createPromoCode({
        discountType,
        discountValue,
        customCode: customCode.trim() || undefined
      });
      setPromoCodes((current) => [promo, ...current]);
      setCustomCode('');
      setSuccessMessage(`Promo code ${promo.code} created.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to create promo code');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (promo: PromoCode) => {
    if (!window.confirm(`Delete promo code ${promo.code}?`)) return;
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await api.deletePromoCode(promo.id);
      setPromoCodes((current) => current.filter((item) => item.id !== promo.id));
      setSuccessMessage(`${promo.code} deleted.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to delete promo code');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <Tag className="w-6 h-6 text-indigo-600" />
          Promo Codes
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Generate discounts for customers. Promo codes stay active until you delete them.
        </p>
      </div>

      <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Generate a promo code</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Discount type
            <select
              value={discountType}
              onChange={(event) => setDiscountType(event.target.value as PromoCode['discountType'])}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed amount (₹)</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Discount value
            <input
              type="number"
              min="0.01"
              max={discountType === 'percentage' ? 100 : undefined}
              step="0.01"
              required
              value={discountValue}
              onChange={(event) => setDiscountValue(Number(event.target.value))}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Custom code (optional)
            <input
              type="text"
              maxLength={32}
              value={customCode}
              onChange={(event) => setCustomCode(event.target.value)}
              placeholder="e.g. ANKIT10"
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
            />
            <span className="mt-1 block font-normal text-slate-500">
              For influencers. Leave blank for a random code.
            </span>
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Generating...' : 'Generate Code'}
            </button>
          </div>
        </div>
        {errorMessage && <p role="alert" className="text-xs font-semibold text-rose-600">{errorMessage}</p>}
        {successMessage && <p role="status" className="text-xs font-semibold text-emerald-700">{successMessage}</p>}
      </form>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Generated codes</h2>
          <span className="text-xs text-slate-500">{promoCodes.length} total</span>
        </div>
        {loading ? (
          <p className="p-8 text-center text-xs text-slate-500">Loading promo codes...</p>
        ) : promoCodes.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">No promo codes created yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {promoCodes.map((promo) => (
              <div key={promo.id} className="px-5 py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="font-mono text-sm font-black text-indigo-700">{promo.code}</div>
                  <div className="text-xs text-slate-500">
                    {promo.discountType === 'percentage'
                      ? `${promo.discountValue}% off`
                      : `₹${promo.discountValue} off`}
                    {' · '}{promo.usageCount} uses
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(promo)}
                  aria-label={`Delete ${promo.code}`}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
