import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Globe, Moon, Sun } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from './api';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { IndustryHubView } from './components/IndustryHubView';
import { OrganizerDashboardView } from './components/OrganizerDashboardView';
import { QrScannerModal } from './components/QrScannerModal';
import { SkillPassportView } from './components/SkillPassportView';
import { StudentWorkshopsView } from './components/StudentWorkshopsView';
import { WorkshopDetailModal } from './components/WorkshopDetailModal';
import { t } from './i18n';
import {
  Language,
  NotificationItem,
  ThemeMode,
  UserProfile,
  Workshop,
} from './types';

type ActiveView = 'workshops' | 'passport' | 'organizer' | 'admin' | 'industry';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [view, setView] = useState<ActiveView>('workshops');

  // Session token kept strictly in React memory
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [loadingWorkshops, setLoadingWorkshops] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);

  const [selectedWorkshopId, setSelectedWorkshopId] = useState<string | null>(null);
  const [viewedPassportId, setViewedPassportId] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Sync HTML lang/dir and dark class
  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [theme]);

  const fetchWorkshops = useCallback(async () => {
    try {
      const res = await apiRequest<{ workshops: Workshop[] }>('/api/workshops', { token });
      setWorkshops(res.workshops);
    } finally {
      setLoadingWorkshops(false);
    }
  }, [token]);

  const fetchNotifications = useCallback(async () => {
    if (!token) {
      setNotifications([]);
      return;
    }
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications', {
        token,
      });
      setNotifications(res.notifications);
    } catch {
      // ignore transient error
    }
  }, [token]);

  useEffect(() => {
    void fetchWorkshops();
    void fetchNotifications();
  }, [fetchWorkshops, fetchNotifications]);

  const handleAuthSuccess = (newToken: string, newUser: UserProfile) => {
    setToken(newToken);
    setUser(newUser);
    setViewedPassportId(newUser.id);
    if (newUser.role === 'organizer') {
      setView('organizer');
    } else if (newUser.role === 'admin') {
      setView('admin');
    } else {
      setView('workshops');
    }
  };

  const handleSignOut = () => {
    setToken(null);
    setUser(null);
    setNotifications([]);
    setShowNotifs(false);
    setViewedPassportId(null);
    setView('workshops');
  };

  const handleMarkAllRead = async () => {
    if (!token) return;
    await apiRequest('/api/notifications/read-all', { method: 'POST', token });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  const handleMarkOneRead = async (id: string) => {
    if (!token) return;
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH', token });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  const selectedWorkshop = workshops.find((w) => w.id === selectedWorkshopId) || null;
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const navItems: Array<{ id: ActiveView; label: string; visible: boolean }> = [
    { id: 'workshops', label: t(lang, 'navExplore'), visible: true },
    {
      id: 'passport',
      label: t(lang, 'navPassport'),
      visible: Boolean(user || viewedPassportId),
    },
    {
      id: 'organizer',
      label: t(lang, 'navOrganizer'),
      visible: Boolean(user && (user.role === 'organizer' || user.role === 'admin')),
    },
    {
      id: 'admin',
      label: t(lang, 'navAdmin'),
      visible: Boolean(user && user.role === 'admin'),
    },
    { id: 'industry', label: t(lang, 'navIndustry'), visible: true },
  ];

  const activePassportStudentId = viewedPassportId || user?.id || 'usr-student-1';

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single-line wordmark */}
          <button
            type="button"
            onClick={() => setView('workshops')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-100"
          >
            {t(lang, 'brand')}
          </button>

          {/* Zone 2: Clean single-line text links */}
          <nav className="hidden items-center gap-7 md:flex">
            {navItems
              .filter((item) => item.visible)
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'passport' && user && !viewedPassportId) {
                      setViewedPassportId(user.id);
                    }
                    setView(item.id);
                  }}
                  className={`border-b-2 py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    view === item.id
                      ? 'border-blue-600 text-slate-900 dark:border-blue-400 dark:text-slate-100'
                      : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {t(lang, 'signOut')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                {t(lang, 'signIn')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Utility Toolbar (Theme, Bilingual RTL Switch, Notifications, Mobile Nav) */}
      <div className="border-b border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
            {user ? (
              <span>
                {lang === 'ar' ? user.name_ar : user.name} · {user.university} · {user.role}
              </span>
            ) : (
              <span>
                {lang === 'ar'
                  ? 'بوابة استكشاف الورش والمهارات الجامعية'
                  : 'University Workshops & Skill Verification Portal'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Mobile view switcher */}
            <select
              value={view}
              onChange={(e) => setView(e.target.value as ActiveView)}
              aria-label="Navigation"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium md:hidden dark:border-slate-700 dark:bg-slate-900"
            >
              {navItems
                .filter((i) => i.visible)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
            </select>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowNotifs((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{t(lang, 'notificationsTitle')}</span>
                  {unreadCount > 0 && (
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                      ({unreadCount})
                    </span>
                  )}
                </button>

                {showNotifs && (
                  <div className="absolute end-0 z-40 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {t(lang, 'notificationsTitle')}
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleMarkAllRead()}
                          className="text-xs text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {t(lang, 'markAllRead')}
                        </button>
                      )}
                    </div>
                    <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-4 text-center text-xs text-slate-500">
                          {t(lang, 'noNotifications')}
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => void handleMarkOneRead(n.id)}
                            className={`w-full rounded-lg border p-2.5 text-start transition-colors ${
                              n.is_read
                                ? 'border-slate-100 bg-transparent text-slate-500 dark:border-slate-800 dark:text-slate-400'
                                : 'border-blue-200 bg-blue-50/50 text-slate-900 dark:border-blue-900/50 dark:bg-blue-950/20 dark:text-slate-100'
                            }`}
                          >
                            <p className="text-xs font-semibold">
                              {lang === 'ar' ? n.title_ar : n.title}
                            </p>
                            <p className="mt-0.5 text-xs opacity-90">
                              {lang === 'ar' ? n.message_ar : n.message}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'العربية' : 'English'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label="Toggle color theme"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              <span>{theme === 'light' ? (lang === 'ar' ? 'داكن' : 'Dark') : (lang === 'ar' ? 'فاتح' : 'Light')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Viewport */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
          >
            {view === 'workshops' && (
              loadingWorkshops ? (
                <div className="space-y-4">
                  <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                    <div className="h-64 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-900" />
                    <div className="h-64 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-900" />
                    <div className="h-64 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-900" />
                  </div>
                </div>
              ) : (
                <StudentWorkshopsView
                  workshops={workshops}
                  user={user}
                  token={token}
                  lang={lang}
                  onSelectWorkshop={(ws) => setSelectedWorkshopId(ws.id)}
                  onOpenQrScanner={() => setShowQrModal(true)}
                  onOpenPassport={() => {
                    if (user) {
                      setViewedPassportId(user.id);
                      setView('passport');
                    }
                  }}
                  onRequireAuth={() => setShowAuthModal(true)}
                  onNavigateIndustry={() => setView('industry')}
                />
              )
            )}

            {view === 'passport' && (
              <SkillPassportView
                studentId={activePassportStudentId}
                currentUser={user}
                token={token}
                lang={lang}
                onProfileUpdated={(updated) => setUser(updated)}
              />
            )}

            {view === 'organizer' && user && token && (user.role === 'organizer' || user.role === 'admin') && (
              <OrganizerDashboardView
                workshops={workshops}
                user={user}
                token={token}
                lang={lang}
                onRefresh={() => {
                  void fetchWorkshops();
                  void fetchNotifications();
                }}
              />
            )}

            {view === 'admin' && user && token && user.role === 'admin' && (
              <AdminDashboardView token={token} lang={lang} />
            )}

            {view === 'industry' && (
              <IndustryHubView
                user={user}
                token={token}
                lang={lang}
                onRequireAuth={() => setShowAuthModal(true)}
                onViewStudentPassport={(studentId) => {
                  setViewedPassportId(studentId);
                  setView('passport');
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-200 bg-white py-6 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-6 sm:flex-row">
          <span>{t(lang, 'footerNote')}</span>
          <span>
            {lang === 'ar'
              ? 'رؤية مصر 2030 · التحول الرقمي وتأهيل الكوادر الشابة'
              : 'Egypt Vision 2030 · Digital Transformation & Youth Employability'}
          </span>
        </div>
      </footer>

      {/* Modals */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        lang={lang}
        onSuccess={handleAuthSuccess}
      />

      <WorkshopDetailModal
        workshop={selectedWorkshop}
        onClose={() => setSelectedWorkshopId(null)}
        user={user}
        token={token}
        lang={lang}
        onRequireAuth={() => {
          setSelectedWorkshopId(null);
          setShowAuthModal(true);
        }}
        onOpenQrScanner={() => setShowQrModal(true)}
        onRefresh={() => {
          void fetchWorkshops();
          void fetchNotifications();
        }}
      />

      {token && (
        <QrScannerModal
          isOpen={showQrModal}
          onClose={() => setShowQrModal(false)}
          token={token}
          lang={lang}
          onSuccess={() => {
            void fetchWorkshops();
            void fetchNotifications();
          }}
        />
      )}
    </div>
  );
}
