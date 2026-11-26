export interface User {
  uid: string;
  displayName: string;
  territoryColor: string;
  totalDistance: number;
  territoryStrength: number;
  lastActive: Date | { toDate: () => Date } | number | string | null | undefined; // Firestore Timestamp
  wins: number;
  losses: number;
  photoURL?: string | null;
  totalRuns?: number;
  friendCode?: string;
  friends?: string[];
  friendRequests?: string[];
  preferences?: {
    units: 'metric' | 'imperial';
    notifications: boolean;
    publicProfile: boolean;
    audioCues?: boolean;
    autoPause?: boolean;
  };
  achievements?: string[];
  currentStreak?: number;
  longestStreak?: number;
  lastRunDate?: string; // YYYY-MM-DD in local calendar date
}

export interface Coordinate {
  lat: number;
  lng: number;
}

export interface Territory {
  uid: string;
  id?: string;
  coordinates: Coordinate[];
  strength: number;
  lastUpdated: Date | { toDate: () => Date } | number | string | null | undefined; // Firestore Timestamp
  areaKm2: number;
  user?: User;
}

export interface Session {
  id?: string;
  uid: string;
  startTime: Date | { toDate: () => Date } | number | string | null | undefined; // Firestore Timestamp
  endTime: Date | { toDate: () => Date } | number | string | null | undefined; // Firestore Timestamp
  distanceCovered: number;
  coordinatesTrail: (Coordinate & { timestamp: number })[];
  territoryGained: number;
  territoryLost: number;
}
