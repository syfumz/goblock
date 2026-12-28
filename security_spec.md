# GOBLOCK Firestore Multiplayer — Security Specification

## 1. Data Invariants
1. **Verified Identity**: All room reads/writes require a signed-in Firebase Auth user with `email_verified == true`.
2. **No PII in Shared Rooms**: Room and player documents store only `uid`, display `name`, `skinColor`, coordinates, and gameplay flags—never `email`, `phone`, or `address`.
3. **No Room Enumeration**: `allow list` on `/rooms` is strictly `false`; users can only `get` a room when they supply its exact 6-character room code (`^[A-HJ-NP-Z2-9]{6}$`).
4. **Master Gate Membership**: Access to `worldChanges`, `chests`, `drops`, and listing `players` requires an active player document at `/rooms/{roomId}/players/{request.auth.uid}`.
5. **Atomic Join/Leave (`getAfter`/`existsAfter`)**: Creating a room must atomically create the host player doc (`playerCount == 1`). Joining an existing open room must atomically increment `playerCount` (`<= maxPlayers`) and create the joining player doc in the same transaction.
6. **Zero Item Duplication**: Dropped items start with `claimedBy == null` and can only transition `null -> request.auth.uid` inside a Firestore transaction. Only the claimant can delete the claimed drop doc.
7. **Monotonic Ordering**: `worldChanges` and `chests` start at `seq == 1` and strictly increment `seq == existing.seq + 1` on update.
8. **Inactive Player Protection**: Another member may mark a player `connected: false` ONLY when `request.time > existing.lastSeen + duration.value(45, 's')`. Active players cannot be marked offline.
9. **Temporal Integrity**: All `createdAt`, `joinedAt`, `updatedAt`, and `lastSeen` fields must equal `request.time`.

## 2. "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated read/write**: `{ path: "/rooms/A7K3M9", auth: null }`
2. **Room list scraping**: `list /rooms` by an authenticated user
3. **Identity spoofing on player create**: `create /rooms/A7K3M9/players/OTHER_UID` with `uid: "OTHER_UID"` by `ATTACKER_UID`
4. **Shadow field injection on room create**: valid room payload plus `{ isAdmin: true }`
5. **Shadow field injection on player update**: valid player update plus `{ role: "owner" }`
6. **Poisoned oversized ID**: `get /rooms/${"A".repeat(200)}`
7. **Join bypassing playerCount atomicity**: `create /rooms/A7K3M9/players/UID` without incrementing parent `rooms/A7K3M9.playerCount`
8. **Join exceeding maxPlayers**: `update /rooms/A7K3M9` with `playerCount: 9` when `maxPlayers: 8`
9. **Double-claim item duplication**: `update /rooms/A7K3M9/drops/d1` setting `claimedBy: "USER_B"` when `claimedBy` is already `"USER_A"`
10. **Non-monotonic sequence overwrite**: `update /rooms/A7K3M9/worldChanges/b_1_20_1` with `seq: 1` when `existing.seq == 5`
11. **Forcing active player offline**: `update /rooms/A7K3M9/players/ACTIVE_UID` setting `connected: false` by another user when `lastSeen` is recent
12. **Client-forged timestamp**: `update /rooms/A7K3M9/players/UID` with `lastSeen: new Date("2099-01-01")`
