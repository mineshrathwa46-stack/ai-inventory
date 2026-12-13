import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { BottomNav } from './components/BottomNav.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ProductsView } from './components/ProductsView.tsx';
import { SalesPOSView } from './components/SalesPOSView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { SubscriptionView } from './components/SubscriptionView.tsx';
import { PromotionsView } from './components/PromotionsView.tsx';
import { ShopProfileView } from './components/ShopProfileView.tsx';
import { StaffView } from './components/StaffView.tsx';
import { SupportView } from './components/SupportView.tsx';
import { AdminPortal } from './components/AdminPortal.tsx';
import { AccountSuspendedView } from './components/AccountSuspendedView.tsx';
import { AuthView } from './components/AuthView.tsx';
import { ReceiptModal } from './components/ReceiptModal.tsx';
import { api } from './api.ts';
import {
  Product,
  SaleTransaction,
  DashboardMetrics,
  StoreInfo,
  User,
  SubscriptionInfo,
  SubscriptionPlan
} from './types/index.ts';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  // Core Data States
  const [products, setProducts] = useState<Product[]>([]);
  const [salesHistory, setSalesHistory] = useState<SaleTransaction[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [breakdowns, setBreakdowns] = useState<any>(null);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [accountSuspended, setAccountSuspended] = useState(false);

  const [subscription, setSubscription] = useState<SubscriptionInfo>({
    currentPlan: 'free',
    status: 'active',
    maxProducts: 25,
    features: ['Basic Inventory', 'Manual Stock Tracking', 'Basic Sales Record'],
    renewalDate: ''
  });

  const [storeInfo, setStoreInfo] = useState<StoreInfo>({
    id: '',
    name: '',
    category: '',
    currency: 'INR',
    currencySymbol: '₹',
    address: '',
    gstNumber: '',
    ownerName: '',
    contactNumber: '',
    logoDataUrl: ''
  });

  const [receiptSale, setReceiptSale] = useState<SaleTransaction | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const isAdminRoute = window.location.pathname === '/control-room';

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Initial Load & Refresh
  const loadAllData = async () => {
    try {
      const meRes = await api.getMe();
      if (meRes.accountSuspended) {
        setCurrentUser(null);
        setAccountSuspended(true);
        return;
      }
      if (!meRes.user) {
        setCurrentUser(null);
        return;
      }
      setAccountSuspended(false);
      setCurrentUser(meRes.user);

      const [
        storeRes,
        prodRes,
        salesRes,
        metricsRes,
        breakdownsRes,
        subRes
      ] = await Promise.all([
        api.getStoreInfo(),
        api.getProducts(),
        api.getSales(),
        api.getDashboardMetrics(),
        api.getAnalyticsBreakdowns(),
        api.getSubscription()
      ]);

      if (storeRes) setStoreInfo(storeRes);
      setProducts(prodRes || []);
      setSalesHistory(salesRes || []);
      setMetrics(metricsRes);
      setBreakdowns(breakdownsRes);
      setSubscription(subRes);
    } catch (err) {
      console.error('Error fetching inventory state:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdminRoute) loadAllData();
  }, []);

  useEffect(() => {
    const handleSuspendedAccount = () => {
      setAccountSuspended(true);
      setCurrentUser(null);
      setLoading(false);
    };
    window.addEventListener('stocktine:account-suspended', handleSuspendedAccount);
    return () => window.removeEventListener('stocktine:account-suspended', handleSuspendedAccount);
  }, []);

  if (isAdminRoute) return <AdminPortal />;

  const handleLogout = async () => {
    try {
      await api.logout();
      setCurrentUser(null);
      setActiveTab('dashboard');
      setReceiptSale(null);
      setLoading(false);
    } catch (err) {
      console.error('Logout failed:', err);
      showToast(err instanceof Error ? err.message : 'Logout failed. Please try again.');
    }
  };

  // Product Handlers
  const handleAddProduct = async (data: Partial<Product>) => {
    await api.createProduct(data);
    await loadAllData();
    showToast(`Product "${data.name}" added to inventory catalog.`);
  };

  const handleUpdateProduct = async (id: string, data: Partial<Product>) => {
    await api.updateProduct(id, data);
    await loadAllData();
    showToast(`Product updated successfully.`);
  };

  const handleDeleteProduct = async (id: string) => {
    await api.deleteProduct(id);
    await loadAllData();
    showToast(`Product deleted from catalog.`);
  };

  // Sale Handler
  const handleRecordSale = async (saleData: any) => {
    const res = await api.recordSale(saleData);
    await loadAllData();
    showToast(`Sale #${res.sale.invoiceNo} completed! Inventory and demand models updated.`);
    return res.sale;
  };

  // Subscription Handler
  const handleUpdateSubscription = async (plan: SubscriptionPlan) => {
    const res = await api.updateSubscription(plan);
    setSubscription(res.subscription);
    showToast(`Subscription plan updated to ${plan.toUpperCase()} tier.`);
  };

  const handleUpdateShopProfile = async (profile: Pick<StoreInfo, 'name' | 'category' | 'address' | 'gstNumber' | 'ownerName' | 'contactNumber' | 'logoDataUrl'>) => {
    const updatedProfile = await api.updateStoreProfile(profile);
    setStoreInfo(updatedProfile);
    setCurrentUser((user) => user ? {
      ...user,
      storeName: updatedProfile.name,
      storeCategory: updatedProfile.category,
      name: updatedProfile.ownerName
    } : user);
    showToast('Shop profile updated.');
  };

  const canEditProducts = currentUser?.role === 'owner' || currentUser?.role === 'manager';

  if (!loading && accountSuspended) {
    return <AccountSuspendedView onTryAnotherAccount={() => setAccountSuspended(false)} />;
  }

  if (!loading && !currentUser) {
    return <AuthView
      onAccountSuspended={() => setAccountSuspended(true)}
      onAuthenticated={(user) => {
      setAccountSuspended(false);
      setCurrentUser(user);
      setLoading(true);
      loadAllData();
    }} />;
  }

  return (
    <div className="min-h-dvh w-full bg-slate-50 flex flex-col antialiased text-slate-800">
      {/* Top Navbar */}
      <Navbar
        currentUser={currentUser}
        storeInfo={storeInfo}
        subscription={subscription}
        onOpenSubscription={() => setActiveTab('subscription')}
        onOpenShopProfile={() => setActiveTab('shop-profile')}
        activeTab={activeTab}
        onLogout={handleLogout}
      />

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-16 lg:bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Workspace: Desktop Sidebar + View Container */}
      <div className="flex-1 flex w-full min-w-0 pb-20 lg:pb-0">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          currentUser={currentUser}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((collapsed) => !collapsed)}
          onLogout={handleLogout}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
          {loading ? (
            <div className="py-24 text-center">
              <div className="animate-spin w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full mx-auto mb-3" />
              <div className="text-sm font-bold text-slate-700">Loading STOCKTINE...</div>
              <p className="text-xs text-slate-400 mt-1">Preparing inventory data</p>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  metrics={metrics}
                  breakdowns={breakdowns}
                  currencySymbol={storeInfo.currencySymbol}
                  storeName={storeInfo.name}
                  onNavigate={setActiveTab}
                />
              )}
 {activeTab === 'sales' && (
                <SalesPOSView
                  products={products}
                  salesHistory={salesHistory}
                  currencySymbol={storeInfo.currencySymbol}
                  onRecordSale={handleRecordSale}
                  onViewReceipt={(s) => setReceiptSale(s)}
                />
              )}
              {activeTab === 'products' && (
                <ProductsView
                  products={products}
                  currencySymbol={storeInfo.currencySymbol}
                  onAddProduct={handleAddProduct}
                  onUpdateProduct={handleUpdateProduct}
                  onDeleteProduct={handleDeleteProduct}
                  canEdit={canEditProducts}
                />
              )}

             

              {activeTab === 'analytics' && metrics && (
                <AnalyticsView
                  metrics={metrics}
                  breakdowns={breakdowns}
                  currencySymbol={storeInfo.currencySymbol}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsView
                  currencySymbol={storeInfo.currencySymbol}
                  storeName={storeInfo.name}
                />
              )}

              {activeTab === 'subscription' && (
                <SubscriptionView
                  subscription={subscription}
                  onUpdatePlan={handleUpdateSubscription}
                  currencySymbol={storeInfo.currencySymbol}
                />
              )}

              {activeTab === 'promotions' && currentUser?.role === 'owner' && (
                <PromotionsView />
              )}

              {activeTab === 'shop-profile' && currentUser?.role === 'owner' && (
                <ShopProfileView profile={storeInfo} onSave={handleUpdateShopProfile} />
              )}

              {activeTab === 'staff' && currentUser?.role === 'owner' && (
                <StaffView />
              )}

              {activeTab === 'support' && (
                <SupportView />
              )}

            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
      />

      {/* Printable Receipt Modal */}
      <ReceiptModal
        sale={receiptSale}
        onClose={() => setReceiptSale(null)}
        storeName={storeInfo.name}
        storeCategory={storeInfo.category}
        currencySymbol={storeInfo.currencySymbol}
        storeAddress={storeInfo.address}
        storeGstNumber={storeInfo.gstNumber}
        storeOwnerName={storeInfo.ownerName}
        storeContactNumber={storeInfo.contactNumber}
        storeLogoDataUrl={storeInfo.logoDataUrl}
      />
    </div>
  );
}
