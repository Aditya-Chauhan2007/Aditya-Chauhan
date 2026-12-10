# Clarify Firestore Security Specification

## 1. Data Invariants
1. **Private User Ownership**: A user document at `/users/{userId}` may only be read, created, or updated by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Identity Integrity**: `UserProfile.uid` must equal `request.auth.uid` and remain immutable after creation. `SavedTopic.ownerUid`, `PyqAttempt.ownerUid`, `StudyNote.ownerUid`, and `MockTest.ownerUid` must equal `request.auth.uid` and the parent `{userId}` path variable, and remain immutable after creation.
3. **Master Gate**: `/users/{userId}/topics/{topicId}`, `/users/{userId}/pyqAttempts/{attemptId}`, `/users/{userId}/studyNotes/{noteId}`, and `/users/{userId}/mockTests/{mockId}` documents cannot be created unless the parent `/users/{userId}` profile document exists and belongs to `request.auth.uid`.
4. **Strict Field Allowlisting**: None of the collections allow arbitrary shadow fields on `create` (`hasAll` + `hasOnly`) or `update` (`affectedKeys().hasOnly(...)`).
5. **Temporal Integrity**: `createdAt` (and `updatedAt` where applicable) must match `request.time` on creation; `createdAt` is immutable on update and `updatedAt` must match `request.time`.
6. **Verified Identity**: All read and write operations require `request.auth != null && request.auth.token.email_verified == true`.
7. **PII Isolation**: User email addresses stored in `/users/{userId}` are readable only by the owning user; cross-user reads and list scraping are denied.
8. **Bounded Payloads**: All strings, IDs, integers, numeric marking bounds (`positiveMarks`, `negativeMarks`, `durationMinutes`), and arrays (`stages`, `keyTerms`, `diagram.nodes`, `diagram.connections`, `videoScenes`, `questions`, `keyPoints`) enforce strict size caps to prevent resource exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated Read/Write**: Read `/users/u1` or write `/users/u1/topics/t1`, `/users/u1/pyqAttempts/a1`, `/users/u1/studyNotes/n1`, or `/users/u1/mockTests/m1` with `request.auth == null`.
2. **Unverified Email Write**: Write `/users/u1`, `/users/u1/pyqAttempts/a1`, `/users/u1/studyNotes/n1`, or `/users/u1/mockTests/m1` where `request.auth.token.email_verified == false`.
3. **Cross-User Profile Read (PII Leak)**: Authenticated user `u2` attempts `get` on `/users/u1`.
4. **Cross-User Subcollection Hijack**: Authenticated user `u2` creates `/users/u1/topics/t1`, `/users/u1/studyNotes/n1`, or `/users/u1/mockTests/m1` with `ownerUid: "u2"`.
5. **Identity Spoofing on Create**: User `u1` creates `/users/u1/mockTests/m1` with `ownerUid: "u2"`.
6. **Shadow Field Injection**: User `u1` creates `/users/u1` or `/users/u1/mockTests/m1` including an undeclared field `isAdmin: true`.
7. **Immortal Timestamp Tampering**: User `u1` updates `/users/u1/studyNotes/n1` and attempts to overwrite `createdAt` or set a fake past `updatedAt`.
8. **ID Poisoning**: User `u1` attempts to create `/users/u1/mockTests/bad$id!with*spaces` or a 300-character document ID.
9. **Search Count Tampering**: User `u1` updates `/users/u1` jumping `searchCount` from `2` to `9999` instead of `+1`.
10. **Unbounded Array / Value Poisoning**: User `u1` writes a `MockTest` with `durationMinutes: 9999`, negative `negativeMarks`, or `questions` exceeding `30` items.
11. **Orphaned Subcollection Write**: User `u1` attempts to create `/users/u1/mockTests/m1` before `/users/u1` exists.
12. **Cross-User List Scraping**: User `u2` attempts `list` on `/users/u1/topics`, `/users/u1/pyqAttempts`, `/users/u1/studyNotes`, or `/users/u1/mockTests` without `ownerUid == request.auth.uid`.

