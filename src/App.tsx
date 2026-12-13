import { Suspense, lazy, useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
import {
  Bell,
  CalendarRange,
  Home,
  ListOrdered,
  Plus,
  Sparkles,
  User,
  WifiOff,
} from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { FalineProvider, type MainTab, useFaline } from './context/FalineContext';
import { FalineLogo } from './components/brand/FalineLogo';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { LockScreen } from './components/security/LockScreen';
import { QuickActionModal } from './components/modals/QuickActionModal';
import { ImportStatementModal } from './components/import/ImportStatementModal';
import { AccountAndInstitutionModal } from './components/modals/AccountAndInstitutionModal';
import { CreditCardModal } from './components/modals/CreditCardModal';
import { CategoriesAndRulesModal } from './components/modals/CategoriesAndRulesModal';
import { Button } from './components/ui/Primitives';
import type { BankAccount, CreditCard } from './types/finance';
import { isAndroidNative, isCapacitorNative } from './utils/platform';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const TransactionsPage = lazy(() =>
  import('./pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage })),
);
const PlanningPage = lazy(() =>
  import('./pages/PlanningPage').then((m) => ({ default: m.PlanningPage })),
);
const InsightsPage = lazy(() =>
  import('./pages/InsightsPage').then((m) => ({ default: m.InsightsPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);

const NAV_ITEMS: Array<{ id: MainTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Início', icon: Home },
  { id: 'transactions', label: 'Movimentações', icon: ListOrdered },
  { id: 'planning', label: 'Planejamento', icon: CalendarRange },
  { id: 'insights', label: 'Insights', icon: Sparkles },
  { id: 'profile', label: 'Perfil', icon: User },
];

function PwaUpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;
  return (
    <div className="no-print flex items-center justify-between bg-faline-deep px-4 py-2 text-xs text-white">
      <span>Nova versão da Faline disponível.</span>
      <button
        type="button"
        onClick={() => updateServiceWorker(true)}
        className="rounded-lg bg-white px-2.5 py-1 font-semibold text-faline-deep"
      >
        Atualizar agora
      </button>
    </div>
  );
}

function FalineShell() {
  const { ready, isLocked, profile, settings, activeTab, setActiveTab, notifications } =
    useFaline();
  const [quickOpen, setQuickOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const nativeApp = isCapacitorNative();

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Sincroniza cor da barra de status no Android
  useEffect(() => {
    if (!isAndroidNative()) return;
    const isDark = settings?.theme === 'dark';
    StatusBar.setStyle({
      style: isDark ? StatusBarStyle.Dark : StatusBarStyle.Light,
    }).catch(() => undefined);
    StatusBar.setBackgroundColor({
      color: isDark ? '#161516' : '#F6F3EE',
    }).catch(() => undefined);
  }, [settings?.theme]);

  // Botão físico / gesto Voltar no Android respeitando modais e navegação interna
  useEffect(() => {
    if (!isAndroidNative()) return;
    const listenerPromise = CapApp.addListener('backButton', () => {
      if (quickOpen) {
        setQuickOpen(false);
      } else if (importOpen) {
        setImportOpen(false);
      } else if (accountModalOpen) {
        setAccountModalOpen(false);
      } else if (cardModalOpen) {
        setCardModalOpen(false);
      } else if (categoriesModalOpen) {
        setCategoriesModalOpen(false);
      } else if (activeTab !== 'home') {
        setActiveTab('home');
      } else {
        CapApp.minimizeApp().catch(() => CapApp.exitApp());
      }
    });

    return () => {
      listenerPromise.then((h) => h.remove()).catch(() => undefined);
    };
  }, [
    quickOpen,
    importOpen,
    accountModalOpen,
    cardModalOpen,
    categoriesModalOpen,
    activeTab,
    setActiveTab,
  ]);

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-faline-cream dark:bg-zinc-950">
        <FalineLogo variant="main" size="lg" />
        <p className="text-xs text-faline-taupe">Carregando seus dados locais...</p>
      </div>
    );
  }

  if (isLocked) {
    return <LockScreen />;
  }

  if (profile && !profile.onboardingCompleted) {
    return <OnboardingFlow onComplete={() => setActiveTab('home')} />;
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const openAccountEditor = (acc?: BankAccount | null) => {
    setEditingAccount(acc ?? null);
    setAccountModalOpen(true);
  };

  const openCardEditor = (card?: CreditCard | null) => {
    setEditingCard(card ?? null);
    setCardModalOpen(true);
  };

  return (
    <div className="flex min-h-dvh bg-faline-cream text-faline-coffee dark:bg-zinc-950 dark:text-faline-cream">
      {/* Barra lateral Desktop */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-border-soft bg-surface p-5 md:flex dark:border-zinc-800 dark:bg-zinc-900">
        <FalineLogo variant="horizontal" size="md" />
        <p className="mt-1 text-[11px] text-faline-taupe">Sua vida financeira, no seu ritmo.</p>

        <Button onClick={() => setQuickOpen(true)} className="mt-6 w-full">
          <Plus className="h-4 w-4" />
          Ação rápida
        </Button>

        <nav className="mt-6 flex-1 space-y-1.5" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-faline-blue/20 text-faline-deep dark:text-faline-blue'
                    : 'text-faline-taupe hover:bg-faline-cream dark:text-zinc-400 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Conteúdo principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Cabeçalho Mobile */}
        <header className="no-print safe-top sticky top-0 z-30 flex items-center justify-between border-b border-border-soft/70 bg-faline-cream/90 px-4 py-3 backdrop-blur-md md:hidden dark:border-zinc-800 dark:bg-zinc-950/90">
          <FalineLogo variant="horizontal" size="sm" />
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-faline-blue/20 px-2 py-1 text-[11px] font-medium text-faline-deep">
                <Bell className="h-3.5 w-3.5" />
                {unreadCount}
              </span>
            )}
            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              aria-label="Ação rápida"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-faline-deep text-white shadow-xs active:scale-95"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Banners de status offline / atualização PWA (somente Web/PWA, nunca no APK nativo) */}
        {!isOnline && !nativeApp && (
          <div className="no-print flex items-center justify-center gap-2 bg-faline-beige/40 px-4 py-1.5 text-xs font-medium text-faline-coffee dark:bg-zinc-800 dark:text-faline-cream">
            <WifiOff className="h-3.5 w-3.5" />
            Modo offline ativo — seus dados continuam salvos localmente.
          </div>
        )}

        {!nativeApp && <PwaUpdateBanner />}

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-5 pb-28 md:px-8 md:pb-10">
          <Suspense
            fallback={
              <div className="py-12 text-center text-sm text-faline-taupe">Carregando...</div>
            }
          >
            {activeTab === 'home' && (
              <DashboardPage
                onOpenQuickAction={() => setQuickOpen(true)}
                onOpenNewAccount={() => openAccountEditor(null)}
              />
            )}
            {activeTab === 'transactions' && (
              <TransactionsPage
                onOpenImport={() => setImportOpen(true)}
                onOpenQuickAction={() => setQuickOpen(true)}
                onOpenAccountModal={openAccountEditor}
                onOpenCategoriesModal={() => setCategoriesModalOpen(true)}
              />
            )}
            {activeTab === 'planning' && <PlanningPage onOpenCardModal={openCardEditor} />}
            {activeTab === 'insights' && <InsightsPage />}
            {activeTab === 'profile' && (
              <ProfilePage onOpenCategoriesModal={() => setCategoriesModalOpen(true)} />
            )}
          </Suspense>
        </main>
      </div>

      {/* Navegação inferior fixa Mobile (com área segura iPhone & Android) */}
      <nav
        aria-label="Navegação inferior"
        className="no-print safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border-soft bg-surface/95 backdrop-blur-md md:hidden dark:border-zinc-800 dark:bg-zinc-900/95"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? 'text-faline-deep dark:text-faline-blue'
                    : 'text-faline-taupe dark:text-zinc-400'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.3]' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <QuickActionModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        onOpenImport={() => setImportOpen(true)}
        onOpenNewAccount={() => openAccountEditor(null)}
        onOpenNewCard={() => openCardEditor(null)}
        onOpenCategories={() => setCategoriesModalOpen(true)}
      />
      <ImportStatementModal open={importOpen} onClose={() => setImportOpen(false)} />
      <AccountAndInstitutionModal
        open={accountModalOpen}
        onClose={() => {
          setAccountModalOpen(false);
          setEditingAccount(null);
        }}
        editingAccount={editingAccount}
      />
      <CreditCardModal
        open={cardModalOpen}
        onClose={() => {
          setCardModalOpen(false);
          setEditingCard(null);
        }}
        editingCard={editingCard}
      />
      <CategoriesAndRulesModal
        open={categoriesModalOpen}
        onClose={() => setCategoriesModalOpen(false)}
      />
    </div>
  );
}

export function App() {
  return (
    <FalineProvider>
      <FalineShell />
    </FalineProvider>
  );
}

export default App;
