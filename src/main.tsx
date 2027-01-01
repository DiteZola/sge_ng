import React, { StrictMode, Component, ErrorInfo, ReactNode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { enforceHttpsTransport } from './utils/securityTransport';

const EmptyFallback = () => null;

const LegalPoliciesModal = lazy(() =>
  import('./components/LegalPoliciesModal')
    .then((m) => ({ default: m.LegalPoliciesModal }))
    .catch(() => ({ default: EmptyFallback }))
);
const CookieConsentBanner = lazy(() =>
  import('./components/CookieConsentBanner')
    .then((m) => ({ default: m.CookieConsentBanner }))
    .catch(() => ({ default: EmptyFallback }))
);

class OptionalOverlayBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    // Falha silenciosa em banners secundários nunca deve interromper o sistema principal
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

try {
  const rawCfg = typeof localStorage !== 'undefined' ? localStorage.getItem('sge_configuracao_sistema') : null;
  const parsedCfg = rawCfg ? JSON.parse(rawCfg) : null;
  enforceHttpsTransport(parsedCfg?.forcarHTTPS !== false);
} catch {
  enforceHttpsTransport(true);
}

try {
  if (typeof window !== 'undefined' && (window.location.search.includes('_sge_v=') || window.location.search.includes('_sge_nr='))) {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('_sge_v');
    cleanUrl.searchParams.delete('_sge_nr');
    window.history.replaceState({}, document.title, cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
  }
} catch {}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[SGE ErrorBoundary] Falha capturada na renderização:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 text-center font-sans">
          <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/20 text-amber-400 mx-auto flex items-center justify-center font-black text-xl">
              !
            </div>
            <h1 className="text-lg font-bold">Recuperação de Inicialização do SKOLA360</h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              O sistema encontrou uma oscilação na renderização inicial. Os seus dados no dispositivo estão protegidos.
            </p>
            <div className="space-y-2 pt-2">
              <button
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                }}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md"
              >
                Continuar Sem Reiniciar
              </button>
              <button
                onClick={() => {
                  if (typeof navigator !== 'undefined' && !navigator.onLine) {
                    this.setState({ hasError: false, error: null });
                    return;
                  }
                  window.location.reload();
                }}
                className="w-full py-2 px-4 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-xs font-medium transition-all cursor-pointer"
              >
                Recarregar Página (Apenas Online)
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <AppErrorBoundary>
        <App />
        <OptionalOverlayBoundary>
          <Suspense fallback={null}>
            <LegalPoliciesModal />
          </Suspense>
        </OptionalOverlayBoundary>
        <OptionalOverlayBoundary>
          <Suspense fallback={null}>
            <CookieConsentBanner />
          </Suspense>
        </OptionalOverlayBoundary>
      </AppErrorBoundary>
    </StrictMode>,
  );
}

// Inicializar hidratação de texto IDB após a primeira pintura; registar SW e atualizações sem competir com o carregamento inicial
if (typeof window !== 'undefined') {
  const startHydration = () => {
    import('./services/offlineStorage')
      .then((m) => m.offlineStorage.hidratarArmazenamentoDoIndexedDB())
      .then(() => {
        window.dispatchEvent(new CustomEvent('sge_idb_hydrated'));
      })
      .catch(() => {});
  };
  const startWorkersAndUpdates = () => {
    import('./services/appUpdateService').then((m) => m.appUpdateService.inicializar()).catch(() => {});
    import('./services/notificationService')
      .then((m) => {
        m.notificationService.inicializarServiceWorker();
        if (typeof navigator === 'undefined' || navigator.onLine) {
          const schedulePrecache = () => {
            if (typeof (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback === 'function') {
              (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(
                () => m.notificationService.precacheAllOfflineModules(false),
                { timeout: 6000 }
              );
            } else {
              m.notificationService.precacheAllOfflineModules(false);
            }
          };
          setTimeout(schedulePrecache, 5000);
        }
      })
      .catch(() => {});
  };

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => setTimeout(startHydration, 40));
  } else {
    setTimeout(startHydration, 60);
  }

  setTimeout(startWorkersAndUpdates, 250);

  setTimeout(() => {
    import('./services/periodicBackupService').then((m) => m.periodicBackupService.iniciarAgendador()).catch(() => {});
  }, 12000);
}
