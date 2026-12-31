import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Menu,
  X,
  Calendar,
  Layers,
  ShieldCheck,
  LogOut,
  User,
  LifeBuoy,
  Cpu,
  MessageSquare,
  Compass,
  Sun,
  Moon,
  ChevronDown,
  Palette,
  ArrowUpCircle,
  RefreshCw
} from 'lucide-react';
import { Escola, Funcionario } from '../types';
import { SystemIntegrityStatus } from '../services/firebaseClient';
import { OfflineStatusWidget } from './OfflineStatusWidget';
import { PWAInstallButton } from './PWAInstallButton';
import { PeriodNotificationBell } from './PeriodNotificationBell';
import { dbService } from '../services/storage';
import { appUpdateService, AppUpdateState } from '../services/appUpdateService';
import { useTheme } from '../services/themeService';
import { usuarioPodeVerMensagem, ehMensagemLidaPorUsuario } from '../utils/messageVisibility';

interface HeaderProps {
  escola: Escola;
  escolas: Escola[];
  onSelectEscola: (escolaId: string) => void;
  anosLectivos: string[];
  onSelectAnoLectivo: (ano: string) => void;
  onSelectTrimestre: (trimestre: '1' | '2' | '3') => void;
  currentUser: Funcionario;
  integrity: SystemIntegrityStatus;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  onOpenPublicPortal: () => void;
  onNavigateToPerfil: () => void;
  onNavigateToComunicacao?: () => void;
  onNavigateToTab?: (tab: string, subTab?: string) => void;
  onLogout?: () => void;
  onOpenSecurityEngine?: () => void;
  onOpenTour?: () => void;
  parentReadOnly?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  escola,
  escolas,
  onSelectEscola,
  anosLectivos,
  onSelectAnoLectivo,
  onSelectTrimestre,
  currentUser,
  mobileMenuOpen,
  setMobileMenuOpen,
  onNavigateToPerfil,
  onNavigateToComunicacao,
  onNavigateToTab,
  onLogout,
  onOpenSecurityEngine,
  onOpenTour,
  parentReadOnly = false
}) => {
  const { isDark, toggleDarkMode } = useTheme();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileDropdownRef = useRef<HTMLDivElement>(null);

  const isAdminGeral = currentUser?.role === 'AdminGeral';
  const escolasComApoioAutorizado = escolas.filter(e => Boolean(e.sessaoApoioTecnicoAtiva && e.sessaoApoioTecnicoAtiva.dataInicio));
  const configSistema = dbService.getConfiguracaoSistema();

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [profileMenuOpen]);

  const userInitials = (currentUser?.nomeCompleto || 'SGE')
    .split(' ')
    .filter(Boolean)
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'SG';

  const [refreshTick, setRefreshTick] = useState(0);
  const [updateState, setUpdateState] = useState<AppUpdateState>(() => appUpdateService.getState());
  const [uiDesignMode, setUiDesignMode] = useState<'classico' | 'moderno_hub'>(() => dbService.getUiDesignMode());
  const [hubCorDestaque, setHubCorDestaque] = useState<string>(() => dbService.getHubCorDestaque());

  useEffect(() => {
    return appUpdateService.subscrever((st) => setUpdateState(st));
  }, []);

  const versaoAtualBuild = updateState.currentVersion || 'dev-local';
  const temNovaVersao =
    updateState.updateAvailable ||
    Boolean(
      updateState.latestVersion &&
        versaoAtualBuild &&
        versaoAtualBuild !== 'dev-local' &&
        updateState.latestVersion !== versaoAtualBuild
    );

  const handleSwitchDesign = (mode: 'classico' | 'moderno_hub', cor?: string) => {
    const nextCor = cor || hubCorDestaque;
    dbService.setUiDesignMode(mode, nextCor);
    setUiDesignMode(mode);
    if (cor) setHubCorDestaque(cor);
  };

  useEffect(() => {
    const refresh = () => {
      setRefreshTick(v => v + 1);
      setUiDesignMode(dbService.getUiDesignMode());
      setHubCorDestaque(dbService.getHubCorDestaque());
    };
    const onLocalWrite = (ev: Event) => {
      const key = (ev as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === 'sge_mensagens' || key === 'sge_atribuicoes' || key === 'sge_turmas' || key === 'sge_alunos' || key === 'sge_escolas' || key === 'sge_configuracao_sistema') {
        refresh();
      }
    };
    window.addEventListener('sge_local_write', onLocalWrite);
    window.addEventListener('sge_dados_atualizados_remoto', refresh);
    window.addEventListener('sge_ano_lectivo_alterado', refresh);
    window.addEventListener('sge_mensagens_atualizadas', refresh);
    window.addEventListener('sge_ui_design_changed', refresh);
    window.addEventListener('sge_configuracao_sistema_atualizada', refresh);
    return () => {
      window.removeEventListener('sge_local_write', onLocalWrite);
      window.removeEventListener('sge_dados_atualizados_remoto', refresh);
      window.removeEventListener('sge_ano_lectivo_alterado', refresh);
      window.removeEventListener('sge_mensagens_atualizadas', refresh);
      window.removeEventListener('sge_ui_design_changed', refresh);
      window.removeEventListener('sge_configuracao_sistema_atualizada', refresh);
    };
  }, []);

  const anosDisponiveisSelect = useMemo(() => {
    const base = Array.isArray(anosLectivos) ? anosLectivos : [];
    const ativo = escola?.anoLectivoActivo;
    if (ativo && !base.includes(ativo)) {
      return [ativo, ...base];
    }
    return base;
  }, [anosLectivos, escola?.anoLectivoActivo]);

  const msgsVisiveisCount = useMemo(() => {
    const anoAtivo = escola?.anoLectivoActivo;
    const atribuicoesEscolaHdr = dbService.getAtribuicoes(escola?.id, anoAtivo);
    const turmasEscolaHdr = dbService.getTurmas(escola?.id, anoAtivo);
    const alunosEscolaHdr = dbService.getAlunos(escola?.id, anoAtivo);
    return dbService.getMensagens(escola?.id, anoAtivo).filter(m =>
      !ehMensagemLidaPorUsuario(m, currentUser?.id) &&
      m.remetenteId !== currentUser?.id &&
      usuarioPodeVerMensagem(m, currentUser, {
        atribuicoes: atribuicoesEscolaHdr,
        turmas: turmasEscolaHdr,
        alunos: alunosEscolaHdr,
        incluirRemetente: false
      })
    ).length;
  }, [escola?.id, escola?.anoLectivoActivo, currentUser, refreshTick]);

  return (
    <header
      style={uiDesignMode === 'moderno_hub' ? { borderTop: `3px solid ${hubCorDestaque}` } : undefined}
      className={`w-full backdrop-blur-md border-b sticky top-0 z-30 shadow-xs no-print transition-colors ${
        uiDesignMode === 'moderno_hub'
          ? 'bg-white/98 dark:bg-[#0b1635]/95 border-slate-200/80 dark:border-slate-800'
          : 'bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-4 h-16 min-w-0">
          {/* Zona 1: Menu Mobile + Logótipo & Instituição (flexível sem estourar largura) */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 xl:flex-initial">
            {!parentReadOnly && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="lg:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer shrink-0 transition-colors"
                aria-label={mobileMenuOpen ? 'Fechar Menu' : 'Abrir Menu'}
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            )}

            <div className="flex items-center gap-2.5 min-w-0">
              <div
                style={uiDesignMode === 'moderno_hub' ? { borderColor: `${hubCorDestaque}55` } : undefined}
                className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-white border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-2xs shrink-0 p-0.5 overflow-hidden"
                title="SKOLA360 - Sistema de Gestão Escolar"
              >
                <img
                  src="./pwa-192x192.png"
                  alt="SKOLA360"
                  className="h-full w-full object-contain rounded-lg"
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-extrabold text-slate-950 dark:text-white text-sm sm:text-base tracking-tight whitespace-nowrap">
                    {configSistema.nomeSistema || 'SKOLA360'}
                  </span>
                  {isAdminGeral && (
                    <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                      <span>DTI Central</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center min-w-0">
                  {isAdminGeral ? (
                    escolasComApoioAutorizado.length > 0 ? (
                      <div className="flex items-center gap-1.5 text-xs min-w-0">
                        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 rounded shrink-0">
                          <LifeBuoy className="w-2.5 h-2.5" />
                          <span>Apoio:</span>
                        </span>
                        <select
                          value={escola?.id || ''}
                          onChange={(e) => onSelectEscola(e.target.value)}
                          className="text-xs text-indigo-900 dark:text-indigo-200 font-bold bg-transparent border-0 p-0 pr-4 truncate max-w-[140px] sm:max-w-[220px] focus:ring-0 cursor-pointer"
                        >
                          {escolasComApoioAutorizado.map(esc => (
                            <option key={esc.id} value={esc.id}>
                              {esc.nomeOficial}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 font-medium truncate max-w-[160px] sm:max-w-[260px] block">
                        Direção de Tecnologias de Informação (MED)
                      </span>
                    )
                  ) : (
                    <span
                      className="text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 font-semibold truncate max-w-[150px] sm:max-w-[240px] lg:max-w-[280px] block"
                      title={escola?.nomeOficial || ''}
                    >
                      {escola?.nomeOficial || 'Instituição Escolar'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Zona 2: Ano Lectivo & Trimestre (oculto ou apenas informativo para Encarregado) */}
          {!isAdminGeral && !parentReadOnly && (
            <div
              style={uiDesignMode === 'moderno_hub' ? { borderColor: `${hubCorDestaque}40` } : undefined}
              className={`hidden xl:flex items-center gap-2.5 px-3 py-1.5 rounded-xl border text-xs shrink-0 ${
                uiDesignMode === 'moderno_hub'
                  ? 'bg-slate-50/90 dark:bg-slate-900/90'
                  : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                <Calendar
                  style={uiDesignMode === 'moderno_hub' ? { color: hubCorDestaque } : undefined}
                  className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0"
                />
                <span className="font-medium text-slate-500 dark:text-slate-400">Ano:</span>
                <select
                  value={escola?.anoLectivoActivo || ''}
                  onChange={(e) => onSelectAnoLectivo(e.target.value)}
                  className="bg-transparent font-bold text-slate-900 dark:text-white border-0 p-0 text-xs focus:ring-0 cursor-pointer hover:text-blue-700 dark:hover:text-blue-300"
                >
                  {(!escola?.anoLectivoActivo || anosDisponiveisSelect.length === 0) && (
                    <option value="">Sem ano ativo</option>
                  )}
                  {anosDisponiveisSelect.map(ano => (
                    <option key={ano} value={ano}>{ano}</option>
                  ))}
                </select>
              </div>

              <span className="text-slate-300 dark:text-slate-600">|</span>

              <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                <Layers className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <select
                  value={escola?.trimestreActivo || '1'}
                  onChange={(e) => onSelectTrimestre(e.target.value as '1' | '2' | '3')}
                  aria-label="Selecionar Trimestre Ativo"
                  className="bg-transparent font-bold text-slate-900 dark:text-white border-0 p-0 text-xs focus:ring-0 cursor-pointer hover:text-emerald-700 dark:hover:text-emerald-300"
                >
                  <option value="1">Iº Trimestre</option>
                  <option value="2">IIº Trimestre</option>
                  <option value="3">IIIº Trimestre</option>
                </select>
              </div>

              <span className="text-slate-300 dark:text-slate-600">|</span>
              <span className={`text-[11px] font-bold whitespace-nowrap ${
                escola?.estadoAno === 'Aberto'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}>
                {escola?.estadoAno || 'Planeamento'}
              </span>
            </div>
          )}

          {parentReadOnly && (
            <div className="hidden md:flex items-center gap-2 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs shrink-0 text-slate-700 dark:text-slate-200">
              <Calendar className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="font-bold">{escola?.anoLectivoActivo || 'Ano Ativo'}</span>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">{escola?.trimestreActivo || '1'}º Trimestre</span>
            </div>
          )}

          {/* Zona 3: Alternador Dual Design + Ações compactas + Notificações + Foto de Perfil */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Alternador Rápido Design 1 (Clássico SGE) vs Design 2 (Moderno HUB) + 3 Amostras de Cor */}
            {!parentReadOnly && (
              <div className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80">
                <div className="flex items-center rounded-lg bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => handleSwitchDesign('classico')}
                    className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                      uiDesignMode === 'classico'
                        ? 'bg-slate-900 dark:bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                    title="Ativar Design 1: Clássico SGE"
                  >
                    Clássico
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchDesign('moderno_hub')}
                    style={uiDesignMode === 'moderno_hub' ? { backgroundColor: hubCorDestaque, color: '#ffffff' } : undefined}
                    className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                      uiDesignMode === 'moderno_hub'
                        ? 'text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                    title="Ativar Design 2: Moderno HUB"
                  >
                    Moderno
                  </button>
                </div>

                {uiDesignMode === 'moderno_hub' && (
                  <div className="flex items-center gap-1 pl-1 border-l border-slate-200 dark:border-slate-700" title="Cor de destaque do Design Moderno">
                    {[
                      { hex: '#1d6ef2', nome: 'Azul Oficial' },
                      { hex: '#059669', nome: 'Verde Esmeralda' },
                      { hex: '#4f46e5', nome: 'Índigo Executivo' }
                    ].map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => handleSwitchDesign('moderno_hub', swatch.hex)}
                        style={{ backgroundColor: swatch.hex }}
                        aria-label={`Selecionar cor ${swatch.nome}`}
                        title={swatch.nome}
                        className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${
                          hubCorDestaque === swatch.hex
                            ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-110'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Aviso Rápido de Nova Versão no Cabeçalho */}
            {temNovaVersao && (
              <button
                type="button"
                disabled={updateState.updatingNow}
                onClick={() => appUpdateService.aplicarAtualizacaoESincronizar()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                title={`Nova versão disponível (${updateState.latestAppVersion ? `v${updateState.latestAppVersion}` : (updateState.latestVersion || 'Atualização')}). Clique para aplicar agora.`}
              >
                {updateState.updatingNow ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline whitespace-nowrap">
                  {updateState.updatingNow
                    ? 'A Atualizar...'
                    : updateState.latestAppVersion
                    ? `Atualizar v${updateState.latestAppVersion}`
                    : 'Nova versão'}
                </span>
              </button>
            )}

            {/* Botão de Instalação PWA (compacto em ecrãs pequenos) */}
            {!parentReadOnly && <PWAInstallButton />}

            {/* Widget de Estado Offline e Sincronização */}
            <OfflineStatusWidget />

            {/* Sino de Alertas e Mensagens Internas */}
            {!parentReadOnly && (
              <div className="flex items-center gap-1 sm:gap-1.5">
                <PeriodNotificationBell escola={escola} currentUser={currentUser} onNavigate={onNavigateToTab} />

                {onNavigateToComunicacao && (
                  <button
                    type="button"
                    onClick={onNavigateToComunicacao}
                    className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
                    title="Comunicação e Mensagens Internas da Escola"
                    aria-label="Comunicação e Mensagens Internas"
                  >
                    <MessageSquare className="w-4 h-4" />
                    {msgsVisiveisCount > 0 && (
                      <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-red-600 text-[9px] font-black text-white shadow-xs">
                        {msgsVisiveisCount > 9 ? '9+' : msgsVisiveisCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Motor de Segurança & Criptografia AES-256 (Exclusivo Admin Geral em desktop) */}
            {isAdminGeral && onOpenSecurityEngine && (
              <button
                type="button"
                onClick={onOpenSecurityEngine}
                className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-900 dark:text-indigo-200 text-xs font-bold transition-all cursor-pointer shrink-0"
                title="Abrir Motor de Segurança & Criptografia AES-256 em Tempo Real"
              >
                <Cpu className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span className="hidden xl:inline">AES-256</span>
              </button>
            )}

            {/* Foto de Perfil com Menu Dropdown (Meu Perfil, Tema, Guia e Terminar Sessão) */}
            <div className="relative" ref={profileDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !profileMenuOpen;
                  setProfileMenuOpen(nextOpen);
                  if (nextOpen) {
                    appUpdateService.verificarAtualizacaoAgora().catch(() => {});
                  }
                }}
                className={`flex items-center gap-2 p-1 sm:px-2 sm:py-1 rounded-xl border transition-all text-left cursor-pointer shrink-0 ${
                  profileMenuOpen
                    ? 'border-blue-500 bg-blue-50/70 dark:bg-slate-800 dark:border-blue-400'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                title="Abrir Menu da Conta (Meu Perfil, Tema e Terminar Sessão)"
              >
                {currentUser.fotoUrl && currentUser.fotoUrl.trim() !== '' ? (
                  <img
                    src={currentUser.fotoUrl}
                    alt={currentUser.nomeCompleto}
                    className="w-8 h-8 rounded-full object-cover border border-blue-300 dark:border-blue-500/60 shrink-0"
                  />
                ) : (
                  <div
                    style={uiDesignMode === 'moderno_hub' ? { backgroundColor: `${hubCorDestaque}22`, color: hubCorDestaque, borderColor: `${hubCorDestaque}55` } : undefined}
                    className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-200 flex items-center justify-center font-bold text-xs border border-blue-200 dark:border-blue-700 shrink-0"
                  >
                    {userInitials}
                  </div>
                )}

                <div className="hidden md:flex flex-col text-left leading-tight min-w-0 max-w-[125px]">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {currentUser.nomeCompleto}
                  </span>
                  <span
                    style={uiDesignMode === 'moderno_hub' ? { color: hubCorDestaque } : undefined}
                    className="text-[10px] text-blue-700 dark:text-blue-400 font-semibold truncate"
                  >
                    {currentUser.cargo || currentUser.role}
                  </span>
                </div>

                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                    profileMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl z-50 overflow-hidden"
                >
                  {/* Identidade no topo do menu */}
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center gap-3">
                    {currentUser.fotoUrl && currentUser.fotoUrl.trim() !== '' ? (
                      <img
                        src={currentUser.fotoUrl}
                        alt={currentUser.nomeCompleto}
                        className="w-10 h-10 rounded-full object-cover border border-blue-300 dark:border-blue-500 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/70 text-blue-700 dark:text-blue-200 flex items-center justify-center font-black text-sm border border-blue-200 dark:border-blue-700 shrink-0">
                        {userInitials}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {currentUser.nomeCompleto}
                      </p>
                      <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 truncate">
                        {currentUser.cargo || currentUser.role}
                      </p>
                      {!isAdminGeral && (
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {escola?.nomeOficial || ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Seletor rápido Ano / Trimestre para ecrãs < xl */}
                  {!isAdminGeral && !parentReadOnly && (
                    <div className="xl:hidden px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ano Letivo:</span>
                        <select
                          value={escola?.anoLectivoActivo || ''}
                          onChange={(e) => onSelectAnoLectivo(e.target.value)}
                          className="text-xs font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1"
                        >
                          {(!escola?.anoLectivoActivo || anosDisponiveisSelect.length === 0) && (
                            <option value="">Sem ano ativo</option>
                          )}
                          {anosDisponiveisSelect.map(ano => (
                            <option key={ano} value={ano}>{ano}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Trimestre:</span>
                        <select
                          value={escola?.trimestreActivo || '1'}
                          onChange={(e) => onSelectTrimestre(e.target.value as '1' | '2' | '3')}
                          className="text-xs font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1"
                        >
                          <option value="1">Iº Trimestre</option>
                          <option value="2">IIº Trimestre</option>
                          <option value="3">IIIº Trimestre</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Ações da Conta */}
                  <div className="p-1.5 space-y-0.5">
                    {!parentReadOnly && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onNavigateToPerfil();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                      >
                        <User className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span>Meu Perfil &amp; Palavra-passe</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        toggleDarkMode();
                      }}
                      className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        {isDark ? (
                          <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                        ) : (
                          <Moon className="w-4 h-4 text-indigo-600 shrink-0" />
                        )}
                        <span>{isDark ? 'Mudar para Tema Claro' : 'Ativar Tema Escuro'}</span>
                      </span>
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        {isDark ? 'Escuro' : 'Claro'}
                      </span>
                    </button>

                    {!parentReadOnly && (
                      <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          <span className="flex items-center gap-1.5">
                            <Palette className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            <span>Design da Interface</span>
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            {uiDesignMode === 'moderno_hub' ? 'HUB' : 'Clássico'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                          <button
                            type="button"
                            onClick={() => handleSwitchDesign('classico')}
                            className={`py-1.5 px-2 rounded-lg border transition-all cursor-pointer ${
                              uiDesignMode === 'classico'
                                ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            Clássico SGE
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSwitchDesign('moderno_hub')}
                            style={uiDesignMode === 'moderno_hub' ? { backgroundColor: hubCorDestaque, color: '#ffffff', borderColor: hubCorDestaque } : undefined}
                            className={`py-1.5 px-2 rounded-lg border transition-all cursor-pointer ${
                              uiDesignMode === 'moderno_hub'
                                ? 'text-white'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            Moderno HUB
                          </button>
                        </div>
                        {uiDesignMode === 'moderno_hub' && (
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Cor de destaque:</span>
                            <div className="flex items-center gap-1.5">
                              {[
                                { hex: '#1d6ef2', nome: 'Azul Oficial' },
                                { hex: '#059669', nome: 'Esmeralda' },
                                { hex: '#4f46e5', nome: 'Índigo' }
                              ].map((sw) => (
                                <button
                                  key={sw.hex}
                                  type="button"
                                  onClick={() => handleSwitchDesign('moderno_hub', sw.hex)}
                                  style={{ backgroundColor: sw.hex }}
                                  title={sw.nome}
                                  className={`w-4 h-4 rounded-full cursor-pointer ${
                                    hubCorDestaque === sw.hex ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white' : 'opacity-75'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="pt-1 space-y-1">
                      <div className={!parentReadOnly && onOpenTour ? 'grid grid-cols-2 gap-1.5' : 'grid grid-cols-1'}>
                        {!parentReadOnly && onOpenTour && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              onOpenTour();
                            }}
                            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Compass className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>Tour (Guia)</span>
                          </button>
                        )}

                        <button
                          type="button"
                          role="menuitem"
                          disabled={!temNovaVersao || updateState.updatingNow}
                          onClick={() => {
                            if (!temNovaVersao || updateState.updatingNow) return;
                            setProfileMenuOpen(false);
                            appUpdateService.aplicarAtualizacaoESincronizar();
                          }}
                          title={
                            temNovaVersao
                              ? `Nova versão disponível (${updateState.latestVersion || 'Atualização'}). Clique para atualizar e sincronizar.`
                              : `Aplicativo atualizado na versão ${versaoAtualBuild}.`
                          }
                          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap ${
                            temNovaVersao
                              ? 'bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-700 text-white border-emerald-500 shadow-xs cursor-pointer'
                              : 'bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                          }`}
                        >
                          {updateState.updatingNow ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{updateState.updatingNow ? 'A atualizar...' : 'Nova versão'}</span>
                        </button>
                      </div>

                      <p
                        className={`px-2 text-[10px] truncate tabular-nums ${
                          updateState.offlineNotice
                            ? 'font-medium text-amber-700 dark:text-amber-400'
                            : temNovaVersao
                              ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {updateState.offlineNotice
                          ? updateState.offlineNotice
                          : temNovaVersao
                            ? `Nova versão disponível: ${updateState.latestVersion || 'Pronta a aplicar'}`
                            : `Aplicativo atualizado · ${versaoAtualBuild}`}
                      </p>
                    </div>

                    {isAdminGeral && onOpenSecurityEngine && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onOpenSecurityEngine();
                        }}
                        className="lg:hidden w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                      >
                        <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>Motor de Segurança AES-256</span>
                      </button>
                    )}
                  </div>

                  {onLogout && (
                    <div className="p-1.5 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer text-left"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>Terminar Sessão</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
