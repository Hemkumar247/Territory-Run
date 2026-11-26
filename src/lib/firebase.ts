import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = (() => {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
})();

export const auth = getAuth(app);

// Disable app verification (reCAPTCHA/Turnstile) for development
// This prevents "cannot access GT before initialization" errors
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
  // @ts-ignore - internal property for testing
  auth._canInitEmulator = true;
  // Disable reCAPTCHA for development
  if (auth.settings) {
    auth.settings.appVerificationDisabledForTesting = true;
  }
}

export const googleProvider = new GoogleAuthProvider();
