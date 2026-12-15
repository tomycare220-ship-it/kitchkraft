# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. All Firestore documents are denied by default via global catch-all `match /{document=**} { allow read, write: if false; }`.
2. Every write requires verified authentication (`request.auth != null && request.auth.token.email_verified == true`).
3. Every single-document path ID (`userId`, `docId`, `noteId`) is validated with `isValidId(id)` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`).
4. PII (`email`, `photoURL`) is strictly isolated in `/users/{userId}/private/{docId}` (`docId == 'info'`) and readable/writable only by the owner (`request.auth.uid == userId`) or verified admin.
5. Subcollection `/users/{userId}/studioNotes/{noteId}` enforces the Master Gate (`exists(/databases/$(database)/documents/users/$(userId))`) on creates/updates and enforces `resource.data.uid == request.auth.uid` on `allow list`.
6. Every string field is strictly length-bounded matching `firebase-blueprint.json`, every timestamp enforces `request.time`, and immutable fields (`uid`, `createdAt`) cannot be mutated on update.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Rejected)
1. Unauthenticated read of `/users/u1/private/info`.
2. Unverified email user (`email_verified: false`) writing `/users/u1`.
3. Cross-tenant read: user `u2` reading `/users/u1/private/info`.
4. Cross-tenant list: user `u2` listing `/users/u1/studioNotes`.
5. Identity spoofing: user `u1` creating `/users/u1/studioNotes/n1` with `uid: "u2"`.
6. Shadow field injection: user `u1` creating `/users/u1` with extra field `isAdmin: true`.
7. Update-gap privilege escalation: user `u1` updating `/users/u1` with `role: "admin"`.
8. Immutable timestamp forgery: user `u1` creating `/users/u1/studioNotes/n1` with client-supplied past `createdAt`.
9. Immutable field overwrite: user `u1` mutating `createdAt` or `uid` on `/users/u1/studioNotes/n1`.
10. Resource poisoning: creating a document with 2KB `noteId` or 500-char `title` (`maxLength: 140`).
11. Enum violation: creating a `studioNote` with `category: "arbitrary"`.
12. Orphan subcollection write: creating `/users/u1/studioNotes/n1` when parent `/users/u1` does not exist.
