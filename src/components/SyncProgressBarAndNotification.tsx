import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Cloud, 
  CloudOff,
  CheckCircle2, 
  RefreshCw, 
  UploadCloud,
  X,
  Sparkles,
  Move,
  AlertTriangle,
  ShieldCheck
} from 'lucide-react';
import { firebaseSyncEngine, SyncStatus } from '../services/firebaseSyncEngine';
import { dbService } from '../services/storage';
import { notificationService } from '../services/notificationService';

interface SyncProgressBarAndNotificationProps {
  onSyncComplete?: () => void;
}

type SyncWidgetCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

interface SyncWidgetPos {
  mode: 'corner' | 'free';
  corner: SyncWidgetCorner;
  x?: number;
  y?: number;
}

const POS_STORAGE_KEY = 'sge_sync_widget_pos';
const DEFAULT_WIDGET_POS: SyncWidgetPos = { mode: 'corner', corner: 'bottom-right' };

function loadSavedWidgetPos(): SyncWidgetPos {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_WIDGET_POS;
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (!raw) return DEFAULT_WIDGET_POS;
    const parsed = JSON.parse(raw) as SyncWidgetPos;
    if (parsed && (parsed.mode === 'corner' || parsed.mode === 'free')) {
      return {
        mode: parsed.mode,
        corner: parsed.corner || 'bottom-right',
        x: typeof parsed.x === 'number' ? parsed.x : undefined,
        y: typeof parsed.y === 'number' ? parsed.y : undefined
      };
    }
  } catch {}
  return DEFAULT_WIDGET_POS;
}

function saveWidgetPos(pos: SyncWidgetPos) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(pos));
    }
  } catch {}
}

export const SyncProgressBarAndNotification: React.FC<SyncProgressBarAndNotificationProps> = ({
  onSyncComplete
}) => {
  const [status, setStatus] = useState<SyncStatus>(() => firebaseSyncEngine.getStatus());
  const [notificacaoVisivel, setNotificacaoVisivel] = useState(false);
  const [mensagemNotificacao, setMensagemNotificacao] = useState('');
  const [horaNotificacao, setHoraNotificacao] = useState('');
  const [notifEhFinanceiro, setNotifEhFinanceiro] = useState(false);
  const [finOfflineLista, setFinOfflineLista] = useState(() => dbService.getFinanceiroOfflinePendente());
  const [alertaFinBannerVisivel, setAlertaFinBannerVisivel] = useState(false);
  const [modalDetalhesAberto, setModalDetalhesAberto] = useState(false);
  const [offlineCache, setOfflineCache] = useState(() => notificationService.obterEstadoCacheOffline());
  const notifTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Estado de posicionamento móvel (arrastável para qualquer ponto ou canto da janela)
  const [widgetPos, setWidgetPos] = useState<SyncWidgetPos>(() => loadSavedWidgetPos());
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const clampCoordinates = useCallback((x: number, y: number, w: number, h: number) => {
    if (typeof window === 'undefined') return { x, y };
    const margin = 10;
    const maxX = Math.max(margin, window.innerWidth - Math.max(w, 120) - margin);
    const maxY = Math.max(margin, window.innerHeight - Math.max(h, 48) - margin);
    return {
      x: Math.min(Math.max(margin, Math.round(x)), maxX),
      y: Math.min(Math.max(margin, Math.round(y)), maxY)
    };
  }, []);

  // Re-limitar posição livre caso a janela seja redimensionada
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setWidgetPos(prev => {
        if (prev.mode !== 'free' || typeof prev.x !== 'number' || typeof prev.y !== 'number') {
          return prev;
        }
        const rect = containerRef.current?.getBoundingClientRect();
        const clamped = clampCoordinates(prev.x, prev.y, rect?.width || 320, rect?.height || 90);
        if (clamped.x === prev.x && clamped.y === prev.y) return prev;
        const next: SyncWidgetPos = { ...prev, x: clamped.x, y: clamped.y };
        saveWidgetPos(next);
        return next;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [clampCoordinates]);

  const handleDragStart = useCallback((e: React.PointerEvent<HTMLElement>, allowOnButton: boolean = false) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const targetEl = e.target as HTMLElement | null;
    if (!allowOnButton && targetEl?.closest('button, a, input, select')) {
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false
    };
    suppressClickRef.current = false;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePointerMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds || !ds.active) return;
      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      if (!ds.moved && Math.hypot(dx, dy) < 5) return;

      if (!ds.moved) {
        ds.moved = true;
        suppressClickRef.current = true;
        setIsDragging(true);
      }

      const clamped = clampCoordinates(ds.origLeft + dx, ds.origTop + dy, ds.width, ds.height);
      const nextPos: SyncWidgetPos = {
        mode: 'free',
        corner: widgetPos.corner,
        x: clamped.x,
        y: clamped.y
      };
      setWidgetPos(nextPos);
    };

    const handlePointerUp = () => {
      const ds = dragStateRef.current;
      if (!ds) return;
      if (ds.moved) {
        setWidgetPos(current => {
          saveWidgetPos(current);
          return current;
        });
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }
      dragStateRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [clampCoordinates, widgetPos.corner]);

  const snapToCorner = (corner: SyncWidgetCorner) => {
    const next: SyncWidgetPos = { mode: 'corner', corner };
    setWidgetPos(next);
    saveWidgetPos(next);
  };

  useEffect(() => {
    // 1. Escuta de status do motor de sincronização
    const unsub = firebaseSyncEngine.subscreverStatus((novoStatus) => {
      setStatus(novoStatus);
    });

    // 2. Escuta do evento de progresso detalhado
    const handleProgresso = (e: any) => {
      if (e.detail) {
        setStatus(prev => ({
          ...prev,
          progressoPercentual: e.detail.percentual ?? prev.progressoPercentual,
          etapaAtual: e.detail.etapa || prev.etapaAtual,
          emSincronizacao: e.detail.emSincronizacao ?? prev.emSincronizacao
        }));
      }
    };

    // 3. Escuta do evento de sincronização concluída com notificação garantida
    const handleNotificacao = (e: any) => {
      const msg = e.detail?.mensagem || 'Dados sincronizados com sucesso entre o dispositivo e o Firebase!';
      const hora = e.detail?.hora || new Date().toLocaleTimeString('pt-AO');
      const ehFin = Boolean(e.detail?.financeiroSincronizado);
      setMensagemNotificacao(msg);
      setHoraNotificacao(hora);
      setNotifEhFinanceiro(ehFin);
      setNotificacaoVisivel(true);
      setFinOfflineLista(dbService.getFinanceiroOfflinePendente());
      if (ehFin) {
        setAlertaFinBannerVisivel(false);
      }

      if (onSyncComplete) {
        onSyncComplete();
      }

      if (notifTimerRef.current) {
        clearTimeout(notifTimerRef.current);
      }
      // Para movimentos financeiros sensíveis mantém 14s para leitura tranquila; normal 7s
      notifTimerRef.current = setTimeout(() => {
        setNotificacaoVisivel(false);
        setNotifEhFinanceiro(false);
        notifTimerRef.current = null;
      }, ehFin ? 14000 : 7000);
    };

    const handleAlertaFinanceiroOffline = () => {
      setFinOfflineLista(dbService.getFinanceiroOfflinePendente());
      setAlertaFinBannerVisivel(true);
    };

    const handleFinanceiroSincronizado = (e: any) => {
      setFinOfflineLista(dbService.getFinanceiroOfflinePendente());
      setAlertaFinBannerVisivel(false);
      const total = Number(e.detail?.total || 0);
      const valor = Number(e.detail?.totalValorKz || 0);
      const tipos = Array.isArray(e.detail?.tipos) ? e.detail.tipos.join(', ') : 'Pagamentos/Despesas';
      if (total > 0) {
        setMensagemNotificacao(
          `Confirmação de Segurança Financeira: ${total} movimento(s) offline (${tipos} · ${valor.toLocaleString('pt-AO')} Kz) já foi/foram sincronizado(s) e guardado(s) com segurança no servidor!`
        );
        setHoraNotificacao(e.detail?.hora || new Date().toLocaleTimeString('pt-AO'));
        setNotifEhFinanceiro(true);
        setNotificacaoVisivel(true);
        if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
        notifTimerRef.current = setTimeout(() => {
          setNotificacaoVisivel(false);
          setNotifEhFinanceiro(false);
          notifTimerRef.current = null;
        }, 15000);
      }
    };

    const atualizarStatusSnapshot = () => {
      setStatus(firebaseSyncEngine.getStatus());
      setFinOfflineLista(dbService.getFinanceiroOfflinePendente());
    };

    window.addEventListener('sge_sync_progresso', handleProgresso);
    window.addEventListener('sge_sync_notificacao', handleNotificacao);
    window.addEventListener('sge_alerta_financeiro_offline', handleAlertaFinanceiroOffline);
    window.addEventListener('sge_financeiro_offline_sincronizado', handleFinanceiroSincronizado);
    window.addEventListener('sge_pending_sync_changed', atualizarStatusSnapshot);
    window.addEventListener('sge_rede_status_changed', atualizarStatusSnapshot);
    window.addEventListener('online', atualizarStatusSnapshot);
    window.addEventListener('offline', atualizarStatusSnapshot);

    const unsubOfflineCache = notificationService.subscreverProgressoCacheOffline((estado) => {
      setOfflineCache(estado);
    });
    notificationService.solicitarEstadoCacheOffline();

    return () => {
      unsub();
      unsubOfflineCache();
      if (notifTimerRef.current) {
        clearTimeout(notifTimerRef.current);
        notifTimerRef.current = null;
      }
      window.removeEventListener('sge_sync_progresso', handleProgresso);
      window.removeEventListener('sge_sync_notificacao', handleNotificacao);
      window.removeEventListener('sge_alerta_financeiro_offline', handleAlertaFinanceiroOffline);
      window.removeEventListener('sge_financeiro_offline_sincronizado', handleFinanceiroSincronizado);
      window.removeEventListener('sge_pending_sync_changed', atualizarStatusSnapshot);
      window.removeEventListener('sge_rede_status_changed', atualizarStatusSnapshot);
      window.removeEventListener('online', atualizarStatusSnapshot);
      window.removeEventListener('offline', atualizarStatusSnapshot);
    };
  }, [onSyncComplete]);

  // Verifica se o dispositivo já foi inicializado ou se o utilizador já usa o sistema
  const isDispositivoInicializado = () => {
    try {
      if (typeof localStorage === 'undefined') return true;
      const jaInicializado = localStorage.getItem('sge_dispositivo_inicializado') === 'true';
      const jaSincronizou = localStorage.getItem('sge_primeira_sincronizacao_concluida') === 'true';
      const temFuncionarios = !!localStorage.getItem('sge_funcionarios');
      const temEscolas = !!localStorage.getItem('sge_escolas');
      const isAuth = localStorage.getItem('sge_authenticated') === 'true';
      return jaInicializado || jaSincronizou || isAuth || (temFuncionarios && temEscolas);
    } catch {
      return true;
    }
  };

  const [dispositivoJaConfigurado, setDispositivoJaConfigurado] = useState<boolean>(() => isDispositivoInicializado());
  const [overlayMinimizado, setOverlayMinimizado] = useState(false);

  useEffect(() => {
    if (status.progressoPercentual === 100 || (!status.emSincronizacao && status.ultimaSincronizacao)) {
      try {
        localStorage.setItem('sge_dispositivo_inicializado', 'true');
        localStorage.setItem('sge_primeira_sincronizacao_concluida', 'true');
      } catch {}
      setDispositivoJaConfigurado(true);
    }
  }, [status.progressoPercentual, status.emSincronizacao, status.ultimaSincronizacao]);

  const handleForcarSincronizacao = async () => {
    try {
      await firebaseSyncEngine.sincronizarTudoImediato();
      notificationService.precacheAllOfflineModules(false);
    } catch (err) {
      console.warn('Erro ao disparar sincronização manual:', err);
    }
  };

  // Indicador compacto e NÃO-BLOQUEANTE durante a sincronização em segundo plano após abertura
  const deveExibirCardProgresso = !overlayMinimizado && status.emSincronizacao && status.progressoPercentual > 0 && status.progressoPercentual < 100 && (!dispositivoJaConfigurado || status.totalPendentes === 0);
  // Indicador compacto ao reconectar quando há fila offline a ser escoada
  const deveExibirEscoamentoFila = dispositivoJaConfigurado && status.emSincronizacao && status.totalPendentes > 0;
  // Pill compacto e NÃO-BLOQUEANTE quando offline com alterações na fila local
  const deveExibirPillOfflinePendente = !status.isOnline && (status.totalPendentes > 0 || finOfflineLista.length > 0) && !deveExibirCardProgresso && !notificacaoVisivel;
  const deveExibirAlertaFinBanner = (finOfflineLista.length > 0 && (!status.isOnline || alertaFinBannerVisivel));

  const temFloatingVisivel = deveExibirCardProgresso || notificacaoVisivel || deveExibirEscoamentoFila || deveExibirPillOfflinePendente || deveExibirAlertaFinBanner;

  const cornerClassMap: Record<SyncWidgetCorner, string> = {
    'bottom-right': 'bottom-5 right-5',
    'bottom-left': 'bottom-5 left-5',
    'top-right': 'top-5 right-5',
    'top-left': 'top-5 left-5'
  };

  const floatingPositionStyle: React.CSSProperties | undefined =
    widgetPos.mode === 'free' && typeof widgetPos.x === 'number' && typeof widgetPos.y === 'number'
      ? { left: `${widgetPos.x}px`, top: `${widgetPos.y}px` }
      : undefined;

  const floatingPositionClass =
    widgetPos.mode === 'free' && floatingPositionStyle
      ? 'fixed z-[95]'
      : `fixed z-[95] ${cornerClassMap[widgetPos.corner || 'bottom-right']}`;

  return (
    <>
      {temFloatingVisivel && (
        <div
          ref={containerRef}
          style={floatingPositionStyle}
          className={`${floatingPositionClass} ${isDragging ? 'select-none transition-none' : 'transition-[box-shadow]'} no-print`}
        >
          {/* 1. CARTÃO FLUTUANTE NÃO-BLOQUEANTE DE PROGRESSO EM SEGUNDO PLANO */}
          {deveExibirCardProgresso && (
            <aside
              aria-label="Progresso de sincronização em segundo plano"
              onPointerDown={(e) => handleDragStart(e, false)}
              className={`bg-slate-900 border border-blue-500/40 rounded-2xl p-4 max-w-sm w-[calc(100vw-2rem)] sm:w-80 shadow-2xl text-white animate-fadeIn touch-none ${
                isDragging ? 'cursor-grabbing ring-2 ring-blue-400/60' : 'cursor-grab'
              }`}
              title="Arraste para mover para qualquer canto da janela"
            >
              <div className="flex items-center justify-between mb-2.5 gap-2">
                <div className="flex items-center space-x-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0">
                    <Cloud className="w-4 h-4 animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-black text-white flex items-center space-x-1.5">
                      <span className="truncate">A Sincronizar Dispositivo</span>
                      <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                    </h3>
                    <p className="text-[10px] text-slate-400 truncate">Firebase Firestore ↔ Dispositivo</p>
                  </div>
                </div>
                <div className="flex items-center space-x-1 shrink-0">
                  <span
                    className="p-1 text-slate-400 hover:text-white rounded-lg"
                    title="Arrastar para mover"
                  >
                    <Move className="w-3.5 h-3.5" />
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 tabular-nums">
                    {status.progressoPercentual}%
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOverlayMinimizado(true);
                      setDispositivoJaConfigurado(true);
                      try {
                        localStorage.setItem('sge_dispositivo_inicializado', 'true');
                      } catch {}
                    }}
                    className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Ocultar progresso"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-blue-200 truncate">
                  {status.etapaAtual || 'A descarregar dados em segundo plano...'}
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2 p-0.5 border border-slate-700/60 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-400 transition-all duration-300 ease-out"
                    style={{ width: `${Math.max(status.progressoPercentual, 8)}%` }}
                  />
                </div>
              </div>
            </aside>
          )}

          {/* 2. NOTIFICAÇÃO FLUTUANTE DE SINCRONIZAÇÃO CONCLUÍDA */}
          {notificacaoVisivel && !deveExibirCardProgresso && !deveExibirEscoamentoFila && (
            <aside
              aria-label="Notificações de sincronização"
              onPointerDown={(e) => handleDragStart(e, false)}
              className={`max-w-md w-[calc(100vw-2rem)] sm:w-96 bg-white dark:bg-slate-900 border-2 border-emerald-500/80 rounded-2xl p-4 shadow-2xl text-gray-900 dark:text-white touch-none ${
                isDragging ? 'cursor-grabbing ring-2 ring-emerald-400/60' : 'cursor-grab'
              }`}
              title="Arraste para mover para qualquer canto da janela"
            >
              <div className="flex items-start space-x-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                  {notifEhFinanceiro ? <ShieldCheck className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-black text-emerald-800 dark:text-emerald-300 flex items-center space-x-1.5">
                      <span>{notifEhFinanceiro ? 'Financeiro Offline Sincronizado!' : 'Dispositivo Sincronizado'}</span>
                    </h4>
                    <div className="flex items-center space-x-1 shrink-0">
                      <span
                        className="p-1 text-gray-400 dark:text-slate-400"
                        title="Arrastar para mover"
                      >
                        <Move className="w-3.5 h-3.5" />
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotificacaoVisivel(false)}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 cursor-pointer"
                        title="Fechar Notificação"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-gray-600 dark:text-slate-300 leading-snug">
                    {mensagemNotificacao}
                  </p>

                  <div className="flex items-center justify-between pt-1 text-[10px] text-gray-400 dark:text-slate-400">
                    <span className="tabular-nums">Horário: <strong>{horaNotificacao || status.ultimaSincronizacao}</strong></span>
                    <button
                      type="button"
                      onClick={() => setModalDetalhesAberto(true)}
                      className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Firebase Firestore · Posição
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          )}

          {/* 3. PILL NÃO-BLOQUEANTE DE FILA OFFLINE / BARRA DE ESCOAMENTO NA RECONEXÃO */}
          {deveExibirEscoamentoFila && (
            <aside
              aria-label="Sincronização da fila offline"
              onPointerDown={(e) => handleDragStart(e, false)}
              className={`bg-slate-900 border border-blue-500/40 rounded-2xl p-3.5 max-w-xs w-[calc(100vw-2rem)] sm:w-80 shadow-2xl text-white touch-none ${
                isDragging ? 'cursor-grabbing ring-2 ring-blue-400/60' : 'cursor-grab'
              }`}
              title="Arraste para mover para qualquer canto da janela"
            >
              <div className="flex items-center justify-between text-xs font-bold mb-1.5 gap-2">
                <span className="flex items-center space-x-1.5 text-blue-300 min-w-0">
                  <UploadCloud className="w-4 h-4 shrink-0" />
                  <span className="truncate tabular-nums">A enviar fila offline ({status.totalPendentes})</span>
                </span>
                <div className="flex items-center space-x-1.5 shrink-0">
                  <Move className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono text-[11px] text-blue-200 tabular-nums">{status.progressoPercentual}%</span>
                </div>
              </div>
              <div className="text-[10px] text-slate-300 truncate mb-1.5">
                {status.etapaAtual || 'A sincronizar alterações locais com o Firebase...'}
              </div>
              <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
                  style={{ width: `${Math.max(status.progressoPercentual, 10)}%` }}
                />
              </div>
            </aside>
          )}

          {deveExibirAlertaFinBanner && !deveExibirEscoamentoFila && (
            <aside
              aria-label="Aviso de dados financeiros sensíveis offline"
              onPointerDown={(e) => handleDragStart(e, false)}
              className={`mb-2 max-w-md w-[calc(100vw-2rem)] sm:w-96 bg-rose-950 text-rose-50 border-2 border-amber-400 rounded-2xl p-3.5 shadow-2xl space-y-2 touch-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-amber-200">
                      Dados Financeiros Sensíveis em Modo Offline ({finOfflineLista.length})
                    </h4>
                    <p className="text-[11px] text-rose-100 leading-snug">
                      Foram registados pagamentos/despesas sem ligação à internet. A perda ou limpeza deste dispositivo antes de sincronizar pode causar <strong>constrangimentos financeiros e perda definitiva dos dados</strong>. Ligue-se à internet e sincronize assim que possível.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAlertaFinBannerVisivel(false)}
                  className="text-rose-200 hover:text-white p-1 cursor-pointer shrink-0"
                  title="Minimizar aviso"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-rose-800/80 text-[10px]">
                <span className="font-bold text-amber-200 tabular-nums">
                  Total pendente: {finOfflineLista.reduce((acc, i) => acc + (Number(i.valorKz) || 0), 0).toLocaleString('pt-AO')} Kz
                </span>
                <button
                  type="button"
                  onClick={() => setModalDetalhesAberto(true)}
                  className="font-bold underline text-white cursor-pointer"
                >
                  Ver Detalhes & Sincronizar
                </button>
              </div>
            </aside>
          )}

          {deveExibirPillOfflinePendente && (
            <button
              type="button"
              onPointerDown={(e) => handleDragStart(e, true)}
              onClick={() => {
                if (suppressClickRef.current) return;
                setModalDetalhesAberto(true);
              }}
              className={`flex items-center space-x-2.5 px-3.5 py-2.5 rounded-2xl bg-amber-950/95 hover:bg-amber-900 border border-amber-400/50 text-amber-50 shadow-xl text-xs font-semibold transition-colors touch-none ${
                isDragging ? 'cursor-grabbing ring-2 ring-amber-300/70' : 'cursor-grab'
              }`}
              title="Arraste para mover para qualquer canto ou clique para ver detalhes"
            >
              <CloudOff className="w-4 h-4 text-amber-300 shrink-0" />
              <div className="text-left leading-tight">
                <span className="block font-bold tabular-nums">Modo Offline · {status.totalPendentes} pendente{status.totalPendentes > 1 ? 's' : ''}</span>
                <span className="block text-[10px] text-amber-200/90">Salvo no dispositivo · Arraste para mover</span>
              </div>
              <Move className="w-3.5 h-3.5 text-amber-200/80 shrink-0 ml-1" />
            </button>
          )}
        </div>
      )}

      {/* 4. MODAL DE DETALHES DE SINCRONIZAÇÃO */}
      {modalDetalhesAberto && (
        <div className="fixed inset-0 z-[98] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl text-gray-900 dark:text-white space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  {status.isOnline ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4 text-amber-600" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">Estado de Sincronização</h3>
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">Firebase Firestore ↔ Armazenamento Local</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setModalDetalhesAberto(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 bg-gray-50 dark:bg-slate-800 rounded-xl">
                <span className="text-gray-600 dark:text-slate-300">Conexão à Internet:</span>
                <span className={`font-bold flex items-center space-x-1 ${status.isOnline ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {status.isOnline ? 'Online (Ativa)' : 'Offline (Modo Local)'}
                </span>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-gray-50 dark:bg-slate-800 rounded-xl">
                <span className="text-gray-600 dark:text-slate-300">Servidor Firebase Firestore:</span>
                <span className={`font-bold flex items-center space-x-1 ${status.isOnline && status.firestoreDisponivel ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {status.isOnline && status.firestoreDisponivel ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" /> Conectado &amp; Autorizado
                    </>
                  ) : (
                    <>
                      <CloudOff className="w-3.5 h-3.5 inline mr-1" /> Em Espera (Modo Offline)
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-gray-50 dark:bg-slate-800 rounded-xl">
                <span className="text-gray-600 dark:text-slate-300">Alterações em Fila Offline:</span>
                <strong className={`font-mono tabular-nums ${status.totalPendentes > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {status.totalPendentes} pendente{status.totalPendentes === 1 ? '' : 's'}
                </strong>
              </div>

              {finOfflineLista.length > 0 && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-700 rounded-xl space-y-1.5">
                  <div className="flex items-center gap-1.5 text-rose-800 dark:text-rose-200 font-black">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Registos Financeiros Pendentes de Sync ({finOfflineLista.length})</span>
                  </div>
                  <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-snug">
                    Estes movimentos financeiros contêm dados sensíveis e ainda só estão no dispositivo local:
                  </p>
                  <ul className="space-y-1 max-h-24 overflow-y-auto text-[11px]">
                    {finOfflineLista.slice(0, 6).map(item => (
                      <li key={`${item.entidade}-${item.docId}`} className="flex justify-between gap-2 text-rose-900 dark:text-rose-100">
                        <span className="truncate">{item.tipo}: {item.descricao}</span>
                        <strong className="font-mono shrink-0">{Number(item.valorKz || 0).toLocaleString('pt-AO')} Kz</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-between p-2.5 bg-gray-50 dark:bg-slate-800 rounded-xl">
                <span className="text-gray-600 dark:text-slate-300">Última Sincronização:</span>
                <strong className="font-mono text-gray-900 dark:text-white tabular-nums">{status.ultimaSincronizacao}</strong>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-gray-50 dark:bg-slate-800 rounded-xl">
                <span className="text-gray-600 dark:text-slate-300">Utilizadores no Dispositivo:</span>
                <strong className="font-mono text-blue-600 dark:text-blue-400 tabular-nums">{status.totalUsuariosSincronizados} registados</strong>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-gray-50 dark:bg-slate-800 rounded-xl gap-2">
                <span className="text-gray-600 dark:text-slate-300">Módulos Prontos Offline:</span>
                <div className="flex items-center gap-2">
                  <strong
                    className={`font-mono tabular-nums ${
                      offlineCache.ready
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : offlineCache.caching
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {offlineCache.total > 0
                      ? offlineCache.ready
                        ? `Todos prontos (${offlineCache.cached}/${offlineCache.total})`
                        : offlineCache.caching
                        ? `A preparar (${offlineCache.cached}/${offlineCache.total})`
                        : `Parcial (${offlineCache.cached}/${offlineCache.total})`
                      : status.isOnline
                      ? 'A verificar...'
                      : 'Cache local ativa'}
                  </strong>
                  {status.isOnline && !offlineCache.ready && !offlineCache.caching && (
                    <button
                      type="button"
                      onClick={() => notificationService.precacheAllOfflineModules(false)}
                      className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                    >
                      Preparar
                    </button>
                  )}
                </div>
              </div>

              {/* Controlo rápido para fixar o aviso em qualquer canto da janela */}
              <div className="p-2.5 bg-gray-50 dark:bg-slate-800 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-gray-600 dark:text-slate-300 flex items-center space-x-1.5">
                    <Move className="w-3.5 h-3.5 text-blue-600" />
                    <span>Posição do Aviso na Janela:</span>
                  </span>
                  <span className="text-[10px] font-semibold text-gray-400">Ou arraste livremente</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'top-left', label: 'Superior Esquerdo' },
                      { id: 'top-right', label: 'Superior Direito' },
                      { id: 'bottom-left', label: 'Inferior Esquerdo' },
                      { id: 'bottom-right', label: 'Inferior Direito' }
                    ] as Array<{ id: SyncWidgetCorner; label: string }>
                  ).map((c) => {
                    const ativo = widgetPos.mode === 'corner' && widgetPos.corner === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => snapToCorner(c.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          ativo
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-200 border-gray-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => setModalDetalhesAberto(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                disabled={status.emSincronizacao || !status.isOnline}
                onClick={async () => {
                  await handleForcarSincronizacao();
                  setModalDetalhesAberto(false);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl flex items-center space-x-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${status.emSincronizacao ? 'animate-spin' : ''}`} />
                <span>{status.isOnline ? 'Sincronizar Agora' : 'Aguardando Internet'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
