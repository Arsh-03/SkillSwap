import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Briefcase, Compass, LogIn, LogOut, MapPin, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ConfirmLogoutModal } from '../ui/ConfirmLogoutModal';

interface LayoutProps {
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Discover', icon: Compass },
  { to: '/map', label: 'Map', icon: MapPin },
  { to: '/works', label: 'Works', icon: Briefcase },
  { to: '/profile', label: 'Profile', icon: User },
] as const;

export function Layout({ children }: LayoutProps) {
  const location = useLocation();
  const { user, openAuthModal, logout, isLoggingOut } = useAuth();
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const handleConfirmLogout = async () => {
    setLogoutConfirmOpen(false);
    await logout();
  };

  return (
    <div className="min-h-screen bg-[#FFF5F7]/40 text-[#1E1B18]">
      <div className="mx-auto min-h-screen max-w-md bg-[#FFFDF9] pb-28 shadow-sm ring-1 ring-[#FFE4E9]/60 relative">
        {/* Top Mobile App Header */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between bg-[#FFFDF9]/90 px-4 py-3 backdrop-blur-md border-b border-[#FFF5F7]">
          <Link to="/" className="flex items-center gap-2.5">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF4D6D] to-[#FB7185] shadow-md shadow-[#FF4D6D]/25"
              aria-hidden="true"
            >
              <svg viewBox="0 0 36 36" className="h-7 w-7">
                {/* Shop Awning + Watermelon Pin */}
                <path
                  d="M6 12C6 8.686 8.686 6 12 6H24C27.314 6 30 8.686 30 12V14H6V12Z"
                  fill="#FFFDF9"
                />
                <path
                  d="M7 15C7 22.18 11.925 28 18 28C24.075 28 29 22.18 29 15H7Z"
                  fill="#10B981"
                />
                <path
                  d="M9.5 15C9.5 20.523 13.306 25 18 25C22.694 25 26.5 20.523 26.5 15H9.5Z"
                  fill="#FFFDF9"
                />
                <path
                  d="M11.5 15C11.5 19.418 14.41 23 18 23C21.59 23 24.5 19.418 24.5 15H11.5Z"
                  fill="#FF4D6D"
                />
                <circle cx="15.5" cy="18" r="1" fill="#1E1B18" />
                <circle cx="18" cy="19.5" r="1" fill="#1E1B18" />
                <circle cx="20.5" cy="18" r="1" fill="#1E1B18" />
              </svg>
            </span>
            <div>
              <span className="block text-sm font-extrabold tracking-tight text-[#1E1B18]">
                SkillSwap <span className="text-[#FF4D6D]">Street</span>
              </span>
              <span className="block text-[10px] font-bold text-[#10B981]">
                48h Campus Sprints
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={openAuthModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 text-[11px] font-bold text-[#047857] hover:bg-[#D1FAE5] transition-colors cursor-pointer"
            >
              {user ? (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
                  {user.avatar_initials} · {user.role === 'vendor' ? 'Vendor' : 'Student'}
                </>
              ) : (
                <>
                  <LogIn className="h-3 w-3" />
                  Sign In
                </>
              )}
            </button>
            {user && (
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(true)}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FFF5F7] px-2.5 py-1 text-[11px] font-bold text-[#E11D48] hover:bg-[#FFE4E9] transition-colors cursor-pointer"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                <span>Logout</span>
              </button>
            )}
          </div>
        </header>

        <ConfirmLogoutModal
          open={logoutConfirmOpen}
          loading={isLoggingOut}
          onClose={() => setLogoutConfirmOpen(false)}
          onConfirm={() => void handleConfirmLogout()}
        />

        {/* Main Content */}
        <main className="px-4 pt-3">{children}</main>

        {/* Floating Bottom Navigation Bar */}
        <nav
          aria-label="Primary navigation"
          className="no-print fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-[416px] -translate-x-1/2 rounded-full border border-[#FFE4E9] bg-white/95 p-1.5 shadow-xl shadow-[#FF4D6D]/10 backdrop-blur-md"
        >
          <div className="grid grid-cols-4 gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const isActive =
                to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(to);

              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[11px] font-bold transition-all ${
                    isActive
                      ? 'bg-[#FF4D6D] text-white shadow-sm shadow-[#FF4D6D]/30'
                      : 'text-[#57534E] hover:bg-[#FFF5F7] hover:text-[#1E1B18]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
