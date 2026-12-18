import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User as FirebaseUser } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { toast } from 'sonner';
import fallbackConfig from '../../firebase-applet-config.json';
import { readEnv } from './env';

type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
};

function readEnvConfig(): Partial<FirebaseWebConfig> {
  return {
    apiKey: readEnv('FIREBASE_API_KEY') || undefined,
    authDomain: readEnv('FIREBASE_AUTH_DOMAIN') || undefined,
    projectId: readEnv('FIREBASE_PROJECT_ID') || undefined,
    storageBucket: readEnv('FIREBASE_STORAGE_BUCKET') || undefined,
    messagingSenderId: readEnv('FIREBASE_MESSAGING_SENDER_ID') || undefined,
    appId: readEnv('FIREBASE_APP_ID') || undefined,
    measurementId: readEnv('FIREBASE_MEASUREMENT_ID') || undefined,
    firestoreDatabaseId: readEnv('FIREBASE_FIRESTORE_DATABASE_ID') || undefined,
  };
}

function resolveConfig(): FirebaseWebConfig {
  const fromEnv = readEnvConfig();
  const required: (keyof FirebaseWebConfig)[] = [
    'apiKey',
    'authDomain',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
  ];

  const envComplete = required.every((key) => {
    const value = fromEnv[key];
    return typeof value === 'string' && value.trim().length > 0;
  });

  if (envComplete) {
    return {
      apiKey: fromEnv.apiKey!,
      authDomain: fromEnv.authDomain!,
      projectId: fromEnv.projectId!,
      storageBucket: fromEnv.storageBucket!,
      messagingSenderId: fromEnv.messagingSenderId!,
      appId: fromEnv.appId!,
      measurementId: fromEnv.measurementId || '',
      firestoreDatabaseId: fromEnv.firestoreDatabaseId || '',
    };
  }

  const fallbackReady = required.every((key) => {
    const value = (fallbackConfig as Record<string, unknown>)[key];
    return typeof value === 'string' && value.trim().length > 0;
  });

  if (!fallbackReady) {
    console.error(
      'Firebase config missing. Set FIREBASE_* in .env (see .env.example).'
    );
  }

  return {
    apiKey: fallbackConfig.apiKey || '',
    authDomain: fallbackConfig.authDomain || '',
    projectId: fallbackConfig.projectId || '',
    storageBucket: fallbackConfig.storageBucket || '',
    messagingSenderId: fallbackConfig.messagingSenderId || '',
    appId: fallbackConfig.appId || '',
    measurementId: fallbackConfig.measurementId || '',
    firestoreDatabaseId: fallbackConfig.firestoreDatabaseId || '',
  };
}

const firebaseConfig = resolveConfig();

const app: FirebaseApp = initializeApp({
  apiKey: firebaseConfig.apiKey,
  authDomain: firebaseConfig.authDomain,
  projectId: firebaseConfig.projectId,
  storageBucket: firebaseConfig.storageBucket,
  messagingSenderId: firebaseConfig.messagingSenderId,
  appId: firebaseConfig.appId,
  ...(firebaseConfig.measurementId ? { measurementId: firebaseConfig.measurementId } : {}),
});

export const auth = getAuth(app);

export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const firebaseProjectId = firebaseConfig.projectId;
export const usingNamedFirestore = Boolean(firebaseConfig.firestoreDatabaseId);

export interface FirestoreErrorInfo {
  error: string;
  operationType: 'create' | 'update' | 'delete' | 'list' | 'get' | 'write';
  path: string | null;
}

/** Toast + log Firestore failures. Does not rethrow (safe in UI catch blocks). */
export function handleFirestoreError(
  error: unknown,
  operationType: FirestoreErrorInfo['operationType'],
  path: string | null = null
): void {
  const message = error instanceof Error ? error.message : String(error);

  const errorInfo: FirestoreErrorInfo = {
    error: message,
    operationType,
    path,
  };
  console.error('Firestore Error:', errorInfo);

  if (message.includes('database (default) does not exist')) {
    toast.error('Firestore database missing', {
      description: 'Firebase Console → Build → Firestore → Create database (default), then refresh.',
      duration: 10000,
    });
    return;
  }

  if (message.includes('Missing or insufficient permissions') || message.includes('permission-denied')) {
    toast.error('Firestore permission denied', {
      description: 'Publish repo firestore.rules in Console → Firestore → Rules, then refresh.',
      duration: 10000,
    });
    return;
  }

  toast.error('Cloud sync failed', {
    description: path
      ? `Could not ${operationType} “${path}”. Check Firestore rules and connection.`
      : `Could not ${operationType} data. Check Firestore rules and connection.`,
    duration: 8000,
  });
}

export async function testFirestoreConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log('Firestore connection verified');
  } catch (error) {
    if (error instanceof Error && error.message.includes('permission-denied')) {
      console.log('Firestore connection reachable (Permission Denied as expected)');
    } else {
      console.error('Firestore connectivity issue:', error);
    }
  }
}

export type { FirebaseUser };
