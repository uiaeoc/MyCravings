import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  /** True until the very first session check completes. */
  initializing: boolean;
  profileLoading: boolean;
  profileError: boolean;
  refreshProfile: () => Promise<Profile | null>;
  signOut: (scope?: 'local' | 'global') => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const loadedForRef = useRef<string | null>(null);

  // 1. Restore the session and keep it in sync with Supabase Auth.
  useEffect(() => {
    let cancelled = false;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        setSession(data.session);
        setUser(data.session?.user ?? null);
        setInitializing(false);
      })
      .catch(() => {
        if (!cancelled) setInitializing(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  // 2. Load the profile row (role, privacy, restriction flags) for the signed-in user.
  useEffect(() => {
    const uid = user?.id ?? null;

    if (!uid) {
      loadedForRef.current = null;
      setProfile(null);
      setProfileError(false);
      setProfileLoading(false);
      return;
    }

    if (loadedForRef.current === uid) return;

    let cancelled = false;
    setProfile((prev) => (prev && prev.id !== uid ? null : prev));
    setProfileLoading(true);
    setProfileError(false);

    void (async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
      if (cancelled) return;
      loadedForRef.current = uid;
      if (error || !data) {
        setProfile(null);
        setProfileError(true);
      } else {
        setProfile(data);
      }
      setProfileLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    const uid = user?.id;
    if (!uid) return null;
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (error || !data) {
      setProfileError(true);
      return null;
    }
    loadedForRef.current = uid;
    setProfile(data);
    setProfileError(false);
    return data;
  }, [user?.id]);

  const signOut = useCallback(async (scope: 'local' | 'global' = 'local') => {
    await supabase.auth.signOut({ scope });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      initializing,
      profileLoading,
      profileError,
      refreshProfile,
      signOut,
    }),
    [session, user, profile, initializing, profileLoading, profileError, refreshProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
