import React from 'react';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  BarChart3,
  FileText,
  CreditCard,
  Tag,
  Store,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Users,
  Headphones
} from 'lucide-react';
import { User } from '../types/index.ts';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser: User | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  currentUser,
  collapsed,
  onToggleCollapse,
  onLogout
}) => {
  const navItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      roles: ['owner', 'manager', 'cashier']
    },
    {
      id: 'sales',
      label: 'Record Sale (POS)',
      icon: ShoppingCart,
      roles: ['owner', 'manager', 'cashier']
    },
    {
      id: 'products',
      label: 'Products & Stock',
      icon: Package,
      roles: ['owner', 'manager', 'cashier']
    },
    {
      id: 'analytics',
      label: 'Inventory Intelligence',
      icon: BarChart3,
      roles: ['owner', 'manager']
    },
    {
      id: 'reports',
      label: 'Reports & Export',
      icon: FileText,
      roles: ['owner', 'manager']
    },
    {
      id: 'subscription',
      label: 'SaaS Plans',
      icon: CreditCard,
      roles: ['owner']
    },
    {
      id: 'promotions',
      label: 'Promo Codes',
      icon: Tag,
      roles: ['owner']
    },
    {
      id: 'shop-profile',
      label: 'Shop Profile',
      icon: Store,
      roles: ['owner']
    },
    {
      id: 'staff',
      label: 'Staff Accounts',
      icon: Users,
      roles: ['owner']
    },
    {
      id: 'support',
      label: 'Customer Support',
      icon: Headphones,
      roles: ['owner', 'manager', 'cashier']
    },
  ];

  return (
    <aside className={`hidden lg:flex lg:flex-col bg-white border-r border-slate-200 min-h-[calc(100dvh-4rem)] p-3 shrink-0 justify-between transition-[width] duration-200 ${collapsed ? 'w-20' : 'w-64'}`}>
      <div>
        <div className={`flex items-center mb-4 ${collapsed ? 'justify-center' : 'justify-between'}`}>
          {!collapsed && <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Menu</span>}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
        {/* Nav Links */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const allowed = !currentUser || item.roles.includes(currentUser.role);
            const active = activeTab === item.id;
            const Icon = item.icon;

            if (!allowed) {
              return (
                <div
                  key={item.id}
                  className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between'} px-3 py-2 rounded-lg text-slate-400 text-xs font-medium cursor-not-allowed opacity-50`}
                  title="Restricted by Role-Based Access Control"
                >
                  <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
                    <Icon className="w-4 h-4" />
                    {!collapsed && <span>{item.label}</span>}
                  </div>
                  {!collapsed && <ShieldCheck className="w-3.5 h-3.5 text-slate-300" />}
                </div>
              );
            }

            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={`w-full flex items-center ${collapsed ? 'justify-center' : 'justify-between'} px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-200'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-slate-500'}`} />
                  {!collapsed && <span>{item.label}</span>}
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Role Indicator Footer */}
      <div className="pt-4 border-t border-slate-100 space-y-2">
        <div className={`p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center ${collapsed ? 'justify-center' : 'gap-2'} text-xs`} title={collapsed ? `Role: ${currentUser?.role || 'Unauthenticated'}` : undefined}>
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
          {!collapsed && (
            <>
              <span className="font-semibold text-slate-700">Role:</span>
              <span className="font-bold text-indigo-700 uppercase text-[11px]">{currentUser?.role || 'Unauthenticated'}</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onLogout}
          title={collapsed ? 'Logout' : undefined}
          aria-label="Logout"
          className={`w-full flex items-center ${collapsed ? 'justify-center' : 'gap-2'} px-3 py-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition-colors`}
        >
          <LogOut className="w-4 h-4" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
};
