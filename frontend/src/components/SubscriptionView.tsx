import React, { FormEvent, useEffect, useState } from 'react';
import {
  CreditCard,
  Check,
  Sparkles,
  X,
  Clock3
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../api.ts';
import { createUpiPaymentUri, getPlanChargeAmount } from '../payment.ts';
import { BillingCycle, PaymentSettings, PlanActivationRequest, SubscriptionInfo, SubscriptionPlan } from '../types/index.ts';

interface SubscriptionViewProps {
  subscription: SubscriptionInfo;
  onUpdatePlan: (plan: SubscriptionPlan) => Promise<void>;
  currencySymbol: string;
}

export const SubscriptionView: React.FC<SubscriptionViewProps> = ({
  subscription,
  onUpdatePlan,
  currencySymbol
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings | null>(null);
  const [activationRequests, setActivationRequests] = useState<PlanActivationRequest[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<Exclude<SubscriptionPlan, 'free'> | null>(null);
  const [paymentReference, setPaymentReference] = useState('');
  const [requestSubmitted, setRequestSubmitted] = useState(false);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const pendingRequest = activationRequests.find((request) => request.status === 'pending');

  useEffect(() => {
    Promise.all([api.getPaymentSettings(), api.getMyActivationRequests()])
      .then(([settings, requests]) => {
        setPaymentSettings(settings);
        setActivationRequests(requests);
      })
      .catch((error: unknown) => {
        setErrorMessage(error instanceof Error ? error.message : 'Could not load payment details.');
      });
  }, []);

  const handleSelectPlan = async (plan: SubscriptionPlan) => {
    if (plan === subscription.currentPlan) return;
    setSwitchingTo(plan);
    setErrorMessage('');
    try {
      if (plan === 'free') {
        await onUpdatePlan(plan);
      } else {
        if (pendingRequest) throw new Error('You already have a payment request waiting for admin approval.');
        const settings = paymentSettings || await api.getPaymentSettings();
        setPaymentSettings(settings);
        if (!settings.upiId) throw new Error('Payment is not configured yet. Please contact support.');
        setSelectedPlan(plan);
        setPaymentReference('');
        setRequestSubmitted(false);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not update subscription.');
    } finally {
      setSwitchingTo(null);
    }
  };

  const submitActivationRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPlan || !paymentSettings) return;
    setErrorMessage('');
    setSubmittingRequest(true);
    try {
      const request = await api.createActivationRequest({
        plan: selectedPlan,
        billingCycle,
        paymentReference,
        expectedAmount: getPlanChargeAmount(paymentSettings, selectedPlan, billingCycle)
      });
      setActivationRequests((requests) => [request, ...requests]);
      setRequestSubmitted(true);
      setPaymentReference('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not submit activation request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const closePaymentDialog = () => {
    setSelectedPlan(null);
    setRequestSubmitted(false);
    setErrorMessage('');
  };

  const plans = [
    {
      id: 'free' as SubscriptionPlan,
      name: 'Starter Free',
      tagline: 'Ideal for single-counter local kirana or boutique trials',
      priceMonthly: 0,
      priceAnnual: 0,
      limits: 'Up to 25 Products',
      features: [
        'Basic Inventory Tracking',
        'POS Sales Recording',
        'Manual Stock Count Logs',
        'Daily Sales Summary',
        'Standard Email Support'
      ],
      notIncluded: [],
      popular: false
    },
    {
      id: 'pro' as SubscriptionPlan,
      name: 'Growth Pro',
      tagline: 'For busy retail shops needing deeper inventory insights',
      priceMonthly: 299,
      priceAnnual: 249,
      limits: 'Up to 1,000 Products',
      features: [
        'All Starter Features',
        'Inventory Turnover & Capital Velocity Audits',
        'CSV & PDF Financial Exports',
      ],
      notIncluded: [
        'Multi-Store Consolidated Warehousing',
        'Unlimited Staff RBAC Roles'
      ],
      popular: true
    },
    {
      id: 'business' as SubscriptionPlan,
      name: 'Enterprise Business',
      tagline: 'For retail chains, supermarkets, and multi-location pharmacies',
      priceMonthly: 699,
      priceAnnual: 579,
      limits: 'Up to 10,000 Products',
      features: [
        'Everything in Pro',
        'Multiple Staff Accounts with Full RBAC',
        'Multi-Store Support (Grocery + Pharmacy)',
        'Dead Stock Capital Liquidation Planner',
        'Priority Inventory Reporting',
        'Dedicated Technical Account Manager'
      ],
      notIncluded: [],
      popular: false
    }
  ];
  const planRank: Record<SubscriptionPlan, number> = { free: 0, pro: 1, business: 2 };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
          Transparent SaaS Pricing
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Flexible Plans Engineered for Retailers of Any Size
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 max-w-xl mx-auto">
          Start for free, scale as your product catalog and customer footfall expand.
        </p>
        <p className="text-xs text-slate-500">
          Paid plans activate only after payment verification and administrator approval.
        </p>
        {subscription.currentPlan !== 'free' && (
          <p className="text-xs font-semibold text-emerald-700">
            Your {subscription.currentPlan.toUpperCase()} plan stays active until {subscription.renewalDate || 'its expiry'} and falls back to Free after expiry.
          </p>
        )}

        {/* Monthly vs Annual Toggle */}
        <div className="pt-2 inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
          <button
            onClick={() => setBillingCycle('monthly')}
            className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              billingCycle === 'monthly' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
            }`}
          >
            Monthly Billing
          </button>
          <button
            onClick={() => setBillingCycle('annual')}
            className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
              billingCycle === 'annual' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
            }`}
          >
            Annual Billing
            <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.2 rounded-full">
              Save 20%
            </span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl p-3">
          {errorMessage}
        </p>
      )}

      {pendingRequest && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="text-sm">
            <p className="font-bold">Payment request awaiting review</p>
            <p className="mt-1 text-xs">
              {pendingRequest.plan.toUpperCase()} · {pendingRequest.billingCycle} · ₹{pendingRequest.amount.toLocaleString('en-IN')}
              {' '}· Reference {pendingRequest.paymentReference}
            </p>
          </div>
        </div>
      )}

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {plans.map((plan) => {
          const isCurrent = subscription.currentPlan === plan.id;
          const lowerPlanLocked = planRank[plan.id] < planRank[subscription.currentPlan];
          const price = plan.id === 'free'
            ? 0
            : paymentSettings?.prices[plan.id][billingCycle] ??
              (billingCycle === 'monthly' ? plan.priceMonthly : plan.priceAnnual);

          return (
            <div
              key={plan.id}
              className={`p-6 rounded-3xl border flex flex-col justify-between transition-all relative ${
                plan.popular
                  ? 'bg-white border-indigo-600 shadow-xl shadow-indigo-100/50 ring-2 ring-indigo-600/20'
                  : 'bg-white border-slate-200 shadow-xs hover:border-slate-300'
              }`}
            >
              {plan.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-[10px] font-black uppercase tracking-wider px-3 py-0.5 rounded-full shadow-xs">
                  Most Popular for Small Retail
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-base font-black text-slate-900">{plan.name}</h2>
                  {isCurrent && (
                    <span className="text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                      Active Plan
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 mb-4">{plan.tagline}</p>

                <div className="flex items-baseline gap-1 mb-1">
                  <span className="text-3xl font-black text-slate-900">
                    {price === 0 ? 'Free' : `${currencySymbol}${price}`}
                  </span>
                  {price > 0 && (
                    <span className="text-xs text-slate-500 font-semibold">/month</span>
                  )}
                </div>
                {price > 0 && billingCycle === 'annual' && (
                  <p className="mb-1 text-[11px] text-slate-500">
                    ₹{(price * 12).toLocaleString('en-IN')} billed yearly
                  </p>
                )}

                <div className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-xl mb-5 inline-block">
                  {plan.limits}
                </div>

                {/* Features List */}
                <div className="space-y-2 mb-6">
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Included Capabilities
                  </div>
                  {plan.features.map((feat, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-slate-700">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}

                  {plan.notIncluded.map((feat, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-slate-400 line-through">
                      <span className="w-4 h-4 text-slate-300 text-center font-bold shrink-0">✕</span>
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                disabled={isCurrent || lowerPlanLocked || switchingTo === plan.id || Boolean(pendingRequest && plan.id !== 'free')}
                onClick={() => handleSelectPlan(plan.id)}
                className={`w-full py-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  isCurrent
                    ? 'bg-slate-100 text-slate-500 cursor-default'
                    : plan.popular
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-100'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {switchingTo === plan.id
                  ? plan.id === 'free' ? 'Updating Plan...' : 'Loading payment...'
                  : isCurrent
                  ? 'Current Plan Active'
                  : lowerPlanLocked
                  ? 'Available After Current Plan Expires'
                  : pendingRequest && plan.id !== 'free'
                  ? 'Payment Request Pending'
                  : `Switch to ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {activationRequests.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-black text-slate-900">Activation request history</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {activationRequests.map((request) => (
              <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
                <div>
                  <p className="font-bold text-slate-800">
                    {request.plan.toUpperCase()} · {request.billingCycle} · ₹{request.amount.toLocaleString('en-IN')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Ref {request.paymentReference} · {new Date(request.createdAt).toLocaleString()}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase ${
                  request.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-800'
                    : request.status === 'rejected'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  {request.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {selectedPlan && paymentSettings && (
        <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-slate-950/70 p-4">
          <section className="relative my-auto w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <button type="button" onClick={closePaymentDialog} aria-label="Close payment dialog" className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
            {requestSubmitted ? (
              <div className="py-6 text-center">
                <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                  <Check className="h-7 w-7" />
                </div>
                <h2 className="text-xl font-black text-slate-900">Request submitted</h2>
                <p className="mt-2 text-sm text-slate-600">
                  Your plan activates after the admin verifies your payment reference.
                </p>
                <button type="button" onClick={closePaymentDialog} className="mt-6 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white">
                  Done
                </button>
              </div>
            ) : (
              <>
                <h2 className="pr-10 text-xl font-black text-slate-900">Pay to request activation</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedPlan.toUpperCase()} · {billingCycle} billing
                </p>

                <div className="mt-5 flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <QRCodeSVG
                    value={createUpiPaymentUri(paymentSettings, selectedPlan, billingCycle, `PLAN-${selectedPlan.toUpperCase()}`)}
                    size={200}
                    level="M"
                    includeMargin
                    title="UPI payment QR"
                  />
                  <p className="mt-3 text-lg font-black text-slate-900">
                    ₹{getPlanChargeAmount(paymentSettings, selectedPlan, billingCycle).toLocaleString('en-IN')}
                  </p>
                  <p className="text-xs text-slate-500">{paymentSettings.payeeName} · {paymentSettings.upiId}</p>
                  {billingCycle === 'annual' && <p className="mt-1 text-[11px] text-slate-500">Annual charge</p>}
                </div>

                <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                  Pay using a UPI app, then enter the transaction reference below. Activation is manual: admin will verify the payment in the merchant account before approving.
                </p>

                <form onSubmit={submitActivationRequest} className="mt-4 space-y-3">
                  <label htmlFor="payment-reference" className="block text-xs font-bold text-slate-700">
                    UPI transaction reference / UTR
                  </label>
                  <input
                    id="payment-reference"
                    required
                    minLength={8}
                    maxLength={64}
                    pattern="[A-Za-z0-9-]{8,64}"
                    value={paymentReference}
                    onChange={(event) => setPaymentReference(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                    placeholder="Enter the reference shown by your UPI app"
                  />
                  {errorMessage && <p role="alert" className="text-xs font-semibold text-rose-600">{errorMessage}</p>}
                  <button disabled={submittingRequest} className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-black text-white hover:bg-indigo-700 disabled:opacity-60">
                    {submittingRequest ? 'Submitting...' : 'Submit payment for review'}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
