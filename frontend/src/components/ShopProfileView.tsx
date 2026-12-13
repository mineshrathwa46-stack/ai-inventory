import React, { useEffect, useState } from 'react';
import { ImagePlus, Save, Store, Trash2 } from 'lucide-react';
import { StoreInfo } from '../types/index.ts';

interface ShopProfileViewProps {
  profile: StoreInfo;
  onSave: (profile: Pick<StoreInfo, 'name' | 'category' | 'address' | 'gstNumber' | 'ownerName' | 'contactNumber' | 'logoDataUrl'>) => Promise<void>;
}

export const ShopProfileView: React.FC<ShopProfileViewProps> = ({ profile, onSave }) => {
  const [name, setName] = useState(profile.name ?? '');
  const [category, setCategory] = useState(profile.category ?? '');
  const [address, setAddress] = useState(profile.address ?? '');
  const [gstNumber, setGstNumber] = useState(profile.gstNumber ?? '');
  const [ownerName, setOwnerName] = useState(profile.ownerName ?? '');
  const [contactNumber, setContactNumber] = useState(profile.contactNumber ?? '');
  const [logoDataUrl, setLogoDataUrl] = useState(profile.logoDataUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  useEffect(() => {
    setName(profile.name ?? '');
    setCategory(profile.category ?? '');
    setAddress(profile.address ?? '');
    setGstNumber(profile.gstNumber ?? '');
    setOwnerName(profile.ownerName ?? '');
    setContactNumber(profile.contactNumber ?? '');
    setLogoDataUrl(profile.logoDataUrl ?? '');
  }, [profile]);


  const handleLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMessage('Choose a PNG, JPEG, or WebP image.');
      event.target.value = '';
      return;
    }
    if (file.size > 1024 * 1024) {
      setErrorMessage('Logo must be smaller than 1 MB.');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setErrorMessage('Could not read the selected logo.');
        return;
      }
      setLogoDataUrl(reader.result);
      setErrorMessage('');
      setSuccessMessage('');
    };
    reader.onerror = () => setErrorMessage('Could not read the selected logo.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await onSave({
        name: name.trim(),
        category: category.trim(),
        address: address.trim(),
        gstNumber: gstNumber.replace(/[\s-]/g, '').toUpperCase(),
        ownerName: ownerName.trim(),
        contactNumber: contactNumber.trim(),
        logoDataUrl
      });
      setSuccessMessage('Shop profile saved.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save shop profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <Store className="w-6 h-6 text-indigo-600" />
          Shop Profile
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Manage the shop details shown across STOCKTINE and on receipts.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-xs font-semibold text-slate-600">
            Shop name *
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Owner name *
            <input
              type="text"
              required
              maxLength={100}
              value={ownerName}
              onChange={(event) => setOwnerName(event.target.value)}
              className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Shop category (optional)
            <input
              type="text"
              maxLength={100}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Example: Mobile Store, Grocery, Pharmacy"
              className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
            Shop address
            <textarea
              maxLength={300}
              rows={2}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Shop address and city"
              className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 resize-y"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            GST number (GSTIN)
            <input
              type="text"
              maxLength={30}
              value={gstNumber}
              onChange={(event) => setGstNumber(event.target.value.replace(/[\s-]/g, '').toUpperCase())}
              placeholder="15-character GSTIN"
              className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800"
            />
            <span className="mt-1 block font-normal text-slate-500">15-character format; spaces and hyphens are removed. Leave blank if not registered.</span>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Contact number
            <input
              type="tel"
              maxLength={20}
              value={contactNumber}
              onChange={(event) => setContactNumber(event.target.value)}
              placeholder="Shop phone number"
              className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800"
            />
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-20 h-20 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
            {logoDataUrl ? (
              <img src={logoDataUrl} alt="Shop logo preview" className="w-full h-full object-contain" />
            ) : (
              <Store className="w-8 h-8 text-slate-300" />
            )}
          </div>
          <div className="flex-1">
            <div className="text-xs font-bold text-slate-800">Shop logo</div>
            <p className="text-[11px] text-slate-500 mt-1">PNG, JPEG, or WebP. Maximum file size: 1 MB.</p>
            <div className="flex items-center gap-2 mt-3">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                <ImagePlus className="w-4 h-4" />
                Choose logo
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoChange} className="sr-only" />
              </label>
              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setLogoDataUrl('')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        {errorMessage && <p role="alert" className="text-xs font-semibold text-rose-600">{errorMessage}</p>}
        {successMessage && <p role="status" className="text-xs font-semibold text-emerald-700">{successMessage}</p>}

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save shop profile'}
          </button>
        </div>
      </form>

    </div>
  );
};
