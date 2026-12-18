import React, { createContext, useContext, useEffect, useState } from 'react';
import { auth, googleProvider, FirebaseUser } from '../lib/firebase';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type AuthError,
} from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { NexusMark } from './brand/NexusMark';
import { clearOverviewCache } from '../lib/overviewCache';

interface AuthContextType {
  user: FirebaseUser | null;
  loading: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function authErrorMessage(error: unknown): { title: string; description?: string } {
  const code = (error as AuthError)?.code || '';
  const message = error instanceof Error ? error.message : String(error);

  if (code === 'auth/unauthorized-domain' || message.includes('unauthorized-domain')) {
    return {
      title: 'This host is not authorized',
      description: 'In Firebase → Authentication → Settings → Authorized domains, add this host.',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      title: 'Sign-in method disabled',
      description:
        'Firebase Console → Authentication → Sign-in method → enable Google and/or Email/Password.',
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      title: 'Popup blocked',
      description: 'Allow popups for this site, or wait — falling back to full-page redirect.',
    };
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      title: 'Sign-in cancelled',
      description: 'Google window was closed before finishing. Try again.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      title: 'Network error',
      description: 'Check your internet connection and try again.',
    };
  }

  if (code === 'auth/invalid-email') {
    return { title: 'Invalid email', description: 'Enter a valid email address.' };
  }

  if (code === 'auth/user-not-found' || code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
    return {
      title: 'Could not sign in',
      description: 'Email or password looks wrong. Try again or create an account.',
    };
  }

  if (code === 'auth/email-already-in-use') {
    return {
      title: 'Email already registered',
      description: 'Sign in instead, or use Google if you registered that way.',
    };
  }

  if (code === 'auth/weak-password') {
    return {
      title: 'Password too weak',
      description: 'Use at least 6 characters.',
    };
  }

  return {
    title: 'Sign-in failed',
    description: code ? `${code}. Check Firebase Auth settings.` : 'Check Firebase Auth settings and try again.',
  };
}

async function googleSignInFlow() {
  const origin = window.location.origin;
  if (origin.includes('127.0.0.1')) {
    toast.error('Use localhost, not 127.0.0.1', {
      description: 'Open the app via localhost, then sign in again.',
      duration: 8000,
    });
    return;
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    if (result.user) {
      toast.success('Welcome to Nexus AI');
    }
  } catch (error: unknown) {
    const code = (error as AuthError)?.code || '';
    if (code === 'auth/popup-blocked') {
      toast.message('Popup blocked. Redirecting to Google…');
      try {
        await signInWithRedirect(auth, googleProvider);
        return;
      } catch (redirectError: unknown) {
        console.error('Login redirect failed:', redirectError);
        const { title, description } = authErrorMessage(redirectError);
        toast.error(title, { description, duration: 8000 });
        return;
      }
    }

    console.error('Login failed:', error);
    const { title, description } = authErrorMessage(error);
    toast.error(title, { description, duration: 8000 });
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    // DEV-only visual QA: sessionStorage.NEXUS_UI_SHOT=1 shows shell without Firebase login.
    if (import.meta.env.DEV && sessionStorage.getItem('NEXUS_UI_SHOT') === '1') {
      setUser({
        uid: 'ui-shot',
        displayName: 'ASAD Preview',
        email: 'preview@local.dev',
        photoURL: null,
      } as FirebaseUser);
      setLoading(false);
      return;
    }

    setPersistence(auth, browserLocalPersistence).catch((error) => {
      console.warn('Auth persistence setup failed:', error);
    });

    getRedirectResult(auth)
      .then((result) => {
        if (!active) return;
        if (result?.user) {
          toast.success('Welcome to Nexus AI');
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error('Login redirect failed:', error);
        const { title, description } = authErrorMessage(error);
        toast.error(title, { description, duration: 8000 });
      });

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const loginWithGoogle = async () => {
    await googleSignInFlow();
  };

  const loginWithEmail = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      toast.success('Welcome back');
    } catch (error: unknown) {
      console.error('Email login failed:', error);
      const { title, description } = authErrorMessage(error);
      toast.error(title, { description, duration: 8000 });
      throw error;
    }
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const trimmed = name.trim();
      if (trimmed) {
        await updateProfile(cred.user, { displayName: trimmed });
      }
      toast.success('Account created');
    } catch (error: unknown) {
      console.error('Email register failed:', error);
      const { title, description } = authErrorMessage(error);
      toast.error(title, { description, duration: 8000 });
      throw error;
    }
  };

  const logout = async () => {
    try {
      if (user?.uid) clearOverviewCache(user.uid);
      await signOut(auth);
      toast.info('Signed out');
    } catch (error) {
      console.error('Logout failed:', error);
      toast.error('Sign out failed');
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, loginWithGoogle, loginWithEmail, registerWithEmail, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

function AuthPanel({
  mode,
  onSwitch,
}: {
  mode: 'login' | 'register';
  onSwitch: () => void;
}) {
  const { loginWithGoogle, loginWithEmail, registerWithEmail } = useAuth();
  const [busy, setBusy] = useState<'google' | 'email' | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const isRegister = mode === 'register';

  const handleGoogle = async () => {
    setBusy('google');
    try {
      await loginWithGoogle();
    } finally {
      setBusy(null);
    }
  };

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error('Email and password required');
      return;
    }
    if (isRegister && password.length < 6) {
      toast.error('Password too weak', { description: 'Use at least 6 characters.' });
      return;
    }

    setBusy('email');
    try {
      if (isRegister) {
        await registerWithEmail(name, email, password);
      } else {
        await loginWithEmail(email, password);
      }
    } catch {
      // toast already shown
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <div className="relative flex flex-1 flex-col justify-between overflow-hidden bg-olive px-8 py-12 text-cream lg:max-w-[44%] lg:px-14 lg:py-16">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.22]"
          style={{
            backgroundImage:
              'linear-gradient(145deg, #1C1914 0%, transparent 55%), radial-gradient(circle at 88% 12%, #5C574E 0%, transparent 42%)',
          }}
        />
        <div className="relative">
          <div className="flex items-center gap-3">
            <NexusMark size={36} />
            <span className="font-display text-lg font-semibold tracking-tight">Nexus AI</span>
          </div>
          <h1 className="mt-14 max-w-md font-display text-4xl font-semibold leading-[1.12] sm:text-5xl">
            A calm desk for chat, vision, speech, and tools.
          </h1>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-cream/80">
            Nexus AI keeps chat, vision, speech, and tools in one quiet workspace — conversations,
            image understanding, spoken clips, and small jobs without the noise.
          </p>
        </div>
        <p className="relative mt-12 text-xs text-cream/55">Nexus AI · your AI workspace</p>
      </div>

      <div className="flex flex-1 items-center justify-center bg-cream px-6 py-14">
        <div className="w-full max-w-[400px]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-olive">
            {isRegister ? 'Get started' : 'Welcome back'}
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold text-ink">
            {isRegister ? 'Create account' : 'Sign in'}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            {isRegister
              ? 'Register with Google or email to open your Nexus AI desk.'
              : 'Sign in with Google or email to continue your sessions.'}
          </p>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy !== null}
            className="btn-primary mt-8 h-12 w-full text-[15px]"
          >
            {busy === 'google' ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : isRegister ? (
              'Register with Google'
            ) : (
              'Continue with Google'
            )}
          </button>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted">or email</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={handleEmail} className="space-y-3">
            {isRegister ? (
              <input
                className="auth-input"
                type="text"
                name="name"
                autoComplete="name"
                placeholder="Display name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            ) : null}
            <input
              className="auth-input"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              className="auth-input"
              type="password"
              name="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              placeholder={isRegister ? 'Password (6+ characters)' : 'Password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={isRegister ? 6 : undefined}
            />
            <button type="submit" disabled={busy !== null} className="btn-olive h-11 w-full">
              {busy === 'email' ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : isRegister ? (
                'Create account'
              ) : (
                'Sign in with email'
              )}
            </button>
          </form>

          <p className="mt-6 text-sm text-muted">
            {isRegister ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={onSwitch}
                  className="font-semibold text-ink underline-offset-2 hover:underline"
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                New to Nexus AI?{' '}
                <button
                  type="button"
                  onClick={onSwitch}
                  className="font-semibold text-ink underline-offset-2 hover:underline"
                >
                  Create an account
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

export function LoginScreen({ onSwitchToRegister }: { onSwitchToRegister: () => void }) {
  return <AuthPanel mode="login" onSwitch={onSwitchToRegister} />;
}

export function RegisterScreen({ onSwitchToLogin }: { onSwitchToLogin: () => void }) {
  return <AuthPanel mode="register" onSwitch={onSwitchToLogin} />;
}
