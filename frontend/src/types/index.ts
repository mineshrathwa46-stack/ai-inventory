export type Role = 'owner' | 'manager' | 'cashier';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  storeName: string;
  storeCategory: string;
  ownerId?: string;
  avatar?: string;
}

export interface StoreInfo {
  id: string;
  name: string;
  category: string;
  currency: string;
  currencySymbol: string;
  address: string;
  gstNumber: string;
  ownerName: string;
  contactNumber: string;
  logoDataUrl: string;
}

export interface Product {
  id: string;
  name: string;
  barcode: string;
  category: string;
  sellingPrice: number;
  purchasePrice: number;
  currentStock: number;
  minStockLevel: number;
  image?: string;
  unitsSold: number;
  shelfLocation?: string;
  batchNumber?: string;
  expiryDate?: string;
  hsnCode?: string;
  gstRate?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  barcode: string;
  quantity: number;
  unitPrice: number;
  total: number;
  costPrice: number;
  hsnCode?: string;
  gstRate?: number;
  discount?: number;
  taxableValue?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  taxAmount?: number;
}

export interface SaleTransaction {
  id: string;
  invoiceNo: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
  paymentMethod: 'Cash' | 'UPI' | 'Card' | 'Credit';
  cashierName: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  customerState?: string;
  customerStateCode?: string;
  taxableSubtotal?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  promoCode?: string;
  date: string; // YYYY-MM-DD
  timestamp: number;
}

export interface PromoCode {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  usageCount: number;
  createdAt: string;
}


export interface DashboardMetrics {
  totalProducts: number;
  totalInventoryUnits: number;
  totalInventoryValueCost: number;
  totalInventoryValueSelling: number;
  potentialProfit: number;
  todaySalesAmount: number;
  todaySalesCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  fastMovingCount: number;
  slowMovingCount: number;
  deadStockCount: number;
  inventoryHealthScore: number; // 0-100
  inventoryTurnoverRatio: number; // e.g. 4.2x
  deadStockCapitalLocked: number;
}

export type SubscriptionPlan = 'free' | 'pro' | 'business';

export interface SubscriptionInfo {
  currentPlan: SubscriptionPlan;
  status: 'active' | 'trial';
  maxProducts: number;
  features: string[];
  renewalDate: string;
}

export type BillingCycle = 'monthly' | 'annual';

export interface PaymentSettings {
  upiId: string;
  payeeName: string;
  prices: {
    pro: Record<BillingCycle, number>;
    business: Record<BillingCycle, number>;
  };
}

export interface PlanActivationRequest {
  id: string;
  plan: Exclude<SubscriptionPlan, 'free'>;
  billingCycle: BillingCycle;
  amount: number;
  paymentReference: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
  adminNote?: string;
}
