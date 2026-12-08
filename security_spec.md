# VEXORA Templates Community — Security Specification

## 1. Data Invariants
1. A public `CreatorProfile` at `/profiles/{uid}` never stores PII (`email`) and may only be created by the verified account owner (`request.auth.uid == uid`) with zeroed initial counters (`followersCount == 0`, `followingCount == 0`, `templatesCount == 0`).
2. Private PII (`email`, `termsAcceptedAt`, `privacyAcceptedAt`, `notificationPrefs`, `recentWatchedIds`, `recentUsedIds`) lives strictly at `/users/{uid}/private/account` and is readable/writable only by `request.auth.uid == uid`.
3. A `CommunityTemplate` at `/templates/{templateId}` can only be created by an authenticated, email-verified user with `creatorId == request.auth.uid` and zeroed engagement counters (`likesCount == 0`, `commentsCount == 0`, `usageCount == 0`, `favoritesCount == 0`).
4. Private templates (`visibility == 'private'`) are unreadable and un-listable by anyone except their `creatorId` or an authorized admin.
5. `TemplateLike` documents at `/templates/{templateId}/likes/{userId}` and `CommentLike` documents enforce `userId == request.auth.uid`, preventing duplicate likes per account and validating atomic counter increments/decrements via `getAfter`.
6. `TemplateComment` documents require a verified parent template (`exists(/databases/.../templates/{templateId})`), enforce `authorId == request.auth.uid`, and allow deletion only by the comment author, parent template creator, or admin.
7. `CreatorFollow` documents enforce `followId == request.auth.uid + '_' + creatorId`, preventing self-follows and unauthorized unfollows.
8. `UserNotification` documents are readable and deletable strictly by `recipientId == request.auth.uid`.
9. `ContentReport` documents are write-only for verified reporters and readable/triagable only by admins.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Template Create**: Setting `creatorId` to another user's UID (`"other_uid"`).
2. **Inflated Initial Counters**: Creating a template with `likesCount: 9999` or `usageCount: 500`.
3. **Shadow Ghost Field Injection**: Creating a profile or template with an unallowed key (`isVerified: true`, `isAdmin: true`).
4. **Unverified Email Community Write**: Creating a template or comment when `request.auth.token.email_verified == false`.
5. **PII Leak Attempt**: Reading `/users/{otherUid}/private/account` while signed in as `{attackerUid}`.
6. **Unauthorized Private Template Read/List**: Reading or listing `/templates` where `visibility == 'private'` and `creatorId != request.auth.uid`.
7. **Duplicate / Spoofed Like**: Writing `/templates/{id}/likes/{victimUid}` as `{attackerUid}`.
8. **Counter Desync Attack**: Incrementing `templates/{id}.likesCount` by `+100` instead of `+1`, or without creating the matching `likes/{uid}` document.
9. **Unauthorized Comment Deletion**: Deleting another user's comment on a template you do not own.
10. **Comment Pin Escalation**: Pinning a comment on a template when `request.auth.uid != template.creatorId`.
11. **Oversized String / Resource Poisoning**: Injecting a 2KB document ID or 10KB `text` field on a comment.
12. **Timestamp Backdating / Tampering**: Creating or updating a template with a client-forged `createdAt` or `updatedAt != request.time`.
