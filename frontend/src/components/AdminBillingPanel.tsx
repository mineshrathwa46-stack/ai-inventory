import React, { FormEvent, useEffect, useState } from 'react';
import { Check, CreditCard, QrCode, Save, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { AdminActivationRequest } from '../api.ts';
import { createUpiPaymentUri, getPlanChargeAmount } from '../payment.ts';
import { BillingCycle, PaymentSettings, SubscriptionPlan } from '../types/index.ts';

interface AdminBillingPanelProps {
  settings: PaymentSettings;
  requests: AdminActivationRequest[];
  onSave: (settings: PaymentSettings) => Promise<void>;
  onReview: (id: string, decision: 'approved' | 'rejected') => Promise<void>;
}

const plans: Exclude<SubscriptionPlan, 'free'>[] = ['pro', 'business'];
const cycles: BillingCycle[] = ['monthly', 'annual'];
const formatPrice = (value: number) => new Intl.NumberFormat('en-IN').format(value);

export const AdminBillingPanel: React.FC<AdminBillingPanelProps> = ({
  settings,
  requests,
  onSave,
  onReview
}) => {
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => setDraft(settings), [settings]);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    setSaving(true);
    try {
      await onSave(draft);
      setSuccessMessage('Payment settings saved.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not save payment settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (request: AdminActivationRequest, decision: 'approved' | 'rejected') => {
    const confirmed = window.confirm(
      decision === 'approved'
        ? `Confirm you verified ₹${formatPrice(request.amount)} for reference ${request.paymentReference}?`
        : `Reject the ${request.plan.toUpperCase()} activation request from ${request.ownerName}?`
    );
    if (!confirmed) return;
    setErrorMessage('');
    setSuccessMessage('');
    setReviewingId(request.id);
    try {
      await onReview(request.id, decision);
      setSuccessMessage(`Request ${decision}.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not review this request.');
    } finally {
      setReviewingId(null);
    }
  };

  const pendingRequests = requests.filter((request) => request.status === 'pending');

  return (
    <div className="mt-8 space-y-6">
      {errorMessage && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}
      {successMessage && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{successMessage}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <CreditCard className="h-5 w-5 text-indigo-600" />
          <div>
            <h2 className="font-black text-slate-900">Payment settings</h2>
            <p className="mt-1 text-xs text-slate-500">First-party UPI QR; no payment gateway is connected.</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="space-y-4">
            <label className="block text-xs font-bold text-slate-700">
              Merchant UPI ID
              <input
                required
                maxLength={150}
                value={draft.upiId}
                onChange={(event) => setDraft({ ...draft, upiId: event.target.value })}
                placeholder="merchant@bank"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Payee name
              <input
                required
                maxLength={80}
                value={draft.payeeName}
                onChange={(event) => setDraft({ ...draft, payeeName: event.target.value })}
                placeholder="Business / merchant name"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500"
              />
            </label>

            {plans.map((plan) => (
              <fieldset key={plan} className="rounded-xl border border-slate-200 p-3">
                <legend className="px-1 text-xs font-black uppercase text-slate-700">{plan} pricing (INR)</legend>
                <div className="grid grid-cols-2 gap-3">
                  {cycles.map((cycle) => (
                    <label key={cycle} className="text-[11px] font-semibold capitalize text-slate-500">
                      {cycle === 'annual' ? 'Annual effective / month' : 'Monthly'}
                      <input
                        required
                        min={1}
                        max={1000000}
                        step="0.01"
                        type="number"
                        value={draft.prices[plan][cycle]}
                        onChange={(event) => setDraft({
                          ...draft,
                          prices: {
                            ...draft.prices,
                            [plan]: {
                              ...draft.prices[plan],
                              [cycle]: Number(event.target.value)
                            }
                          }
                        })}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm font-normal text-slate-900"
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}

            <p className="text-xs leading-5 text-slate-500">
              Annual prices are monthly equivalents and are charged as 12 months in one UPI payment. Verify the merchant statement before approving any request.
            </p>
            <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60">
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save payment settings'}
            </button>
          </div>

          <div>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-slate-800">
              <QrCode className="h-4 w-4 text-indigo-600" />
              Customer QR preview
            </h3>
            {!draft.upiId ? (
              <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Set a valid UPI ID to preview and enable customer QR payments.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {plans.map((plan) => (
                  <div key={plan} className="flex flex-col items-center rounded-xl border border-slate-200 p-3 text-center">
                    <QRCodeSVG
                      value={createUpiPaymentUri(draft, plan, 'monthly', 'ADMIN-PREVIEW')}
                      size={112}
                      level="M"
                      includeMargin
                      title={`${plan} payment QR preview`}
                    />
                    <p className="mt-2 text-xs font-black uppercase text-slate-800">{plan} · monthly</p>
                    <p className="text-xs text-slate-600">₹{formatPrice(getPlanChargeAmount(draft, plan, 'monthly'))}</p>
                    <p className="mt-2 text-[10px] text-slate-400">
                      Annual QR: ₹{formatPrice(getPlanChargeAmount(draft, plan, 'annual'))}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-black text-slate-900">Activation requests ({pendingRequests.length} pending)</h2>
          <p className="mt-1 text-xs text-slate-500">Approve only after confirming the payment reference in your UPI/bank account.</p>
        </div>
        {requests.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No activation requests submitted yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {requests.map((request) => (
              <article key={request.id} className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-black text-slate-900">{request.storeName}</p>
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-black uppercase text-indigo-700">
                      {request.plan} · {request.billingCycle}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                      request.status === 'approved' ? 'bg-emerald-100 text-emerald-800' :
                      request.status === 'rejected' ? 'bg-rose-100 text-rose-800' :
                      'bg-amber-100 text-amber-800'
                    }`}>{request.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{request.ownerName} · {request.email}</p>
                  <p className="mt-2 break-all text-xs text-slate-700">
                    Reference: <span className="font-mono font-bold">{request.paymentReference}</span>
                    {' '}· Amount: <span className="font-bold">₹{formatPrice(request.amount)}</span>
                    {' '}· Submitted: {new Date(request.createdAt).toLocaleString()}
                  </p>
                </div>
                {request.status === 'pending' && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={reviewingId === request.id}
                      onClick={() => handleReview(request, 'approved')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === request.id}
                      onClick={() => handleReview(request, 'rejected')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
