import React, { FormEvent, useEffect, useState } from 'react';
import {
  Boxes,
  Building2,
  CircleDollarSign,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { AdminActivationRequest, AdminOverview, AdminUser, api } from '../api.ts';
import { AdminBillingPanel } from './AdminBillingPanel.tsx';
import { PaymentSettings } from '../types/index.ts';

const formatNumber = (value: number) => new Intl.NumberFormat('en-IN').format(value);

export const AdminPortal: React.FC = () => {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings | null>(null);
  const [activationRequests, setActivationRequests] = useState<AdminActivationRequest[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [banTarget, setBanTarget] = useState<AdminUser | null>(null);
  const [banReason, setBanReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminOverview['businesses'][number] | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savingBan, setSavingBan] = useState(false);
  const [deletingBusiness, setDeletingBusiness] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const refreshDashboard = async () => {
    const [data, settings, requests] = await Promise.all([
      api.getAdminOverview(),
      api.getAdminPaymentSettings(),
      api.getAdminActivationRequests()
    ]);
    setOverview(data);
    setPaymentSettings(settings);
    setActivationRequests(requests);
  };

  useEffect(() => {
    refreshDashboard()
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : '';
        if (!message.toLowerCase().includes('admin authentication') &&
          !message.toLowerCase().includes('admin session')) {
          setErrorMessage(message || 'Could not load the admin dashboard.');
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');
    setSubmitting(true);
    try {
      await api.adminLogin(username, password);
      setPassword('');
      await refreshDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Admin login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setErrorMessage('');
    try {
      await api.adminLogout();
      setOverview(null);
      setPaymentSettings(null);
      setActivationRequests([]);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not log out.');
    }
  };

  const handleSavePaymentSettings = async (settings: PaymentSettings) => {
    const saved = await api.saveAdminPaymentSettings(settings);
    setPaymentSettings(saved);
  };

  const handleReviewRequest = async (id: string, decision: 'approved' | 'rejected') => {
    await api.reviewAdminActivationRequest(id, decision);
    await refreshDashboard();
  };

  const handleBanAction = async (user: AdminUser) => {
    if (user.businessOwnerBanned) return;
    if (!user.isBanned) {
      setBanTarget(user);
      setBanReason('');
      return;
    }
    setErrorMessage('');
    try {
      await api.setUserBanned(user.id, false);
      await refreshDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not unban user.');
    }
  };

  const confirmBan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!banTarget) return;
    setSavingBan(true);
    setErrorMessage('');
    try {
      await api.setUserBanned(banTarget.id, true, banReason);
      setBanTarget(null);
      setBanReason('');
      await refreshDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not ban user.');
    } finally {
      setSavingBan(false);
    }
  };

  const confirmDeleteBusiness = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!deleteTarget || deleteConfirmation !== 'DELETE') return;
    setDeletingBusiness(true);
    setErrorMessage('');
    try {
      await api.deleteAdminBusiness(deleteTarget.id);
      setDeleteTarget(null);
      setDeleteConfirmation('');
      await refreshDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not delete the business account.');
    } finally {
      setDeletingBusiness(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-dvh bg-slate-950 grid place-items-center text-slate-300">
        <p className="text-sm font-semibold">Checking admin session...</p>
      </main>
    );
  }

  if (!overview) {
    return (
      <main className="min-h-dvh bg-slate-950 px-4 grid place-items-center">
        <form onSubmit={handleLogin} className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-7 shadow-2xl">
          <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-black text-white">Admin sign in</h1>
          <p className="mt-1 text-sm text-slate-400">Authorized administrator access only.</p>

          {errorMessage && (
            <p role="alert" className="mt-5 rounded-xl border border-rose-900 bg-rose-950/60 p-3 text-sm text-rose-200">
              {errorMessage}
            </p>
          )}

          <label className="mt-6 block text-xs font-bold uppercase tracking-wide text-slate-400" htmlFor="admin-username">
            Username
          </label>
          <input
            id="admin-username"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-white outline-none focus:border-indigo-400"
          />

          <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-slate-400" htmlFor="admin-password">
            Password
          </label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-white outline-none focus:border-indigo-400"
          />

          <button
            type="submit"
            disabled={submitting}
            className="mt-6 w-full rounded-xl bg-indigo-500 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-indigo-400 disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </main>
    );
  }

  const cards = [
    { label: 'Business accounts', value: overview.totals.businesses, icon: Building2 },
    { label: 'Premium businesses', value: overview.totals.premiumUsers, icon: CircleDollarSign },
    { label: 'All users', value: overview.totals.users, icon: Users },
    { label: 'Products', value: overview.totals.products, icon: Boxes },
    { label: 'Sales recorded', value: overview.totals.sales, icon: CircleDollarSign }
  ];

  return (
    <main className="min-h-dvh bg-slate-50">
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close admin navigation"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
        />
      )}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white shadow-xl transition-transform duration-200 lg:translate-x-0 lg:shadow-none ${
        mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <div className="flex h-20 items-center gap-3 border-b border-slate-100 px-5">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-black text-slate-900">STOCKTINE</h1>
            <p className="text-xs font-semibold text-slate-500">Admin Portal</p>
          </div>
          <button
            type="button"
            aria-label="Close admin navigation"
            onClick={() => setMobileNavOpen(false)}
            className="ml-auto rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav aria-label="Admin dashboard navigation" className="flex-1 space-y-2.5 px-3 py-6">
          {[
            { label: 'Overview', href: '#admin-overview', icon: LayoutDashboard },
            { label: 'Stores', href: '#admin-stores', icon: Store },
            { label: 'Premium users', href: '#admin-premium', icon: Star },
            { label: 'User access', href: '#admin-users', icon: Users },
            { label: 'Billing settings', href: '#admin-billing', icon: CreditCard }
          ].map(({ label, href, icon: Icon }) => (
            <a
              key={href}
              href={href}
              onClick={() => setMobileNavOpen(false)}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-bold text-slate-600 shadow-sm transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
            >
              <Icon className="h-5 w-5" />
              {label}
            </a>
          ))}
        </nav>
        <div className="border-t border-slate-100 p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-5 w-5" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            aria-label="Open admin navigation"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <p className="text-sm font-black text-slate-900">Admin dashboard</p>
            <p className="text-xs text-slate-500">Platform overview</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {errorMessage && (
          <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {errorMessage}
          </p>
        )}
        <section id="admin-overview" className="scroll-mt-32 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {cards.map(({ label, value, icon: Icon }) => (
            <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-500">{label}</p>
                <Icon className="h-5 w-5 text-indigo-600" />
              </div>
              <p className="mt-4 text-3xl font-black text-slate-900">{formatNumber(value)}</p>
            </article>
          ))}
        </section>

        <section id="admin-stores" className="mt-8 scroll-mt-32 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-black text-slate-900">Business accounts</h2>
            <p className="mt-1 text-xs text-slate-500">Account-level totals only; customer and transaction details are not shown.</p>
          </div>
          {overview.businesses.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No business accounts yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-bold">Business / Owner</th>
                    <th className="px-5 py-3 font-bold">Email</th>
                    <th className="px-5 py-3 font-bold">Plan</th>
                    <th className="px-5 py-3 text-right font-bold">Products</th>
                    <th className="px-5 py-3 text-right font-bold">Sales</th>
                    <th className="px-5 py-3 text-right font-bold">Sales total</th>
                    <th className="px-5 py-3 text-right font-bold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview.businesses.map((business) => (
                    <tr key={business.id}>
                      <td className="px-5 py-4">
                        <p className="font-bold text-slate-900">{business.storeName}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{business.ownerName}</p>
                      </td>
                      <td className="px-5 py-4 text-slate-600">{business.email}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase ${
                          business.plan === 'free' ? 'bg-slate-100 text-slate-600' : 'bg-indigo-100 text-indigo-700'
                        }`}>
                          {business.plan}
                        </span>
                        {business.isBanned && <p className="mt-1 text-[10px] font-bold text-rose-600">Banned</p>}
                      </td>
                      <td className="px-5 py-4 text-right tabular-nums text-slate-700">{formatNumber(business.productCount)}</td>
                      <td className="px-5 py-4 text-right tabular-nums text-slate-700">{formatNumber(business.salesCount)}</td>
                      <td className="px-5 py-4 text-right tabular-nums font-semibold text-slate-900">
                        {business.currencySymbol}{formatNumber(business.salesTotal)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTarget(business);
                            setDeleteConfirmation('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete store
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section id="admin-premium" className="mt-8 scroll-mt-32 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-black text-slate-900">Premium users ({overview.premiumUsers.length})</h2>
            <p className="mt-1 text-xs text-slate-500">Business owners currently assigned a paid plan.</p>
          </div>
          {overview.premiumUsers.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No premium business accounts yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {overview.premiumUsers.map((business) => (
                <div key={business.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <p className="font-bold text-slate-900">{business.ownerName} · {business.storeName}</p>
                    <p className="mt-1 text-xs text-slate-500">{business.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-black uppercase text-indigo-700">
                      {business.plan}
                    </span>
                    {business.isBanned && <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-black uppercase text-rose-700">Banned</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section id="admin-users" className="mt-8 scroll-mt-32 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-black text-slate-900">User access management</h2>
            <p className="mt-1 text-xs text-slate-500">Banning an owner also suspends all staff accounts in that business.</p>
          </div>
          {overview.users.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No users found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-bold">User</th>
                    <th className="px-5 py-3 font-bold">Business</th>
                    <th className="px-5 py-3 font-bold">Role / Plan</th>
                    <th className="px-5 py-3 font-bold">Access</th>
                    <th className="px-5 py-3 text-right font-bold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview.users.map((user) => (
                    <tr key={user.id}>
                      <td className="px-5 py-4">
                        <p className="font-bold text-slate-900">{user.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{user.email}</p>
                      </td>
                      <td className="px-5 py-4 text-slate-700">{user.storeName}</td>
                      <td className="px-5 py-4">
                        <span className="font-bold capitalize text-slate-700">{user.role}</span>
                        <span className="ml-2 text-xs uppercase text-slate-500">{user.plan}</span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase ${
                          user.isBanned ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                        }`}>
                          {user.businessOwnerBanned ? 'Business banned' : user.isBanned ? 'Banned' : 'Active'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          disabled={user.businessOwnerBanned}
                          onClick={() => handleBanAction(user)}
                          className={`rounded-lg px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${
                            user.isBanned
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                          }`}
                        >
                          {user.businessOwnerBanned ? 'Business suspended' : user.isBanned ? 'Unban' : 'Ban'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {paymentSettings && (
          <div id="admin-billing" className="scroll-mt-32">
            <AdminBillingPanel
              settings={paymentSettings}
              requests={activationRequests}
              onSave={handleSavePaymentSettings}
              onReview={handleReviewRequest}
            />
          </div>
        )}
      </div>

      {banTarget && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/60 p-4">
          <form onSubmit={confirmBan} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-black text-slate-900">Ban {banTarget.name}?</h2>
            <p className="mt-1 text-sm text-slate-500">
              {banTarget.role === 'owner'
                ? 'This will also suspend all staff logins for this business.'
                : 'This user will no longer be able to sign in.'}
            </p>
            <label className="mt-5 block text-xs font-bold text-slate-700">
              Reason
              <textarea
                required
                minLength={3}
                maxLength={200}
                value={banReason}
                onChange={(event) => setBanReason(event.target.value)}
                className="mt-1.5 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none focus:border-indigo-500"
              />
            </label>
            {errorMessage && <p role="alert" className="mt-3 text-xs font-semibold text-rose-600">{errorMessage}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setBanTarget(null)} className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100">
                Cancel
              </button>
              <button disabled={savingBan} className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
                {savingBan ? 'Banning...' : 'Confirm ban'}
              </button>
            </div>
          </form>
        </div>
      )}
      {deleteTarget && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/60 p-4">
          <form onSubmit={confirmDeleteBusiness} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-black text-slate-900">Delete {deleteTarget.storeName}?</h2>
            <p className="mt-2 text-sm text-slate-600">
              This permanently removes the store, its owner and staff accounts, products, sales, and subscription data. This cannot be undone.
            </p>
            <label className="mt-5 block text-xs font-bold text-slate-700" htmlFor="delete-store-confirmation">
              Type DELETE to confirm
              <input
                id="delete-store-confirmation"
                required
                value={deleteConfirmation}
                onChange={(event) => setDeleteConfirmation(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none focus:border-rose-500"
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteConfirmation('');
                }}
                className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deletingBusiness || deleteConfirmation !== 'DELETE'}
                className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingBusiness ? 'Deleting...' : 'Delete store'}
              </button>
            </div>
          </form>
        </div>
      )}
      </div>
    </main>
  );
};
