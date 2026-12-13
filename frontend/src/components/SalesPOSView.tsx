import React, { useEffect, useRef, useState } from 'react';
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CheckCircle,
  Receipt,
  User,
  CreditCard,
  Banknote,
  Smartphone,
  Search,
  AlertCircle,
  Clock,
  Printer,
  QrCode,
  X
} from 'lucide-react';
import { Product, SaleTransaction } from '../types/index.ts';
import { api } from '../api.ts';
import { INDIAN_GST_STATES } from '../gst.ts';
import {
  cameraConstraints,
  createProductBarcodeReader,
  getBarcodeCaptureErrorMessage,
  getCameraErrorMessage,
  isCameraSupported
} from '../barcodeScanner.ts';

interface SalesPOSViewProps {
  products: Product[];
  salesHistory: SaleTransaction[];
  currencySymbol: string;
  onRecordSale: (saleData: {
    items: { productId: string; quantity: number }[];
    discount?: number;
    paymentMethod: 'Cash' | 'UPI' | 'Card' | 'Credit';
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    customerState: string;
    customerStateCode: string;
    promoCode?: string;
  }) => Promise<SaleTransaction>;
  onViewReceipt: (sale: SaleTransaction) => void;
}

interface CartItem {
  product: Product;
  quantity: number;
}

// "0123" and "123" (and UPC-A vs EAN-13 with a leading zero) should match
const normalizeBarcode = (value: string) => value.trim().toLowerCase().replace(/^0+/, '');

export const SalesPOSView: React.FC<SalesPOSViewProps> = ({
  products,
  salesHistory,
  currencySymbol,
  onRecordSale,
  onViewReceipt
}) => {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'UPI' | 'Card' | 'Credit'>('UPI');
  const [discount, setDiscount] = useState<number>(0);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerStateCode, setCustomerStateCode] = useState('');
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discountAmount: number } | null>(null);
  const [validatingPromo, setValidatingPromo] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [justCompletedSale, setJustCompletedSale] = useState<SaleTransaction | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [capturingBarcode, setCapturingBarcode] = useState(false);
  const scannerVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const barcodeReaderRef = useRef<ReturnType<typeof createProductBarcodeReader> | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const productsRef = useRef(products);
  productsRef.current = products;

  // Create the reader once (not on every render)
  const getBarcodeReader = () => {
    if (!barcodeReaderRef.current) barcodeReaderRef.current = createProductBarcodeReader();
    return barcodeReaderRef.current;
  };

  // Decode the current video frame using ONE reusable canvas (no new canvas per frame)
  const decodeVideoFrame = (video: HTMLVideoElement) => {
    if (!scanCanvasRef.current) scanCanvasRef.current = document.createElement('canvas');
    const canvas = scanCanvasRef.current;
    const scale = Math.min(1, 1280 / video.videoWidth);
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is not available in this browser.');
    context.drawImage(video, 0, 0, width, height);
    return getBarcodeReader().decodeFromCanvas(canvas);
  };

  const categories = Array.from(new Set(products.map((p) => p.category)));

  const availableProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.barcode.toLowerCase().includes(search.toLowerCase());
    const matchesCat = categoryFilter === 'all' || p.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  const addToCart = (product: Product): boolean => {
    const currentProduct = productsRef.current.find((item) => item.id === product.id) || product;
    const existing = cart.find((item) => item.product.id === product.id);
    if (currentProduct.currentStock <= (existing?.quantity || 0)) {
      setErrorMessage(
        currentProduct.currentStock > 0
          ? `Only ${currentProduct.currentStock} units of "${currentProduct.name}" are in stock.`
          : `"${currentProduct.name}" is out of stock.`
      );
      return false;
    }

    setAppliedPromo(null);
    setPromoCodeInput('');
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: Math.min(item.quantity + 1, currentProduct.currentStock) }
            : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    setErrorMessage('');
    return true;
  };

  const handleScannedCode = (code: string) => {
    const cleanCode = code.trim();
    if (!cleanCode) return;
    const product = productsRef.current.find(
      (item) => item.barcode && normalizeBarcode(item.barcode) === normalizeBarcode(cleanCode)
    );

    if (!product) {
      setScanMessage(`No product found for barcode: ${cleanCode}`);
      setErrorMessage(`No product found for barcode ${cleanCode}`);
      return;
    }

    if (!addToCart(product)) {
      setScanMessage(`Cannot add more "${product.name}": stock limit reached.`);
      return;
    }
    setSearch(cleanCode);
    setScanMessage(`${product.name} added to bill`);
  };

  // Always points to the latest handleScannedCode, so the scan loop never uses stale cart/stock
  const handleScannedCodeRef = useRef(handleScannedCode);
  handleScannedCodeRef.current = handleScannedCode;

  const stopScanner = () => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (scannerVideoRef.current) scannerVideoRef.current.srcObject = null;
  };

  useEffect(() => {
    if (!scannerOpen) return;
    if (!isCameraSupported()) {
      setScanMessage(getCameraErrorMessage(new Error('Camera unavailable')));
      return;
    }
    let active = true;
    let timer: number | undefined;
    let lastCode = '';
    let lastTime = 0;
    const video = scannerVideoRef.current;
    if (!video) {
      setScanMessage('Camera preview is unavailable. Close the scanner and try again.');
      return;
    }

    setScanMessage('Requesting camera access...');
    navigator.mediaDevices.getUserMedia(cameraConstraints).then(async (stream) => {
      if (!active) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStreamRef.current = stream;
      video.srcObject = stream;
      await video.play();

      // Ask for continuous autofocus where the camera supports it (ignored otherwise)
      const [track] = stream.getVideoTracks();
      Promise.resolve((track as any)?.applyConstraints?.({ advanced: [{ focusMode: 'continuous' }] })).catch(() => {});

      if (!active) return;
      setScanMessage('Camera ready. Hold the barcode steady with some white space on both sides.');

      // Continuous scanning: try a frame every 200 ms
      timer = window.setInterval(() => {
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) return;
        try {
          const text = decodeVideoFrame(video).getText();
          const now = Date.now();
          // Ignore the same code for 2 seconds so one scan does not add the item twice
          if (text === lastCode && now - lastTime < 2000) return;
          lastCode = text;
          lastTime = now;
          handleScannedCodeRef.current(text);
        } catch {
          // No barcode in this frame, keep trying
        }
      }, 200);
    }).catch((error: unknown) => {
      if (active) setScanMessage(getCameraErrorMessage(error));
    });

    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
      video.srcObject = null;
    };
  }, [scannerOpen]);

  const startScanner = () => {
    if (!isCameraSupported()) {
      setScanMessage(getCameraErrorMessage(new Error('Camera unavailable')));
      return;
    }
    setScannerOpen(true);
    setScanMessage('Requesting camera access...');
  };

  // Manual fallback: try the current frame once
  const captureBarcode = () => {
    const video = scannerVideoRef.current;
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || capturingBarcode) {
      setScanMessage('Wait for the camera preview, then click Scan.');
      return;
    }

    setCapturingBarcode(true);
    try {
      const result = decodeVideoFrame(video);
      handleScannedCode(result.getText());
    } catch (error) {
      setScanMessage(getBarcodeCaptureErrorMessage(error));
    } finally {
      setCapturingBarcode(false);
    }
  };

  const closeScanner = () => {
    stopScanner();
    setScannerOpen(false);
  };

  const updateQuantity = (productId: string, delta: number) => {
    const product = productsRef.current.find((item) => item.id === productId);
    const currentCartItem = cart.find((item) => item.product.id === productId);
    const availableStock = product?.currentStock ?? currentCartItem?.product.currentStock ?? 0;
    if (delta > 0 && currentCartItem && currentCartItem.quantity >= availableStock) {
      setErrorMessage(
        availableStock > 0
          ? `Only ${availableStock} units of "${currentCartItem.product.name}" are in stock.`
          : `"${currentCartItem.product.name}" is out of stock.`
      );
      return;
    }

    setAppliedPromo(null);
    setPromoCodeInput('');
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            return { ...item, quantity: Math.min(newQty, availableStock) };
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
    setErrorMessage('');
  };

  const removeFromCart = (productId: string) => {
    setAppliedPromo(null);
    setPromoCodeInput('');
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const subtotal = cart.reduce((acc, item) => acc + item.product.sellingPrice * item.quantity, 0);
  const effectiveDiscount = appliedPromo?.discountAmount ?? discount;
  const totalAmount = Math.max(0, subtotal - effectiveDiscount);

  const handleApplyPromo = async () => {
    if (!promoCodeInput.trim()) {
      setErrorMessage('Enter a promo code first.');
      return;
    }
    setValidatingPromo(true);
    setErrorMessage('');
    try {
      const promo = await api.validatePromoCode(
        promoCodeInput.trim(),
        cart.map(({ product, quantity }) => ({ productId: product.id, quantity }))
      );
      setAppliedPromo({ code: promo.code, discountAmount: promo.discountAmount });
      setPromoCodeInput(promo.code);
      setDiscount(0);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Invalid promo code');
    } finally {
      setValidatingPromo(false);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    const insufficientStockItem = cart.find((item) => {
      const currentProduct = productsRef.current.find((product) => product.id === item.product.id);
      return item.quantity > (currentProduct?.currentStock ?? item.product.currentStock);
    });
    if (insufficientStockItem) {
      const currentProduct = productsRef.current.find((product) => product.id === insufficientStockItem.product.id);
      setErrorMessage(
        `Only ${currentProduct?.currentStock ?? insufficientStockItem.product.currentStock} units of "${insufficientStockItem.product.name}" are in stock.`
      );
      return;
    }
    if (promoCodeInput.trim() && !appliedPromo) {
      setErrorMessage('Apply the promo code or clear it before generating the bill.');
      return;
    }
    const customerState = INDIAN_GST_STATES.find((state) => state.code === customerStateCode);
    if (!customerName.trim() || !customerPhone.trim() || !customerAddress.trim() || !customerState) {
      setErrorMessage('Enter the customer full name, phone number, address, and state to generate the bill.');
      return;
    }
    setErrorMessage('');
    setIsProcessing(true);

    try {
      const sale = await onRecordSale({
        items: cart.map((c) => ({
          productId: c.product.id,
          quantity: c.quantity
        })),
        discount,
        promoCode: appliedPromo?.code,
        paymentMethod,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        customerState: customerState.name,
        customerStateCode: customerState.code
      });

      // Reset cart
      setCart([]);
      setDiscount(0);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      setCustomerStateCode('');
      setPromoCodeInput('');
      setAppliedPromo(null);
      setJustCompletedSale(sale);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to record sale');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-indigo-600" />
            Billing & Checkout
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Real-time stock deduction, demand engine updates, and receipt printing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Inventory Auto-Sync
          </span>
        </div>
      </div>

      {justCompletedSale && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-emerald-900">
                Sale Recorded Successfully! (Invoice #{justCompletedSale.invoiceNo})
              </div>
              <div className="text-[11px] text-emerald-700">
                Inventory deducted atomically. Daily sales analytics and demand velocity recalibrated.
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              onViewReceipt(justCompletedSale);
              setJustCompletedSale(null);
            }}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Receipt
          </button>
        </div>
      )}

      {/* POS Grid: Catalog on Left, Register Cart on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Product Selection (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Search & Category Pills */}
          <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search product name or scan barcode..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleScannedCode(search);
                  }}
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={startScanner}
                className="shrink-0 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <QrCode className="w-4 h-4" />
                Scan
              </button>
            </div>

            {scannerOpen && (
              <div className="rounded-xl bg-slate-950 p-3 text-white">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold">Scan barcode</span>
                  <button type="button" onClick={closeScanner} className="p-1 text-slate-300 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <video
                  ref={scannerVideoRef}
                  className="w-full h-48 object-cover rounded-lg bg-black"
                  autoPlay
                  muted
                  playsInline
                />
                <p className="mt-2 text-[11px] text-slate-300">{scanMessage}</p>
                <button
                  type="button"
                  onClick={captureBarcode}
                  disabled={capturingBarcode}
                  className="mt-2 w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {capturingBarcode ? 'Scanning frame...' : 'Scan this frame'}
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategoryFilter(c)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    categoryFilter === c
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Product Cards Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[560px] overflow-y-auto pr-1">
            {availableProducts.map((p) => {
              const inCart = cart.find((it) => it.product.id === p.id);
              const addDisabled = p.currentStock <= (inCart?.quantity || 0);

              return (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  disabled={addDisabled}
                  className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all relative ${
                    addDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                  } ${
                    inCart
                      ? 'bg-indigo-50/60 border-indigo-300 ring-2 ring-indigo-500/20'
                      : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-xs'
                  }`}
                >
                  {inCart && (
                    <span className="absolute top-2 right-2 bg-indigo-600 text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center">
                      {inCart.quantity}
                    </span>
                  )}
                  <div>
                    <div className="text-2xl mb-1">{p.image || '📦'}</div>
                    <div className="text-xs font-bold text-slate-900 line-clamp-1">{p.name}</div>
                    {p.barcode && <div className="text-[10px] text-slate-400 font-mono">{p.barcode}</div>}
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900">
                      {currencySymbol}{p.sellingPrice}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">Stock: {p.currentStock}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Checkout Register Cart (5 Cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900">Current Order Register</h2>
              </div>
              <span className="text-xs font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                {cart.reduce((a, b) => a + b.quantity, 0)} Items
              </span>
            </div>

            {errorMessage && (
              <div className="p-3 mb-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Cart Items List */}
            {cart.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <ShoppingCart className="w-10 h-10 mx-auto text-slate-300 mb-2 stroke-1" />
                <p className="text-xs font-medium">Cart is empty.</p>
                <p className="text-[11px] text-slate-400">Click any product on the left to add.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[220px] overflow-y-auto mb-4 pr-1">
                {cart.map((item) => (
                  <div key={item.product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {item.product.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {currencySymbol}{item.product.sellingPrice} each
                      </div>
                    </div>

                    {/* Quantity Stepper */}
                    <div className="flex items-center gap-1.5 bg-slate-100 rounded-lg p-0.5">
                      <button
                        onClick={() => updateQuantity(item.product.id, -1)}
                        className="w-6 h-6 rounded bg-white hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold text-slate-900">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(item.product.id, 1)}
                        disabled={item.quantity >= (products.find((product) => product.id === item.product.id)?.currentStock ?? item.product.currentStock)}
                        className="w-6 h-6 rounded bg-white hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="text-xs font-bold text-slate-900 text-right w-16">
                      {currencySymbol}{item.product.sellingPrice * item.quantity}
                    </div>

                    <button
                      onClick={() => removeFromCart(item.product.id)}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Customer & Discount Controls */}
            {cart.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Full name *"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Phone number *"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                  />
                </div>
                <select
                  required
                  value={customerStateCode}
                  onChange={(e) => setCustomerStateCode(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-indigo-500"
                >
                  <option value="">Select customer state / place of supply *</option>
                  {INDIAN_GST_STATES.map((state) => (
                    <option key={state.code} value={state.code}>{state.name}</option>
                  ))}
                </select>
                <textarea
                  required
                  placeholder="Customer address *"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  rows={2}
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500 resize-y"
                />

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 font-medium">Promo code:</span>
                  <input
                    type="text"
                    placeholder="Enter code"
                    value={promoCodeInput}
                    disabled={Boolean(appliedPromo) || validatingPromo}
                    onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                    className="min-w-0 flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-indigo-500 disabled:bg-slate-100"
                  />
                  {appliedPromo ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromo(null);
                        setPromoCodeInput('');
                      }}
                      className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      disabled={validatingPromo}
                      className="px-2.5 py-1.5 text-xs font-bold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {validatingPromo ? 'Checking...' : 'Apply'}
                    </button>
                  )}
                </div>
                {appliedPromo && (
                  <div className="text-[11px] font-semibold text-emerald-700">
                    {appliedPromo.code} applied: -{currencySymbol}{appliedPromo.discountAmount.toLocaleString()}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 font-medium">Discount ({currencySymbol}):</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={discount || ''}
                    disabled={Boolean(appliedPromo)}
                    onChange={(e) => setDiscount(Number(e.target.value))}
                    className="w-24 px-2.5 py-1 text-xs rounded-lg border border-slate-200 focus:outline-indigo-500 font-bold disabled:bg-slate-100"
                  />
                </div>

                {/* Payment Method Selector */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'UPI', label: 'UPI / QR', icon: Smartphone },
                      { id: 'Cash', label: 'Cash', icon: Banknote },
                      { id: 'Card', label: 'Card', icon: CreditCard },
                      { id: 'Credit', label: 'Khata', icon: User }
                    ].map((m) => {
                      const Icon = m.icon;
                      const active = paymentMethod === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPaymentMethod(m.id as any)}
                          className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Cart Totals & Checkout Button */}
          {cart.length > 0 && (
            <div className="pt-4 border-t border-slate-100 mt-4 space-y-3">
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal:</span>
                  <span>{currencySymbol}{subtotal.toLocaleString()}</span>
                </div>
                {effectiveDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-medium">
                    <span>{appliedPromo ? 'Promo Discount:' : 'Discount:'}</span>
                    <span>-{currencySymbol}{effectiveDiscount.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black text-slate-900 pt-1 border-t border-slate-100">
                  <span>Total Due:</span>
                  <span className="text-base text-indigo-600">
                    {currencySymbol}{totalAmount.toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                disabled={isProcessing || validatingPromo}
                onClick={handleCheckout}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-extrabold text-sm shadow-md shadow-indigo-100 transition-all cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? 'Generating Bill...' : `Generate Bill • ${currencySymbol}${totalAmount.toLocaleString()}`}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Recent Sales Log */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">Recent Completed Transactions</h2>
          </div>
          <span className="text-xs text-slate-500">{salesHistory.length} total logged</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Invoice No</th>
                <th className="py-2.5 px-3">Date & Time</th>
                <th className="py-2.5 px-3">Items</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Payment</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {salesHistory.slice(0, 6).map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                    {s.invoiceNo}
                  </td>
                  <td className="py-2.5 px-3 text-slate-500">
                    {s.date}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="font-semibold text-slate-900">
                      {s.items.reduce((a, b) => a + b.quantity, 0)} units
                    </span>{' '}
                    <span className="text-slate-400">({s.items.map((i) => i.productName).join(', ')})</span>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-700">
                    {s.customerName || 'Walk-in'}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                      {s.paymentMethod}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-900">
                    {currencySymbol}{s.totalAmount.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      onClick={() => onViewReceipt(s)}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-indigo-50 text-indigo-600 font-bold text-[11px] cursor-pointer"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};