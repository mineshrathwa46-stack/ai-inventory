import { Product, PromoCode, SaleTransaction, User } from '../../frontend/src/types/index.ts';

export interface StorePreset {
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
  products: Product[];
  sales: SaleTransaction[];
  promoCodes: PromoCode[];
}

export function createStore(user?: User): StorePreset {
  return {
    id: user?.id || 'store-unassigned',
    name: user?.storeName || '',
    category: user?.storeCategory || '',
    currency: 'INR',
    currencySymbol: '₹',
    address: '',
    gstNumber: '',
    ownerName: user?.name || '',
    contactNumber: '',
    logoDataUrl: '',
    products: [],
    sales: [],
    promoCodes: []
  };
}
