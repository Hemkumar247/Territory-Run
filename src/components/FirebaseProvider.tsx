import React, { createContext, useContext, useEffect, useState } from 'react';
import { User as FirebaseAuthUser, getRedirectResult, onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import { User as CustomUser } from '../types';
import { handleFirestoreError, OperationType } from '../lib/errors';
import { checkAndCreateUserProfile } from '../services/authService';

// ============================================================
// DEV MODE: Set to true to bypass Firebase Auth for testing
// ============================================================
const DEV_BYPASS_AUTH = true;

interface FirebaseContextType {
  authUser: FirebaseAuthUser | null;
  userProfile: CustomUser | null;
  isAuthReady: boolean;
}

const FirebaseContext = createContext<FirebaseContextType>({
  authUser: null,
  userProfile: null,
  isAuthReady: false,
});

export const useFirebase = () => useContext(FirebaseContext);

// Mock user for dev bypass
const createMockAuthUser = (): FirebaseAuthUser => ({
  uid: 'dev-user-123',
  email: 'dev@territoryrun.app',
  displayName: 'Dev Runner',
  photoURL: null,
  emailVerified: true,
  isAnonymous: false,
  metadata: { creationTime: '', lastSignInTime: '' },
  providerData: [],
  refreshToken: '',
  tenantId: null,
  delete: async () => {},
  getIdToken: async () => 'mock-token',
  getIdTokenResult: async () => ({ token: 'mock-token' }),
  reload: async () => {},
  toJSON: () => ({}),
}) as unknown as FirebaseAuthUser;

const createMockUserProfile = (): CustomUser => ({
  uid: 'dev-user-123',
  displayName: 'Dev Runner',
  territoryColor: '#00E5FF',
  totalDistance: 42.5,
  territoryStrength: 1250,
  lastActive: new Date(),
  wins: 12,
  losses: 3,
  photoURL: null,
  totalRuns: 28,
  friendCode: 'DEV123',
  friends: [],
  friendRequests: [],
  preferences: {
    units: 'metric',
    notifications: true,
    publicProfile: true,
    audioCues: true,
    autoPause: true,
  },
  achievements: ['first_run', 'marathoner', 'streak_7'],
  currentStreak: 7,
  longestStreak: 14,
  lastRunDate: new Date().toISOString().split('T')[0],
});

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authUser, setAuthUser] = useState<FirebaseAuthUser | null>(null);
  const [userProfile, setUserProfile] = useState<CustomUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    if (DEV_BYPASS_AUTH) {
      // Dev bypass: provide mock user immediately
      console.log('[FirebaseProvider] DEV MODE: Bypassing auth with mock user');
      setAuthUser(createMockAuthUser());
      setUserProfile(createMockUserProfile());
      setIsAuthReady(true);
      return;
    }

    // Web only: finish a redirect-based Google sign-in. Native uses the Google account picker instead.
    if (!Capacitor.isNativePlatform()) {
      getRedirectResult(auth)
        .then((result) => (result?.user ? checkAndCreateUserProfile(result.user) : undefined))
        .catch((error) => console.error('Redirect Sign-In Error:', error?.code || error));
    }

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      setAuthUser(currentUser);
      if (!currentUser) {
        setUserProfile(null);
        setIsAuthReady(true);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (DEV_BYPASS_AUTH) return; // Already set mock profile

    if (!authUser) return;

    const unsubscribeProfile = onSnapshot(doc(db, 'users', authUser.uid), (docSnap) => {
      if (docSnap.exists()) {
        setUserProfile(docSnap.data() as CustomUser);
      }
      setIsAuthReady(true);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${authUser.uid}`);
      setIsAuthReady(true);
    });

    return () => unsubscribeProfile();
  }, [authUser]);

  return (
    <FirebaseContext.Provider value={{ authUser, userProfile, isAuthReady }}>
      {children}
    </FirebaseContext.Provider>
  );
};