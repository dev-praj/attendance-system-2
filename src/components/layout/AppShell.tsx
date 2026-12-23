import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BarChart3,
  BookMarked,
  BookOpen,
  Building2,
  Calendar,
  CalendarDays,
  Camera,
  ChevronDown,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { ROLE_LABEL } from '../../auth/permissions';
import type { Role } from '../../types/models';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

interface NavGroup {
  label?: string;
  items: NavItem[];
}

const NAV_GROUPS_BY_ROLE: Record<Role, NavGroup[]> = {
  super_admin: [
    {
      items: [
        { to: '/super-admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      ],
    },
    {
      label: 'People',
      items: [
        { to: '/super-admin/admins', label: 'Dept admins', icon: ShieldCheck },
        { to: '/super-admin/teachers', label: 'Teachers', icon: UserCheck },
        { to: '/super-admin/students', label: 'Students', icon: GraduationCap },
      ],
    },
    {
      label: 'Academics',
      items: [
        { to: '/super-admin/departments', label: 'Departments', icon: Building2 },
        { to: '/super-admin/academics', label: 'Subjects & sections', icon: BookOpen },
        { to: '/super-admin/subject-allotment', label: 'Subject allotment', icon: BookMarked },
        { to: '/super-admin/timetable', label: 'Timetable', icon: CalendarDays },
      ],
    },
    {
      label: 'Records',
      items: [
        { to: '/super-admin/attendance', label: 'Attendance', icon: ClipboardCheck },
        { to: '/super-admin/reports', label: 'Reports', icon: BarChart3 },
        { to: '/super-admin/audit-log', label: 'Audit log', icon: History },
        { to: '/super-admin/settings', label: 'Settings', icon: Settings },
      ],
    },
  ],
  admin: [
    {
      items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }],
    },
    {
      label: 'People',
      items: [
        { to: '/admin/students', label: 'Students', icon: GraduationCap },
        { to: '/admin/teachers', label: 'Teachers', icon: UserCheck },
      ],
    },
    {
      label: 'Academics',
      items: [
        { to: '/admin/sections', label: 'Sections & allotment', icon: Users },
        { to: '/admin/subject-allotment', label: 'Subject allotment', icon: BookMarked },
        { to: '/admin/assignments', label: 'Assignments', icon: BookOpen },
        { to: '/admin/timetable', label: 'Timetable', icon: CalendarDays },
      ],
    },
    {
      label: 'Records',
      items: [
        { to: '/admin/attendance', label: 'Attendance', icon: ClipboardCheck },
        { to: '/admin/reports', label: 'Reports', icon: FileSpreadsheet },
      ],
    },
  ],
  teacher: [
    {
      items: [{ to: '/teacher', label: "Today's classes", icon: LayoutDashboard, end: true }],
    },
    {
      label: 'People',
      items: [
        { to: '/teacher/students', label: 'My students', icon: GraduationCap },
        { to: '/teacher/low-attendance', label: 'Low attendance', icon: AlertTriangle },
      ],
    },
    {
      label: 'Records',
      items: [
        { to: '/teacher/take-attendance', label: 'Take attendance', icon: Camera },
        { to: '/teacher/sessions', label: 'Session history', icon: Clock },
      ],
    },
  ],
  student: [
    {
      items: [{ to: '/student', label: 'Overview', icon: LayoutDashboard, end: true }],
    },
    {
      label: 'Records',
      items: [
        { to: '/student/calendar', label: 'Calendar', icon: Calendar },
        { to: '/student/history', label: 'Session history', icon: Clock },
      ],
    },
    {
      label: 'People',
      items: [{ to: '/student/profile', label: 'Profile', icon: GraduationCap }],
    },
  ],
};

function BrandMark() {
  return (
    <div
      className="uv-hero-card grid h-8 w-8 shrink-0 grid-cols-2 gap-0.5 rounded-[10px] p-1.5"
      aria-hidden="true"
    >
      <span className="rounded-[2px] bg-[#B8FF3C]" />
      <span className="rounded-[2px] bg-white" />
      <span className="rounded-[2px] bg-white/80" />
      <span className="rounded-[2px] bg-[#FFC53D]" />
    </div>
  );
}

export function AppShell() {
  const { user, theme, toggleTheme, signOut, resetLocalData } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!user) return <Outlet />;

  const groups = NAV_GROUPS_BY_ROLE[user.role];
  const flatItems = groups.flatMap((g) => g.items);
  const mobileBottomItems = flatItems.slice(0, 4);

  const initials = user.name
    .replace(/^(Dr\.|Prof\.)\s*/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const handleSignOut = async () => {
    setProfileOpen(false);
    await signOut();
    navigate('/login');
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetLocalData();
      setConfirmReset(false);
      pushToast('Local data cleared.', 'info');
    } finally {
      setResetting(false);
    }
  };

  const renderGroups = (isCollapsed: boolean, onNavigate?: () => void, idPrefix = 'desk') => (
    <nav aria-label="Primary navigation" className="space-y-4 px-2.5 py-2">
      {groups.map((group, gIdx) => (
        <div key={group.label ?? `root-${gIdx}`} className="space-y-1">
          {group.label && !isCollapsed ? (
            <div className="px-3 pb-1 text-xs font-medium text-ink-muted">
              {group.label}
            </div>
          ) : group.label && isCollapsed ? (
            <div className="mx-3 my-2 h-px bg-border" aria-hidden="true" />
          ) : null}
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `relative flex items-center rounded-control py-2 text-sm font-medium transition-colors ${
                    isCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                  } ${
                    isActive
                      ? 'text-primary-ink'
                      : 'text-ink-muted hover:bg-surface-2 hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <motion.span
                        layoutId={`${idPrefix}-active-nav`}
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 rounded-control bg-primary-soft"
                      />
                    ) : null}
                    <Icon
                      className={`relative z-10 h-4 w-4 shrink-0 ${
                        isActive ? 'text-primary' : ''
                      }`}
                      aria-hidden="true"
                    />
                    {!isCollapsed ? (
                      <span className="relative z-10 truncate">{item.label}</span>
                    ) : null}
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const sidebarWidth = collapsed ? 'w-[72px]' : 'w-64';
  const mainOffset = collapsed ? 'lg:pl-[72px]' : 'lg:pl-64';

  return (
    <div className="min-h-screen bg-bg text-ink">
      {/* Desktop Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden ${sidebarWidth} flex-col border-r border-border bg-surface transition-[width] duration-200 lg:flex`}
      >
        <div
          className={`flex h-16 items-center border-b border-border ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-2.5 overflow-hidden">
            <BrandMark />
            {!collapsed ? (
              <div className="min-w-0">
                <div className="font-display truncate text-base font-bold leading-tight text-ink">
                  CampusAttend
                </div>
                <div className="truncate text-[11px] text-ink-muted">
                  Electric ultraviolet
                </div>
              </div>
            ) : null}
          </div>
          {!collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="rounded-control p-1.5 text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {renderGroups(collapsed, undefined, 'desktop')}
        </div>

        {collapsed ? (
          <div className="border-t border-border p-3 flex justify-center">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="rounded-control p-2 text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="border-t border-border px-4 py-3">
            <div className="text-xs font-medium text-ink-muted">Signed in as</div>
            <div className="mt-0.5 truncate text-sm font-semibold text-ink">{user.name}</div>
            <div className="text-xs text-primary-ink">{ROLE_LABEL[user.role]}</div>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {drawerOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-[#080C18]/60"
              aria-hidden="true"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 38 }}
              className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface shadow-float"
            >
              <div className="flex h-16 items-center justify-between border-b border-border px-4">
                <div className="flex items-center gap-2.5">
                  <BrandMark />
                  <span className="font-display text-base font-bold text-ink">CampusAttend</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-control p-1.5 text-ink-muted hover:bg-surface-2 hover:text-ink"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto py-2">
                {renderGroups(false, () => setDrawerOpen(false), 'mobile')}
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Main Content Column */}
      <div className={`flex min-h-screen flex-col transition-[padding] duration-200 ${mainOffset}`}>
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-surface/90 px-4 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-control p-1.5 text-ink-muted hover:bg-surface-2 hover:text-ink lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="font-display font-semibold text-ink">
                {ROLE_LABEL[user.role]}
              </span>
              <span className="hidden text-ink-muted/60 sm:inline">/</span>
              <span className="hidden text-ink-muted sm:inline">{user.name}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-control border border-border-strong bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-2"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            {/* Profile menu containing the single Switch role control + Reset demo data */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                className="inline-flex h-9 items-center gap-2 rounded-control border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-2"
              >
                <span className="uv-hero-card flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold text-white">
                  {initials || 'CA'}
                </span>
                <span className="hidden max-w-[120px] truncate sm:inline">{user.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              </button>

              <AnimatePresence>
                {profileOpen ? (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-panel border border-border-strong bg-[var(--surface)] p-1.5 shadow-popover"
                  >
                    <div className="border-b border-border px-3 py-2.5">
                      <div className="truncate text-sm font-semibold text-ink">{user.name}</div>
                      <div className="truncate text-xs text-ink-muted">{user.email}</div>
                      <div className="mt-1 text-xs font-medium text-primary-ink">
                        {ROLE_LABEL[user.role]}
                      </div>
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleSignOut}
                        className="flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-2"
                      >
                        <LogOut className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                        Sign out
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileOpen(false);
                          setConfirmReset(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-sm text-absent-ink transition-colors hover:bg-absent-soft"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        Clear local data
                      </button>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 lg:p-6 lg:pb-10">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-border bg-surface/95 backdrop-blur-md lg:hidden"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-primary' : 'text-ink-muted'
                }`
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="max-w-[76px] truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <ConfirmDialog
        open={confirmReset}
        title="Clear local data?"
        message="This clears all locally stored records in this browser and leaves an empty workspace."
        confirmLabel="Clear data"
        destructive
        busy={resetting}
        onConfirm={handleReset}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
