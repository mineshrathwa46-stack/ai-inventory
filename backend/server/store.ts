import {
  Product,
  PromoCode,
  SaleTransaction,
  DashboardMetrics,
  User,
  SubscriptionInfo,
  PaymentSettings,
  PlanActivationRequest,
  SubscriptionPlan,
  BillingCycle
} from '../../frontend/src/types/index.ts';
import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { createStore, StorePreset } from './data.ts';
import { loadMongoState, saveMongoState, saveStoreProfileFields } from './mongo.ts';

interface StoredUser extends User {
  password: string;
  ownerId?: string;
  isBanned?: boolean;
  banReason?: string;
}

interface StoredActivationRequest extends PlanActivationRequest {
  ownerId: string;
}

interface ProductSalesVelocity {
  productId: string;
  productName: string;
  barcode: string;
  category: string;
  currentStock: number;
  avgDailySales: number;
}

export class PromoCodeError extends Error {
  constructor(message: string, public readonly statusCode: 400 | 409) {
    super(message);
  }
}

export class PersistenceError extends Error {
  constructor() {
    super('Could not save changes to the database.');
  }
}

export class AccountBannedError extends Error {
  constructor() {
    super('This account is suspended. Please contact the administrator.');
  }
}

class InventoryStore {
  private storesByUser: Record<string, StorePreset> = {};
  private users: StoredUser[] = this.loadUsers();
  private subscriptionsByUser: Record<string, SubscriptionInfo> = {};
  private paymentSettings: PaymentSettings = this.defaultPaymentSettings();
  private activationRequests: StoredActivationRequest[] = [];

  private defaultPaymentSettings(): PaymentSettings {
    return {
      upiId: '',
      payeeName: '',
      prices: {
        pro: { monthly: 299, annual: 249 },
        business: { monthly: 699, annual: 579 }
      }
    };
  }

  private createDefaultSubscription(): SubscriptionInfo {
    return {
      currentPlan: 'free',
      status: 'active',
      maxProducts: 25,
      features: ['Basic Inventory', 'Manual Stock Tracking', 'Basic Sales Record'],
      renewalDate: ''
    };
  }

  private loadUsers(): StoredUser[] {
    const usersFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'users.json');
    if (!existsSync(usersFile)) return [];
    return JSON.parse(readFileSync(usersFile, 'utf8')) as StoredUser[];
  }

  private async persist(): Promise<void> {
    try {
      await saveMongoState({
        users: this.users,
        storesByUser: this.storesByUser,
        subscriptionsByUser: this.subscriptionsByUser,
        paymentSettings: this.paymentSettings,
        activationRequests: this.activationRequests
      });
    } catch {
      throw new PersistenceError();
    }
  }

  public async initializeMongo(): Promise<void> {
    const saved = await loadMongoState();
    let storeDataMigrated = false;
    this.users = saved?.users || this.users;
    const savedStores: Record<string, StorePreset> = saved?.storesByUser || {};
    const savedSubscriptions: Record<string, SubscriptionInfo> = saved?.subscriptionsByUser || {};
    this.paymentSettings = saved?.paymentSettings || this.defaultPaymentSettings();
    this.activationRequests = saved?.activationRequests || [];
    if (!saved?.paymentSettings || !saved?.activationRequests) storeDataMigrated = true;

    if (saved?.store) {
      const owner = this.users.find((user) => user.id === saved.store.id) || this.users[0];
      const ownerId = owner?.id || saved.store.id;
      if (!savedStores[ownerId]) savedStores[ownerId] = saved.store;
      storeDataMigrated = true;
    }

    for (const user of this.users) {
      if (user.ownerId) {
        if (savedStores[user.id]) {
          delete savedStores[user.id];
          storeDataMigrated = true;
        }
        continue;
      }
      if (!savedStores[user.id]) {
        savedStores[user.id] = createStore(user);
        storeDataMigrated = true;
      }
    }

    this.storesByUser = {};
    for (const [userId, savedStore] of Object.entries(savedStores)) {
      const { demoProductsSeeded: _demoProductsSeeded, ...storeData } = savedStore as StorePreset & { demoProductsSeeded?: boolean };
      const owner = this.users.find((user) => user.id === userId);
      if (
        storeData.gstNumber === undefined ||
        storeData.address === undefined ||
        storeData.ownerName === undefined ||
        storeData.contactNumber === undefined ||
        storeData.logoDataUrl === undefined ||
        storeData.category === undefined
      ) {
        storeDataMigrated = true;
      }
      const products: Product[] = storeData.products.map((product: Product & { sku?: string }) => {
        if ('sku' in product) storeDataMigrated = true;
        const { sku, ...productWithoutSku } = product;
        if (product.hsnCode === undefined || product.gstRate === undefined) storeDataMigrated = true;
        return {
          ...productWithoutSku,
          barcode: product.barcode || sku || '',
          hsnCode: product.hsnCode || '',
          gstRate: product.gstRate ?? 18
        };
      }).filter((product: Product) => {
        const isSeededDemoProduct = product.id.startsWith('demo-');
        if (isSeededDemoProduct) storeDataMigrated = true;
        return !isSeededDemoProduct;
      });
      const sales: SaleTransaction[] = storeData.sales.map((sale: SaleTransaction) => ({
        ...sale,
        items: sale.items.map((item: SaleTransaction['items'][number] & { sku?: string }) => {
          if ('sku' in item) storeDataMigrated = true;
          const { sku, ...itemWithoutSku } = item;
          return { ...itemWithoutSku, barcode: item.barcode || sku || '' };
        })
      }));
      this.storesByUser[userId] = {
        ...storeData,
        id: userId,
        name: storeData.name || owner?.storeName || '',
        category: storeData.category || owner?.storeCategory || '',
        address: storeData.address || '',
        gstNumber: storeData.gstNumber || '',
        ownerName: storeData.ownerName || owner?.name || '',
        contactNumber: storeData.contactNumber || '',
        logoDataUrl: storeData.logoDataUrl || '',
        products,
        sales,
        promoCodes: storeData.promoCodes || []
      };
    }
    if (saved?.subscription || !saved?.subscriptionsByUser) storeDataMigrated = true;
    this.subscriptionsByUser = {};
    for (const user of this.users.filter((candidate) => !candidate.ownerId)) {
      const savedSubscription = savedSubscriptions[user.id] || saved?.subscription;
      this.subscriptionsByUser[user.id] = savedSubscription
        ? {
            ...savedSubscription,
            features: (savedSubscription.features || []).filter(
              (feature: string) => !/forecast|replenishment|reorder/i.test(feature)
            )
          }
        : this.createDefaultSubscription();
    }

    let passwordsMigrated = false;
    this.users = this.users.map((user) => {
      if (/^\$2[aby]\$/.test(user.password)) return user;
      passwordsMigrated = true;
      return { ...user, password: bcrypt.hashSync(user.password, 12) };
    });
    if (passwordsMigrated || storeDataMigrated || !saved?.storesByUser) await this.persist();
  }

  public async registerUser(input: {
    name: string;
    email: string;
    password: string;
    storeName: string;
    storeCategory: string;
  }): Promise<User> {
    const email = input.email.trim().toLowerCase();
    if (this.users.some((user) => user.email === email)) {
      throw new Error('An account with this email already exists');
    }
    const user: StoredUser = {
      id: `user-${randomBytes(12).toString('hex')}`,
      name: input.name.trim(),
      email,
      password: bcrypt.hashSync(input.password, 12),
      role: 'owner',
      storeName: input.storeName.trim(),
      storeCategory: input.storeCategory.trim(),
    };
    this.users.push(user);
    this.storesByUser[user.id] = createStore(user);
    this.subscriptionsByUser[user.id] = this.createDefaultSubscription();
    try {
      await this.persist();
    } catch (error) {
      this.users = this.users.filter((candidate) => candidate.id !== user.id);
      delete this.storesByUser[user.id];
      delete this.subscriptionsByUser[user.id];
      throw error;
    }
    return this.publicUser(user);
  }

  public async loginUser(emailInput: string, password: string): Promise<User> {
    const user = this.users.find((candidate) => candidate.email === emailInput.trim().toLowerCase());
    if (!user || !bcrypt.compareSync(password, user.password)) throw new Error('Invalid email or password');
    if (this.getUserBanStatus(user.id).isBanned) throw new AccountBannedError();
    return this.publicUser(user);
  }

  private publicUser(user: StoredUser): User {
    const { password: _password, ...publicUser } = user;
    return publicUser;
  }

  private getAccountStore(userId: string): StorePreset {
    const staff = this.users.find((user) => user.id === userId);
    const ownerStoreId = staff?.ownerId;
    const accountStore = ownerStoreId
      ? this.storesByUser[ownerStoreId]
      : this.storesByUser[userId];
    if (!accountStore) throw new Error('Inventory store not found for this account');
    return accountStore;
  }

  public async createStaff(ownerId: string, input: {
    name: string;
    email: string;
    password: string;
    role: 'manager' | 'cashier';
  }): Promise<User> {
    const owner = this.users.find((user) => user.id === ownerId && user.role === 'owner');
    if (!owner) throw new Error('Business owner account not found');

    const email = input.email.trim().toLowerCase();
    if (!input.name.trim() || !email || input.password.length < 6) {
      throw new Error('Name, email and a 6+ character password are required');
    }
    if (this.users.some((user) => user.email === email)) {
      throw new Error('A user with this email already exists');
    }

    const staff: StoredUser = {
      id: `user-${randomBytes(12).toString('hex')}`,
      name: input.name.trim(),
      email,
      password: bcrypt.hashSync(input.password, 12),
      role: input.role,
      ownerId,
      storeName: owner.storeName,
      storeCategory: owner.storeCategory
    };
    this.users.push(staff);
    try {
      await this.persist();
    } catch (error) {
      this.users = this.users.filter((candidate) => candidate.id !== staff.id);
      throw error;
    }
    return this.publicUser(staff);
  }

  public getStaff(ownerId: string): User[] {
    return this.users
      .filter((user) => user.ownerId === ownerId)
      .map((user) => this.publicUser(user));
  }

  private getEffectiveBan(user: StoredUser): { isBanned: boolean; reason: string; businessOwnerBanned: boolean } {
    const owner = user.ownerId
      ? this.users.find((candidate) => candidate.id === user.ownerId)
      : user;
    const businessOwnerBanned = Boolean(user.ownerId && owner?.isBanned);
    const isBanned = Boolean(user.isBanned || businessOwnerBanned);
    return {
      isBanned,
      reason: user.isBanned ? user.banReason || '' : businessOwnerBanned ? owner?.banReason || '' : '',
      businessOwnerBanned
    };
  }

  public getUserBanStatus(userId: string): { isBanned: boolean; reason: string; businessOwnerBanned: boolean } {
    const user = this.users.find((candidate) => candidate.id === userId);
    if (!user) return { isBanned: false, reason: '', businessOwnerBanned: false };
    return this.getEffectiveBan(user);
  }

  public async setUserBanned(userId: string, isBanned: boolean, reason: string): Promise<void> {
    const user = this.users.find((candidate) => candidate.id === userId);
    if (!user) throw new Error('User not found');
    const previousBan = { isBanned: user.isBanned, banReason: user.banReason };
    if (isBanned) {
      user.isBanned = true;
      user.banReason = reason.trim();
    } else {
      delete user.isBanned;
      delete user.banReason;
    }

    try {
      await this.persist();
    } catch (error) {
      if (previousBan.isBanned === undefined) delete user.isBanned;
      else user.isBanned = previousBan.isBanned;
      if (previousBan.banReason === undefined) delete user.banReason;
      else user.banReason = previousBan.banReason;
      throw error;
    }
  }

  public async deleteBusiness(ownerId: string): Promise<boolean> {
    const owner = this.users.find((user) => user.id === ownerId && user.role === 'owner' && !user.ownerId);
    if (!owner) return false;

    const previousUsers = this.users;
    const previousActivationRequests = this.activationRequests;
    const deletedStore = this.storesByUser[ownerId];
    const deletedSubscription = this.subscriptionsByUser[ownerId];

    this.users = this.users.filter((user) => user.id !== ownerId && user.ownerId !== ownerId);
    delete this.storesByUser[ownerId];
    delete this.subscriptionsByUser[ownerId];
    this.activationRequests = this.activationRequests.filter((request) => request.ownerId !== ownerId);

    try {
      await this.persist();
    } catch (error) {
      this.users = previousUsers;
      if (deletedStore) this.storesByUser[ownerId] = deletedStore;
      if (deletedSubscription) this.subscriptionsByUser[ownerId] = deletedSubscription;
      this.activationRequests = previousActivationRequests;
      throw error;
    }

    return true;
  }

  public getAdminOverview() {
    const owners = this.users
      .filter((user) => user.role === 'owner' && !user.ownerId)
      .map((owner) => {
        const accountStore = this.storesByUser[owner.id];
        const sales = accountStore?.sales || [];
        const subscription = this.getSubscription(owner.id);
        const ban = this.getEffectiveBan(owner);
        return {
          id: owner.id,
          ownerName: owner.name,
          email: owner.email,
          storeName: accountStore?.name || owner.storeName,
          currencySymbol: accountStore?.currencySymbol || '₹',
          productCount: accountStore?.products.length || 0,
          salesCount: sales.length,
          salesTotal: sales.reduce((total, sale) => total + sale.totalAmount, 0),
          plan: subscription.currentPlan,
          subscriptionStatus: subscription.status,
          isBanned: ban.isBanned,
          banReason: ban.reason
        };
      });
    const users = this.users.map((user) => {
      const ownerId = user.ownerId || user.id;
      const owner = this.users.find((candidate) => candidate.id === ownerId);
      const ban = this.getEffectiveBan(user);
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        storeName: this.storesByUser[ownerId]?.name || owner?.storeName || user.storeName,
        plan: this.getSubscription(ownerId).currentPlan,
        isBanned: ban.isBanned,
        banReason: ban.reason,
        businessOwnerBanned: ban.businessOwnerBanned
      };
    });
    const premiumUsers = owners.filter((business) => business.plan !== 'free');

    return {
      totals: {
        users: this.users.length,
        businesses: owners.length,
        premiumUsers: premiumUsers.length,
        products: owners.reduce((total, business) => total + business.productCount, 0),
        sales: owners.reduce((total, business) => total + business.salesCount, 0)
      },
      businesses: owners,
      premiumUsers,
      users
    };
  }

  public getPaymentSettings(): PaymentSettings {
    return structuredClone(this.paymentSettings);
  }

  public async updatePaymentSettings(settings: PaymentSettings): Promise<PaymentSettings> {
    const previousSettings = this.paymentSettings;
    this.paymentSettings = structuredClone(settings);
    try {
      await this.persist();
    } catch (error) {
      this.paymentSettings = previousSettings;
      throw error;
    }
    return this.getPaymentSettings();
  }

  public getActivationRequests(userId: string): PlanActivationRequest[] {
    const ownerId = this.getSubscriptionOwnerId(userId);
    return this.activationRequests
      .filter((request) => request.ownerId === ownerId)
      .map(({ ownerId: _ownerId, ...request }) => ({ ...request }));
  }

  public getAdminActivationRequests() {
    return this.activationRequests
      .map((request) => {
        const owner = this.users.find((user) => user.id === request.ownerId);
        const accountStore = this.storesByUser[request.ownerId];
        return {
          ...request,
          ownerName: owner?.name || 'Unknown',
          email: owner?.email || '',
          storeName: accountStore?.name || owner?.storeName || 'Unknown store'
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public async createActivationRequest(
    userId: string,
    plan: Exclude<SubscriptionPlan, 'free'>,
    billingCycle: BillingCycle,
    paymentReference: string,
    expectedAmount: number
  ): Promise<PlanActivationRequest> {
    const owner = this.users.find((user) => user.id === userId && user.role === 'owner' && !user.ownerId);
    if (!owner) throw new Error('Only the business owner can request plan activation.');
    if (!this.paymentSettings.upiId) throw new Error('Online payment is not configured yet. Contact support.');
    const activePlan = this.getSubscription(owner.id).currentPlan;
    if (activePlan === plan) {
      throw new Error('This plan is already active.');
    }
    const planRank: Record<SubscriptionPlan, number> = { free: 0, pro: 1, business: 2 };
    if (planRank[plan] < planRank[activePlan]) {
      throw new Error('A lower plan can only become active after your current plan expires.');
    }
    if (this.activationRequests.some((request) => request.ownerId === owner.id && request.status === 'pending')) {
      throw new Error('You already have a payment request waiting for review.');
    }

    const normalizedReference = paymentReference.trim().toUpperCase();
    if (!/^[A-Z0-9-]{8,64}$/.test(normalizedReference)) {
      throw new Error('Enter a valid UPI transaction reference (8–64 letters or digits).');
    }
    const amount = this.paymentSettings.prices[plan][billingCycle] * (billingCycle === 'annual' ? 12 : 1);
    if (!Number.isFinite(expectedAmount) || Math.abs(expectedAmount - amount) > 0.01) {
      throw new Error('The plan price has changed. Please refresh and make a payment using the current QR code.');
    }
    if (this.activationRequests.some(
      (request) => request.paymentReference.toUpperCase() === normalizedReference
    )) {
      throw new Error('This transaction reference has already been submitted.');
    }

    const request: StoredActivationRequest = {
      id: `activation-${randomBytes(12).toString('hex')}`,
      ownerId: owner.id,
      plan,
      billingCycle,
      amount,
      paymentReference: normalizedReference,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    this.activationRequests.unshift(request);
    try {
      await this.persist();
    } catch (error) {
      this.activationRequests = this.activationRequests.filter((candidate) => candidate.id !== request.id);
      throw error;
    }
    const { ownerId: _ownerId, ...publicRequest } = request;
    return publicRequest;
  }

  public async reviewActivationRequest(
    requestId: string,
    decision: 'approved' | 'rejected',
    adminNote: string
  ): Promise<void> {
    const request = this.activationRequests.find((candidate) => candidate.id === requestId);
    if (!request) throw new Error('Activation request not found.');
    if (request.status !== 'pending') throw new Error('This request has already been reviewed.');

    const owner = this.users.find((user) => user.id === request.ownerId && user.role === 'owner');
    if (!owner) throw new Error('Business owner for this request was not found.');

    const previousRequest = { ...request };
    const previousSubscription = this.subscriptionsByUser[owner.id];
    request.status = decision;
    request.reviewedAt = new Date().toISOString();
    request.adminNote = adminNote.trim();

    if (decision === 'approved') {
      const renewal = new Date();
      const originalDay = renewal.getUTCDate();
      renewal.setUTCDate(1);
      renewal.setUTCMonth(renewal.getUTCMonth() + (request.billingCycle === 'annual' ? 12 : 1));
      const lastDayOfMonth = new Date(Date.UTC(
        renewal.getUTCFullYear(),
        renewal.getUTCMonth() + 1,
        0
      )).getUTCDate();
      renewal.setUTCDate(Math.min(originalDay, lastDayOfMonth));
      const subscription = this.subscriptionForPlan(request.plan, renewal.toISOString().split('T')[0]);
      this.subscriptionsByUser[owner.id] = subscription;
    }

    try {
      await this.persist();
    } catch (error) {
      Object.assign(request, previousRequest);
      if (previousSubscription) this.subscriptionsByUser[owner.id] = previousSubscription;
      else delete this.subscriptionsByUser[owner.id];
      throw error;
    }
  }

  public getStoreInfo(userId: string) {
    const accountStore = this.getAccountStore(userId);
    return {
      id: accountStore.id,
      name: accountStore.name,
      category: accountStore.category,
      currency: accountStore.currency,
      currencySymbol: accountStore.currencySymbol,
      address: accountStore.address,
      gstNumber: accountStore.gstNumber,
      ownerName: accountStore.ownerName,
      contactNumber: accountStore.contactNumber,
      logoDataUrl: accountStore.logoDataUrl
    };
  }

  public async updateStoreProfile(userId: string, profile: Pick<StorePreset, 'name' | 'address' | 'gstNumber' | 'ownerName' | 'contactNumber' | 'logoDataUrl'> & { category?: string }): Promise<ReturnType<InventoryStore['getStoreInfo']>> {
    const accountStore = this.getAccountStore(userId);
    const previousProfile = {
      name: accountStore.name,
      category: accountStore.category,
      address: accountStore.address,
      gstNumber: accountStore.gstNumber,
      ownerName: accountStore.ownerName,
      contactNumber: accountStore.contactNumber,
      logoDataUrl: accountStore.logoDataUrl
    };
    Object.assign(accountStore, profile);
    const user = this.users.find((candidate) => candidate.id === userId);
    const previousUserProfile = user
      ? { name: user.name, storeName: user.storeName, storeCategory: user.storeCategory }
      : undefined;
    if (user) {
      user.storeName = profile.name;
      if (profile.category !== undefined) user.storeCategory = profile.category;
      user.name = profile.ownerName;
    }
    try {
      await saveStoreProfileFields(userId, profile);
    } catch {
      Object.assign(accountStore, previousProfile);
      if (user && previousUserProfile) Object.assign(user, previousUserProfile);
      throw new PersistenceError();
    }
    return this.getStoreInfo(userId);
  }

  public getUsers(): User[] {
    return this.users.map((user) => this.publicUser(user));
  }

  public getUserById(id: string): User | undefined {
    const user = this.users.find((candidate) => candidate.id === id);
    return user ? this.publicUser(user) : undefined;
  }

  private getSubscriptionOwnerId(userId: string): string {
    return this.users.find((user) => user.id === userId)?.ownerId || userId;
  }

  private subscriptionForPlan(plan: SubscriptionPlan, renewalDate: string): SubscriptionInfo {
    if (plan === 'free') {
      return {
        currentPlan: 'free',
        status: 'active',
        maxProducts: 25,
        features: ['Basic Inventory', 'Manual Stock Tracking', 'Basic Sales Record'],
        renewalDate
      };
    }
    if (plan === 'pro') {
      return {
        currentPlan: 'pro',
        status: 'active',
        maxProducts: 1000,
        features: ['Advanced Turnover Analytics', 'CSV & PDF Export', 'Strategic Inventory Insights'],
        renewalDate
      };
    }
    return {
      currentPlan: 'business',
      status: 'active',
      maxProducts: 10000,
      features: ['Multi-Store Support', 'Unlimited Staff Accounts', 'Priority Inventory Insights', 'Dedicated Account Manager'],
      renewalDate
    };
  }

  public getSubscription(userId: string): SubscriptionInfo {
    const ownerId = this.getSubscriptionOwnerId(userId);
    const subscription = this.subscriptionsByUser[ownerId] || this.createDefaultSubscription();
    const expiresAt = subscription.renewalDate
      ? new Date(`${subscription.renewalDate}T23:59:59.999Z`).getTime()
      : Number.NaN;
    if (subscription.currentPlan !== 'free' && (!Number.isFinite(expiresAt) || expiresAt < Date.now())) {
      return this.subscriptionForPlan('free', '');
    }
    return subscription;
  }

  public async updateSubscriptionPlan(userId: string, plan: 'free' | 'pro' | 'business'): Promise<SubscriptionInfo> {
    if (plan !== 'free') throw new Error('Paid plans require an approved payment request.');
    const ownerId = this.getSubscriptionOwnerId(userId);
    if (this.getSubscription(ownerId).currentPlan !== 'free') {
      throw new Error('Your current paid plan remains active until expiry. The Free plan starts after it expires.');
    }
    const previousSubscription = this.subscriptionsByUser[ownerId];
    const updatedSubscription = this.subscriptionForPlan(plan, this.getSubscription(ownerId).renewalDate);
    this.subscriptionsByUser[ownerId] = updatedSubscription;
    try {
      await this.persist();
    } catch (error) {
      if (previousSubscription) this.subscriptionsByUser[ownerId] = previousSubscription;
      else delete this.subscriptionsByUser[ownerId];
      throw error;
    }
    return updatedSubscription;
  }

  // PRODUCT CRUD
  public getProducts(userId: string): Product[] {
    return this.getAccountStore(userId).products;
  }

  public getProductById(userId: string, id: string): Product | undefined {
    return this.getAccountStore(userId).products.find((p) => p.id === id);
  }

  public getProductByBarcode(userId: string, barcode: string): Product | undefined {
    return this.getAccountStore(userId).products.find(
      (p) => p.barcode.toLowerCase() === barcode.trim().toLowerCase()
    );
  }

  public async createProduct(userId: string, payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'unitsSold'>): Promise<Product> {
    const accountStore = this.getAccountStore(userId);
    const subscription = this.getSubscription(userId);
    if (accountStore.products.length >= subscription.maxProducts) {
      throw new Error(`Your ${subscription.currentPlan} plan allows up to ${subscription.maxProducts} products.`);
    }
    const newProduct: Product = {
      ...payload,
      id: `prod-${randomBytes(12).toString('hex')}`,
      unitsSold: 0,
      createdAt: new Date().toISOString().split('T')[0],
      updatedAt: new Date().toISOString().split('T')[0]
    };
    accountStore.products.unshift(newProduct);
    try {
      await this.persist();
    } catch (error) {
      const index = accountStore.products.findIndex((product) => product.id === newProduct.id);
      if (index >= 0) accountStore.products.splice(index, 1);
      throw error;
    }
    return newProduct;
  }

  public async updateProduct(userId: string, id: string, updates: Partial<Product>): Promise<Product | null> {
    const accountStore = this.getAccountStore(userId);
    const index = accountStore.products.findIndex((p) => p.id === id);
    if (index === -1) return null;
    const previousProduct = accountStore.products[index];
    const updated: Product = {
      ...previousProduct,
      ...updates,
      updatedAt: new Date().toISOString().split('T')[0]
    };
    accountStore.products[index] = updated;
    try {
      await this.persist();
    } catch (error) {
      accountStore.products[index] = previousProduct;
      throw error;
    }
    return updated;
  }

  public async deleteProduct(userId: string, id: string): Promise<boolean> {
    const accountStore = this.getAccountStore(userId);
    const index = accountStore.products.findIndex((p) => p.id === id);
    if (index === -1) return false;
    const [deletedProduct] = accountStore.products.splice(index, 1);
    try {
      await this.persist();
    } catch (error) {
      accountStore.products.splice(index, 0, deletedProduct);
      throw error;
    }
    return true;
  }

  // SALES RECORDING
  public getSales(userId: string): SaleTransaction[] {
    return this.getAccountStore(userId).sales;
  }

  public getPromoCodes(userId: string): PromoCode[] {
    return this.getAccountStore(userId).promoCodes;
  }

  public async createPromoCode(
    userId: string,
    discountType: PromoCode['discountType'],
    discountValue: number,
    customCode?: string
  ): Promise<PromoCode> {
    const accountStore = this.getAccountStore(userId);
    let code: string;

    if (customCode?.trim()) {
      code = customCode.trim().toUpperCase()
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
      if (code.length < 3 || code.length > 32 || !/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(code)) {
        throw new PromoCodeError(
          'Custom codes must be 3–32 letters or numbers. Spaces and underscores become hyphens.',
          400
        );
      }
      if (accountStore.promoCodes.some((promo) => promo.code.toUpperCase() === code)) {
        throw new PromoCodeError('That promo code already exists. Choose a different code.', 409);
      }
    } else {
      code = '';
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = `SAVE-${randomBytes(3).toString('hex').toUpperCase()}`;
        if (!accountStore.promoCodes.some((promo) => promo.code.toUpperCase() === candidate)) {
          code = candidate;
          break;
        }
      }
      if (!code) throw new Error('Could not generate a unique promo code');
    }

    const promoCode: PromoCode = {
      id: `promo-${randomBytes(12).toString('hex')}`,
      code,
      discountType,
      discountValue,
      usageCount: 0,
      createdAt: new Date().toISOString()
    };
    accountStore.promoCodes.unshift(promoCode);
    try {
      await this.persist();
    } catch (error) {
      const index = accountStore.promoCodes.findIndex((promo) => promo.id === promoCode.id);
      if (index >= 0) accountStore.promoCodes.splice(index, 1);
      throw error;
    }
    return promoCode;
  }

  public async deletePromoCode(userId: string, id: string): Promise<boolean> {
    const promoCodes = this.getAccountStore(userId).promoCodes;
    const index = promoCodes.findIndex((promo) => promo.id === id);
    if (index === -1) return false;
    const [deletedPromo] = promoCodes.splice(index, 1);
    try {
      await this.persist();
    } catch (error) {
      promoCodes.splice(index, 0, deletedPromo);
      throw error;
    }
    return true;
  }

  private findPromoCode(userId: string, code: string): PromoCode {
    const normalizedCode = code.trim().toUpperCase();
    const promo = this.getAccountStore(userId).promoCodes.find(
      (candidate) => candidate.code === normalizedCode
    );
    if (!promo) throw new Error('Invalid promo code');
    return promo;
  }

  private calculatePromoDiscount(promo: PromoCode, subtotal: number): number {
    const rawDiscount = promo.discountType === 'percentage'
      ? subtotal * promo.discountValue / 100
      : promo.discountValue;
    return Math.min(subtotal, Number(rawDiscount.toFixed(2)));
  }

  public validatePromoCode(
    userId: string,
    code: string,
    items: { productId: string; quantity: number }[]
  ) {
    if (!Array.isArray(items) || items.length === 0) throw new Error('Add products before applying a promo code');
    const subtotal = items.reduce((total, item) => {
      const product = this.getProductById(userId, item.productId);
      if (!product) throw new Error(`Product not found: ${item.productId}`);
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) throw new Error('Invalid product quantity');
      return total + product.sellingPrice * item.quantity;
    }, 0);
    const promo = this.findPromoCode(userId, code);
    return {
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      discountAmount: this.calculatePromoDiscount(promo, subtotal)
    };
  }

  public async recordSale(userId: string, saleData: {
    items: { productId: string; quantity: number }[];
    discount?: number;
    promoCode?: string;
    customerState: string;
    customerStateCode: string;
    paymentMethod: 'Cash' | 'UPI' | 'Card' | 'Credit';
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    cashierName?: string;
  }): Promise<{ sale: SaleTransaction; updatedProducts: Product[] }> {
    const accountStore = this.getAccountStore(userId);
    const now = Date.now();
    const dateStr = new Date(now).toISOString().split('T')[0];
    const updatedProducts: Product[] = [];
    const roundMoney = (value: number) => Number(value.toFixed(2));

    const saleItems = saleData.items.map((item) => {
      const product = this.getProductById(userId, item.productId);
      if (!product) {
        throw new Error(`Product not found: ${item.productId}`);
      }
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new Error(`Invalid quantity for "${product.name}"`);
      }

      const price = product.sellingPrice;
      if (!Number.isFinite(price) || price < 0) throw new Error(`Invalid price for "${product.name}"`);
      return { item, product, price, lineTotal: roundMoney(price * item.quantity) };
    });

    const requestedQuantities = new Map<string, { product: Product; quantity: number }>();
    for (const { item, product } of saleItems) {
      const request = requestedQuantities.get(product.id);
      requestedQuantities.set(product.id, {
        product,
        quantity: (request?.quantity || 0) + item.quantity
      });
    }
    for (const { product, quantity } of requestedQuantities.values()) {
      if (quantity > product.currentStock) {
        throw new Error(`Only ${product.currentStock} units of "${product.name}" are in stock.`);
      }
    }

    const subtotal = roundMoney(saleItems.reduce((total, entry) => total + entry.lineTotal, 0));
    const manualDiscount = roundMoney(Number(saleData.discount || 0));
    if (!Number.isFinite(manualDiscount) || manualDiscount < 0) throw new Error('Invalid discount amount');

    let promo: PromoCode | undefined;
    let discount = Math.min(subtotal, manualDiscount);
    if (saleData.promoCode?.trim()) {
      if (manualDiscount > 0) throw new Error('Promo codes cannot be combined with a manual discount');
      promo = this.findPromoCode(userId, saleData.promoCode);
      discount = this.calculatePromoDiscount(promo, subtotal);
    }

    const gstRegistered = Boolean(accountStore.gstNumber);
    const sellerStateCode = gstRegistered ? accountStore.gstNumber.slice(0, 2) : '';
    let allocatedDiscount = 0;
    let taxableSubtotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;
    const previousProducts = new Map(
      Array.from(requestedQuantities.entries()).map(([id, entry]) => [id, { ...entry.product }])
    );

    const processedItems = saleItems.map(({ item, product, price, lineTotal }, index) => {
      const lineDiscount = index === saleItems.length - 1
        ? roundMoney(discount - allocatedDiscount)
        : subtotal > 0
          ? roundMoney(discount * lineTotal / subtotal)
          : 0;
      allocatedDiscount = roundMoney(allocatedDiscount + lineDiscount);
      const discountedTotal = roundMoney(lineTotal - lineDiscount);
      const gstRate = gstRegistered ? product.gstRate ?? 18 : 0;
      const taxableValue = gstRate > 0
        ? roundMoney(discountedTotal / (1 + gstRate / 100))
        : discountedTotal;
      const taxAmount = roundMoney(discountedTotal - taxableValue);
      const isIntraState = sellerStateCode === saleData.customerStateCode;
      const cgst = gstRate > 0 && isIntraState ? roundMoney(taxAmount / 2) : 0;
      const sgst = gstRate > 0 && isIntraState ? roundMoney(taxAmount - cgst) : 0;
      const igst = gstRate > 0 && !isIntraState ? taxAmount : 0;

      taxableSubtotal = roundMoney(taxableSubtotal + taxableValue);
      cgstTotal = roundMoney(cgstTotal + cgst);
      sgstTotal = roundMoney(sgstTotal + sgst);
      igstTotal = roundMoney(igstTotal + igst);

      product.currentStock -= item.quantity;
      product.unitsSold += item.quantity;
      product.updatedAt = dateStr;
      updatedProducts.push(product);

      return {
        productId: product.id,
        productName: product.name,
        barcode: product.barcode,
        quantity: item.quantity,
        unitPrice: price,
        total: lineTotal,
        costPrice: product.purchasePrice,
        hsnCode: product.hsnCode,
        gstRate,
        discount: lineDiscount,
        taxableValue,
        cgst,
        sgst,
        igst,
        taxAmount
      };
    });

    const totalAmount = roundMoney(Math.max(0, subtotal - discount));
    const tax = roundMoney(cgstTotal + sgstTotal + igstTotal);

    const sale: SaleTransaction = {
      id: `sale-${randomBytes(12).toString('hex')}`,
      invoiceNo: `INV-${new Date(now).toISOString().slice(0, 7).replace('-', '')}-${String(accountStore.sales.length + 1).padStart(4, '0')}`,
      items: processedItems,
      subtotal,
      discount,
      taxableSubtotal,
      cgst: cgstTotal,
      sgst: sgstTotal,
      igst: igstTotal,
      tax,
      totalAmount,
      paymentMethod: saleData.paymentMethod,
      cashierName: saleData.cashierName || 'Staff',
      customerName: saleData.customerName.trim(),
      customerPhone: saleData.customerPhone.trim(),
      customerAddress: saleData.customerAddress.trim(),
      customerState: saleData.customerState,
      customerStateCode: saleData.customerStateCode,
      promoCode: promo?.code,
      date: dateStr,
      timestamp: now
    };

    const previousPromoUsage = promo?.usageCount;
    if (promo) promo.usageCount++;
    accountStore.sales.unshift(sale);
    try {
      await this.persist();
    } catch (error) {
      const saleIndex = accountStore.sales.findIndex((entry) => entry.id === sale.id);
      if (saleIndex >= 0) accountStore.sales.splice(saleIndex, 1);
      for (const [productId, previousProduct] of previousProducts) {
        const product = this.getProductById(userId, productId);
        if (product) Object.assign(product, previousProduct);
      }
      if (promo && previousPromoUsage !== undefined) promo.usageCount = previousPromoUsage;
      throw error;
    }
    return { sale, updatedProducts };
  }

  private getProductSalesVelocity(userId: string): ProductSalesVelocity[] {
    const accountStore = this.getAccountStore(userId);
    const sales = accountStore.sales;
    const now = Date.now();
    const dayMs = 86400000;
    const sevenDaysAgo = now - 7 * dayMs;
    const thirtyDaysAgo = now - 30 * dayMs;

    return accountStore.products.map((product) => {
      let unitsLast7 = 0;
      let unitsLast30 = 0;

      for (const sale of sales) {
        for (const item of sale.items) {
          if (item.productId === product.id) {
            if (sale.timestamp >= sevenDaysAgo) unitsLast7 += item.quantity;
            if (sale.timestamp >= thirtyDaysAgo) {
              unitsLast30 += item.quantity;
            }
          }
        }
      }

      const velocity7 = unitsLast7 / 7;
      const velocity30 = unitsLast30 / 30;
      const rawAvgDaily = velocity7 > 0 ? (velocity7 * 0.7 + velocity30 * 0.3) : (velocity30 > 0 ? velocity30 : 0);
      const avgDailySales = Number(Math.max(0.05, rawAvgDaily).toFixed(1));

      return {
        productId: product.id,
        productName: product.name,
        barcode: product.barcode,
        category: product.category,
        currentStock: product.currentStock,
        avgDailySales
      };
    });
  }

  // DASHBOARD AGGREGATED METRICS
  public getDashboardMetrics(userId: string): DashboardMetrics {
    const accountStore = this.getAccountStore(userId);
    const products = accountStore.products;
    const sales = accountStore.sales;
    const now = Date.now();
    const todayStr = new Date(now).toISOString().split('T')[0];

    let totalInventoryUnits = 0;
    let totalInventoryValueCost = 0;
    let totalInventoryValueSelling = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    products.forEach((p) => {
      totalInventoryUnits += p.currentStock;
      totalInventoryValueCost += p.currentStock * p.purchasePrice;
      totalInventoryValueSelling += p.currentStock * p.sellingPrice;
      if (p.currentStock === 0) {
        outOfStockCount++;
      } else if (p.currentStock <= p.minStockLevel) {
        lowStockCount++;
      }
    });

    const potentialProfit = totalInventoryValueSelling - totalInventoryValueCost;

    // Today's sales
    const todaySales = sales.filter((s) => s.date === todayStr);
    const todaySalesAmount = todaySales.reduce((acc, s) => acc + s.totalAmount, 0);
    const todaySalesCount = todaySales.length;

    // Product movement counts
    const salesVelocity = this.getProductSalesVelocity(userId);
    let fastMovingCount = 0;
    let slowMovingCount = 0;
    let deadStockCount = 0;
    let deadStockCapitalLocked = 0;

    salesVelocity.forEach((p) => {
      const prod = this.getProductById(userId, p.productId);
      if (!prod) return;
      if (p.avgDailySales >= 4) {
        fastMovingCount++;
      } else if (p.avgDailySales <= 0.1 && p.currentStock >= 15 && prod.unitsSold <= 5) {
        deadStockCount++;
        deadStockCapitalLocked += p.currentStock * prod.purchasePrice;
      } else if (p.avgDailySales < 1) {
        slowMovingCount++;
      }
    });

    // Health Score calculation (0 - 100):
    // Penalty for out of stock, penalty for low stock, penalty for dead stock ratio
    let score = 100;
    const totalProd = Math.max(1, products.length);
    score -= (outOfStockCount / totalProd) * 35;
    score -= (lowStockCount / totalProd) * 20;
    score -= (deadStockCount / totalProd) * 15;
    const inventoryHealthScore = Math.max(25, Math.min(98, Math.round(score)));

    // Inventory turnover ratio approx:
    // (Annualized COGS / Average Inventory Value)
    // 30 days COGS estimate:
    const thirtyDaysAgo = now - 30 * 86400000;
    let cogs30Days = 0;
    sales.forEach((s) => {
      if (s.timestamp >= thirtyDaysAgo) {
        s.items.forEach((it) => {
          cogs30Days += it.quantity * it.costPrice;
        });
      }
    });
    const avgInventory = Math.max(1, totalInventoryValueCost);
    const inventoryTurnoverRatio = Number(((cogs30Days * 12) / avgInventory).toFixed(1));

    return {
      totalProducts: products.length,
      totalInventoryUnits,
      totalInventoryValueCost,
      totalInventoryValueSelling,
      potentialProfit,
      todaySalesAmount,
      todaySalesCount,
      lowStockCount,
      outOfStockCount,
      fastMovingCount,
      slowMovingCount,
      deadStockCount,
      inventoryHealthScore,
      inventoryTurnoverRatio,
      deadStockCapitalLocked
    };
  }

  // ANALYTICS BREAKDOWNS
  public getAnalytics(userId: string) {
    const accountStore = this.getAccountStore(userId);
    const products = accountStore.products;
    const sales = accountStore.sales;
    const salesVelocity = this.getProductSalesVelocity(userId);

    // Fast moving vs slow moving vs dead stock lists
    const fastMoving = [...salesVelocity]
      .sort((a, b) => b.avgDailySales - a.avgDailySales)
      .slice(0, 5)
      .map((p) => {
        const prod = this.getProductById(userId, p.productId)!;
        return {
          ...p,
          sellingPrice: prod.sellingPrice,
          purchasePrice: prod.purchasePrice,
          grossMargin: prod.sellingPrice > 0
            ? Math.round(((prod.sellingPrice - prod.purchasePrice) / prod.sellingPrice) * 100)
            : 0
        };
      });

    const slowMoving = [...salesVelocity]
      .filter((p) => p.avgDailySales < 1 && p.currentStock > 0)
      .sort((a, b) => a.avgDailySales - b.avgDailySales)
      .slice(0, 5)
      .map((p) => {
        const prod = this.getProductById(userId, p.productId)!;
        return {
          ...p,
          sellingPrice: prod.sellingPrice,
          purchasePrice: prod.purchasePrice,
          capitalLocked: p.currentStock * prod.purchasePrice
        };
      });

    // Dead stock items
    const deadStock = salesVelocity
      .filter((p) => {
        const prod = this.getProductById(userId, p.productId);
        return p.avgDailySales <= 0.1 && p.currentStock >= 15 && (prod?.unitsSold || 0) <= 5;
      })
      .map((p) => {
        const prod = this.getProductById(userId, p.productId)!;
        return {
          ...p,
          capitalLocked: p.currentStock * prod.purchasePrice,
          daysIdle: 45
        };
      });

    // Category breakdown
    const categoryMap: { [cat: string]: { revenue: number; units: number; count: number; stockValue: number } } = {};
    products.forEach((p) => {
      if (!categoryMap[p.category]) {
        categoryMap[p.category] = { revenue: 0, units: 0, count: 0, stockValue: 0 };
      }
      categoryMap[p.category].count++;
      categoryMap[p.category].stockValue += p.currentStock * p.purchasePrice;
    });

    sales.forEach((s) => {
      s.items.forEach((it) => {
        const prod = this.getProductById(userId, it.productId);
        if (prod && categoryMap[prod.category]) {
          categoryMap[prod.category].revenue += it.total;
          categoryMap[prod.category].units += it.quantity;
        }
      });
    });

    const categoryBreakdown = Object.keys(categoryMap).map((cat) => ({
      category: cat,
      revenue: categoryMap[cat].revenue,
      unitsSold: categoryMap[cat].units,
      productCount: categoryMap[cat].count,
      stockValue: categoryMap[cat].stockValue
    }));

    // Daily sales trends for the last 14 days
    const now = Date.now();
    const dayMs = 86400000;
    const dailyTrends = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * dayMs).toISOString().split('T')[0];
      const daySales = sales.filter((s) => s.date === d);
      const totalAmount = daySales.reduce((acc, s) => acc + s.totalAmount, 0);
      const unitsCount = daySales.reduce((acc, s) => acc + s.items.reduce((ia, it) => ia + it.quantity, 0), 0);
      dailyTrends.push({
        date: d,
        displayDate: new Date(now - i * dayMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        revenue: totalAmount,
        transactions: daySales.length,
        units: unitsCount
      });
    }

    return {
      fastMoving,
      slowMoving,
      deadStock,
      categoryBreakdown,
      dailyTrends
    };
  }
}

export const store = new InventoryStore();
