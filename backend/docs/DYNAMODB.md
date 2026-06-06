# DynamoDB schema — P2P Chat

All tables use **on-demand** billing and **PITR** enabled.

## P2PChat-UsersTable

| Key | Type | Notes |
|-----|------|--------|
| **PK** `userId` | String | UUID |

**GSI `ByUsername`**

| Key | Type |
|-----|------|
| **PK** `username` | String (lowercase, unique) |

| Attribute | Type | Auth / API |
|-----------|------|------------|
| `userId` | String | PK |
| `username` | String | GSI PK; `^[a-z0-9_]{3,32}$` |
| `displayName` | String | Public |
| `passwordHash` | String | bcrypt cost 10; **never** returned by API |
| `avatarColor` | String | Hex color |
| `isOnline` | Boolean | Presence |
| `lastSeen` | String | ISO 8601 |
| `createdAt` | String | ISO 8601 |

**Access patterns**

- Register / login: `Query` on `ByUsername` with `username = :u`
- `getMe`: `GetItem` on `userId`
- `searchUsers`: `Scan` + `begins_with(username, :q)` (dev scale)

---

## P2PChat-ConversationsTable

| Key | Type | Notes |
|-----|------|--------|
| **PK** `conversationId` | String | UUID |
| **SK** `participantUserId` | String | One row per participant (inbox projection) |

**GSI `ByParticipant`**

| Key | Type |
|-----|------|
| **PK** `participantUserId` | String |
| **SK** `updatedAt` | String (ISO 8601, sort newest first) |

| Attribute | Type | Notes |
|-----------|------|--------|
| `participantIds` | String set / list | All members (sorted when comparing duplicates) |
| `lastMessageContent` | String | Preview text |
| `lastMessageSenderId` | String | |
| `lastMessageAt` | String | ISO 8601 |
| `unreadCounts` | Map | `{ [userId]: number }` |
| `createdAt` | String | |
| `updatedAt` | String | Drives GSI sort |

**Access patterns**

- List inbox: `Query` GSI `ByParticipant` where `participantUserId = :me`
- Membership check: `GetItem` `(conversationId, participantUserId)`
- Create 1:1: two `PutItem` rows (one per participant)

---

## P2PChat-MessagesTable

| Key | Type | Notes |
|-----|------|--------|
| **PK** `conversationId` | String | |
| **SK** `sortKey` | String | `{isoTimestamp}#{messageId}` |

| Attribute | Type | Notes |
|-----------|------|--------|
| `messageId` | String | UUID |
| `senderId` | String | |
| `senderName` | String | Denormalized |
| `content` | String | |
| `type` | String | `"text"` |
| `timestamp` | String | ISO 8601 (also in SK) |
| `status` | String | `sent` \| `delivered` \| `read` |
| `readBy` | List | User IDs |

**Access patterns**

- History: `Query` PK = `conversationId`, `ScanIndexForward: false`, paginate with `ExclusiveStartKey`
- Mark read: `Query` + filter `messageId`, then `UpdateItem`

---

## Seed data

Default demo users (password for all: `pass123`):

| Username | Display name |
|----------|----------------|
| `alice` | Alice |
| `bob` | Bob |
| `carol` | Carol |

```bash
cd backend
npm run seed:users
# optional: seed sample DM + messages
npm run seed:users -- --with-chat
```
