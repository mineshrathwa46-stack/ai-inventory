import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { SaleTransaction } from '../types/index.ts';

interface ReceiptModalProps {
  sale: SaleTransaction | null;
  onClose: () => void;
  storeName: string;
  storeCategory: string;
  storeAddress: string;
  currencySymbol: string;
  storeGstNumber: string;
  storeOwnerName: string;
  storeContactNumber: string;
  storeLogoDataUrl: string;
}

const ones = [
  'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function numberToWords(value: number): string {
  if (value < 20) return ones[value];
  if (value < 100) return `${tens[Math.floor(value / 10)]}${value % 10 ? ` ${ones[value % 10]}` : ''}`;
  if (value < 1000) {
    return `${ones[Math.floor(value / 100)]} Hundred${value % 100 ? ` ${numberToWords(value % 100)}` : ''}`;
  }
  const units = [
    { value: 10000000, label: 'Crore' },
    { value: 100000, label: 'Lakh' },
    { value: 1000, label: 'Thousand' }
  ];
  const unit = units.find((entry) => value >= entry.value);
  if (!unit) return '';
  const count = Math.floor(value / unit.value);
  const remainder = value % unit.value;
  return `${numberToWords(count)} ${unit.label}${remainder ? ` ${numberToWords(remainder)}` : ''}`;
}

function amountInWords(amount: number): string {
  const paiseTotal = Math.round(Math.max(0, amount) * 100);
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  const rupeeWords = rupees ? numberToWords(rupees) : 'Zero';
  return `Rupees ${rupeeWords}${paise ? ` and ${numberToWords(paise)} Paise` : ''} Only`;
}

function money(value: number, currencySymbol: string): string {
  return `${currencySymbol}${Number(value || 0).toFixed(2)}`;
}

function printInvoice(): void {
  document.body.classList.add('printing-invoice');
  const removePrintClass = () => document.body.classList.remove('printing-invoice');
  window.addEventListener('afterprint', removePrintClass, { once: true });
  // Thoda ruk ke print karo taaki class apply hoke layout settle ho jaye
  window.setTimeout(() => window.print(), 50);
  window.setTimeout(removePrintClass, 60000);
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  sale,
  onClose,
  storeName,
  storeCategory,
  storeAddress,
  currencySymbol,
  storeGstNumber,
  storeOwnerName,
  storeContactNumber,
  storeLogoDataUrl
}) => {
  const [portalNode, setPortalNode] = useState<HTMLElement | null>(null);

  // Modal ko document.body ke seedhe andar render karte hain (portal),
  // taaki print ke waqt baaki app (#root) poora hide kiya ja sake
  // aur page 1 khali na aaye.
  useEffect(() => {
    if (!sale) return;
    const node = document.createElement('div');
    node.className = 'invoice-portal';
    document.body.appendChild(node);
    setPortalNode(node);
    return () => {
      document.body.removeChild(node);
      document.body.classList.remove('printing-invoice');
      setPortalNode(null);
    };
  }, [Boolean(sale)]);

  if (!sale || !portalNode) return null;

  const gstRegistered = Boolean(storeGstNumber);
  const hasTaxData = sale.taxableSubtotal !== undefined || sale.items.some((item) => item.gstRate !== undefined);
  const paymentStatus = sale.paymentMethod === 'Credit' ? 'Payment Due' : 'Paid';

  const modal = (
    <div className="invoice-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-5">
      <div className="invoice-scroll w-full max-w-5xl max-h-full overflow-auto">
        <div className="no-print flex items-center justify-between bg-white rounded-t-2xl px-4 py-3 border-b border-slate-200">
          <span className="text-sm font-bold text-slate-700">GST Tax Invoice</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={printInvoice}
              className="px-3 py-2 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center gap-2 hover:bg-indigo-700"
            >
              <Printer className="w-4 h-4" />
              Print invoice
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <article className="invoice-print bg-white max-w-5xl mx-auto p-5 sm:p-9 text-slate-800 shadow-2xl">
          <header className="invoice-header flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5 border-b-2 border-slate-800 pb-5">
            <div className="flex gap-4 min-w-0">
              {storeLogoDataUrl && (
                <img src={storeLogoDataUrl} alt={`${storeName} logo`} className="w-16 h-16 object-contain shrink-0" />
              )}
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black uppercase tracking-wide text-slate-900">{storeName}</h1>
                {storeCategory && <p className="text-xs text-slate-500 mt-1">{storeCategory}</p>}
                {storeAddress && <p className="text-xs mt-2 whitespace-pre-wrap">{storeAddress}</p>}
                {storeContactNumber && <p className="text-xs mt-1">Phone: {storeContactNumber}</p>}
                {storeOwnerName && <p className="text-xs mt-1">Owner: {storeOwnerName}</p>}
                {gstRegistered && <p className="text-xs font-bold mt-1">GSTIN: {storeGstNumber}</p>}
              </div>
            </div>
            <div className="sm:text-right shrink-0">
              <h2 className="text-xl font-black uppercase tracking-widest">Tax Invoice</h2>
              <p className="text-xs text-slate-500 mt-1">Original for recipient</p>
              <div className="mt-3 text-xs space-y-1">
                <p><span className="font-semibold">Invoice No:</span> {sale.invoiceNo}</p>
                <p><span className="font-semibold">Invoice Date:</span> {sale.date}</p>
                <p><span className="font-semibold">Payment:</span> {sale.paymentMethod} · {paymentStatus}</p>
              </div>
            </div>
          </header>

          <section className="invoice-block grid grid-cols-1 sm:grid-cols-2 gap-4 py-5">
            <div className="border border-slate-200 rounded-lg p-3">
              <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Billed to</h3>
              <p className="font-bold text-sm">{sale.customerName || 'Customer'}</p>
              <p className="text-xs mt-1">Phone: {sale.customerPhone || '—'}</p>
              <p className="text-xs mt-1 whitespace-pre-wrap">{sale.customerAddress || '—'}</p>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Supply details</h3>
              <p className="text-xs"><span className="font-semibold">Place of supply:</span> {sale.customerState || 'Not recorded'}{sale.customerStateCode ? ` (${sale.customerStateCode})` : ''}</p>
              <p className="text-xs mt-1"><span className="font-semibold">Seller GSTIN:</span> {storeGstNumber || 'Not provided'}</p>
              <p className="text-xs mt-1"><span className="font-semibold">Cashier:</span> {sale.cashierName}</p>
            </div>
          </section>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[10px] sm:text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-300 px-2 py-2 text-left">#</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">Product description</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">HSN</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">Qty</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">Rate</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">Taxable value</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">GST</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {sale.items.map((item, index) => {
                  // Discount ke baad ka line amount: taxable + GST.
                  // Purani sales (tax data nahi) ke liye item.total hi dikhao.
                  const lineAmount =
                    item.taxableValue !== undefined
                      ? item.taxableValue + (item.cgst || 0) + (item.sgst || 0) + (item.igst || 0)
                      : item.total;

                  return (
                    <tr key={`${item.productId}-${index}`}>
                      <td className="border border-slate-300 px-2 py-2">{index + 1}</td>
                      <td className="border border-slate-300 px-2 py-2 min-w-32">
                        <p className="font-semibold">{item.productName}</p>
                        {Boolean(item.discount) && <p className="text-[9px] text-slate-500">Discount: {money(item.discount || 0, currencySymbol)}</p>}
                      </td>
                      <td className="border border-slate-300 px-2 py-2">{item.hsnCode || '—'}</td>
                      <td className="border border-slate-300 px-2 py-2 text-right">{item.quantity}</td>
                      <td className="border border-slate-300 px-2 py-2 text-right">{money(item.unitPrice, currencySymbol)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-right">{money(item.taxableValue ?? item.total, currencySymbol)}</td>
                      <td className="border border-slate-300 px-2 py-2 text-right">
                        {item.gstRate ? (
                          <span>
                            {item.gstRate}%
                            {Boolean(item.igst) && <span className="block text-[9px]">IGST {money(item.igst || 0, currencySymbol)}</span>}
                            {Boolean(item.cgst || item.sgst) && <span className="block text-[9px]">C/S {money((item.cgst || 0) + (item.sgst || 0), currencySymbol)}</span>}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-right font-semibold">{money(lineAmount, currencySymbol)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <section className="invoice-block flex flex-col sm:flex-row sm:justify-between gap-5 mt-5">
            <div className="sm:max-w-[55%]">
              <div className="border border-slate-200 rounded-lg p-3">
                <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Amount in words</h3>
                <p className="text-xs font-semibold">{amountInWords(sale.totalAmount)}</p>
              </div>
              <p className="text-[10px] text-slate-500 mt-3">
                {gstRegistered && hasTaxData
                  ? 'Prices are inclusive of GST. Tax values are calculated from the GST-inclusive selling prices.'
                  : gstRegistered
                    ? 'Tax breakdown was not recorded for this older sale.'
                    : 'Seller GSTIN was not provided; GST has not been applied to this invoice.'}
              </p>
            </div>
            <div className="w-full sm:max-w-xs text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-200">
                <span>Items total (incl. GST)</span>
                <span>{money(sale.subtotal, currencySymbol)}</span>
              </div>
              {sale.discount > 0 && (
                <div className="flex justify-between py-1.5 border-b border-slate-200 text-emerald-700">
                  <span>{sale.promoCode ? `Discount (${sale.promoCode})` : 'Discount'}</span>
                  <span>-{money(sale.discount, currencySymbol)}</span>
                </div>
              )}
              {gstRegistered && hasTaxData && (
                <>
                  <div className="flex justify-between py-1.5 border-b border-slate-200">
                    <span>Taxable value</span>
                    <span>{money(sale.taxableSubtotal ?? sale.totalAmount - sale.tax, currencySymbol)}</span>
                  </div>
                  {(sale.cgst || 0) > 0 && (
                    <div className="flex justify-between py-1.5 border-b border-slate-200">
                      <span>CGST</span><span>{money(sale.cgst || 0, currencySymbol)}</span>
                    </div>
                  )}
                  {(sale.sgst || 0) > 0 && (
                    <div className="flex justify-between py-1.5 border-b border-slate-200">
                      <span>SGST</span><span>{money(sale.sgst || 0, currencySymbol)}</span>
                    </div>
                  )}
                  {(sale.igst || 0) > 0 && (
                    <div className="flex justify-between py-1.5 border-b border-slate-200">
                      <span>IGST</span><span>{money(sale.igst || 0, currencySymbol)}</span>
                    </div>
                  )}
                </>
              )}
              <div className="flex justify-between py-2 mt-1 border-t-2 border-slate-800 text-sm font-black">
                <span>Invoice total</span>
                <span>{money(sale.totalAmount, currencySymbol)}</span>
              </div>
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>{paymentStatus}</span><span>{sale.paymentMethod}</span>
              </div>
            </div>
          </section>

          <footer className="invoice-block grid grid-cols-1 sm:grid-cols-2 gap-8 mt-10 pt-4 border-t border-slate-300 text-[10px] text-slate-500">
            <p>Thank you for your business.</p>
            <div className="sm:text-right">
              <p className="font-semibold text-slate-700">{storeName}</p>
              <p className="mt-8 border-t border-slate-400 pt-1 inline-block">Authorized signatory</p>
            </div>
          </footer>
        </article>
      </div>
    </div>
  );

  return createPortal(modal, portalNode);
};