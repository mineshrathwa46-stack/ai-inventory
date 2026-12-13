import { BillingCycle, PaymentSettings, SubscriptionPlan } from './types/index.ts';

export function getPlanChargeAmount(
  settings: PaymentSettings,
  plan: Exclude<SubscriptionPlan, 'free'>,
  billingCycle: BillingCycle
): number {
  const monthlyRate = settings.prices[plan][billingCycle];
  return billingCycle === 'annual' ? monthlyRate * 12 : monthlyRate;
}

export function createUpiPaymentUri(
  settings: PaymentSettings,
  plan: Exclude<SubscriptionPlan, 'free'>,
  billingCycle: BillingCycle,
  payeeReference: string
): string {
  const params = new URLSearchParams({
    pa: settings.upiId,
    pn: settings.payeeName,
    am: getPlanChargeAmount(settings, plan, billingCycle).toFixed(2),
    cu: 'INR',
    tn: `STOCKTINE ${plan.toUpperCase()} ${billingCycle} ${payeeReference}`
  });
  return `upi://pay?${params.toString()}`;
}
