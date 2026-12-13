import React from 'react';
import { ShieldAlert } from 'lucide-react';

interface AccountSuspendedViewProps {
  onTryAnotherAccount: () => void;
}

export const AccountSuspendedView: React.FC<AccountSuspendedViewProps> = ({ onTryAnotherAccount }) => (
  <main className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
    <section className="w-full max-w-md rounded-2xl bg-white p-7 text-center shadow-2xl">
      <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
        <ShieldAlert className="h-7 w-7" />
      </div>
      <h1 className="text-xl font-black text-slate-900">Account suspended</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        This account or its business has been suspended by an administrator. Contact STOCKTINE support if you believe this is a mistake.
      </p>
      <button
        type="button"
        onClick={onTryAnotherAccount}
        className="mt-6 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
      >
        Try another account
      </button>
    </section>
  </main>
);
