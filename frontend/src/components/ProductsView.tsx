import React, { useEffect, useRef, useState } from 'react';
import {
  Package,
  Plus,
  Search,
  Filter,
  ArrowUpDown,
  Edit2,
  Trash2,
  QrCode,
  CheckCircle,
  XCircle,
  Tag,
  Building,
  Calendar,
  Layers,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import { Product } from '../types/index.ts';
import {
  createProductBarcodeReader,
  getBarcodeCaptureErrorMessage,
  getCameraErrorMessage
} from '../barcodeScanner.ts';

interface ProductsViewProps {
  products: Product[];
  currencySymbol: string;
  onAddProduct: (prod: Partial<Product>) => Promise<void>;
  onUpdateProduct: (id: string, prod: Partial<Product>) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onSelectProductForDemand?: (productId: string) => void;
  canEdit: boolean;
}

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  currencySymbol,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onSelectProductForDemand,
  canEdit
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'out' | 'low' | 'healthy'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'stock_asc' | 'stock_desc' | 'sales_desc' | 'margin_desc'>('sales_desc');

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [barcodeScannerActive, setBarcodeScannerActive] = useState(false);
  const [scannedBarcodeInput, setScannedBarcodeInput] = useState('');
  const [barcodeScanResult, setBarcodeScanResult] = useState<Product | null>(null);
  const [cameraScanOpen, setCameraScanOpen] = useState(false);
  const [cameraScanMessage, setCameraScanMessage] = useState('');
  const [capturingBarcode, setCapturingBarcode] = useState(false);
  const productScannerVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const barcodeReaderRef = useRef(createProductBarcodeReader());
  const productsRef = useRef(products);
  const canEditRef = useRef(canEdit);
  productsRef.current = products;
  canEditRef.current = canEdit;

  // Form State
  const [formName, setFormName] = useState('');
  const [formBarcode, setFormBarcode] = useState('');
  const [formCategory, setFormCategory] = useState('Mobile Phones');
  const [formSellingPrice, setFormSellingPrice] = useState<number>(50);
  const [formHsnCode, setFormHsnCode] = useState('');
  const [formGstRate, setFormGstRate] = useState<number>(18);
  const [formCurrentStock, setFormCurrentStock] = useState<number>(20);
  const [formShelfLocation, setFormShelfLocation] = useState('Aisle 1');
  const [formBatchNumber, setFormBatchNumber] = useState('');
  const [formExpiryDate, setFormExpiryDate] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Extract categories
  const categories = Array.from(new Set([
    'Mobile Phones',
    'Accessories',
    'Chargers & Cables',
    'Cases & Covers',
    'Screen Protectors',
    'Audio',
    'Power Banks',
    'Wearables',
    'Other',
    ...products.map((p) => p.category)
  ]));

  // Filter & Sort
  const filtered = products
    .filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.barcode.toLowerCase().includes(search.toLowerCase());
      const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
      let matchesStock = true;
      if (stockFilter === 'out') matchesStock = p.currentStock === 0;
      else if (stockFilter === 'low') matchesStock = p.currentStock > 0 && p.currentStock <= p.minStockLevel;
      else if (stockFilter === 'healthy') matchesStock = p.currentStock > p.minStockLevel;

      return matchesSearch && matchesCat && matchesStock;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'stock_asc') return a.currentStock - b.currentStock;
      if (sortBy === 'stock_desc') return b.currentStock - a.currentStock;
      if (sortBy === 'sales_desc') return b.unitsSold - a.unitsSold;
      if (sortBy === 'margin_desc') {
        const mA = a.sellingPrice > 0 ? (a.sellingPrice - a.purchasePrice) / a.sellingPrice : 0;
        const mB = b.sellingPrice > 0 ? (b.sellingPrice - b.purchasePrice) / b.sellingPrice : 0;
        return mB - mA;
      }
      return 0;
    });

  const openAddModal = () => {
    setEditingProduct(null);
    setFormName('');
    setFormBarcode('');
    setFormCategory('Mobile Phones');
    setFormSellingPrice(100);
    setFormHsnCode('');
    setFormGstRate(18);
    setFormCurrentStock(30);
    setFormShelfLocation('Aisle 1 - Bay A');
    setFormBatchNumber(`B-${new Date().getFullYear()}-01`);
    setFormExpiryDate('');
    setErrorMsg('');
    setShowAddModal(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setFormName(p.name);
    setFormBarcode(p.barcode);
    setFormCategory(p.category);
    setFormSellingPrice(p.sellingPrice);
    setFormHsnCode(p.hsnCode || '');
    setFormGstRate(p.gstRate ?? 18);
    setFormCurrentStock(p.currentStock);
    setFormShelfLocation(p.shelfLocation || '');
    setFormBatchNumber(p.batchNumber || '');
    setFormExpiryDate(p.expiryDate || '');
    setErrorMsg('');
    setShowAddModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);
    try {
      const payload: Partial<Product> = {
        name: formName,
        barcode: formBarcode.trim(),
        category: formCategory,
        sellingPrice: Number(formSellingPrice),
        hsnCode: formHsnCode.trim(),
        gstRate: Number(formGstRate),
        purchasePrice: editingProduct?.purchasePrice ?? Math.round(Number(formSellingPrice) * 0.7 * 100) / 100,
        currentStock: Number(formCurrentStock),
        shelfLocation: formShelfLocation,
        batchNumber: formBatchNumber,
        expiryDate: formExpiryDate
      };

      if (editingProduct) {
        await onUpdateProduct(editingProduct.id, payload);
      } else {
        await onAddProduct(payload);
      }
      setShowAddModal(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error saving product');
    } finally {
      setSaving(false);
    }
  };

  const handleSimulateScan = (barcodeToScan: string) => {
    const found = productsRef.current.find((p) => p.barcode.toLowerCase() === barcodeToScan.trim().toLowerCase());
    setBarcodeScanResult(found || null);
  };

  const stopProductScanner = () => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (productScannerVideoRef.current) productScannerVideoRef.current.srcObject = null;
  };

  const openAddModalWithBarcode = (barcode: string) => {
    openAddModal();
    setFormBarcode(barcode);
  };

  const handleCameraResult = (barcode: string) => {
    const found = productsRef.current.find((product) =>
      product.barcode.toLowerCase() === barcode.trim().toLowerCase()
    );
    setScannedBarcodeInput(barcode);
    setBarcodeScanResult(found || null);
    stopProductScanner();
    setCameraScanOpen(false);

    if (!found && canEditRef.current) {
      openAddModalWithBarcode(barcode);
      setBarcodeScannerActive(false);
    }
  };

  useEffect(() => {
    if (!cameraScanOpen) return;
    let active = true;
    const video = productScannerVideoRef.current;
    if (!video) {
      setCameraScanMessage('Camera preview is unavailable. Close the scanner and try again.');
      return;
    }

    setCameraScanMessage('Requesting camera access...');
    navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    }).then(async (stream) => {
      if (!active) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStreamRef.current = stream;
      video.srcObject = stream;
      await video.play();
      setCameraScanMessage('Camera ready. Center the barcode, then click Scan.');
    }).catch((error: unknown) => {
      if (active) setCameraScanMessage(getCameraErrorMessage(error));
    });

    return () => {
      active = false;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
      video.srcObject = null;
    };
  }, [cameraScanOpen]);

  const startProductScanner = () => {
    setCameraScanOpen(true);
    setCameraScanMessage('Requesting camera access...');
  };

  const captureProductBarcode = () => {
    const video = productScannerVideoRef.current;
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || capturingBarcode) {
      setCameraScanMessage('Wait for the camera preview, then click Scan.');
      return;
    }

    setCapturingBarcode(true);
    try {
      const result = barcodeReaderRef.current.decode(video);
      handleCameraResult(result.getText());
    } catch (error) {
      setCameraScanMessage(getBarcodeCaptureErrorMessage(error));
    } finally {
      setCapturingBarcode(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Package className="w-6 h-6 text-indigo-600" />
            Product & Inventory Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage your product catalog, pricing, stock levels, and shelf locations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Barcode Scan Trigger */}
          <button
            onClick={() => {
              const nextActive = !barcodeScannerActive;
              if (!nextActive) setCameraScanOpen(false);
              setBarcodeScannerActive(nextActive);
            }}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors flex items-center gap-1.5 border border-slate-200 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-indigo-600" />
            Scan / Search Barcode
          </button>

          {canEdit && (
            <button
              onClick={openAddModal}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          )}
        </div>
      </div>

      {/* Barcode Lookup Drawer */}
      {barcodeScannerActive && (
        <div className="p-4 rounded-2xl bg-slate-900 text-white shadow-xl border border-slate-800 animate-in fade-in">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-indigo-400" />
              <span className="text-sm font-bold">Barcode Lookup Scanner</span>
            </div>
            <button
              onClick={() => {
                setBarcodeScannerActive(false);
                setBarcodeScanResult(null);
              }}
              className="text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
            >
              Close ✕
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder="Scan or enter barcode..."
              value={scannedBarcodeInput}
              onChange={(e) => {
                setScannedBarcodeInput(e.target.value);
                handleSimulateScan(e.target.value);
              }}
              className="flex-1 px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs placeholder-slate-400 focus:outline-indigo-500 font-mono"
            />
            <button
              type="button"
              onClick={startProductScanner}
              className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <QrCode className="w-4 h-4" />
              Use Camera
            </button>
          </div>

          {cameraScanOpen && (
            <div className="mt-3 p-3 rounded-xl bg-slate-800 border border-slate-700">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold">Scan product barcode</span>
                <button
                  type="button"
                  onClick={() => {
                    stopProductScanner();
                    setCameraScanOpen(false);
                  }}
                  className="text-slate-400 hover:text-white"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </div>
              <video
                ref={productScannerVideoRef}
                className="w-full max-h-64 object-cover rounded-lg bg-black"
                muted
                playsInline
              />
              <p className="mt-2 text-[11px] text-slate-300">{cameraScanMessage}</p>
              <button
                type="button"
                onClick={captureProductBarcode}
                disabled={capturingBarcode}
                className="mt-2 w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                {capturingBarcode ? 'Scanning frame...' : 'Scan this frame'}
              </button>
            </div>
          )}

          {barcodeScanResult && (
            <div className="mt-3 p-3 rounded-xl bg-slate-800/80 border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{barcodeScanResult.image || '📦'}</span>
                <div>
                  <div className="text-sm font-bold text-white">{barcodeScanResult.name}</div>
                  <div className="text-xs text-slate-400 font-mono">
                    Barcode: {barcodeScanResult.barcode || 'Not set'} | Category: {barcodeScanResult.category} | Shelf:{' '}
                    {barcodeScanResult.shelfLocation || 'Main'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div>
                  <span className="text-slate-400">Price: </span>
                  <span className="font-bold text-emerald-400">
                    {currencySymbol}{barcodeScanResult.sellingPrice}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">Stock: </span>
                  <span className="font-black text-slate-200">
                    {barcodeScanResult.currentStock} units
                  </span>
                </div>
                {canEdit && (
                  <button
                    onClick={() => openEditModal(barcodeScanResult)}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-500 cursor-pointer"
                  >
                    Edit Product
                  </button>
                )}
              </div>
            </div>
          )}
          {!barcodeScanResult && scannedBarcodeInput.trim() && canEdit && (
            <div className="mt-3 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-amber-200">Barcode not found</div>
                <div className="text-[11px] text-slate-300">Add a new product using this scanned code.</div>
              </div>
              <button
                type="button"
                onClick={() => openAddModalWithBarcode(scannedBarcodeInput.trim())}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                Add Product
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search, Filter & Sort Controls */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search products by name, barcode, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500 focus:border-indigo-500"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-indigo-500"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {/* Stock Status Filter */}
          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as any)}
            className="px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-indigo-500"
          >
            <option value="all">All Stock Levels</option>
            <option value="out">Out of Stock (0)</option>
            <option value="low">Low Stock (≤ min)</option>
            <option value="healthy">Healthy Stock</option>
          </select>

          {/* Sort By */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-indigo-500"
          >
            <option value="sales_desc">Sort: Highest Sales Velocity</option>
            <option value="stock_asc">Sort: Stock: Low to High</option>
            <option value="stock_desc">Sort: Stock: High to Low</option>
            <option value="name">Sort: Product Name A-Z</option>
          </select>
        </div>
      </div>

      {/* Products Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Product & Barcode</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Selling Price</th>
                <th className="py-3 px-4">Stock on Hand</th>
                <th className="py-3 px-4">Units Sold</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No products match the selected criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((product) => {
                  return (
                    <tr key={product.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <span className="text-xl">{product.image || '📦'}</span>
                          <div>
                            <div className="font-bold text-slate-900 line-clamp-1">{product.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                              {product.barcode && <span>Barcode: {product.barcode}</span>}
                              {product.shelfLocation && (
                                <span className="text-indigo-600 font-sans">• {product.shelfLocation}</span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              HSN: {product.hsnCode || '—'} · GST: {product.gstRate ?? 18}%
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                          {product.category}
                        </span>
                      </td>

                      <td className="py-3 px-4 font-bold text-slate-900">
                        {currencySymbol}{product.sellingPrice.toLocaleString()}
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-800">{product.currentStock} units</span>
                      </td>

                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {product.unitsSold} units
                      </td>


                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {canEdit && (
                            <>
                              <button
                                onClick={() => openEditModal(product)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-indigo-600 transition-colors cursor-pointer"
                                title="Edit Product"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => {
                                  if (confirm(`Are you sure you want to delete ${product.name}?`)) {
                                    onDeleteProduct(product.id);
                                  }
                                }}
                                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                                title="Delete Product"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h2 className="text-base font-bold text-slate-900">
                {editingProduct ? 'Edit Product Details' : 'Add New Product'}
              </h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apple iPhone 15 Pro Max"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Barcode *</label>
                  <input
                    type="text"
                    required
                    placeholder="Scan or enter barcode"
                    value={formBarcode}
                    onChange={(e) => setFormBarcode(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category *</label>
                  <select
                    required
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                  >
                    {categories.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Selling Price ({currencySymbol}) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  required
                  value={formSellingPrice}
                  onChange={(e) => setFormSellingPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">HSN Code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    pattern="([0-9]{4}|[0-9]{6}|[0-9]{8})?"
                    title="Use a 4, 6, or 8 digit HSN code."
                    placeholder="Optional"
                    value={formHsnCode}
                    onChange={(e) => setFormHsnCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">GST Rate (%) *</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    required
                    value={formGstRate}
                    onChange={(e) => setFormGstRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Current Stock *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={formCurrentStock}
                  onChange={(e) => setFormCurrentStock(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Shelf Location</label>
                  <input
                    type="text"
                    placeholder="Aisle 2 - Bay B"
                    value={formShelfLocation}
                    onChange={(e) => setFormShelfLocation(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={formExpiryDate}
                    onChange={(e) => setFormExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
