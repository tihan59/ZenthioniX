# ZenthioniX Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: Every unspecified path is denied for both read and write.
2. **Public Read Isolation**: Unauthenticated or non-admin callers may only `get` or `list` documents in `/apps/{appId}` where `resource.data.published == true`. Draft apps (`published == false`) are strictly visible to verified admins.
3. **Admin-Only Catalog Mutations**: Only a verified studio admin (`request.auth.token.email == 'zenthionixhelp@gmail.com' && request.auth.token.email_verified == true` OR a verified user listed in `/admins/{uid}`) may `create`, `update`, or `delete` documents in `/apps/{appId}`.
4. **No Self-Assigned Admin Roles**: Non-admin users cannot create, update, or delete `/admins/{adminUid}` or list the admin roster.
5. **Strict Schema & Size Bounds**: Every string field enforces explicit `.size()` bounds, regex patterns (`slug`, `packageId`, `version`, `releaseDate`, `apkFileName`, `downloadFileName`), enum allowlists (`category`, `accentColor`), and strict key allowlists (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update).
6. **Immutability & Temporal Integrity**: `ownerId` and `createdAt` are immutable after creation. `createdAt == request.time` on create and `updatedAt == request.time` on update.
7. **Path Variable Hardening**: Single-document operations validate `isValidId(appId)` / `isValidId(adminUid)` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Anonymous caller tries `create /apps/evil-app` -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: Caller with `email: "zenthionixhelp@gmail.com"` and `email_verified: false` tries to create `/apps/spoof` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Escalation**: Standard verified user writes `/admins/{theirUid}` with `{ role: "admin" }` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: Admin creates `/apps/faizo` with extra undocumented field `isVerified: true` -> `PERMISSION_DENIED`.
5. **Draft App Scraping**: Public visitor runs `list /apps` without `where('published', '==', true)` when a draft doc exists -> `PERMISSION_DENIED`.
6. **Direct Draft Read**: Public visitor runs `get /apps/unreleased-draft` where `published == false` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Admin creates `/apps/` with a 300-character or path-traversal ID (`../etc`) -> `PERMISSION_DENIED`.
8. **Backdated Timestamp Attack**: Admin creates `/apps/demo` with client-supplied `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Owner Rewrite**: Admin updates `/apps/faizo` trying to modify `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
10. **Non-APK Extension Bypass**: Admin creates `/apps/bad` with `apkFileName: "payload.exe"` -> `PERMISSION_DENIED`.
11. **Oversized String DoW Attack**: Admin updates `/apps/faizo` with a 50KB `description` string -> `PERMISSION_DENIED`.
12. **Admin Roster Enumeration**: Signed-in non-admin runs `list /admins` or `get /admins/otherUid` -> `PERMISSION_DENIED`.
