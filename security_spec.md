# ZenthioniX Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: Every unspecified path is denied for both read and write (`match /{document=**} { allow read, write: if false; }`).
2. **Public Read Isolation**:
   - `/apps/{appId}`: Public callers may `get` or `list` only documents where `resource.data.published == true`. Draft apps (`published == false`) are strictly restricted to verified admins.
   - `/services/{serviceId}`: Public callers may `get` or `list` only documents where `resource.data.active == true`. Inactive services are admin-only.
   - `/guides/{guideId}`: Public callers may `get` or `list` only documents where `resource.data.published == true`. Draft guides (`published == false`) are strictly restricted to verified admins.
   - `/reviews/{reviewId}`: Public callers may `get` or `list` only documents where `resource.data.approved == true` (zero PII stored in this collection).
   - `/config/{configId}`: Only fixed public storefront config document IDs (`siteContent`, `contact`, `stage`, `servicesMeta`, `guidesMeta`) may be read via `get`; `list` is explicitly denied (`allow list: if false;`).
3. **PII Split-Collection Isolation**:
   - `/inquiries/{inquiryId}` contains private customer contact info (`contactValue`, `adminNote`, `targetScope`). Only verified admins (`isAdmin()`) may `get`, `list`, `update`, or `delete`. Public visitors may `create` new inquiries only when enforcing `status == 'new'`, `adminNote == ''`, `isPublic == false`, server timestamps (`request.time`), and strict length bounds.
   - Approved app/shop reviews are projected (stripped of email/contact/adminNote) into `/reviews/{reviewId}` solely by a verified admin.
   - Public order tracking reads only from `/orderStatus/{refCode}` via exact `get` lookup (`list` is strictly denied), storing zero PII (`status`, `stageLabel`, `itemSummary`, `trackingNote`, timestamps only).
   - Promo codes in `/coupons/{code}` allow single-doc `get` only when `active == true`, while `list` and writes are strictly admin-only.
4. **Admin-Only Mutations & No Self-Assigned Roles**:
   - `isAdmin()` requires `request.auth != null && request.auth.token.email_verified == true` AND either bootstrap email `zenthionixhelp@gmail.com` or verified membership in `/admins/{uid}`.
   - Non-admin users cannot `get`, `list`, `create`, `update`, or `delete` `/admins/{adminUid}` or mutate `/config/*`, `/services/*`, `/apps/*`, or `/reviews/*`.
5. **Strict Schema, Size Bounds & Temporal Integrity**:
   - Every string validates `.size()` bounds and allowlisted regexes (`slug`, `packageId`, `version`, `releaseDate`, `apkFileName`, `downloadFileName`, `sha256`, `iconUrl`, `externalApkUrl`).
   - All `createdAt` / `updatedAt` timestamps enforce `== request.time` on write and immutability of `createdAt` and `ownerId` on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Catalog Write**: Anonymous caller attempts `create /apps/evil-app` -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: Caller with `email: "zenthionixhelp@gmail.com"` and `email_verified: false` tries to write `/config/siteContent` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Escalation**: Standard signed-in user writes `/admins/{theirUid}` with `{ role: "admin" }` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: Admin writes `/services/audit` with undocumented extra key `priceOverride: 0` -> `PERMISSION_DENIED`.
5. **Draft App Scraping**: Public visitor runs `list /apps` without `where('published', '==', true)` -> `PERMISSION_DENIED`.
6. **Direct Draft Read**: Public visitor runs `get /apps/unreleased-draft` where `published == false` -> `PERMISSION_DENIED`.
7. **PII Inquiry Leak**: Public visitor or non-admin signed-in user runs `get /inquiries/{id}` or `list /inquiries` -> `PERMISSION_DENIED`.
8. **Auto-Approved Review Spoof**: Visitor creates `/inquiries/{id}` with `isPublic: true` or `status: 'replied'`, OR directly writes `/reviews/{id}` -> `PERMISSION_DENIED`.
9. **XSS / `javascript:` URL Injection**: Admin writes `/apps/{id}` with `iconUrl: "javascript:alert(1)"` or `externalApkUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
10. **Immutable Owner / CreatedAt Rewrite**: Admin updates `/services/{id}` or `/apps/{id}` modifying `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Backdated Timestamp Attack**: Caller submits client-fabricated `createdAt` or `updatedAt` instead of `request.time` -> `PERMISSION_DENIED`.
12. **Config Enumeration / Oversized Payload**: Public caller runs `list /config` OR admin sends a 50KB `title` in `/services/{id}` -> `PERMISSION_DENIED`.
