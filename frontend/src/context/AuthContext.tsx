import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  api,
  clearClientCaches,
  setUnauthorizedHandler,
  USE_MOCKS,
} from '../services/api';
import type { AuthLoginRequest, AuthUser } from '../types/api';

export type AuthProviderType = 'google' | 'phone';
export type UserRole = 'student' | 'vendor';
export type DemoUser = AuthUser;

interface AuthContextValue {
  user: AuthUser | null;
  isHydrating: boolean;
  isAuthModalOpen: boolean;
  isLoggingOut: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  loginWithBackend: (payload: AuthLoginRequest) => Promise<AuthUser>;
  setAuthenticatedUser: (user: AuthUser) => void;
  logout: (options?: { skipRemote?: boolean }) => Promise<void>;
}

const LEGACY_STORAGE_KEY = 'skillswap_demo_user_v2';
const AUTH_SYNC_EVENT_KEY = 'skillswap_auth_sync_event';
const AUTH_CHANNEL_NAME = 'skillswap_auth_channel';

const AuthContext = createContext<AuthContextValue | null>(null);

function clearAllClientAuthAndCachedState(): void {
  clearClientCaches();
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const localKeysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (
        k &&
        k !== AUTH_SYNC_EVENT_KEY &&
        (k.startsWith('skillswap_') || k.includes('push_token') || k.includes('device_token'))
      ) {
        localKeysToRemove.push(k);
      }
    }
    for (const k of localKeysToRemove) {
      localStorage.removeItem(k);
    }
    sessionStorage.clear();
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrating, setIsHydrating] = useState<boolean>(!USE_MOCKS);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const logoutInFlightRef = useRef<Promise<void> | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const broadcastAuthEvent = useCallback(
    (payload: { type: 'logout' } | { type: 'login'; user: AuthUser }) => {
      try {
        channelRef.current?.postMessage(payload);
      } catch {
        // BroadcastChannel unsupported
      }
      try {
        localStorage.setItem(
          AUTH_SYNC_EVENT_KEY,
          JSON.stringify({ ...payload, ts: Date.now() })
        );
      } catch {
        // Ignore storage errors
      }
    },
    []
  );

  const redirectToLoginAndClearHistory = useCallback(() => {
    try {
      window.history.replaceState(null, '', '/login');
    } catch {
      // Ignore history API errors
    }
    navigate('/login', { replace: true });
  }, [navigate]);

  const applyLocalLogout = useCallback(
    (broadcast: boolean) => {
      setUser(null);
      setIsAuthModalOpen(false);
      clearAllClientAuthAndCachedState();
      if (broadcast) {
        broadcastAuthEvent({ type: 'logout' });
      }
      redirectToLoginAndClearHistory();
    },
    [broadcastAuthEvent, redirectToLoginAndClearHistory]
  );

  const logout = useCallback(
    async (options?: { skipRemote?: boolean }) => {
      if (logoutInFlightRef.current) {
        return logoutInFlightRef.current;
      }

      const task = (async () => {
        setIsLoggingOut(true);
        try {
          if (!options?.skipRemote) {
            await api.logout();
          }
        } catch {
          // Always clear local state even if the network call fails or session already expired
        } finally {
          applyLocalLogout(true);
          setIsLoggingOut(false);
          logoutInFlightRef.current = null;
        }
      })();

      logoutInFlightRef.current = task;
      return task;
    },
    [applyLocalLogout]
  );

  // Hydrate authenticated user from server HttpOnly cookie on initial load
  useEffect(() => {
    if (USE_MOCKS) {
      setIsHydrating(false);
      return undefined;
    }
    const controller = new AbortController();
    let active = true;

    (async () => {
      try {
        const me = await api.getMe(controller.signal);
        if (active) {
          setUser(me);
        }
      } catch {
        if (active && !controller.signal.aborted) {
          setUser(null);
          clearAllClientAuthAndCachedState();
        }
      } finally {
        if (active) {
          setIsHydrating(false);
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  // Global 401/403 interceptor: auto-logout and redirect to /login
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void logout({ skipRemote: true });
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [logout]);

  // Cross-tab auth synchronization via BroadcastChannel + storage event
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channelRef.current = channel;
        channel.onmessage = (event) => {
          const data = event.data as
            | { type?: string; user?: AuthUser }
            | undefined;
          if (!data?.type) return;
          if (data.type === 'logout') {
            applyLocalLogout(false);
          } else if (data.type === 'login' && data.user) {
            setUser(data.user);
            setIsAuthModalOpen(false);
          }
        };
      } catch {
        channelRef.current = null;
      }
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_SYNC_EVENT_KEY || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as {
          type?: string;
          user?: AuthUser;
        };
        if (parsed.type === 'logout') {
          applyLocalLogout(false);
        } else if (parsed.type === 'login' && parsed.user) {
          setUser(parsed.user);
          setIsAuthModalOpen(false);
        }
      } catch {
        // Ignore malformed storage payload
      }
    };

    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      channel?.close();
      channelRef.current = null;
    };
  }, [applyLocalLogout]);

  const setAuthenticatedUser = useCallback(
    (nextUser: AuthUser) => {
      setUser(nextUser);
      setIsAuthModalOpen(false);
      broadcastAuthEvent({ type: 'login', user: nextUser });
    },
    [broadcastAuthEvent]
  );

  const loginWithBackend = useCallback(
    async (payload: AuthLoginRequest): Promise<AuthUser> => {
      const res = await api.login(payload);
      setAuthenticatedUser(res.user);
      return res.user;
    },
    [setAuthenticatedUser]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isHydrating,
        isAuthModalOpen,
        isLoggingOut,
        openAuthModal: () => setIsAuthModalOpen(true),
        closeAuthModal: () => setIsAuthModalOpen(false),
        loginWithBackend,
        setAuthenticatedUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
