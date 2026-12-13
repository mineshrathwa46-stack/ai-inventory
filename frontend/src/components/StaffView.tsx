import React, { useEffect, useState } from 'react';
import { UserPlus, Users } from 'lucide-react';
import { api } from '../api.ts';
import { User } from '../types/index.ts';

export const StaffView: React.FC = () => {
  const [staff, setStaff] = useState<User[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'manager' | 'cashier'>('cashier');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    api.getStaff()
      .then((result) => setStaff(result.staff))
      .catch((error) => setErrorMessage(error instanceof Error ? error.message : 'Failed to load staff'))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const result = await api.createStaff({
        name: name.trim(),
        email: email.trim(),
        password,
        role
      });
      setStaff((current) => [...current, result.staff]);
      setName('');
      setEmail('');
      setPassword('');
      setRole('cashier');
      setSuccessMessage(`${result.staff.name} added as ${result.staff.role}.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to add staff.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <Users className="w-6 h-6 text-indigo-600" />
          Staff Accounts
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Add and manage manager or cashier accounts for this shop.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
        <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-indigo-600" />
          Add new staff
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Staff name" className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
          <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Staff email" className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
          <input required minLength={6} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password (minimum 6 characters)" className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm" />
          <select value={role} onChange={(event) => setRole(event.target.value as 'manager' | 'cashier')} className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm">
            <option value="cashier">Cashier</option>
            <option value="manager">Manager</option>
          </select>
        </div>
        {errorMessage && <p role="alert" className="text-xs font-semibold text-rose-600">{errorMessage}</p>}
        {successMessage && <p role="status" className="text-xs font-semibold text-emerald-700">{successMessage}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50">
            <UserPlus className="w-4 h-4" />
            {busy ? 'Adding...' : 'Add staff account'}
          </button>
        </div>
      </form>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6">
        <h2 className="text-sm font-black text-slate-800 mb-3">Staff list</h2>
        {loading ? (
          <p className="text-xs text-slate-400 py-6 text-center">Loading staff...</p>
        ) : staff.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No staff accounts yet.</p>
        ) : (
          <div className="space-y-2">
            {staff.map((member) => (
              <div key={member.id} className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div>
                  <p className="text-xs font-bold text-slate-800">{member.name}</p>
                  <p className="text-[11px] text-slate-500">{member.email}</p>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-full bg-indigo-50 text-indigo-700">{member.role}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
