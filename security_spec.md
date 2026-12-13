# Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity & Authentication Integrity**: Every operational record (`products`, `customers`, `suppliers`, `invoices`, `repairs`, `expenses`, `settings`) requires a verified Firebase user (`email_verified == true`) whose `users/{uid}` document is active (`isActive == true`) and assigned a valid staff role (`admin`, `manager`, `cashier`, `technician`, `accountant`).
2. **Anti-Self-Escalation**: A newly signed-in user without a matching `staff_invites` record (and not the bootstrap admin) can only create their `users/{uid}` document with `role == 'pending'`, `isActive == false`, and all 14 permission flags set to `false`.
3. **Immutable Ownership & Temporal Integrity**: `createdAt`, `createdBy` (or `cashierId` on invoices, `uid` on users) are locked after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
4. **Terminal State Locking**: Voided invoices (`status == 'voided'`) and finalized repair tickets (`status in ['delivered', 'cancelled']`) cannot be altered by non-admin staff.
5. **Strict Schema & Bounded Arrays**: Every collection enforces exact `keys().hasAll(...)` and `keys().hasOnly(...)` allowlists, explicit `.size()` bounds on all strings, and bounded arrays (`items <= 50`, `partsUsed <= 20`, `currencies <= 10`).
6. **PII Isolation**: `users` documents (containing staff emails) and `staff_invites` are readable only by the document owner or administrators with `users_manage`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Attempting `get` or `list` on `/products` or `/invoices` with `request.auth == null`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: User with `email: 'ma1989072@gmail.com'` but `email_verified: false` attempting admin write. Expected: `PERMISSION_DENIED`.
3. **Self-Privilege Escalation**: New user creating `/users/{uid}` with `role: 'admin'` and `isActive: true` without an invite. Expected: `PERMISSION_DENIED`.
4. **Pending User Data Scraping**: Active `pending` user (`isActive: false`) listing `/customers` or `/invoices`. Expected: `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Creating a product with an extra undocumented field `isFeatured: true`. Expected: `PERMISSION_DENIED`.
6. **Document ID Poisoning**: Creating `/products/bad$id..with.dots` or a 500-char ID. Expected: `PERMISSION_DENIED`.
7. **Cashier Price Tampering**: Cashier (`pos_create: true`, `inventory_edit: false`) updating `salePrice` or `costPrice` alongside `stock` on `/products/{id}`. Expected: `PERMISSION_DENIED`.
8. **Unauthorized Discount**: Cashier without `pos_discount` creating an invoice with `discountBase: 100`. Expected: `PERMISSION_DENIED`.
9. **Identity Spoofing on Invoice**: Cashier creating an invoice with `cashierId` set to another user's UID. Expected: `PERMISSION_DENIED`.
10. **Terminal State Bypass**: Non-admin technician modifying a repair ticket whose existing `status` is `'delivered'`. Expected: `PERMISSION_DENIED`.
11. **Temporal Timestamp Forgery**: Creating an expense with a backdated `createdAt` timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
12. **PII Directory Scraping**: A `cashier` attempting to `list` `/users` to harvest staff emails. Expected: `PERMISSION_DENIED`.
