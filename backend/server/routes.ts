import { Router, Request, Response, RequestHandler } from 'express';
import { AccountBannedError, PersistenceError, PromoCodeError, store } from './store.ts';
import { Product } from '../../frontend/src/types/index.ts';
import { BillingCycle, PaymentSettings, SubscriptionPlan } from '../../frontend/src/types/index.ts';
import { timingSafeEqual } from 'crypto';
import {
  clearAdminAuthCookie,
  clearAuthCookie,
  issueAdminToken,
  issueAuthToken,
  requireAdminAuth,
  requireAuth,
  setAdminAuthCookie,
  setAuthCookie
} from './auth.ts';
import { INDIAN_GST_STATES } from '../../frontend/src/gst.ts';

export const apiRouter = Router();

const adminLoginAttempts = new Map<string, { count: number; resetAt: number; blockedUntil: number }>();
const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_LOGIN_MAX_ATTEMPTS = 5;

function matchesSecret(actual: string, expected: string): boolean {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

apiRouter.post('/admin/login', (req: Request, res: Response) => {
  const configuredUsername = process.env.ADMIN_USERNAME;
  const configuredPassword = process.env.ADMIN_PASSWORD;
  if (
    !configuredUsername ||
    !configuredPassword ||
    (process.env.NODE_ENV === 'production' && configuredPassword.length < 6)
  ) {
    return res.status(503).json({ error: 'Admin login is not securely configured.' });
  }

  const now = Date.now();
  for (const [ip, attempt] of adminLoginAttempts) {
    if (attempt.resetAt <= now && attempt.blockedUntil <= now) adminLoginAttempts.delete(ip);
  }
  const ip = req.ip || 'unknown';
  const attempts = adminLoginAttempts.get(ip);
  if (attempts && attempts.blockedUntil > now) {
    return res.status(429).json({ error: 'Too many login attempts. Try again in 15 minutes.' });
  }

  const { username, password } = req.body || {};
  const validInput = typeof username === 'string' && username.length <= 120 &&
    typeof password === 'string' && password.length <= 256;
  const validCredentials = validInput &&
    matchesSecret(username, configuredUsername) &&
    matchesSecret(password, configuredPassword);

  if (!validCredentials) {
    const updated = attempts && attempts.resetAt > now
      ? attempts
      : { count: 0, resetAt: now + ADMIN_LOGIN_WINDOW_MS, blockedUntil: 0 };
    updated.count += 1;
    if (updated.count >= ADMIN_LOGIN_MAX_ATTEMPTS) {
      updated.blockedUntil = now + ADMIN_LOGIN_WINDOW_MS;
    }
    adminLoginAttempts.set(ip, updated);
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  adminLoginAttempts.delete(ip);
  setAdminAuthCookie(res, issueAdminToken());
  res.json({ success: true });
});

apiRouter.post('/admin/logout', requireAdminAuth, (_req: Request, res: Response) => {
  clearAdminAuthCookie(res);
  res.json({ success: true });
});

apiRouter.get('/admin/overview', requireAdminAuth, (_req: Request, res: Response) => {
  res.json(store.getAdminOverview());
});

apiRouter.get('/admin/payment-settings', requireAdminAuth, (_req: Request, res: Response) => {
  res.json(store.getPaymentSettings());
});

apiRouter.put('/admin/payment-settings', requireAdminAuth, async (req: Request, res: Response) => {
  const { upiId, payeeName, prices } = req.body || {};
  const validUpiId = typeof upiId === 'string' &&
    (upiId === '' || /^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,50}$/.test(upiId.trim()));
  const validPayeeName = typeof payeeName === 'string' &&
    payeeName.trim().length > 0 &&
    payeeName.trim().length <= 80;
  const validPrice = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1000000;
  if (
    !validUpiId ||
    !validPayeeName ||
    !prices ||
    !validPrice(prices.pro?.monthly) ||
    !validPrice(prices.pro?.annual) ||
    !validPrice(prices.business?.monthly) ||
    !validPrice(prices.business?.annual)
  ) {
    return res.status(400).json({ error: 'Enter a valid UPI ID, payee name, and positive plan prices.' });
  }
  try {
    const settings = await store.updatePaymentSettings({
      upiId: upiId.trim(),
      payeeName: payeeName.trim(),
      prices: {
        pro: { monthly: prices.pro.monthly, annual: prices.pro.annual },
        business: { monthly: prices.business.monthly, annual: prices.business.annual }
      }
    } satisfies PaymentSettings);
    res.json(settings);
  } catch {
    res.status(500).json({ error: 'Could not save payment settings.' });
  }
});

apiRouter.get('/admin/activation-requests', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({ requests: store.getAdminActivationRequests() });
});

apiRouter.post('/admin/activation-requests/:id/review', requireAdminAuth, async (req: Request, res: Response) => {
  const { decision, note } = req.body || {};
  if (!['approved', 'rejected'].includes(decision) || (note !== undefined && typeof note !== 'string')) {
    return res.status(400).json({ error: 'Choose approve or reject and enter a valid note.' });
  }
  if (typeof note === 'string' && note.trim().length > 300) {
    return res.status(400).json({ error: 'Review note must be 300 characters or fewer.' });
  }
  try {
    await store.reviewActivationRequest(req.params.id, decision, typeof note === 'string' ? note : '');
    res.json({ success: true });
  } catch (error) {
    const statusCode = error instanceof PersistenceError ? 500 : 409;
    res.status(statusCode).json({ error: error instanceof Error ? error.message : 'Could not review activation request.' });
  }
});

apiRouter.post('/admin/users/:id/ban', requireAdminAuth, async (req: Request, res: Response) => {
  const { banned, reason } = req.body || {};
  if (typeof banned !== 'boolean' || (reason !== undefined && typeof reason !== 'string')) {
    return res.status(400).json({ error: 'A ban status and optional reason are required.' });
  }
  if (banned && (typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 200)) {
    return res.status(400).json({ error: 'A ban reason between 3 and 200 characters is required.' });
  }
  try {
    await store.setUserBanned(req.params.id, banned, typeof reason === 'string' ? reason : '');
    res.json({ success: true });
  } catch (error) {
    const statusCode = error instanceof PersistenceError ? 500 : 404;
    res.status(statusCode).json({ error: error instanceof Error ? error.message : 'Could not update user access.' });
  }
});

apiRouter.delete('/admin/businesses/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const deleted = await store.deleteBusiness(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Business account not found.' });
    res.json({ success: true });
  } catch (error) {
    const statusCode = error instanceof PersistenceError ? 500 : 404;
    res.status(statusCode).json({
      error: error instanceof Error ? error.message : 'Could not delete the business account.'
    });
  }
});

// AUTH & USERS
apiRouter.post('/auth/login', async (req: Request, res: Response) => {
  const { email, password } = req.body;
  try {
    const user = await store.loginUser(email || '', password || '');
    setAuthCookie(res, issueAuthToken(user));
    res.json({ success: true, user });
  } catch (error) {
    const isBanned = error instanceof AccountBannedError;
    res.status(isBanned ? 403 : 401).json({
      error: error instanceof Error ? error.message : 'Login failed',
      ...(isBanned ? { accountSuspended: true } : {})
    });
  }
});

apiRouter.post('/auth/register', async (req: Request, res: Response) => {
  const { name, email, password, storeName, storeCategory } = req.body;
  if (!name || !email || !password || !storeName || password.length < 6) {
    return res.status(400).json({ error: 'Name, email, store name and a 6+ character password are required' });
  }
  try {
    const user = await store.registerUser({ name, email, password, storeName, storeCategory: storeCategory || '' });
    setAuthCookie(res, issueAuthToken(user));
    res.status(201).json({ success: true, user });
  } catch (error) {
    const statusCode = error instanceof PersistenceError ? 500 : 409;
    res.status(statusCode).json({ error: error instanceof Error ? error.message : 'Registration failed' });
  }
});

apiRouter.post('/auth/logout', (req: Request, res: Response) => {
  clearAuthCookie(res);
  res.json({ success: true });
});

apiRouter.use(requireAuth);

const requireOwner: RequestHandler = (req, res, next) => {
  if (req.authUser?.role !== 'owner') {
    res.status(403).json({ error: 'Owner access required' });
    return;
  }
  next();
};

const requireInventoryManager: RequestHandler = (req, res, next) => {
  if (!['owner', 'manager'].includes(req.authUser?.role || '')) {
    res.status(403).json({ error: 'Owner or manager access required' });
    return;
  }
  next();
};

apiRouter.get('/auth/me', (req: Request, res: Response) => {
  res.json({ user: req.authUser });
});

// STORE PRESETS & INFO
apiRouter.get('/store/info', (req: Request, res: Response) => {
  res.json(store.getStoreInfo(req.authUser!.id));
});

apiRouter.put('/store/profile', requireOwner, async (req: Request, res: Response) => {
  const { name, category, address, gstNumber, ownerName, contactNumber, logoDataUrl } = req.body;
  if (
    typeof name !== 'string' || !name.trim() || name.trim().length > 100 ||
    (category !== undefined && (typeof category !== 'string' || category.trim().length > 100)) ||
    typeof address !== 'string' || address.trim().length > 300 ||
    typeof ownerName !== 'string' || !ownerName.trim() || ownerName.trim().length > 100 ||
    typeof gstNumber !== 'string' ||
    typeof contactNumber !== 'string' ||
    typeof logoDataUrl !== 'string'
  ) {
    return res.status(400).json({ error: 'Shop name, address, owner name, GSTIN, contact number, and logo fields are required.' });
  }

  const normalizedGstNumber = gstNumber.replace(/[\s-]/g, '').toUpperCase();
  if (normalizedGstNumber && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(normalizedGstNumber)) {
    return res.status(400).json({ error: 'GSTIN must match the 15-character format, or leave it blank if not registered.' });
  }
  const normalizedContactNumber = contactNumber.trim();
  if (normalizedContactNumber && !/^[+0-9][0-9\s()-]{6,19}$/.test(normalizedContactNumber)) {
    return res.status(400).json({ error: 'Enter a valid contact number.' });
  }
  if (
    logoDataUrl.length > 1_500_000 ||
    (logoDataUrl && !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(logoDataUrl))
  ) {
    return res.status(400).json({ error: 'Choose a PNG, JPEG, or WebP logo smaller than 1 MB.' });
  }

  try {
    const updatedProfile = await store.updateStoreProfile(req.authUser!.id, {
      name: name.trim(),
      ...(typeof category === 'string' ? { category: category.trim() } : {}),
      address: address.trim(),
      gstNumber: normalizedGstNumber,
      ownerName: ownerName.trim(),
      contactNumber: normalizedContactNumber,
      logoDataUrl
    });
    res.json(updatedProfile);
  } catch {
    console.error('Shop profile persistence failed.');
    res.status(500).json({ error: 'Could not save shop profile. Please try again.' });
  }
});

apiRouter.get('/staff', requireOwner, (req: Request, res: Response) => {
  res.json({ staff: store.getStaff(req.authUser!.id) });
});

apiRouter.post('/staff', requireOwner, async (req: Request, res: Response) => {
  const { name, email, password, role } = req.body;
  if (!['manager', 'cashier'].includes(role)) {
    return res.status(400).json({ error: 'Staff role must be manager or cashier.' });
  }
  try {
    const staff = await store.createStaff(req.authUser!.id, {
      name: typeof name === 'string' ? name : '',
      email: typeof email === 'string' ? email : '',
      password: typeof password === 'string' ? password : '',
      role
    });
    res.status(201).json({ success: true, staff });
  } catch (error) {
    const statusCode = error instanceof PersistenceError ? 500 : 400;
    res.status(statusCode).json({
      error: error instanceof Error ? error.message : 'Failed to add staff'
    });
  }
});

// PRODUCTS REST API
apiRouter.get('/products', (req: Request, res: Response) => {
  const { search, category, status, sortBy } = req.query;
  let products = [...store.getProducts(req.authUser!.id)];

  if (search && typeof search === 'string') {
    const q = search.toLowerCase().trim();
    products = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }

  if (category && typeof category === 'string' && category !== 'all') {
    products = products.filter((p) => p.category === category);
  }

  if (status && typeof status === 'string') {
    if (status === 'out') {
      products = products.filter((p) => p.currentStock === 0);
    } else if (status === 'low') {
      products = products.filter((p) => p.currentStock > 0 && p.currentStock <= p.minStockLevel);
    } else if (status === 'healthy') {
      products = products.filter((p) => p.currentStock > p.minStockLevel);
    }
  }

  if (sortBy && typeof sortBy === 'string') {
    if (sortBy === 'name') {
      products.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'stock_asc') {
      products.sort((a, b) => a.currentStock - b.currentStock);
    } else if (sortBy === 'stock_desc') {
      products.sort((a, b) => b.currentStock - a.currentStock);
    } else if (sortBy === 'sales_desc') {
      products.sort((a, b) => b.unitsSold - a.unitsSold);
    } else if (sortBy === 'margin_desc') {
      products.sort((a, b) => {
        const marginA = a.sellingPrice > 0 ? (a.sellingPrice - a.purchasePrice) / a.sellingPrice : 0;
        const marginB = b.sellingPrice > 0 ? (b.sellingPrice - b.purchasePrice) / b.sellingPrice : 0;
        return marginB - marginA;
      });
    }
  }

  res.json(products);
});

apiRouter.get('/products/barcode/:barcode', (req: Request, res: Response) => {
  const product = store.getProductByBarcode(req.authUser!.id, req.params.barcode);
  if (!product) {
    return res.status(404).json({ error: 'Product not found for barcode' });
  }
  res.json(product);
});

apiRouter.get('/products/:id', (req: Request, res: Response) => {
  const product = store.getProductById(req.authUser!.id, req.params.id);
  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }
  res.json(product);
});

apiRouter.post('/products', requireInventoryManager, async (req: Request, res: Response) => {
  try {
    const { name, barcode, category, sellingPrice, purchasePrice, currentStock, minStockLevel, shelfLocation, batchNumber, expiryDate, hsnCode, gstRate } = req.body;

    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120 ||
      sellingPrice === undefined || purchasePrice === undefined) {
      return res.status(400).json({ error: 'Name, selling price and purchase price are required' });
    }

    const normalizedBarcode = typeof barcode === 'string' ? barcode.trim() : '';
    if (!normalizedBarcode || normalizedBarcode.length > 128) {
      return res.status(400).json({ error: 'Barcode is required' });
    }
    const normalizedCategory = typeof category === 'string' && category.trim()
      ? category.trim()
      : 'General';
    const normalizedSellingPrice = Number(sellingPrice);
    const normalizedPurchasePrice = Number(purchasePrice);
    const normalizedCurrentStock = Number(currentStock ?? 0);
    const normalizedMinStockLevel = Number(minStockLevel ?? 10);
    if (!Number.isFinite(normalizedSellingPrice) || normalizedSellingPrice < 0 ||
      !Number.isFinite(normalizedPurchasePrice) || normalizedPurchasePrice < 0) {
      return res.status(400).json({ error: 'Prices must be valid non-negative numbers.' });
    }
    if (!Number.isInteger(normalizedCurrentStock) || normalizedCurrentStock < 0 ||
      !Number.isInteger(normalizedMinStockLevel) || normalizedMinStockLevel < 0) {
      return res.status(400).json({ error: 'Stock and minimum stock must be non-negative whole numbers.' });
    }
    const normalizedHsnCode = typeof hsnCode === 'string' ? hsnCode.trim() : '';
    const normalizedGstRate = gstRate === undefined ? 18 : Number(gstRate);
    if (normalizedHsnCode && !/^(?:\d{4}|\d{6}|\d{8})$/.test(normalizedHsnCode)) {
      return res.status(400).json({ error: 'HSN code must contain 4, 6, or 8 digits.' });
    }
    if (!Number.isFinite(normalizedGstRate) || normalizedGstRate < 0 || normalizedGstRate > 100) {
      return res.status(400).json({ error: 'GST rate must be between 0 and 100.' });
    }
    const existing = normalizedBarcode ? store.getProductByBarcode(req.authUser!.id, normalizedBarcode) : undefined;
    if (existing) {
      return res.status(400).json({ error: `A product with barcode "${normalizedBarcode}" already exists.` });
    }

    const newProduct = await store.createProduct(req.authUser!.id, {
      name: name.trim(),
      barcode: normalizedBarcode,
      category: normalizedCategory,
      sellingPrice: normalizedSellingPrice,
      hsnCode: normalizedHsnCode,
      gstRate: normalizedGstRate,
      purchasePrice: normalizedPurchasePrice,
      currentStock: normalizedCurrentStock,
      minStockLevel: normalizedMinStockLevel,
      shelfLocation,
      batchNumber,
      expiryDate,
      image: '📦'
    });

    res.status(201).json(newProduct);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.put('/products/:id', requireInventoryManager, async (req: Request, res: Response) => {
  try {
    const allowedFields = [
      'name', 'barcode', 'category', 'sellingPrice', 'purchasePrice',
      'currentStock', 'minStockLevel', 'shelfLocation', 'batchNumber',
      'expiryDate', 'hsnCode', 'gstRate'
    ];
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Product updates must be a JSON object.' });
    }
    const unknownField = Object.keys(req.body).find((field) => !allowedFields.includes(field));
    if (unknownField) {
      return res.status(400).json({ error: `Unsupported product field: ${unknownField}` });
    }
    const updates: Record<string, unknown> = { ...req.body };
    if ('name' in updates) {
      if (typeof updates.name !== 'string' || !updates.name.trim() || updates.name.trim().length > 120) {
        return res.status(400).json({ error: 'Product name is required and must be 120 characters or fewer.' });
      }
      updates.name = updates.name.trim();
    }
    if ('category' in updates) {
      if (typeof updates.category !== 'string' || updates.category.trim().length > 100) {
        return res.status(400).json({ error: 'Product category must be 100 characters or fewer.' });
      }
      updates.category = updates.category.trim() || 'General';
    }
    for (const field of ['sellingPrice', 'purchasePrice']) {
      if (field in updates) {
        const value = Number(updates[field]);
        if (!Number.isFinite(value) || value < 0) {
          return res.status(400).json({ error: 'Prices must be valid non-negative numbers.' });
        }
        updates[field] = value;
      }
    }
    for (const field of ['currentStock', 'minStockLevel']) {
      if (field in updates) {
        const value = Number(updates[field]);
        if (!Number.isInteger(value) || value < 0) {
          return res.status(400).json({ error: 'Stock and minimum stock must be non-negative whole numbers.' });
        }
        updates[field] = value;
      }
    }
    if ('hsnCode' in updates) {
      const normalizedHsnCode = typeof updates.hsnCode === 'string' ? updates.hsnCode.trim() : '';
      if (normalizedHsnCode && !/^(?:\d{4}|\d{6}|\d{8})$/.test(normalizedHsnCode)) {
        return res.status(400).json({ error: 'HSN code must contain 4, 6, or 8 digits.' });
      }
      updates.hsnCode = normalizedHsnCode;
    }
    if ('gstRate' in updates) {
      const normalizedGstRate = Number(updates.gstRate);
      if (!Number.isFinite(normalizedGstRate) || normalizedGstRate < 0 || normalizedGstRate > 100) {
        return res.status(400).json({ error: 'GST rate must be between 0 and 100.' });
      }
      updates.gstRate = normalizedGstRate;
    }
    if (typeof updates.barcode === 'string') {
      const normalizedBarcode = updates.barcode.trim();
      if (!normalizedBarcode || normalizedBarcode.length > 128) {
        return res.status(400).json({ error: 'Barcode is required' });
      }
      updates.barcode = normalizedBarcode;
      const existing = store.getProductByBarcode(req.authUser!.id, normalizedBarcode);
      if (existing && existing.id !== req.params.id) {
        return res.status(400).json({ error: `A product with barcode "${normalizedBarcode}" already exists.` });
      }
    }
    const updated = await store.updateProduct(req.authUser!.id, req.params.id, updates as Partial<Product>);
    if (!updated) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.delete('/products/:id', requireInventoryManager, async (req: Request, res: Response) => {
  try {
    const deleted = await store.deleteProduct(req.authUser!.id, req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json({ success: true, message: 'Product deleted' });
  } catch {
    res.status(500).json({ error: 'Could not save product changes to the database.' });
  }
});

// SALES REST API
apiRouter.get('/sales', (req: Request, res: Response) => {
  const sales = store.getSales(req.authUser!.id);
  res.json(sales);
});

apiRouter.post('/sales', async (req: Request, res: Response) => {
  try {
    const { items, discount, paymentMethod, customerName, customerPhone, customerAddress, customerState, customerStateCode, promoCode } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'At least one item is required for a sale.' });
    }
    if (
      typeof customerName !== 'string' || !customerName.trim() ||
      typeof customerPhone !== 'string' || !customerPhone.trim() ||
      typeof customerAddress !== 'string' || !customerAddress.trim()
    ) {
      return res.status(400).json({ error: 'Customer full name, phone number, and address are required.' });
    }
    if (!['Cash', 'UPI', 'Card', 'Credit'].includes(paymentMethod)) {
      return res.status(400).json({ error: 'Select a valid payment method.' });
    }
    const selectedState = INDIAN_GST_STATES.find((state) => state.code === customerStateCode);
    if (!selectedState || selectedState.name !== customerState) {
      return res.status(400).json({ error: 'Select a valid customer state / place of supply.' });
    }

    const result = await store.recordSale(req.authUser!.id, {
      items,
      discount: Number(discount || 0),
      promoCode,
      paymentMethod,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerAddress: customerAddress.trim(),
      customerState: selectedState.name,
      customerStateCode: selectedState.code,
      cashierName: req.authUser?.name
    });

    res.status(201).json(result);
  } catch (error: any) {
    const statusCode = error instanceof PersistenceError ? 500 : 400;
    res.status(statusCode).json({ error: error.message || 'Could not record sale.' });
  }
});

apiRouter.post('/promotions/validate', (req: Request, res: Response) => {
  try {
    const { code, items } = req.body;
    if (typeof code !== 'string' || !Array.isArray(items)) {
      return res.status(400).json({ error: 'Promo code and cart items are required.' });
    }
    res.json(store.validatePromoCode(req.authUser!.id, code, items));
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not validate promo code' });
  }
});

apiRouter.get('/promotions', requireOwner, (req: Request, res: Response) => {
  res.json(store.getPromoCodes(req.authUser!.id));
});

apiRouter.post('/promotions', requireOwner, async (req: Request, res: Response) => {
  const { discountType, discountValue, customCode } = req.body;
  const value = Number(discountValue);
  if (
    !['percentage', 'fixed'].includes(discountType) ||
    !Number.isFinite(value) ||
    value <= 0 ||
    (discountType === 'percentage' && value > 100) ||
    (customCode !== undefined && typeof customCode !== 'string')
  ) {
    return res.status(400).json({ error: 'Enter a valid discount type and value.' });
  }
  try {
    const promoCode = await store.createPromoCode(req.authUser!.id, discountType, value, customCode);
    res.status(201).json(promoCode);
  } catch (error) {
    const statusCode = error instanceof PromoCodeError ? error.statusCode : 500;
    res.status(statusCode).json({ error: error instanceof Error ? error.message : 'Could not create promo code' });
  }
});

apiRouter.delete('/promotions/:id', requireOwner, async (req: Request, res: Response) => {
  try {
    const deleted = await store.deletePromoCode(req.authUser!.id, req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Promo code not found' });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Could not save promo code changes to the database.' });
  }
});

// DASHBOARD & ANALYTICS REST API
apiRouter.get('/analytics/dashboard', (req: Request, res: Response) => {
  const metrics = store.getDashboardMetrics(req.authUser!.id);
  res.json(metrics);
});

apiRouter.get('/analytics/breakdowns', (req: Request, res: Response) => {
  const breakdowns = store.getAnalytics(req.authUser!.id);
  res.json(breakdowns);
});


// SUBSCRIPTION REST API
apiRouter.get('/subscription', (req: Request, res: Response) => {
  res.json(store.getSubscription(req.authUser!.id));
});

apiRouter.get('/payment-settings', (_req: Request, res: Response) => {
  res.json(store.getPaymentSettings());
});

apiRouter.get('/subscription/activation-requests', (req: Request, res: Response) => {
  res.json({ requests: store.getActivationRequests(req.authUser!.id) });
});

apiRouter.post('/subscription/activation-requests', requireOwner, async (req: Request, res: Response) => {
  const { plan, billingCycle, paymentReference, expectedAmount } = req.body || {};
  if (
    !['pro', 'business'].includes(plan) ||
    !['monthly', 'annual'].includes(billingCycle) ||
    typeof paymentReference !== 'string' ||
    typeof expectedAmount !== 'number'
  ) {
    return res.status(400).json({ error: 'Choose a paid plan and billing cycle, then enter the UPI transaction reference.' });
  }
  try {
    const request = await store.createActivationRequest(
      req.authUser!.id,
      plan as Exclude<SubscriptionPlan, 'free'>,
      billingCycle as BillingCycle,
      paymentReference,
      expectedAmount
    );
    res.status(201).json({ request });
  } catch (error) {
    const statusCode = error instanceof PersistenceError ? 500 : 409;
    res.status(statusCode).json({ error: error instanceof Error ? error.message : 'Could not submit activation request.' });
  }
});

apiRouter.post('/subscription/upgrade', requireOwner, async (req: Request, res: Response) => {
  const { plan } = req.body;
  if (!['free', 'pro', 'business'].includes(plan)) {
    return res.status(400).json({ error: 'Invalid plan' });
  }
  if (plan !== 'free') {
    return res.status(409).json({ error: 'Paid plans require payment and admin approval before activation.' });
  }
  try {
    const updated = await store.updateSubscriptionPlan(req.authUser!.id, plan);
    res.json({ success: true, subscription: updated });
  } catch (error) {
    const statusCode = error instanceof PersistenceError ? 500 : 409;
    res.status(statusCode).json({
      error: error instanceof PersistenceError
        ? 'Could not save subscription changes to the database.'
        : error instanceof Error ? error.message : 'Could not update subscription.'
    });
  }
});

// STRUCTURED REPORTS REST API
apiRouter.get('/reports/:type', requireInventoryManager, (req: Request, res: Response) => {
  const { type } = req.params;
  const userId = req.authUser!.id;
  const storeInfo = store.getStoreInfo(userId);
  const metrics = store.getDashboardMetrics(userId);
  const sales = store.getSales(userId);
  const products = store.getProducts(userId);
  const generatedAt = new Date().toISOString();

  if (type === 'daily_sales') {
    const today = new Date().toISOString().split('T')[0];
    const todaySales = sales.filter((s) => s.date === today);
    return res.json({
      title: 'Daily Sales & Settlement Report',
      period: today,
      generatedAt,
      summary: {
        totalRevenue: todaySales.reduce((acc, s) => acc + s.totalAmount, 0),
        transactionsCount: todaySales.length,
        averageBasketSize: todaySales.length > 0 ? todaySales.reduce((acc, s) => acc + s.totalAmount, 0) / todaySales.length : 0,
        currency: storeInfo.currencySymbol
      },
      records: todaySales
    });
  }

  if (type === 'inventory_valuation') {
    return res.json({
      title: 'Inventory Valuation & Asset Report',
      generatedAt,
      summary: {
        totalProducts: metrics.totalProducts,
        totalUnits: metrics.totalInventoryUnits,
        totalCostValue: metrics.totalInventoryValueCost,
        totalSellingValue: metrics.totalInventoryValueSelling,
        potentialProfit: metrics.potentialProfit,
        currency: storeInfo.currencySymbol
      },
      records: products.map((p) => ({
        id: p.id,
        barcode: p.barcode,
        name: p.name,
        category: p.category,
        stock: p.currentStock,
        unitCost: p.purchasePrice,
        unitSelling: p.sellingPrice,
        totalCost: p.currentStock * p.purchasePrice,
        totalSelling: p.currentStock * p.sellingPrice,
        marginPercent: p.sellingPrice > 0
          ? Math.round(((p.sellingPrice - p.purchasePrice) / p.sellingPrice) * 100)
          : 0
      }))
    });
  }

  res.status(400).json({ error: 'Unknown report type' });
});
