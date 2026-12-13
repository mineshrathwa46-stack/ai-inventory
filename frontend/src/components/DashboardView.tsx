import React from 'react';
import {
  Package,
  TrendingUp,
  Activity,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  Truck,
  ShoppingCart,
  QrCode,
  Flame,
  Layers,
  ChevronRight
} from 'lucide-react';
import { DashboardMetrics } from '../types/index.ts';

interface DashboardViewProps {
  metrics: DashboardMetrics | null;
  breakdowns: any;
  currencySymbol: string;
  storeName: string;
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  metrics,
  breakdowns,
  currencySymbol,
  storeName,
  onNavigate
}) => {
  if (!metrics) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="animate-spin w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  // 14-day sales data from breakdowns
  const dailyTrends: { date: string; displayDate: string; revenue: number; transactions: number; units: number }[] =
    breakdowns?.dailyTrends || [];

  const maxRevenue = Math.max(...dailyTrends.map((d) => d.revenue), 1000);

  return (
    <div className="space-y-6">
      {/* End-to-End Workflow Showcase Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-md relative overflow-hidden border border-indigo-900/50">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 mb-2">
              Store Overview
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              {storeName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl font-medium">
              Review sales, inventory value, and recent performance.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => onNavigate('sales')}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              New Sale (POS)
            </button>
          </div>
        </div>

        {/* Workflow Breadcrumb Strip */}
        <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-semibold text-slate-400">
          <div className="flex items-center gap-1 text-indigo-300">
            <span className="w-4 h-4 rounded-full bg-indigo-500/30 text-indigo-300 flex items-center justify-center text-[10px]">1</span>
            <span>Product Catalog</span>
          </div>
          <div className="flex items-center gap-1 text-indigo-300">
            <span className="w-4 h-4 rounded-full bg-indigo-500/30 text-indigo-300 flex items-center justify-center text-[10px]">2</span>
            <span>Live POS Sales</span>
          </div>
          <div className="flex items-center gap-1 text-indigo-300">
            <span className="w-4 h-4 rounded-full bg-indigo-500/30 text-indigo-300 flex items-center justify-center text-[10px]">3</span>
            <span>Stock Auto-Update</span>
          </div>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Total Inventory Value */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Total Inventory Value
            </span>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">
              {currencySymbol}{metrics.totalInventoryValueCost.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-slate-500">at cost</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>Selling Value:</span>
            <span className="font-bold text-slate-900">
              {currencySymbol}{metrics.totalInventoryValueSelling.toLocaleString()}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs">
            <span className="text-slate-500">Gross Margin Potential:</span>
            <span className="font-bold text-emerald-600">
              +{currencySymbol}{metrics.potentialProfit.toLocaleString()} (
              {Math.round((metrics.potentialProfit / Math.max(1, metrics.totalInventoryValueSelling)) * 100)}%)
            </span>
          </div>
        </div>

        {/* Today's Sales */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Today's Sales
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <ShoppingCart className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">
              {currencySymbol}{metrics.todaySalesAmount.toLocaleString()}
            </span>
            <span className="text-xs font-semibold text-emerald-600 flex items-center">
              <ArrowUpRight className="w-3.5 h-3.5" />
              Live
            </span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>Orders Completed:</span>
            <span className="font-bold text-slate-900">{metrics.todaySalesCount} transactions</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
            <span>Avg Basket Size:</span>
            <span className="font-bold text-slate-700">
              {metrics.todaySalesCount > 0
                ? `${currencySymbol}${Math.round(metrics.todaySalesAmount / metrics.todaySalesCount)}`
                : '—'}
            </span>
          </div>
        </div>

        {/* Inventory Health Score */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Inventory Health
            </span>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Activity className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <div className="relative w-12 h-12 flex items-center justify-center">
              <svg className="w-12 h-12 transform -rotate-90">
                <circle
                  cx="24"
                  cy="24"
                  r="20"
                  stroke="#e2e8f0"
                  strokeWidth="4"
                  fill="transparent"
                />
                <circle
                  cx="24"
                  cy="24"
                  r="20"
                  stroke={metrics.inventoryHealthScore > 75 ? '#10b981' : metrics.inventoryHealthScore > 50 ? '#f59e0b' : '#ef4444'}
                  strokeWidth="4"
                  strokeDasharray="125.6"
                  strokeDashoffset={125.6 - (125.6 * metrics.inventoryHealthScore) / 100}
                  strokeLinecap="round"
                  fill="transparent"
                />
              </svg>
              <span className="absolute font-black text-sm text-slate-900">
                {metrics.inventoryHealthScore}%
              </span>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">
                {metrics.inventoryHealthScore > 75 ? 'Strong' : metrics.inventoryHealthScore > 50 ? 'Stable' : 'Review'}
              </div>
              <p className="text-[11px] text-slate-500">
                Based on current inventory and sales
              </p>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>Turnover Velocity:</span>
            <span className="font-bold text-indigo-600">{metrics.inventoryTurnoverRatio}x / year</span>
          </div>
        </div>

      </div>

      {/* Main Grid: 14-Day Sales Velocity */}
      <div className="grid grid-cols-1 gap-6">
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-600" />
                  14-Day Sales History
                </h3>
                <p className="text-xs text-slate-500">
                  Daily sales activity over the last two weeks.
                </p>
              </div>
              <span className="text-xs font-semibold px-2 py-1 rounded-md bg-slate-100 text-slate-700">
                Last 14 Days
              </span>
            </div>

            {/* Custom SVG Bar Chart with Hover Tooltip simulation */}
            <div className="h-56 w-full flex items-end gap-1.5 sm:gap-2.5 pt-6 pb-2 px-1">
              {dailyTrends.map((d, idx) => {
                const heightPercent = Math.max(8, Math.round((d.revenue / maxRevenue) * 100));
                const isToday = idx === dailyTrends.length - 1;
                return (
                  <div
                    key={d.date}
                    className="flex-1 flex flex-col items-center h-full justify-end group relative"
                  >
                    {/* Tooltip */}
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-12 z-20 bg-slate-900 text-white text-[10px] rounded-lg py-1 px-2 whitespace-nowrap shadow-md pointer-events-none">
                      <div className="font-bold">{d.displayDate}</div>
                      <div>{currencySymbol}{d.revenue.toLocaleString()} ({d.units} units)</div>
                    </div>

                    <div
                      style={{ height: `${heightPercent}%` }}
                      className={`w-full rounded-t-md transition-all ${
                        isToday
                          ? 'bg-gradient-to-t from-indigo-600 to-sky-400 shadow-sm shadow-indigo-200'
                          : 'bg-indigo-100 hover:bg-indigo-300'
                      }`}
                    />
                    <span className="text-[10px] text-slate-400 mt-2 font-medium truncate max-w-full">
                      {d.displayDate.split(' ')[1] || d.displayDate}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600"></span> Today's Run
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-100"></span> Historical Velocity
              </span>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer"
            >
              Full Analytics <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      </div>

      {/* Fast Movers vs Dead Stock Split */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Fast Moving Products */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Fast-Moving Velocity Drivers</h3>
                <p className="text-[11px] text-slate-500">Highest daily turnover products</p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('products')}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {breakdowns?.fastMoving?.slice(0, 4).map((p: any) => (
              <div key={p.productId} className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900">{p.productName}</div>
                  <div className="text-[11px] text-slate-500">
                    Velocity: <span className="font-bold text-emerald-600">{p.avgDailySales} units/day</span> | Margin:{' '}
                    <span className="font-semibold text-slate-700">{p.grossMargin}%</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-slate-900">{p.currentStock} on hand</div>
                  {p.barcode && <div className="text-[10px] text-slate-400">Barcode: {p.barcode}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Dead Stock & Idle Capital */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Dead Stock & Idle Capital</h3>
                <p className="text-[11px] text-slate-500">Locking cash without turnover</p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {breakdowns?.deadStock?.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No dead stock detected. Inventory turnover is healthy!
              </div>
            ) : (
              breakdowns?.deadStock?.slice(0, 3).map((p: any) => (
                <div key={p.productId} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-900">{p.productName}</div>
                    <div className="text-[11px] text-rose-600 font-semibold">
                      Idle for 45+ days | {p.currentStock} units unsold
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-extrabold text-amber-700">
                      {currencySymbol}{p.capitalLocked.toLocaleString()} locked
                    </div>
                    <div className="text-[10px] text-slate-500">Rec: 15% markdown</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
