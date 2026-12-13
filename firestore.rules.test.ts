/**
 * Phase 0 Security Rules Verification Spec
 * Documents expected PERMISSION_DENIED outcomes for the Dirty Dozen payloads
 * against firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: {
    uid: string | null;
    email?: string;
    email_verified?: boolean;
    role?: string;
  };
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read on Products',
    operation: 'list',
    path: '/products',
    actor: { uid: null },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Admin Spoof',
    operation: 'create',
    path: '/settings/store',
    actor: { uid: 'attacker1', email: 'ma1989072@gmail.com', email_verified: false },
    payload: { storeName: 'Hijacked' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Assigned Admin Role on Signup',
    operation: 'create',
    path: '/users/attacker2',
    actor: { uid: 'attacker2', email: 'rogue@example.com', email_verified: true },
    payload: { uid: 'attacker2', role: 'admin', isActive: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Pending User Listing Customers',
    operation: 'list',
    path: '/customers',
    actor: { uid: 'pending1', email: 'wait@example.com', email_verified: true, role: 'pending' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Ghost Field Injection on Product',
    operation: 'create',
    path: '/products/prod1',
    actor: { uid: 'admin1', email: 'ma1989072@gmail.com', email_verified: true, role: 'admin' },
    payload: { sku: 'IP15', name: 'iPhone 15', ghostField: 'malicious' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Invalid Document ID Poisoning',
    operation: 'create',
    path: '/products/invalid.id$123',
    actor: { uid: 'admin1', email: 'ma1989072@gmail.com', email_verified: true, role: 'admin' },
    payload: { sku: 'IP15', name: 'iPhone 15' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Cashier Tampering Product Sale Price',
    operation: 'update',
    path: '/products/prod1',
    actor: { uid: 'cashier1', email: 'cashier@shop.com', email_verified: true, role: 'cashier' },
    payload: { stock: 4, salePrice: 1 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unauthorized Discount on Invoice',
    operation: 'create',
    path: '/invoices/inv1',
    actor: { uid: 'cashier1', email: 'cashier@shop.com', email_verified: true, role: 'cashier' },
    payload: { discountBase: 500, cashierId: 'cashier1' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Invoice Cashier ID Spoofing',
    operation: 'create',
    path: '/invoices/inv2',
    actor: { uid: 'cashier1', email: 'cashier@shop.com', email_verified: true, role: 'cashier' },
    payload: { cashierId: 'other_uid', discountBase: 0 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Non-Admin Modifying Delivered Repair Ticket',
    operation: 'update',
    path: '/repairs/rep1',
    actor: { uid: 'tech1', email: 'tech@shop.com', email_verified: true, role: 'technician' },
    payload: { status: 'repairing', laborFeeBase: 0 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Timestamp Forgery on Expense Creation',
    operation: 'create',
    path: '/expenses/exp1',
    actor: { uid: 'acc1', email: 'acc@shop.com', email_verified: true, role: 'accountant' },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cashier Scraping Staff Users Collection',
    operation: 'list',
    path: '/users',
    actor: { uid: 'cashier1', email: 'cashier@shop.com', email_verified: true, role: 'cashier' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];
