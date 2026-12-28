/**
 * Reference Scheduled Cloud Function for server-side cleanup of inactive GOBLOCK players.
 * Deploy separately via Firebase CLI (`firebase deploy --only functions`) on a Blaze plan
 * project that uses Cloud Functions v2. Client-side transactional stale pruning is already
 * active in `src/game/firestoreMultiplayer.ts` so the game works on Starter/Spark tier too.
 */
export const STALE_PLAYER_MS = 45_000;
export const EMPTY_ROOM_CLEANUP_MS = 60 * 60 * 1000;

export function buildScheduledCleanupSpec() {
  return {
    schedule: 'every 2 minutes',
    databaseId: 'ai-studio-goblock-43631ae5-9876-4a40-b09e-0322c6532b6e',
    steps: [
      'Query /rooms where status == "open" (batched, limit 50).',
      'For each room, fetch /players where connected == true and lastSeen < now - 45s.',
      'In a Firestore transaction: mark stale players connected: false, isHost: false, decrement room.playerCount, migrate hostId to oldest remaining connected player (or close room if 0 left).',
      'Optionally delete /drops documents older than 15 minutes or already claimed.',
    ],
  };
}
