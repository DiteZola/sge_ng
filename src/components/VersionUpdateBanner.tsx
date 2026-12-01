import React, { useEffect, useState, useCallback, useRef } from 'react';
import { RefreshCw, Sparkles, Clock, ShieldCheck, WifiOff, ArrowUpCircle, ChevronUp } from 'lucide-react';
import { appUpdateService, AppUpdateState } from '../services/appUpdateService';

const VERSAO_ATUAL_BUILD: string =
  typeof __SGE_APP_VERSION__ !== 'undefined' ? __SGE_APP_VERSION__ : 'dev-local';

function normalizarVersao(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function obterCandidatosVersionJson(): string[] {
  if (typeof window === 'undefined') return [];
  const ts = Date.now();
  const urls = new Set<string>();
  try {
    urls.add(new URL(`./version.json?t=${ts}`, document.baseURI).href);
  } catch {}
  try {
    const path = window.location.pathname || '/';
    if (path.includes('/docs')) {
      urls.add(`${window.location.origin}/docs/version.json?t=${ts}`);
    }
    urls.add(`${window.location.origin}/version.json?t=${ts}`);
  } catch {}
  return Array.from(urls);
}

export const VersionUpdateBanner: React.FC = () => {
  const [swState, setSwState] = useState<AppUpdateState>(() => appUpdateService.getState());
  const [versaoRemota, setVersaoRemota] = useState<string | null>(() => appUpdateService.getState().latestVersion);
  const [novaVersaoDetetada, setNovaVersaoDetetada] = useState<boolean>(() => appUpdateService.getState().updateAvailable);
  const [modoCompactoMaisTarde, setModoCompactoMaisTarde] = useState<boolean>(false);
  const [atualizando, setAtualizando] = useState<boolean>(false);
  const [avisoOffline, setAvisoOffline] = useState<string | null>(null);
  const lembrarMaisTardeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const verificarVersionJsonContraBuild = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }

    const candidatos = obterCandidatosVersionJson();
    for (const url of candidatos) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
      try {
        const resp = await fetch(url, {
          method: 'GET',
          cache: 'no-store',
          signal: controller?.signal,
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache'
          }
        });
        if (timer) clearTimeout(timer);
        if (!resp.ok) continue;
        const ct = resp.headers.get('content-type') || '';
        if (!ct.includes('json') && !ct.includes('text/plain')) continue;
        const json = await resp.json().catch(() => null);
        const serverVer = normalizarVersao(json?.version);
        if (!serverVer) continue;

        const localVer = normalizarVersao(VERSAO_ATUAL_BUILD);
        if (localVer && localVer !== 'dev-local' && serverVer !== localVer) {
          setVersaoRemota(serverVer);
          setNovaVersaoDetetada(true);
          setAvisoOffline(null);
        }
        break;
      } catch {
        if (timer) clearTimeout(timer);
      }
    }
  }, []);

  useEffect(() => {
    const unsub = appUpdateService.subscrever((estado) => {
      setSwState(estado);
      setAtualizando(estado.updatingNow);
      if (estado.offlineNotice) {
        setAvisoOffline(estado.offlineNotice);
      }
      if (estado.updateAvailable) {
        setNovaVersaoDetetada(true);
        if (estado.latestVersion) {
          setVersaoRemota(estado.latestVersion);
        }
      }
    });

    // Verificação inicial não bloqueante após pintura da interface
    const initTimer = setTimeout(() => {
      verificarVersionJsonContraBuild().catch(() => {});
    }, 1100);

    const intervalId = setInterval(() => {
      if (
        (typeof navigator === 'undefined' || navigator.onLine) &&
        (typeof document === 'undefined' || document.visibilityState === 'visible')
      ) {
        verificarVersionJsonContraBuild().catch(() => {});
      }
    }, 90 * 1000);

    const onOnline = () => {
      setAvisoOffline(null);
      verificarVersionJsonContraBuild().catch(() => {});
    };
    const onFocus = () => {
      verificarVersionJsonContraBuild().catch(() => {});
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        verificarVersionJsonContraBuild().catch(() => {});
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      unsub();
      clearTimeout(initTimer);
      clearInterval(intervalId);
      if (lembrarMaisTardeTimerRef.current) clearTimeout(lembrarMaisTardeTimerRef.current);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [verificarVersionJsonContraBuild]);

  const handleAtualizarAgora = async () => {
    if (atualizando) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setAvisoOffline(
        'Sem ligação à internet neste momento. Pode continuar a trabalhar normalmente offline; a atualização será aplicada assim que houver rede.'
      );
      return;
    }

    setAtualizando(true);
    setAvisoOffline(null);
    try {
      await appUpdateService.aplicarAtualizacaoESincronizar();
      const estadoPosSync = appUpdateService.getState();
      if (estadoPosSync.offlineNotice) {
        setAvisoOffline(estadoPosSync.offlineNotice);
        setAtualizando(false);
        return;
      }
      // Caso o SW não tenha forçado reload direto (ex: atualização via version.json sem SW waiting)
      if (typeof window !== 'undefined' && navigator.onLine !== false) {
        if ('caches' in window) {
          const keys = await caches.keys().catch(() => []);
          await Promise.all(
            keys
              .filter(
                (k) =>
                  !k.includes('google-fonts') &&
                  !k.includes('gstatic-fonts') &&
                  !k.includes('workbox-precache')
              )
              .map((k) => caches.delete(k).catch(() => {}))
          );
        }
        window.location.reload();
      }
    } catch {
      setAtualizando(false);
    }
  };

  const handleFazerMaisTarde = () => {
    setModoCompactoMaisTarde(true);
    if (lembrarMaisTardeTimerRef.current) {
      clearTimeout(lembrarMaisTardeTimerRef.current);
    }
    // Volta a expandir suavemente após 10 minutos como lembrete persistente
    lembrarMaisTardeTimerRef.current = setTimeout(() => {
      setModoCompactoMaisTarde(false);
    }, 10 * 60 * 1000);
  };

  const temNovaVersao =
    novaVersaoDetetada ||
    swState.updateAvailable ||
    Boolean(
      versaoRemota &&
        VERSAO_ATUAL_BUILD &&
        VERSAO_ATUAL_BUILD !== 'dev-local' &&
        versaoRemota !== VERSAO_ATUAL_BUILD
    );

  if (!temNovaVersao) {
    return null;
  }

  const versaoNovaLabel = versaoRemota || swState.latestVersion || 'Nova versão';

  // Modo compacto persistente após clicar "Fazer Mais Tarde" (mantém o aviso visível e acessível)
  if (modoCompactoMaisTarde) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-4 z-[98] max-w-[calc(100vw-2rem)] bg-slate-900/95 dark:bg-slate-950/95 text-white rounded-xl shadow-2xl border border-amber-400/70 px-3.5 py-2.5 flex flex-wrap items-center gap-2.5 no-print backdrop-blur-md"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <div className="text-[11px] leading-tight">
            <span className="font-bold text-amber-300 block">Atualização obrigatória pendente</span>
            <span className="text-slate-300 font-mono text-[10px]">
              {VERSAO_ATUAL_BUILD} → {versaoNovaLabel}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() => setModoCompactoMaisTarde(false)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Expandir aviso de atualização"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={atualizando}
            onClick={handleAtualizarAgora}
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-amber-700 text-slate-950 font-black text-[11px] rounded-lg flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${atualizando ? 'animate-spin' : ''}`} />
            <span>{atualizando ? 'A Atualizar...' : 'Atualizar Agora'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <aside
      role="alert"
      aria-label="Atualização obrigatória do sistema disponível"
      className="fixed bottom-4 left-4 z-[98] max-w-md w-[calc(100vw-2rem)] bg-slate-900 dark:bg-slate-950 text-white rounded-2xl shadow-2xl border-2 border-amber-400/80 p-4 no-print"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0 mt-0.5">
          {atualizando ? (
            <RefreshCw className="w-5 h-5 animate-spin" />
          ) : (
            <ArrowUpCircle className="w-5 h-5" />
          )}
        </div>
        <div className="space-y-1.5 flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black tracking-wide uppercase text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Atualização Obrigatória Disponível</span>
            </h4>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">
            Foi publicada uma nova versão do SGE-NG. Recomendamos atualizar agora para aplicar as correções e manter a compatibilidade total com o servidor.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-slate-300 bg-slate-800/80 border border-slate-700/80 rounded-lg px-2.5 py-1.5">
            <span>Atual: <strong className="text-slate-100">{VERSAO_ATUAL_BUILD}</strong></span>
            <span className="text-slate-500">•</span>
            <span>Nova: <strong className="text-emerald-300">{versaoNovaLabel}</strong></span>
          </div>
          {avisoOffline && (
            <div className="flex items-start gap-1.5 text-[11px] text-amber-200 bg-amber-950/70 border border-amber-700/60 rounded-lg px-2.5 py-1.5">
              <WifiOff className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
              <span>{avisoOffline}</span>
            </div>
          )}
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 pt-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Os seus dados locais e alterações pendentes são salvaguardados antes de reiniciar</span>
          </div>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={atualizando}
          onClick={handleFazerMaisTarde}
          className="px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Fazer Mais Tarde</span>
        </button>
        <button
          type="button"
          disabled={atualizando}
          onClick={handleAtualizarAgora}
          className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-amber-700 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${atualizando ? 'animate-spin' : ''}`} />
          <span>{atualizando ? 'A Sincronizar e Atualizar...' : 'Atualizar Agora'}</span>
        </button>
      </div>
    </aside>
  );
};
