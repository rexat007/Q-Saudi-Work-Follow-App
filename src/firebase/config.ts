import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import rawFirebaseConfig from '../../firebase-applet-config.json';

const getEnvVar = (key: string): string | undefined => {
  try {
    return import.meta.env?.[key];
  } catch {
    return undefined;
  }
};

const rawConfig = {
  projectId: getEnvVar('VITE_FIREBASE_PROJECT_ID') || rawFirebaseConfig.projectId,
  appId: getEnvVar('VITE_FIREBASE_APP_ID') || rawFirebaseConfig.appId,
  apiKey: getEnvVar('VITE_FIREBASE_API_KEY') || rawFirebaseConfig.apiKey,
  authDomain: getEnvVar('VITE_FIREBASE_AUTH_DOMAIN') || rawFirebaseConfig.authDomain,
  firestoreDatabaseId: getEnvVar('VITE_FIREBASE_FIRESTORE_DATABASE_ID') || rawFirebaseConfig.firestoreDatabaseId,
  storageBucket: getEnvVar('VITE_FIREBASE_STORAGE_BUCKET') || rawFirebaseConfig.storageBucket,
  messagingSenderId: getEnvVar('VITE_FIREBASE_MESSAGING_SENDER_ID') || rawFirebaseConfig.messagingSenderId,
  measurementId: rawFirebaseConfig.measurementId,
  oAuthClientId: getEnvVar('VITE_FIREBASE_OAUTH_CLIENT_ID') || rawFirebaseConfig.oAuthClientId,
  recaptchaSiteKey: rawFirebaseConfig.recaptchaSiteKey,
};

export const normalizedFirebaseConfig = {
  ...rawConfig,
  authDomain:
    rawConfig.authDomain && !rawConfig.authDomain.includes('--')
      ? rawConfig.authDomain
      : `${rawConfig.projectId}.firebaseapp.com`,
};

const app = getApps().length === 0 ? initializeApp(normalizedFirebaseConfig) : getApp();

// CRITICAL: Must pass firestoreDatabaseId to bind to the provisioned database instance
// Persistent local cache: re-opened listeners and reloads reuse cached documents
// instead of re-reading every document from the server (lower Firestore read usage).
// Falls back to the default in-memory cache where IndexedDB is unavailable (tests, Node, private mode).
const firestoreDatabaseId = (normalizedFirebaseConfig as any).firestoreDatabaseId;
const createDb = (): Firestore => {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') return getFirestore(app, firestoreDatabaseId);
  try {
    return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }, firestoreDatabaseId);
  } catch {
    return getFirestore(app, firestoreDatabaseId);
  }
};
export const db = createDb();
export const auth = getAuth(app);
export default app;
