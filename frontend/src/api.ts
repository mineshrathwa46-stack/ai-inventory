import {
  Product,
  PromoCode,
  SaleTransaction,
  DashboardMetrics,
  StoreInfo,
  User,
  SubscriptionInfo,
  PaymentSettings,
  PlanActivationRequest,
  BillingCycle,
  SubscriptionPlan
} from './types/index.ts';

const API_BASE = '/api';

interface AdminBusiness {
  id: string;
  ownerName: string;
  email: string;
  storeName: string;
  currencySymbol: string;
  productCount: number;
  salesCount: number;
  salesTotal: number;
  plan: SubscriptionPlan;
  subscriptionStatus: SubscriptionInfo['status'];
  isBanned: boolean;
  banReason: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: User['role'];
  storeName: string;
  plan: SubscriptionPlan;
  isBanned: boolean;
  banReason: string;
  businessOwnerBanned: boolean;
}

export interface AdminActivationRequest extends PlanActivationRequest {
  ownerName: string;
  email: string;
  storeName: string;
  ownerId: string;
}

export interface AdminOverview {
  totals: {
    users: number;
    businesses: number;
    premiumUsers: number;
    products: number;
    sales: number;
  };
  premiumUsers: AdminBusiness[];
  businesses: AdminBusiness[];
  users: AdminUser[];
}

async function readApiResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error('The API returned an unexpected response. Restart or redeploy the backend with the latest code.');
  }

  const payload: unknown = await res.json();
  if (!res.ok) {
    if (
      res.status === 403 &&
      typeof payload === 'object' &&
      payload !== null &&
      'accountSuspended' in payload &&
      payload.accountSuspended === true &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(new Event('stocktine:account-suspended'));
    }
    const message = typeof payload === 'object' && payload !== null &&
      'error' in payload && typeof payload.error === 'string'
      ? payload.error
      : fallbackMessage;
    throw new Error(message);
  }
  return payload as T;
}

export const api = {
  async adminLogin(username: string, password: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    return readApiResponse(res, 'Admin login failed');
  },

  async getAdminOverview(): Promise<AdminOverview> {
    const res = await fetch(`${API_BASE}/admin/overview`);
    return readApiResponse(res, 'Failed to load admin dashboard');
  },

  async getAdminPaymentSettings(): Promise<PaymentSettings> {
    const res = await fetch(`${API_BASE}/admin/payment-settings`);
    return readApiResponse(res, 'Failed to load payment settings');
  },

  async saveAdminPaymentSettings(settings: PaymentSettings): Promise<PaymentSettings> {
    const res = await fetch(`${API_BASE}/admin/payment-settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings)
    });
    return readApiResponse(res, 'Failed to save payment settings');
  },

  async getAdminActivationRequests(): Promise<AdminActivationRequest[]> {
    const res = await fetch(`${API_BASE}/admin/activation-requests`);
    const data = await readApiResponse<{ requests: AdminActivationRequest[] }>(res, 'Failed to load activation requests');
    return data.requests;
  },

  async reviewAdminActivationRequest(id: string, decision: 'approved' | 'rejected', note = ''): Promise<void> {
    const res = await fetch(`${API_BASE}/admin/activation-requests/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, note })
    });
    await readApiResponse<{ success: boolean }>(res, 'Failed to review activation request');
  },

  async setUserBanned(id: string, banned: boolean, reason = ''): Promise<void> {
    const res = await fetch(`${API_BASE}/admin/users/${encodeURIComponent(id)}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ banned, reason })
    });
    await readApiResponse<{ success: boolean }>(res, 'Failed to update user access');
  },

  async deleteAdminBusiness(id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/admin/businesses/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await readApiResponse<{ success: boolean }>(res, 'Failed to delete business account');
  },

  async adminLogout(): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/admin/logout`, { method: 'POST' });
    return readApiResponse(res, 'Failed to log out of admin dashboard');
  },

  // Auth & User
  async getMe(): Promise<{ user: User | null; accountSuspended?: boolean }> {
    const res = await fetch(`${API_BASE}/auth/me`);
    if (res.status === 401) return { user: null };
    if (res.status === 403) {
      const payload: unknown = await res.json();
      if (typeof payload === 'object' && payload !== null &&
        'accountSuspended' in payload && payload.accountSuspended === true) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('stocktine:account-suspended'));
        }
        return { user: null, accountSuspended: true };
      }
      const message = typeof payload === 'object' && payload !== null &&
        'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : 'Failed to validate your session';
      throw new Error(message);
    }
    return readApiResponse(res, 'Failed to validate your session');
  },

  async getPaymentSettings(): Promise<PaymentSettings> {
    const res = await fetch(`${API_BASE}/payment-settings`);
    return readApiResponse(res, 'Failed to load payment details');
  },

  async getMyActivationRequests(): Promise<PlanActivationRequest[]> {
    const res = await fetch(`${API_BASE}/subscription/activation-requests`);
    const data = await readApiResponse<{ requests: PlanActivationRequest[] }>(res, 'Failed to load activation requests');
    return data.requests;
  },

  async createActivationRequest(input: {
    plan: Exclude<SubscriptionPlan, 'free'>;
    billingCycle: BillingCycle;
    paymentReference: string;
    expectedAmount: number;
  }): Promise<PlanActivationRequest> {
    const res = await fetch(`${API_BASE}/subscription/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input)
    });
    const data = await readApiResponse<{ request: PlanActivationRequest }>(res, 'Failed to submit activation request');
    return data.request;
  },

  async logout(): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST'
    });
    return readApiResponse(res, 'Failed to log out');
  },

  async getStaff(): Promise<{ staff: User[] }> {
    const res = await fetch(`${API_BASE}/staff`);
    return readApiResponse(res, 'Failed to load staff');
  },

  async createStaff(payload: { name: string; email: string; password: string; role: 'manager' | 'cashier' }): Promise<{ staff: User }> {
    const res = await fetch(`${API_BASE}/staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return readApiResponse(res, 'Failed to add staff');
  },

  // Store
  async getStoreInfo(): Promise<StoreInfo> {
    const res = await fetch(`${API_BASE}/store/info`);
    const data = await readApiResponse<Partial<StoreInfo>>(res, 'Failed to load shop profile');
    return {
      id: data.id ?? '',
      name: data.name ?? '',
      category: data.category ?? '',
      currency: data.currency ?? 'INR',
      currencySymbol: data.currencySymbol ?? '₹',
      address: data.address ?? '',
      gstNumber: data.gstNumber ?? '',
      ownerName: data.ownerName ?? '',
      contactNumber: data.contactNumber ?? '',
      logoDataUrl: data.logoDataUrl ?? ''
    };
  },

  async updateStoreProfile(payload: Pick<StoreInfo, 'name' | 'category' | 'address' | 'gstNumber' | 'ownerName' | 'contactNumber' | 'logoDataUrl'>): Promise<StoreInfo> {
    const res = await fetch(`${API_BASE}/store/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return readApiResponse(res, 'Failed to update shop profile');
  },

  // Products
  async getProducts(params?: { search?: string; category?: string; status?: string; sortBy?: string }): Promise<Product[]> {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.category) query.append('category', params.category);
    if (params?.status) query.append('status', params.status);
    if (params?.sortBy) query.append('sortBy', params.sortBy);
    const res = await fetch(`${API_BASE}/products?${query.toString()}`);
    return readApiResponse(res, 'Failed to load products');
  },

  async getProductByBarcode(barcode: string): Promise<Product> {
    const res = await fetch(`${API_BASE}/products/barcode/${encodeURIComponent(barcode)}`);
    return readApiResponse(res, 'Product not found');
  },

  async createProduct(data: Partial<Product>): Promise<Product> {
    const res = await fetch(`${API_BASE}/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return readApiResponse(res, 'Failed to create product');
  },

  async updateProduct(id: string, data: Partial<Product>): Promise<Product> {
    const res = await fetch(`${API_BASE}/products/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return readApiResponse(res, 'Failed to update product');
  },

  async deleteProduct(id: string): Promise<boolean> {
    const res = await fetch(`${API_BASE}/products/${id}`, { method: 'DELETE' });
    await readApiResponse<{ success: boolean }>(res, 'Failed to delete product');
    return true;
  },

  // Promotions
  async getPromoCodes(): Promise<PromoCode[]> {
    const res = await fetch(`${API_BASE}/promotions`);
    return readApiResponse<PromoCode[]>(res, 'Failed to load promo codes');
  },

  async createPromoCode(payload: {
    discountType: PromoCode['discountType'];
    discountValue: number;
    customCode?: string;
  }): Promise<PromoCode> {
    const res = await fetch(`${API_BASE}/promotions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return readApiResponse<PromoCode>(res, 'Failed to create promo code');
  },

  async deletePromoCode(id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/promotions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await readApiResponse<{ success: boolean }>(res, 'Failed to delete promo code');
  },

  async validatePromoCode(
    code: string,
    items: { productId: string; quantity: number }[]
  ): Promise<{ code: string; discountType: PromoCode['discountType']; discountValue: number; discountAmount: number }> {
    const res = await fetch(`${API_BASE}/promotions/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, items })
    });
    return readApiResponse(res, 'Invalid promo code');
  },

  // Sales
  async getSales(): Promise<SaleTransaction[]> {
    const res = await fetch(`${API_BASE}/sales`);
    return readApiResponse(res, 'Failed to load sales');
  },

  async recordSale(payload: {
    items: { productId: string; quantity: number }[];
    discount?: number;
    paymentMethod: 'Cash' | 'UPI' | 'Card' | 'Credit';
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    customerState: string;
    customerStateCode: string;
    promoCode?: string;
  }): Promise<{ sale: SaleTransaction; updatedProducts: Product[] }> {
    const res = await fetch(`${API_BASE}/sales`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return readApiResponse(res, 'Failed to record sale');
  },

  // Dashboard & Analytics
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const res = await fetch(`${API_BASE}/analytics/dashboard`);
    return readApiResponse(res, 'Failed to load dashboard metrics');
  },

  async getAnalyticsBreakdowns(): Promise<any> {
    const res = await fetch(`${API_BASE}/analytics/breakdowns`);
    return readApiResponse(res, 'Failed to load analytics');
  },

  // Subscription
  async getSubscription(): Promise<SubscriptionInfo> {
    const res = await fetch(`${API_BASE}/subscription`);
    return readApiResponse(res, 'Failed to load subscription');
  },

  async updateSubscription(plan: 'free' | 'pro' | 'business'): Promise<{ success: boolean; subscription: SubscriptionInfo }> {
    const res = await fetch(`${API_BASE}/subscription/upgrade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan })
    });
    return readApiResponse(res, 'Failed to update subscription');
  },

  // Reports
  async getReport(type: 'daily_sales' | 'inventory_valuation'): Promise<any> {
    const res = await fetch(`${API_BASE}/reports/${type}`);
    return readApiResponse(res, 'Failed to generate report');
  }
};
