import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// CRITICAL: Pass firestoreDatabaseId explicitly (never rely on default database)
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Persist auth session across reloads when permitted by browser
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore storage restrictions in private iframes
});

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('quota exceeded') || msg.toLowerCase().includes('resource-exhausted');
}

export function formatFriendlyFirebaseError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (isQuotaExceededError(error)) {
    return `Kuota harian Firebase Firestore habis. Kuota akan direset besok pukul 00:00 Pacific (https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true).`;
  }
  if (lower.includes('popup-closed-by-user')) {
    return 'Login Google dibatalkan sebelum selesai.';
  }
  if (lower.includes('popup-blocked')) {
    return 'Popup login Google diblokir browser. Izinkan popup lalu coba lagi.';
  }
  if (lower.includes('network-request-failed') || lower.includes('client is offline')) {
    return 'Koneksi internet terputus. Periksa jaringan lalu coba lagi.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Akses ditolak oleh aturan keamanan Firestore. Pastikan kamu login dengan akun Google terverifikasi.';
  }
  if (lower.includes('not_found') || lower.includes('tidak ditemukan')) {
    return 'Room tidak ditemukan atau sudah ditutup.';
  }
  if (lower.includes('penuh') || lower.includes('full')) {
    return 'Room sudah penuh.';
  }
  return raw;
}

let connectionTested = false;

export async function testConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Missing doc or unauthenticated startup check is expected before Google login
    return true;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  if (!cred.user.emailVerified) {
    throw new Error('Akun Google kamu belum terverifikasi.');
  }
  await testConnection();
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}
