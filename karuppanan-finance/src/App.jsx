import React, { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  WifiOff,
  CalendarDays,
  TrendingUp,
  Users,
  RefreshCw,
  AlertCircle,
  Globe,
  X,
  Lock,
  BarChart3,
  Calendar,
  CheckCircle2,
  Plus,
  MessageCircle,
  Mail
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { db } from './db';
import { LANGUAGES } from './i18n';
import { DAYS, SESSION_KEY } from './lib/config';
import { openEmail, openWhatsApp, SUPPORT_EMAIL, SUPPORT_PHONE_INTL } from './lib/contact';
import { getPinHash, loadBizSettings, setPinHash } from './lib/settings';
import { useSync } from './lib/sync';
import AuthScreen from './components/AuthScreen';
import AddClientModal from './components/AddClientModal';
import UpiQrModal from './components/UpiQrModal';
import PinLockModal from './components/PinLockModal';
import { FloatingMoneyLayer, MoneyBurstLayer } from './components/LiveEffects';
import DashboardPage from './pages/DashboardPage';
import WeeklyFinancePage from './pages/WeeklyFinancePage';
import RouteFinancePage from './pages/RouteFinancePage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';

const PAGES = new Set(['dashboard', 'weekly', 'route', 'reports', 'settings']);

function readPageFromHash() {
  const hash = window.location.hash.replace(/^#\/?/, '');
  return PAGES.has(hash) ? hash : 'dashboard';
}

// Sessions saved by older app versions have no token, so they must log in again.
function loadSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY));
    return saved?.token && saved?.uid ? saved : null;
  } catch {
    return null;
  }
}

export default function App() {
  const { t, i18n } = useTranslation();
  const [user, setUser] = useState(loadSession);
  const [authNotice, setAuthNotice] = useState('');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [toast, setToast] = useState('');

  const [page, setPageState] = useState(readPageFromHash);
  const [day, setDay] = useState(() => DAYS[new Date().getDay()]);
  const [search, setSearch] = useState('');
  const [addMode, setAddMode] = useState(null); // null | 'route' | 'weekly'

  const [biz, setBiz] = useState(loadBizSettings);
  const [qrTarget, setQrTarget] = useState(null);
  const [pinHash, setStoredPinHash] = useState(getPinHash);
  const [locked, setLocked] = useState(() => Boolean(getPinHash()));
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [bursts, setBursts] = useState([]);

  const navigate = useCallback((nextPage) => {
    const target = PAGES.has(nextPage) ? nextPage : 'dashboard';
    setPageState(target);
    if (window.location.hash !== `#/${target}`) {
      window.location.hash = `#/${target}`;
    }
  }, []);

  useEffect(() => {
    const onHash = () => setPageState(readPageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const notify = useCallback((message, options) => {
    setToast(message);
    if (options?.burst) {
      const id = crypto.randomUUID();
      setBursts((prev) => [...prev, { id, amount: options.amount || 0 }]);
      setTimeout(() => setBursts((prev) => prev.filter((b) => b.id !== id)), 1550);
    }
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const handleAuthenticated = (session) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    setAuthNotice('');
    navigate('dashboard');
    setUser(session);
  };

  const logout = useCallback(
    (notice = '') => {
      localStorage.removeItem(SESSION_KEY);
      setAuthNotice(typeof notice === 'string' ? notice : '');
      setUser(null);
      navigate('dashboard');
    },
    [navigate]
  );

  const sync = useSync(user, isOnline, () => logout(t('session_expired')));

  const uid = user?.uid;
  const allClients =
    useLiveQuery(() => (uid ? db.clients.where('userId').equals(uid).and((c) => !c.isDeleted).toArray() : []), [uid]) || [];

  // Strictly separate Route Collection vs Weekly Collection customers
  const routeClients = allClients.filter((c) => c.collectionType === 'route');
  const weeklyClients = allClients.filter((c) => c.collectionType !== 'route');

  // Push local changes soon after they happen instead of waiting for the next timer tick.
  const pendingCount =
    useLiveQuery(() => (uid ? db.clients.where('isPendingSync').equals(1).and((c) => c.userId === uid).count() : 0), [uid]) || 0;

  const { syncNow } = sync;
  useEffect(() => {
    if (pendingCount > 0 && isOnline) syncNow();
  }, [pendingCount, isOnline, syncNow]);

  if (!user) return <AuthScreen onAuthenticated={handleAuthenticated} initialNotice={authNotice} isOnline={isOnline} />;

  if (locked && pinHash) {
    return <PinLockModal mode="unlock" storedHash={pinHash} onUnlock={() => setLocked(false)} />;
  }

  const cycleLanguage = () => {
    const idx = LANGUAGES.findIndex(([code]) => code === i18n.language);
    const next = LANGUAGES[(idx + 1) % LANGUAGES.length][0];
    i18n.changeLanguage(next);
  };

  const currentLangLabel = LANGUAGES.find(([code]) => code === i18n.language)?.[1] || 'English';

  const navItems = [
    { id: 'dashboard', Icon: TrendingUp, mobileLabel: t('nav_home'), desktopLabel: t('summary') },
    { id: 'route', Icon: CalendarDays, mobileLabel: t('nav_route'), desktopLabel: t('route_collection_title'), badge: routeClients.length },
    { id: 'weekly', Icon: Calendar, mobileLabel: t('nav_weekly'), desktopLabel: t('weekly_finance_title'), badge: weeklyClients.length },
    { id: 'reports', Icon: BarChart3, mobileLabel: t('nav_reports'), desktopLabel: t('reports_title') },
    { id: 'settings', Icon: Users, mobileLabel: t('nav_profile'), desktopLabel: t('profile') }
  ];

  const handleSupportWhatsApp = () => {
    openWhatsApp(SUPPORT_PHONE_INTL, `Hello Karuppanan Finance Support, I need help (Account: ${user.email || user.phone || ''}).`);
  };

  const handleSupportEmail = () => {
    openEmail(
      SUPPORT_EMAIL,
      'Karuppanan Finance Support',
      `Hello Karuppanan Finance Team,\n\nUser: ${user.email || user.phone || ''}\nMessage: `
    );
  };

  return (
    <div className="h-screen w-full bg-fintech-grid flex overflow-hidden relative">
      <FloatingMoneyLayer />
      <MoneyBurstLayer bursts={bursts} />

      {/* Desktop / Laptop Left Sidebar (PC & Laptop Screens) */}
      <aside className="hidden md:flex md:w-64 lg:w-72 bg-slate-950 text-white flex-col justify-between z-20 border-r border-white/10 shrink-0">
        <div className="p-5 space-y-6 overflow-y-auto">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex items-center gap-3 text-left w-full"
          >
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 shadow-lg shadow-emerald-500/30 ring-1 ring-white/20 shrink-0">
              <Wallet className="text-white" size={20} />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight truncate">
                {t('app_first')}{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
                  {t('app_second')}
                </span>
              </h1>
              <p className="text-[11px] font-medium text-slate-400 truncate">{user.name || user.email}</p>
            </div>
          </button>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.Icon;
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-emerald-500/20 to-teal-500/10 text-emerald-300 border border-emerald-400/30 shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon size={18} className={active ? 'text-emerald-400' : ''} />
                    <span className="truncate">{item.desktopLabel}</span>
                  </span>
                  {item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] tabular-nums ${
                        active ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => setAddMode('route')}
              className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all"
            >
              <Plus size={15} /> {t('add_route_customer')}
            </button>
            <button
              type="button"
              onClick={() => setAddMode('weekly')}
              className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
            >
              <Plus size={15} className="text-emerald-400" /> {t('add_weekly_customer')}
            </button>
          </div>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2.5 bg-slate-900/50">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t('contact_support')}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleSupportWhatsApp}
              className="py-2 px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/25 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <MessageCircle size={14} /> {t('whatsapp_support')}
            </button>
            <button
              type="button"
              onClick={handleSupportEmail}
              className="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Mail size={14} className="text-emerald-400" /> {t('email_support')}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column (Android Mobile + PC/Laptop Right Pane) */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="bg-gradient-to-b from-slate-950 via-slate-900 to-slate-900/95 text-white px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 z-10 shadow-xl border-t-2 border-emerald-500 shrink-0 relative">
          <div className="max-w-5xl mx-auto flex justify-between items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="md:hidden flex items-center gap-2.5 min-w-0 text-left"
            >
              <div className="p-2 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 shadow-md shadow-emerald-500/30 ring-1 ring-white/20 shrink-0">
                <Wallet className="text-white" size={18} />
              </div>
              <h1 className="text-base font-extrabold tracking-tight truncate">
                {t('app_first')}{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
                  {t('app_second')}
                </span>
              </h1>
            </button>

            <div className="hidden md:flex items-center gap-2 text-sm font-extrabold text-slate-200">
              <span>{navItems.find((n) => n.id === page)?.desktopLabel}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleSupportWhatsApp}
                title={`${t('whatsapp_support')}: 8074165921`}
                aria-label={t('whatsapp_support')}
                className="md:hidden p-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-300 rounded-full transition-colors"
              >
                <MessageCircle size={13} />
              </button>
              <button
                type="button"
                onClick={handleSupportEmail}
                title={SUPPORT_EMAIL}
                aria-label={t('email_support')}
                className="md:hidden p-1.5 bg-white/10 hover:bg-white/20 border border-white/10 text-slate-200 rounded-full transition-colors"
              >
                <Mail size={13} />
              </button>

              {pinHash && (
                <button
                  type="button"
                  onClick={() => setLocked(true)}
                  title={t('lock_now')}
                  aria-label={t('lock_now')}
                  className="p-1.5 bg-white/10 hover:bg-white/20 border border-white/10 text-slate-200 rounded-full transition-colors"
                >
                  <Lock size={13} />
                </button>
              )}

              <button
                type="button"
                onClick={cycleLanguage}
                title={t('app_language')}
                className="inline-flex items-center gap-1 bg-white/10 hover:bg-white/20 border border-white/10 text-slate-100 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors"
              >
                <Globe size={12} className="text-emerald-400" />
                <span>{currentLangLabel}</span>
              </button>

              {!isOnline ? (
                <span className="inline-flex items-center gap-1.5 bg-rose-500/20 border border-rose-400/20 text-rose-300 px-2.5 py-1 rounded-full text-[11px] font-bold">
                  <WifiOff size={12} /> {t('status_offline')}
                </span>
              ) : sync.status === 'syncing' ? (
                <span className="inline-flex items-center gap-1.5 bg-emerald-500/20 border border-emerald-400/20 text-emerald-300 px-2.5 py-1 rounded-full text-[11px] font-bold">
                  <RefreshCw size={12} className="animate-spin" /> {t('status_syncing')}
                </span>
              ) : sync.status === 'error' ? (
                <button
                  type="button"
                  onClick={sync.syncNow}
                  title={sync.error}
                  className="inline-flex items-center gap-1.5 bg-rose-500/20 border border-rose-400/20 text-rose-300 hover:bg-rose-500/30 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors"
                >
                  <AlertCircle size={12} /> {t('status_retry')}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-400/20 text-emerald-300 px-2.5 py-1 rounded-full text-[11px] font-bold">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                  </span>
                  {t('status_synced')}
                </span>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto pb-24 md:pb-8 relative z-10 bg-transparent">
          <div key={page} className="animate-tab-in h-full">
            {page === 'dashboard' && (
              <DashboardPage
                routeClients={routeClients}
                weeklyClients={weeklyClients}
                allClients={allClients}
                isOnline={isOnline}
                onNavigate={navigate}
                onAdd={(type) => setAddMode(type)}
                onNotify={notify}
              />
            )}
            {page === 'weekly' && (
              <WeeklyFinancePage
                activeDay={day}
                onSelectDay={setDay}
                weeklyClients={weeklyClients}
                businessName={biz.businessName}
                onAdd={() => setAddMode('weekly')}
                onShowQr={(target) => setQrTarget(target)}
                onNotify={notify}
              />
            )}
            {page === 'route' && (
              <RouteFinancePage
                clients={routeClients}
                businessName={biz.businessName}
                search={search}
                onSearch={setSearch}
                onAdd={() => setAddMode('route')}
                onShowQr={(target) => setQrTarget(target)}
                onNotify={notify}
              />
            )}
            {page === 'reports' && <ReportsPage businessName={biz.businessName} allClients={allClients} />}
            {page === 'settings' && (
              <SettingsPage
                user={user}
                onUserUpdated={(updatedSession) => {
                  localStorage.setItem(SESSION_KEY, JSON.stringify(updatedSession));
                  setUser(updatedSession);
                }}
                sync={sync}
                pendingCount={pendingCount}
                totalClientsCount={allClients.length}
                allClients={allClients}
                isOnline={isOnline}
                i18n={i18n}
                biz={biz}
                onBizChange={setBiz}
                hasPin={Boolean(pinHash)}
                onOpenPinSetup={() => setShowPinSetup(true)}
                onRemovePin={() => {
                  setPinHash('');
                  setStoredPinHash('');
                  notify(t('pin_removed'));
                }}
                onLockNow={() => setLocked(true)}
                onLogout={() => logout()}
                onNotify={notify}
              />
            )}
          </div>
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className="animate-toast-pop fixed bottom-20 md:bottom-6 left-1/2 z-50 bg-slate-900/95 backdrop-blur-md text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2 border border-white/10 max-w-[90vw]"
        >
          <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
          <span className="truncate">{toast}</span>
          <button type="button" onClick={() => setToast('')} className="text-slate-400 hover:text-white ml-1">
            <X size={14} />
          </button>
        </div>
      )}

      {addMode && (
        <AddClientModal
          userId={uid}
          day={day}
          defaultCollectionType={addMode}
          onClose={() => setAddMode(null)}
          onSaved={(name, savedType, savedDay) =>
            notify(
              t('toast_added', {
                name,
                day: savedType === 'route' ? t('route_collection_title') : t(`days.${savedDay}`)
              })
            )
          }
        />
      )}

      {qrTarget && (
        <UpiQrModal
          biz={biz}
          onBizChange={setBiz}
          customerName={qrTarget.name}
          amount={qrTarget.amount}
          onClose={() => setQrTarget(null)}
        />
      )}

      {showPinSetup && (
        <PinLockModal
          mode="create"
          onSavePin={(hashed) => {
            setPinHash(hashed);
            setStoredPinHash(hashed);
            setShowPinSetup(false);
            notify(t('pin_saved'));
          }}
          onClose={() => setShowPinSetup(false)}
        />
      )}

      {/* Mobile / Android Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 w-full bg-white/95 backdrop-blur-md border-t border-slate-200 z-40 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shrink-0">
        <div className="max-w-3xl mx-auto flex justify-around items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.Icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex flex-col items-center justify-center flex-1 py-1.5 rounded-2xl gap-0.5 transition-all min-w-0 ${
                  active ? 'text-emerald-600 bg-emerald-50/80' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Icon size={19} className={active ? 'stroke-[2.5px]' : ''} />
                <span className="text-[10px] font-bold truncate max-w-full px-0.5">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
