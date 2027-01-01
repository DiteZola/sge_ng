import React, { useEffect, useState, useRef } from 'react';
import { RefreshCw, Sparkles, Clock, ShieldCheck, WifiOff, ArrowUpCircle, ChevronUp, Check, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { appUpdateService, AppUpdateState } from '../services/appUpdateService';

const VERSAO_ATUAL_BUILD: string =
  typeof __SGE_APP_VERSION__ !== 'undefined' ? __SGE_APP_VERSION__ : 'dev-local';

export const VersionUpdateBanner: React.FC = () => {
  const [swState, setSwState] = useState<AppUpdateState>(() => appUpdateService.getState());
  const [modoCompactoMaisTarde, setModoCompactoMaisTarde] = useState<boolean>(false);
  const [atualizando, setAtualizando] = useState<boolean>(false);
  const [avisoOffline, setAvisoOffline] = useState<string | null>(null);
  const lembrarMaisTardeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lastDeferredVersionRef = useRef<string | null>(null);

  useEffect(() => {
    const unsub = appUpdateService.subscrever((estado) => {
      setSwState(estado);
      setAtualizando(estado.updatingNow);
      if (estado.offlineNotice) {
        setAvisoOffline(estado.offlineNotice);
      } else if (!estado.updatingNow && typeof navigator !== 'undefined' && navigator.onLine) {
        setAvisoOffline(null);
      }
      if (
        estado.updateAvailable &&
        estado.latestVersion &&
        estado.latestVersion !== lastDeferredVersionRef.current &&
        !estado.latestVersion.startsWith('Nova versão')
      ) {
        lastDeferredVersionRef.current = null;
        setModoCompactoMaisTarde(false);
      }
    });

    const onOnline = () => {
      setAvisoOffline(null);
    };
    window.addEventListener('online', onOnline);

    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      if (lembrarMaisTardeTimerRef.current) clearTimeout(lembrarMaisTardeTimerRef.current);
    };
  }, []);

  const handleAceitarEAtualizar = async () => {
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
    } catch {
      setAtualizando(false);
    }
  };

  const handleFazerMaisTarde = () => {
    lastDeferredVersionRef.current = swState.latestVersion || 'Nova versão';
    appUpdateService.dispensarBannerTemporariamente();
    setModoCompactoMaisTarde(true);
    if (lembrarMaisTardeTimerRef.current) {
      clearTimeout(lembrarMaisTardeTimerRef.current);
    }
    lembrarMaisTardeTimerRef.current = setTimeout(() => {
      lastDeferredVersionRef.current = null;
      setModoCompactoMaisTarde(false);
    }, 5 * 60 * 1000);
  };

  const temNovaVersao =
    swState.updateAvailable ||
    Boolean(
      swState.latestVersion &&
        VERSAO_ATUAL_BUILD &&
        VERSAO_ATUAL_BUILD !== 'dev-local' &&
        swState.latestVersion !== VERSAO_ATUAL_BUILD
    );

  if (!temNovaVersao) {
    if (swState.updateValidationStatus === 'validated' && swState.updateValidationMessage) {
      return (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-[200] max-w-md w-[calc(100vw-2rem)] bg-emerald-950/95 text-white rounded-xl shadow-2xl border border-emerald-400/70 px-3.5 py-2.5 flex items-center gap-2.5 no-print backdrop-blur-md"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0 flex-1 text-xs">
            <p className="font-bold text-emerald-200 leading-tight">Sistema Atualizado e Validado</p>
            <p className="text-[11px] text-emerald-100/90 truncate">{swState.updateValidationMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => appUpdateService.dispensarValidacaoPosAtualizacao()}
            className="p-1 text-emerald-300 hover:text-white rounded-lg hover:bg-emerald-900/70 cursor-pointer"
            title="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    }
    return null;
  }

  const versaoNovaLabel = swState.latestAppVersion
    ? `v${swState.latestAppVersion}`
    : swState.latestVersion || 'Nova versão';
  const versaoAtualLabel = (() => {
    try {
      const m = document.querySelector('meta[name="sge-app-version"]')?.getAttribute('content')?.trim();
      return m ? `v${m}` : VERSAO_ATUAL_BUILD;
    } catch {
      return VERSAO_ATUAL_BUILD;
    }
  })();

  if (modoCompactoMaisTarde) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-4 z-[200] max-w-[calc(100vw-2rem)] bg-slate-900/95 dark:bg-slate-950/95 text-white rounded-xl shadow-2xl border border-amber-400/70 px-3.5 py-2.5 flex flex-wrap items-center gap-2.5 no-print backdrop-blur-md"
      >
        <div className="flex items-center gap-2 min-w-0">
          <ArrowUpCircle className="h-4 w-4 text-amber-400 shrink-0" />
          <div className="text-[11px] leading-tight">
            <span className="font-bold text-amber-300 block">Nova atualização aguardando aceitação</span>
            <span className="text-slate-300 font-mono text-[10px]">
              {versaoAtualLabel} → {versaoNovaLabel}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() => setModoCompactoMaisTarde(false)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Expandir pedido de atualização"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={atualizando}
            onClick={handleAceitarEAtualizar}
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-amber-700 text-slate-950 font-black text-[11px] rounded-lg flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${atualizando ? 'animate-spin' : ''}`} />
            <span>{atualizando ? 'A Atualizar...' : 'Aceitar e Atualizar'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="Nova versão do sistema disponível para atualização"
      className="fixed bottom-4 left-4 z-[200] max-w-md w-[calc(100vw-2rem)] bg-slate-900 dark:bg-slate-950 text-white rounded-2xl shadow-2xl border-2 border-amber-400/80 p-4 no-print"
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
              <span>Nova Versão Disponível — Aceitar Atualização</span>
            </h4>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">
            Está disponível uma nova versão do sistema. Deseja aceitar a atualização agora para aplicar as melhorias e manter a sincronização total?
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-slate-300 bg-slate-800/80 border border-slate-700/80 rounded-lg px-2.5 py-1.5">
            <span>Atual: <strong className="text-slate-100">{versaoAtualLabel}</strong></span>
            <span className="text-slate-500">•</span>
            <span>Nova: <strong className="text-emerald-300">{versaoNovaLabel}</strong></span>
          </div>
          {swState.updateValidationStatus === 'retry_needed' && swState.updateValidationMessage && (
            <div className="flex items-start gap-1.5 text-[11px] text-amber-200 bg-amber-950/80 border border-amber-600/70 rounded-lg px-2.5 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
              <span>{swState.updateValidationMessage}</span>
            </div>
          )}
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
          onClick={handleAceitarEAtualizar}
          className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-amber-700 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md transition-colors cursor-pointer"
        >
          {atualizando ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
          <span>{atualizando ? 'A Sincronizar e Atualizar...' : 'Aceitar e Atualizar Agora'}</span>
        </button>
      </div>
    </aside>
  );
};
