import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export type AuthProviderType = 'google' | 'phone';
export type UserRole = 'student' | 'vendor';

export interface DemoUser {
  id: string;
  name: string;
  role: UserRole;
  provider: AuthProviderType;
  github_handle: string;
  avatar_url?: string;
  github_repos?: number;
  github_bio?: string;
  phone?: string;
  email?: string;
  college?: string;
  business_name?: string;
  business_address?: string;
  shop_slug?: string;
  avatar_initials: string;
}

interface AuthContextValue {
  user: DemoUser | null;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  login: (user: DemoUser) => void;
  logout: () => void;
}

const STORAGE_KEY = 'skillswap_demo_user_v2';

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved) as DemoUser;
    } catch {
      // Ignore storage error
    }
    return null;
  });

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage error
    }
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthModalOpen,
        openAuthModal: () => setIsAuthModalOpen(true),
        closeAuthModal: () => setIsAuthModalOpen(false),
        login: (nextUser) => {
          setUser(nextUser);
          setIsAuthModalOpen(false);
        },
        logout: () => {
          setUser(null);
          setIsAuthModalOpen(false);
        },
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
