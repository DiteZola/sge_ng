import React, { useState, useEffect, useMemo, useCallback, useRef, startTransition, lazy, Suspense, Profiler } from 'react';
import { ShieldCheck, ShieldAlert, ArrowLeft, LifeBuoy, LogOut, Phone, Mail, MapPin } from 'lucide-react';
import { dbService, DEFAULT_ADMIN_GERAL_PRODUCAO, STORAGE_KEYS, aplicarDesignGlobalNoDOM } from './services/storage';
import { getCachedRawMarker } from './services/localCache';
import { verificarIntegridadeSistema, SystemIntegrityStatus } from './services/firebaseClient';
import { 
  Escola, 
  Turma, 
  Disciplina, 
  Funcionario, 
  Aluno, 
  TipoAvaliacaoConfig, 
  RegraCalculoMAC, 
  AvaliacaoCriada, 
  NotaEstudante, 
  NotaTrimestralConsolidada, 
  SolicitacaoAlteracaoNota, 
  RegistoAssiduidade, 
  Mensagem, 
  DocumentoBiblioteca, 
  LogAuditoria, 
  ComissaoJuri,
  UserRole
} from './types';

import { Sidebar } from './components/Sidebar';
import type { NavTab } from './components/Sidebar';
import { Header } from './components/Header';
import { LoginView } from './components/LoginView';
import { securityEngine } from './services/securityEngine';
import { cryptoService } from './services/cryptoService';
import { firebaseSyncEngine } from './services/firebaseSyncEngine';
import { offlineStorage } from './services/offlineStorage';
import { Footer } from './components/Footer';
import { notificationService } from './services/notificationService';
import { useTheme } from './services/themeService';
import { VersionUpdateBanner } from './components/VersionUpdateBanner';
import { onModuleProfilerRender } from './services/renderProfiler';
import { resolverPermissoesDelegacaoEComissao } from './utils/delegationAndCommissionHelper';

const EmptyWidgetFallback: React.FC<any> = () => null;

const SyncProgressBarAndNotification = lazy(() =>
  import('./components/SyncProgressBarAndNotification')
    .then(m => ({ default: m.SyncProgressBarAndNotification }))
    .catch(() => ({ default: EmptyWidgetFallback }))
);
const PWAInstallNotification = lazy(() =>
  import('./components/PWAInstallNotification')
    .then(m => ({ default: m.PWAInstallNotification }))
    .catch(() => ({ default: EmptyWidgetFallback }))
);

class OptionalWidgetBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    // Widgets auxiliares nunca devem bloquear o ecrã principal
  }
  override render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

// Pré-carregamento seletivo apenas dos módulos essenciais após autenticação (evita congestionar o arranque e o ecrã de login)
const CORE_PRELOAD_IMPORTERS: Array<() => Promise<any>> = [
  () => import('./components/DashboardView'),
  () => import('./components/StudentsView'),
  () => import('./components/EvaluationMacView'),
  () => import('./components/PrintingDocumentsView'),
  () => import('./components/AcademicManagementView')
];

function lazyResilient<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  moduleLabel: string,
  _preloadInIdle: boolean = false
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (firstErr) {
      try {
        await new Promise((r) => setTimeout(r, 250));
        return await importer();
      } catch (secondErr) {
        console.warn(`[SGE Offline] Módulo "${moduleLabel}" indisponível sem cache prévia:`, secondErr || firstErr);
        const FallbackOfflineModule = (() => (
          <div className="bg-amber-50 dark:bg-amber-950/50 border-2 border-amber-300 dark:border-amber-700 rounded-2xl p-6 text-center space-y-3 max-w-lg mx-auto my-10 shadow-xs">
            <div className="h-12 w-12 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 flex items-center justify-center mx-auto">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-amber-950 dark:text-amber-200">Módulo em Carregamento Offline ({moduleLabel})</h3>
            <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              Este módulo ainda não estava armazenado em cache antes de perder a ligação à internet. Os seus dados estão 100% protegidos no dispositivo. Tente novamente ou regresse ao Painel Principal.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('sge_navigate_dashboard'))}
                className="px-4 py-2 bg-blue-700 text-white text-xs font-bold rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
              >
                Voltar ao Painel Principal
              </button>
              {typeof navigator !== 'undefined' && navigator.onLine && (
                <button
                  type="button"
                  onClick={() => {
                    notificationService.precacheAllOfflineModules(false);
                    window.location.reload();
                  }}
                  className="px-4 py-2 bg-amber-700 text-white text-xs font-bold rounded-lg hover:bg-amber-800 transition-colors cursor-pointer"
                >
                  Transferir e Abrir (Online)
                </button>
              )}
            </div>
          </div>
        )) as unknown as T;
        return { default: FallbackOfflineModule };
      }
    }
  });
}

class ModuleChunkErrorBoundary extends React.Component<
  { children: React.ReactNode; activeTab: string; onResetToDashboard: () => void },
  { hasError: boolean; lastTab: string }
> {
  constructor(props: { children: React.ReactNode; activeTab: string; onResetToDashboard: () => void }) {
    super(props);
    this.state = { hasError: false, lastTab: props.activeTab };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  static getDerivedStateFromProps(
    props: { activeTab: string },
    state: { hasError: boolean; lastTab: string }
  ) {
    if (props.activeTab !== state.lastTab) {
      return { hasError: false, lastTab: props.activeTab };
    }
    return null;
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-2 border-amber-300 dark:border-amber-700 rounded-2xl p-6 text-center space-y-3 max-w-lg mx-auto my-10">
          <div className="h-12 w-12 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-amber-950 dark:text-amber-200">Não foi possível abrir o módulo agora</h3>
          <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            Ocorreu uma falha temporária ao carregar este ecrã no modo atual. Todos os seus dados locais continuam intactos.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false })}
              className="px-4 py-2 bg-blue-700 text-white text-xs font-bold rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              Reabrir Módulo
            </button>
            <button
              type="button"
              onClick={this.props.onResetToDashboard}
              className="px-4 py-2 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold rounded-lg hover:bg-amber-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              Painel Principal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Lazy-loading granular no arranque (TTI ultra-rápido), seguido de pré-carregamento silencioso e automático de TODOS os módulos em segundo plano para disponibilidade 100% offline sem consentimento
const DashboardView = lazyResilient(() => import('./components/DashboardView').then(m => ({ default: m.DashboardView })), 'Painel Principal', true);
const AcademicManagementView = lazyResilient(() => import('./components/AcademicManagementView').then(m => ({ default: m.AcademicManagementView })), 'Gestão Académica', true);
const EvaluationMacView = lazyResilient(() => import('./components/EvaluationMacView').then(m => ({ default: m.EvaluationMacView })), 'Avaliações e Notas', true);
const StudentsView = lazyResilient(() => import('./components/StudentsView').then(m => ({ default: m.StudentsView })), 'Estudantes', true);
const CommunicationLibraryView = lazyResilient(() => import('./components/CommunicationLibraryView').then(m => ({ default: m.CommunicationLibraryView })), 'Comunicação & Biblioteca', true);

// Todos os módulos secundários e administrativos pré-carregam silenciosamente após a primeira pintura (offline garantido)
const HumanResourcesView = lazyResilient(() => import('./components/HumanResourcesView').then(m => ({ default: m.HumanResourcesView })), 'Recursos Humanos', true);
const PrintingDocumentsView = lazyResilient(() => import('./components/PrintingDocumentsView').then(m => ({ default: m.PrintingDocumentsView })), 'Documentos Oficiais', true);
const SystemAuditBackupView = lazyResilient(() => import('./components/SystemAuditBackupView').then(m => ({ default: m.SystemAuditBackupView })), 'Sistema & Auditoria', true);
const ArchitectureDocsView = lazyResilient(() => import('./components/ArchitectureDocsView').then(m => ({ default: m.ArchitectureDocsView })), 'Arquitetura', true);
const AdminGlobalSchoolsView = lazyResilient(() => import('./components/AdminGlobalSchoolsView').then(m => ({ default: m.AdminGlobalSchoolsView })), 'Rede de Escolas', true);
const AdministrativeFinanceView = lazyResilient(() => import('./components/AdministrativeFinanceView').then(m => ({ default: m.AdministrativeFinanceView })), 'Finanças & Secretaria', true);
const InitialSetupModal = lazyResilient(() => import('./components/InitialSetupModal').then(m => ({ default: m.InitialSetupModal })), 'Configuração Inicial', true);
const RealtimeSecurityModal = lazyResilient(() => import('./components/RealtimeSecurityModal').then(m => ({ default: m.RealtimeSecurityModal })), 'Segurança', true);
const UserProfileView = lazyResilient(() => import('./components/UserProfileView').then(m => ({ default: m.UserProfileView })), 'Meu Perfil', true);
const TechnicalSupportView = lazyResilient(() => import('./components/TechnicalSupportView').then(m => ({ default: m.TechnicalSupportView })), 'Apoio Técnico', true);
const PatrimonyView = lazyResilient(() => import('./components/PatrimonyView').then(m => ({ default: m.PatrimonyView })), 'Património', true);
const JuryCommissionView = lazyResilient(() => import('./components/JuryCommissionView').then(m => ({ default: m.JuryCommissionView })), 'Comissão de Júri', true);
const ScheduleTimetableView = lazyResilient(() => import('./components/ScheduleTimetableView').then(m => ({ default: m.ScheduleTimetableView })), 'Horários', true);
const StudentAttendanceReportView = lazyResilient(() => import('./components/StudentAttendanceReportView').then(m => ({ default: m.StudentAttendanceReportView })), 'Assiduidade', true);
const StudentPassesView = lazyResilient(() => import('./components/StudentPassesView').then(m => ({ default: m.StudentPassesView })), 'Passes Escolares', true);
const ExecutiveDirectionView = lazyResilient(() => import('./components/ExecutiveDirectionView').then(m => ({ default: m.ExecutiveDirectionView })), 'Direção Executiva', true);
const SchoolCalendarView = lazyResilient(() => import('./components/SchoolCalendarView').then(m => ({ default: m.SchoolCalendarView })), 'Calendário Escolar', true);
const ActivityPlanView = lazyResilient(() => import('./components/ActivityPlanView').then(m => ({ default: m.ActivityPlanView })), 'Plano de Atividades e Eventos', true);
const ReportsView = lazyResilient(() => import('./components/ReportsView').then(m => ({ default: m.ReportsView })), 'Relatórios', true);
const StatisticsView = lazyResilient(() => import('./components/StatisticsView').then(m => ({ default: m.StatisticsView })), 'Estatísticas', true);
const GuidedTourModal = lazyResilient(() => import('./components/GuidedTourModal').then(m => ({ default: m.GuidedTourModal })), 'Guia do Sistema', true);
const MinhasFinancasView = lazyResilient(() => import('./components/MinhasFinancasView').then(m => ({ default: m.MinhasFinancasView })), 'Minhas Finanças', true);
const ProvasFiscalizacaoView = lazyResilient(() => import('./components/ProvasFiscalizacaoView').then(m => ({ default: m.ProvasFiscalizacaoView })), 'Provas e Fiscalização', true);
const CleaningStockView = lazyResilient(() => import('./components/CleaningStockView').then(m => ({ default: m.CleaningStockView })), 'Estoque de Limpeza', true);
const VacationMapView = lazyResilient(() => import('./components/VacationMapView').then(m => ({ default: m.VacationMapView })), 'Mapa de Férias', true);
const SalaryPayrollView = lazyResilient(() => import('./components/SalaryPayrollView').then(m => ({ default: m.SalaryPayrollView })), 'Folha Salarial', true);
const SystemInitialSetupView = lazyResilient(() => import('./components/SystemInitialSetupView').then(m => ({ default: m.SystemInitialSetupView })), 'Setup Inicial do Sistema', true);
const WorkCommissionsModule = lazyResilient(() => import('./components/WorkCommissionsModule').then(m => ({ default: m.WorkCommissionsModule })), 'Comissões e Supervisão', true);
const DelegationsManagementView = lazyResilient(() => import('./components/DelegationsManagementView').then(m => ({ default: m.DelegationsManagementView })), 'Delegação de Poderes', false);

export default function App() {
  const { isDark } = useTheme();
  const [uiDesignMode, setUiDesignMode] = useState<'classico' | 'moderno_hub'>(() => dbService.getUiDesignMode());

  useEffect(() => {
    const syncUiDesign = () => {
      const nextMode = dbService.getUiDesignMode();
      const nextCor = dbService.getHubCorDestaque();
      setUiDesignMode(nextMode);
      aplicarDesignGlobalNoDOM(nextMode, nextCor);
    };
    syncUiDesign();
    window.addEventListener('sge_ui_design_changed', syncUiDesign);
    window.addEventListener('sge_configuracao_sistema_atualizada', syncUiDesign);
    window.addEventListener('sge_dados_atualizados_remoto', syncUiDesign);
    return () => {
      window.removeEventListener('sge_ui_design_changed', syncUiDesign);
      window.removeEventListener('sge_configuracao_sistema_atualizada', syncUiDesign);
      window.removeEventListener('sge_dados_atualizados_remoto', syncUiDesign);
    };
  }, []);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true';
    } catch {
      return false;
    }
  });

  const [activeTab, setActiveTabRaw] = useState<NavTab>(() => {
    try {
      const isAuth = typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true';
      if (!isAuth) return 'dashboard';
      const pathNorm = typeof window !== 'undefined' ? (window.location.pathname || '') : '';
      const entryRoute = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('sge_entry_route') : null;
      if (/\/documentos\/?$/i.test(pathNorm) || entryRoute === 'documentos') {
        try {
          sessionStorage.removeItem('sge_entry_route');
          localStorage.setItem('sge_active_tab', 'documentos');
        } catch {}
        return 'documentos';
      }
      const savedTab = localStorage.getItem('sge_active_tab') as NavTab;
      if (savedTab) return savedTab;
      return 'dashboard';
    } catch {
      return 'dashboard';
    }
  });

  const deferirSecundariosNoArranque = isAuthenticated && activeTab === 'dashboard';
  const recarregarRef = useRef<(() => void) | null>(null);

  const setActiveTab = useCallback((tab: NavTab) => {
    if (tab !== 'dashboard' && recarregarRef.current) {
      recarregarRef.current();
    }
    setActiveTabRaw(tab);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('sge_active_tab', tab);
      }
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch {}
  }, []);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeTabRef = useRef<NavTab>(activeTab);
  const isHandlingPopStateRef = useRef(false);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated) return;

    const handlePopState = () => {
      if (activeTabRef.current !== 'dashboard') {
        isHandlingPopStateRef.current = true;
        setActiveTab('dashboard');
        setMobileMenuOpen(false);
        setTimeout(() => {
          isHandlingPopStateRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isAuthenticated, setActiveTab]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated) return;
    if (isHandlingPopStateRef.current) return;
    try {
      const currentState = window.history.state as { sgeTab?: string } | null;
      if (activeTab !== 'dashboard') {
        if (currentState?.sgeTab !== activeTab) {
          window.history.pushState({ ...(currentState || {}), sgeTab: activeTab }, '');
        }
      } else if (!currentState || currentState.sgeTab !== 'dashboard') {
        window.history.replaceState({ ...(currentState || {}), sgeTab: 'dashboard' }, '');
      }
    } catch {}
  }, [activeTab, isAuthenticated]);
  const [integrity, setIntegrity] = useState<SystemIntegrityStatus>(verificarIntegridadeSistema());
  const [showSetupModal, setShowSetupModal] = useState<boolean>(false);
  const [showTourModal, setShowTourModal] = useState<boolean>(false);
  const [temAdminGeral, setTemAdminGeral] = useState<boolean>(() => dbService.temAdminGeral());
  const [verificandoAdminOnline, setVerificandoAdminOnline] = useState<boolean>(false);
  const [mostrarSetupInicial, setMostrarSetupInicial] = useState<boolean>(false);
  const [showSecurityModal, setShowSecurityModal] = useState<boolean>(false);
  const [firebasePermissaoNegada, setFirebasePermissaoNegada] = useState<boolean>(() => firebaseSyncEngine.isPermissaoNegada());
  const [dispensarAvisoRegras, setDispensarAvisoRegras] = useState<boolean>(false);

  // Estado Multi-Escola & Multi-Ano Lectivo
  const [escolas, setEscolas] = useState<Escola[]>(() => dbService.getEscolas());
  const [escola, setEscola] = useState<Escola>(() => dbService.getEscolaAtiva());
  const [anosLectivos, setAnosLectivos] = useState<string[]>(() => dbService.getAnosLectivos(dbService.getEscolaAtiva()?.id));

  // Estado Geral do SKOLA360: no arranque no Dashboard carrega apenas o essencial para a primeira pintura e difere as coleções pesadas em 1 frame
  const carregarTodosNoInit = isAuthenticated && !deferirSecundariosNoArranque;
  const [turmas, setTurmas] = useState<Turma[]>(() => isAuthenticated ? dbService.obterTurmas() : []);
  const [disciplinas, setDisciplinas] = useState<Disciplina[]>(() => isAuthenticated ? dbService.obterDisciplinas() : []);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>(() => dbService.obterFuncionarios());
  const [alunos, setAlunos] = useState<Aluno[]>(() => isAuthenticated ? dbService.obterAlunos() : []);
  const [tiposAvaliacao, setTiposAvaliacao] = useState<TipoAvaliacaoConfig[]>(() => carregarTodosNoInit ? dbService.obterTiposAvaliacao() : []);
  const [regrasMAC, setRegrasMAC] = useState<RegraCalculoMAC[]>(() => carregarTodosNoInit ? dbService.obterRegrasMAC() : []);
  const [avaliacoes, setAvaliacoes] = useState<AvaliacaoCriada[]>(() => carregarTodosNoInit ? dbService.obterAvaliacoes() : []);
  const [notas, setNotas] = useState<NotaEstudante[]>(() => carregarTodosNoInit ? dbService.obterNotas() : []);
  const [notasConsolidadas, setNotasConsolidadas] = useState<NotaTrimestralConsolidada[]>(() => isAuthenticated ? dbService.obterNotasConsolidadas() : []);
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoAlteracaoNota[]>(() => carregarTodosNoInit ? dbService.obterSolicitacoes() : []);
  const [assiduidade, setAssiduidade] = useState<RegistoAssiduidade[]>(() => carregarTodosNoInit ? dbService.obterAssiduidade() : []);
  const [mensagens, setMensagens] = useState<Mensagem[]>(() => carregarTodosNoInit ? dbService.obterMensagens() : []);
  const [livros, setLivros] = useState<DocumentoBiblioteca[]>(() => carregarTodosNoInit ? dbService.obterLivros() : []);
  const [logs, setLogs] = useState<LogAuditoria[]>(() => carregarTodosNoInit ? dbService.obterLogs() : []);
  const [juris, setJuris] = useState<ComissaoJuri[]>(() => carregarTodosNoInit ? dbService.obterJuris() : []);
  const [atribuicoes, setAtribuicoes] = useState(() => carregarTodosNoInit ? dbService.obterAtribuicoes() : []);
  const [permissoesSyncTick, setPermissoesSyncTick] = useState(0);

  // Utilizador Ativo
  const [authenticatedUser, setAuthenticatedUser] = useState<Funcionario | null>(() => {
    try {
      const isAuth = typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true';
      if (!isAuth) return null;
      return dbService.getCurrentUser();
    } catch {
      return null;
    }
  });

  const currentUser: Funcionario = authenticatedUser || dbService.getCurrentUser();

  // Modo de Apoio Técnico Emergencial (Admin Geral assumindo o papel de Diretor Geral)
  const [modoApoioTecnico, setModoApoioTecnico] = useState<{
    escolaId: string;
    solicitacaoId?: string;
    escolaNome: string;
    escolaOriginalId?: string;
  } | null>(null);

  const modoApoioAtivo = useMemo(() => {
    if (modoApoioTecnico) return modoApoioTecnico;
    if (currentUser.role === 'AdminGeral' && escola?.sessaoApoioTecnicoAtiva?.dataInicio) {
      let escolaOriginalId: string | undefined;
      try {
        escolaOriginalId = localStorage.getItem('sge_apoio_escola_original_id') || undefined;
      } catch {}
      return {
        escolaId: escola.id,
        solicitacaoId: escola.sessaoApoioTecnicoAtiva.solicitacaoId,
        escolaNome: escola.nomeOficial,
        escolaOriginalId
      };
    }
    return null;
  }, [modoApoioTecnico, currentUser.role, escola]);

  const interinidadeAtiva = useMemo(() => {
    if (modoApoioAtivo || !currentUser?.id) return null;
    return dbService.getInterinidadeAtivaUsuario(currentUser.id, escola?.id);
  }, [modoApoioAtivo, currentUser?.id, escola?.id, permissoesSyncTick, logs, alunos, turmas, funcionarios]);

  const effectiveUser: Funcionario = useMemo(() => {
    if (modoApoioAtivo) {
      return {
        ...currentUser,
        role: 'DiretorGeral' as UserRole,
        cargo: `Diretor Geral (Apoio Técnico DTI/MED)`,
        escolaId: modoApoioAtivo.escolaId,
      };
    }
    if (interinidadeAtiva) {
      const cargoDelegado = interinidadeAtiva.cargoDelegadoRole || interinidadeAtiva.delegadoPorRole || ('DiretorGeral' as UserRole);
      const tituloDelegado = interinidadeAtiva.cargoDelegadoTitulo || String(interinidadeAtiva.delegadoPorCargo || cargoDelegado);
      return {
        ...currentUser,
        role: cargoDelegado,
        cargo: `${tituloDelegado} (Interino)`
      };
    }
    return currentUser;
  }, [modoApoioAtivo, interinidadeAtiva, currentUser]);

  const lastRawMarkersRef = useRef<Record<string, string | null> | null>(null);
  if (lastRawMarkersRef.current === null) {
    const iniciais: Record<string, string | null> = {
      [STORAGE_KEYS.ESCOLAS]: getCachedRawMarker(STORAGE_KEYS.ESCOLAS),
      [STORAGE_KEYS.ACTIVE_ESCOLA_ID]: getCachedRawMarker(STORAGE_KEYS.ACTIVE_ESCOLA_ID),
      [STORAGE_KEYS.ANOS_LECTIVOS]: getCachedRawMarker(STORAGE_KEYS.ANOS_LECTIVOS),
      [STORAGE_KEYS.ANOS_LECTIVOS_CONFIGS]: getCachedRawMarker(STORAGE_KEYS.ANOS_LECTIVOS_CONFIGS),
      [STORAGE_KEYS.FUNCIONARIOS]: getCachedRawMarker(STORAGE_KEYS.FUNCIONARIOS),
    };
    if (isAuthenticated) {
      iniciais[STORAGE_KEYS.TURMAS] = getCachedRawMarker(STORAGE_KEYS.TURMAS);
      iniciais[STORAGE_KEYS.ALUNOS] = getCachedRawMarker(STORAGE_KEYS.ALUNOS);
      iniciais[STORAGE_KEYS.DISCIPLINAS] = getCachedRawMarker(STORAGE_KEYS.DISCIPLINAS);
      iniciais[STORAGE_KEYS.NOTAS_CONSOLIDADAS] = getCachedRawMarker(STORAGE_KEYS.NOTAS_CONSOLIDADAS);
      iniciais[STORAGE_KEYS.CURRENT_USER] = getCachedRawMarker(STORAGE_KEYS.CURRENT_USER);
      if (carregarTodosNoInit) {
        iniciais[STORAGE_KEYS.ATRIBUICOES] = getCachedRawMarker(STORAGE_KEYS.ATRIBUICOES);
        iniciais[STORAGE_KEYS.JURIS] = getCachedRawMarker(STORAGE_KEYS.JURIS);
        iniciais[STORAGE_KEYS.NOTAS] = getCachedRawMarker(STORAGE_KEYS.NOTAS);
        iniciais[STORAGE_KEYS.AVALIACOES] = getCachedRawMarker(STORAGE_KEYS.AVALIACOES);
        iniciais[STORAGE_KEYS.PRESENCAS] = getCachedRawMarker(STORAGE_KEYS.PRESENCAS);
        iniciais[STORAGE_KEYS.SOLICITACOES_NOTA] = getCachedRawMarker(STORAGE_KEYS.SOLICITACOES_NOTA);
        iniciais[STORAGE_KEYS.MENSAGENS] = getCachedRawMarker(STORAGE_KEYS.MENSAGENS);
        iniciais[STORAGE_KEYS.BIBLIOTECA] = getCachedRawMarker(STORAGE_KEYS.BIBLIOTECA);
        iniciais[STORAGE_KEYS.AUDITORIA] = getCachedRawMarker(STORAGE_KEYS.AUDITORIA);
        iniciais[STORAGE_KEYS.TIPOS_AVALIACAO] = getCachedRawMarker(STORAGE_KEYS.TIPOS_AVALIACAO);
        iniciais[STORAGE_KEYS.REGRAS_MAC] = getCachedRawMarker(STORAGE_KEYS.REGRAS_MAC);
      }
    }
    lastRawMarkersRef.current = iniciais;
  }

  // Função centralizada para recarregar apenas coleções que realmente mudaram (evita tempestades de re-render no arranque)
  const recarregarDados = useCallback(() => {
    const markers = (lastRawMarkersRef.current ||= {});
    const hasChanged = (key: string): boolean => {
      const cur = getCachedRawMarker(key);
      if (markers[key] === cur && key in markers) return false;
      markers[key] = cur;
      return true;
    };

    const escAtiva = dbService.getEscolaAtiva();
    const escMudou = hasChanged(STORAGE_KEYS.ESCOLAS) || hasChanged(STORAGE_KEYS.ACTIVE_ESCOLA_ID);
    const anosMudou = hasChanged(STORAGE_KEYS.ANOS_LECTIVOS) || hasChanged(STORAGE_KEYS.ANOS_LECTIVOS_CONFIGS) || escMudou;
    const funcsMudou = hasChanged(STORAGE_KEYS.FUNCIONARIOS);
    const funcsFrescos = funcsMudou ? dbService.getFuncionariosBruto() : null;

    const autenticado = typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true';

    startTransition(() => {
      if (escMudou) {
        setEscolas(dbService.getEscolas());
        setEscola(escAtiva);
      }
      if (anosMudou) {
        setAnosLectivos(dbService.getAnosLectivos(escAtiva?.id));
      }
      if (funcsMudou) {
        setFuncionarios(dbService.obterFuncionarios());
      }

      if (!autenticado) return;

      if (hasChanged(STORAGE_KEYS.TURMAS)) setTurmas(dbService.obterTurmas());
      if (hasChanged(STORAGE_KEYS.ALUNOS)) setAlunos(dbService.obterAlunos());
      if (hasChanged(STORAGE_KEYS.DISCIPLINAS)) setDisciplinas(dbService.obterDisciplinas());
      if (hasChanged(STORAGE_KEYS.NOTAS_CONSOLIDADAS)) setNotasConsolidadas(dbService.obterNotasConsolidadas());
      if (hasChanged(STORAGE_KEYS.ATRIBUICOES)) setAtribuicoes(dbService.obterAtribuicoes());
      if (hasChanged(STORAGE_KEYS.JURIS)) setJuris(dbService.obterJuris());
      if (hasChanged(STORAGE_KEYS.NOTAS)) setNotas(dbService.obterNotas());
      if (hasChanged(STORAGE_KEYS.AVALIACOES)) setAvaliacoes(dbService.obterAvaliacoes());
      if (hasChanged(STORAGE_KEYS.PRESENCAS)) setAssiduidade(dbService.obterAssiduidade());
      if (hasChanged(STORAGE_KEYS.SOLICITACOES_NOTA)) setSolicitacoes(dbService.obterSolicitacoes());
      if (hasChanged(STORAGE_KEYS.MENSAGENS)) setMensagens(dbService.obterMensagens());
      if (hasChanged(STORAGE_KEYS.BIBLIOTECA)) setLivros(dbService.obterLivros());
      if (hasChanged(STORAGE_KEYS.AUDITORIA)) setLogs(dbService.obterLogs());
      if (hasChanged(STORAGE_KEYS.TIPOS_AVALIACAO)) setTiposAvaliacao(dbService.obterTiposAvaliacao());
      if (hasChanged(STORAGE_KEYS.REGRAS_MAC)) setRegrasMAC(dbService.obterRegrasMAC());

      const permissoesMudaram = [
        STORAGE_KEYS.DELEGACOES_PODERES,
        STORAGE_KEYS.DELEGACOES_COBRANCA,
        STORAGE_KEYS.COMISSOES_TRABALHO,
        STORAGE_KEYS.REUNIOES_COMISSOES,
        STORAGE_KEYS.VISITAS_SUPERVISAO,
        STORAGE_KEYS.FICHAS_AVALIACAO_DESEMPENHO,
        STORAGE_KEYS.COORDENACOES,
        STORAGE_KEYS.PLANOS_ATIVIDADES
      ].some(k => hasChanged(k));
      if (permissoesMudaram) {
        setPermissoesSyncTick(v => v + 1);
      }

      // Garantir que a sessão e perfil do utilizador autenticado refletem imediatamente alterações remotas
      if (funcsMudou || hasChanged(STORAGE_KEYS.CURRENT_USER)) {
        const userLogado = dbService.getCurrentUser();
        if (userLogado && userLogado.id && userLogado.nomeCompleto) {
          const listaFuncs = funcsFrescos || dbService.getFuncionariosBruto();
          const remotoMaisRecente = listaFuncs.find(f => f.id === userLogado.id);
          if (remotoMaisRecente) {
            const tsLocal = userLogado.atualizadoEm ? Date.parse(userLogado.atualizadoEm) || 0 : 0;
            const tsRemoto = remotoMaisRecente.atualizadoEm ? Date.parse(remotoMaisRecente.atualizadoEm) || 0 : 0;
            if (tsRemoto >= tsLocal && JSON.stringify(remotoMaisRecente) !== JSON.stringify(userLogado)) {
              dbService.setCurrentUser(remotoMaisRecente);
              setAuthenticatedUser(remotoMaisRecente);
              if (
                remotoMaisRecente.role !== 'AdminGeral' &&
                remotoMaisRecente.escolaId &&
                remotoMaisRecente.escolaId !== 'todas' &&
                remotoMaisRecente.escolaId !== escAtiva?.id
              ) {
                dbService.setEscolaAtiva(remotoMaisRecente.escolaId);
                const novaEscAtiva = dbService.getEscolaAtiva();
                setEscola(novaEscAtiva);
                setAnosLectivos(dbService.getAnosLectivos(novaEscAtiva?.id));
              }
              return;
            }
          }
          setAuthenticatedUser(userLogado);
        }
      }
    });
  }, []);

  recarregarRef.current = recarregarDados;

  // Listener para status online/offline e verificação rápida do Administrador Geral no Firebase
  useEffect(() => {
    let ativo = true;

    const verificarAdmin = async () => {
      if (typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true') {
        if (ativo) {
          setMostrarSetupInicial(false);
          setVerificandoAdminOnline(false);
        }
        return;
      }

      // Se já existe Administrador Geral no dispositivo, nunca bloqueia nem mostra setup inicial
      if (dbService.temAdminGeral()) {
        if (ativo) {
          setTemAdminGeral(true);
          setMostrarSetupInicial(false);
          setVerificandoAdminOnline(false);
        }
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (ativo) {
          setMostrarSetupInicial(false);
          setVerificandoAdminOnline(false);
        }
        return;
      }

      try {
        const res = await dbService.verificarAdminGeralOnline(4500);
        if (ativo) {
          setTemAdminGeral(res.existe);
          setMostrarSetupInicial(res.deveMostrarSetupInicial);
          if (res.existe) {
            setFuncionarios(dbService.obterFuncionarios());
          }
        }
      } catch (err) {
        console.warn('Erro ao verificar Administrador Geral no Firebase:', err);
        if (ativo) {
          setMostrarSetupInicial(false);
        }
      } finally {
        if (ativo) {
          setVerificandoAdminOnline(false);
        }
      }
    };

    verificarAdmin();

    // Salvaguarda máxima de 2.2s para nunca prender o utilizador num ecrã de carregamento
    const timer = setTimeout(() => {
      if (ativo) {
        setVerificandoAdminOnline(false);
        setMostrarSetupInicial(false);
      }
    }, 2200);

    // Hidratação imediata do IndexedDB no arranque (tanto online quanto offline) para disponibilidade instantânea
    offlineStorage.hidratarArmazenamentoDoIndexedDB().then((restaurado) => {
      dbService.normalizarAnosLectivosLegado();
      if (ativo && restaurado) {
        recarregarDados();
        if (dbService.temAdminGeral()) {
          setTemAdminGeral(true);
          setMostrarSetupInicial(false);
          setVerificandoAdminOnline(false);
        }
      }
    });

    // Hidratação das coleções secundárias logo após a primeira pintura do Dashboard (sem bloquear o TTI)
    let deferredHydrateTimer: ReturnType<typeof setTimeout> | null = null;
    let deferredRafId: number | null = null;
    if (typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true') {
      const dispararHidratacao = () => {
        deferredHydrateTimer = setTimeout(() => {
          if (ativo) recarregarDados();
        }, 0);
      };
      if (typeof requestAnimationFrame === 'function') {
        deferredRafId = requestAnimationFrame(dispararHidratacao);
      } else {
        dispararHidratacao();
      }
    }

    // Arranque em duas fases após a primeira pintura: bootstrap leve no login e sincronização completa quando autenticado
    let syncStartTimer: ReturnType<typeof setTimeout> | null = null;
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      syncStartTimer = setTimeout(() => {
        if (!ativo || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
        const jaAutenticado =
          typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true';

        const promessaSync = jaAutenticado
          ? firebaseSyncEngine.iniciarCicloInicialOnline()
          : firebaseSyncEngine.iniciarCicloBootstrapLeve();

        promessaSync.then(() => {
          if (ativo) {
            recarregarDados();
            if (!dbService.temAdminGeral()) {
              verificarAdmin();
            } else {
              setTemAdminGeral(true);
              setMostrarSetupInicial(false);
              setVerificandoAdminOnline(false);
            }
          }
        });
      }, 350);
    }

    let lastNotifCheckTs = 0;
    const handleRemoteUpdate = () => {
      if (!ativo) return;
      recarregarDados();
      const now = Date.now();
      if (now - lastNotifCheckTs > 15000) {
        lastNotifCheckTs = now;
        const escAtiva = dbService.getEscolaAtiva();
        const usrAtivo = dbService.getCurrentUser();
        if (usrAtivo && usrAtivo.id && escAtiva?.id) {
          setTimeout(() => {
            if (!ativo) return;
            notificationService.verificarNovidadesRemotas(escAtiva.id, usrAtivo);
            notificationService.sincronizarAgendaComServiceWorker(escAtiva, usrAtivo).catch(() => {});
          }, 250);
        }
      }
      if (dbService.temAdminGeral()) {
        setTemAdminGeral(true);
        setMostrarSetupInicial(false);
        setVerificandoAdminOnline(false);
      }
    };
    window.addEventListener('sge_dados_atualizados_remoto', handleRemoteUpdate);

    // Escuta de navegação por clique em push/alerta (SW já inicializado após a primeira pintura no main.tsx)
    const unsubNavNotif = notificationService.subscreverNavegacao(({ tab, subTab }) => {
      if (!ativo) return;
      setActiveTab(tab as NavTab);
      if (subTab === 'solicitacoes' || subTab === 'auditoria_direcao') {
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('sge_open_evaluation_subtab', { detail: subTab }));
        }, 80);
      } else if (subTab === 'biblioteca' || tab === 'biblioteca') {
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('sge_open_comm_subtab', { detail: 'biblioteca' }));
        }, 80);
      }
    });

    const handleNavigateDashboard = () => {
      if (!ativo) return;
      setActiveTab('dashboard');
    };
    window.addEventListener('sge_navigate_dashboard', handleNavigateDashboard);

    const handleOnline = () => {
      setIntegrity(verificarIntegridadeSistema());
      const jaAutenticado =
        typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true';
      if (jaAutenticado) {
        firebaseSyncEngine.iniciarCicloInicialOnline().then(() => {
          if (ativo) recarregarDados();
        }).catch(() => {});
      } else {
        firebaseSyncEngine.processarPendenciasOffline().catch(() => {});
      }
      if (!dbService.temAdminGeral()) {
        verificarAdmin();
      }
    };
    const handleOffline = () => {
      setIntegrity(verificarIntegridadeSistema());
      if (ativo) {
        setMostrarSetupInicial(false);
        setVerificandoAdminOnline(false);
      }
    };
    const handleRedeStatusChanged = (ev: Event) => {
      const customEv = ev as CustomEvent<{ online?: boolean }>;
      if (customEv.detail?.online) {
        handleOnline();
      } else {
        handleOffline();
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('sge_rede_status_changed', handleRedeStatusChanged);

    const unsubStatus = firebaseSyncEngine.subscreverStatus((status) => {
      if (status.permissaoNegada) {
        setFirebasePermissaoNegada(true);
      }
    });

    return () => {
      ativo = false;
      clearTimeout(timer);
      if (deferredRafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(deferredRafId);
      }
      if (deferredHydrateTimer) clearTimeout(deferredHydrateTimer);
      if (syncStartTimer) clearTimeout(syncStartTimer);
      unsubStatus();
      unsubNavNotif();
      window.removeEventListener('sge_dados_atualizados_remoto', handleRemoteUpdate);
      window.removeEventListener('sge_navigate_dashboard', handleNavigateDashboard);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('sge_rede_status_changed', handleRedeStatusChanged);
    };
  }, [recarregarDados, setActiveTab]);

  // Pré-carregamento silencioso e automático de TODOS os módulos e bibliotecas após estabilização do arranque
  // (core em memória + manifesto completo offline-chunks.json no Service Worker para funcionamento 100% offline sem travar o login)
  useEffect(() => {
    let ativo = true;
    let preloadEmCurso = false;
    let fullPrecacheSolicitado = false;
    let nextIdx = 0;

    const conexaoMuitoLenta = () => {
      try {
        const conn = (navigator as any)?.connection;
        if (!conn) return false;
        return Boolean(conn.saveData || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g');
      } catch {
        return false;
      }
    };

    const conexao3g = () => {
      try {
        const conn = (navigator as any)?.connection;
        return Boolean(conn && conn.effectiveType === '3g');
      } catch {
        return false;
      }
    };

    const filaOcupada = () => {
      try {
        if (firebaseSyncEngine.getStatus().emSincronizacao) return true;
        const pendentes = offlineStorage.obterPendencias();
        if (pendentes.length === 0) return false;
        // Ignorar eventuais registos antigos bloqueados por permission-denied para nunca travar o cache offline dos módulos
        return pendentes.some((p) => !String(p.ultimoErro || '').toLowerCase().includes('permission-denied'));
      } catch {
        return false;
      }
    };

    const dispararPrecacheCompletoSw = () => {
      if (!ativo || !isAuthenticated || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      notificationService.warmOfflineCache();
      if (!fullPrecacheSolicitado) {
        fullPrecacheSolicitado = true;
        notificationService.precacheAllOfflineModules(false);
      }
    };

    const precarregarModulosOffline = () => {
      if (!ativo || !isAuthenticated || preloadEmCurso || filaOcupada()) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      // Garantir que mesmo em ligações lentas o manifesto completo de módulos seja colocado em fila suave no SW
      if (conexaoMuitoLenta()) {
        dispararPrecacheCompletoSw();
        return;
      }

      if (nextIdx >= CORE_PRELOAD_IMPORTERS.length) {
        dispararPrecacheCompletoSw();
        return;
      }

      preloadEmCurso = true;

      const runBatch = () => {
        if (!ativo || !isAuthenticated || (typeof navigator !== 'undefined' && !navigator.onLine) || filaOcupada()) {
          preloadEmCurso = false;
          return;
        }
        if (nextIdx >= CORE_PRELOAD_IMPORTERS.length) {
          preloadEmCurso = false;
          dispararPrecacheCompletoSw();
          return;
        }
        const batchSize = 1;
        const intervalGap = conexao3g() ? 1600 : 900;
        const slice = CORE_PRELOAD_IMPORTERS.slice(nextIdx, nextIdx + batchSize);
        nextIdx += slice.length;
        Promise.allSettled(slice.map((fn) => (fn ? fn().catch(() => null) : Promise.resolve(null)))).finally(() => {
          if (!ativo) return;
          if (typeof (window as any).requestIdleCallback === 'function') {
            (window as any).requestIdleCallback(() => setTimeout(runBatch, intervalGap), { timeout: 3500 });
          } else {
            setTimeout(runBatch, intervalGap + 200);
          }
        });
      };

      if (typeof (window as any).requestIdleCallback === 'function') {
        (window as any).requestIdleCallback(() => runBatch(), { timeout: 3500 });
      } else {
        setTimeout(runBatch, 1200);
      }
    };

    const handleQueueChanged = (ev: Event) => {
      const total = (ev as CustomEvent<{ total?: number }>).detail?.total;
      if (!total || total === 0) {
        precarregarModulosOffline();
      }
    };

    const handleOnlineReconnect = () => {
      fullPrecacheSolicitado = false;
      precarregarModulosOffline();
    };

    let prevEmSync = firebaseSyncEngine.getStatus().emSincronizacao;
    const unsubSync = firebaseSyncEngine.subscreverStatus((st) => {
      if (prevEmSync && !st.emSincronizacao && st.isOnline) {
        precarregarModulosOffline();
      }
      prevEmSync = st.emSincronizacao;
    });

    const delayMs = 6000;
    const startTimer = setTimeout(precarregarModulosOffline, delayMs);
    window.addEventListener('online', handleOnlineReconnect);
    window.addEventListener('sge_rede_status_changed', handleOnlineReconnect);
    window.addEventListener('sge_pending_sync_changed', handleQueueChanged);
    return () => {
      ativo = false;
      clearTimeout(startTimer);
      unsubSync();
      window.removeEventListener('online', handleOnlineReconnect);
      window.removeEventListener('sge_rede_status_changed', handleOnlineReconnect);
      window.removeEventListener('sge_pending_sync_changed', handleQueueChanged);
    };
  }, [isAuthenticated]);

  // Inicializar linha de base e agenda em segundo plano ao autenticar
  useEffect(() => {
    if (isAuthenticated && escola?.id && effectiveUser?.id) {
      notificationService.inicializarBaselineRemoto(escola.id);
      notificationService.sincronizarAgendaComServiceWorker(escola, effectiveUser).catch(() => {});
    }
  }, [isAuthenticated, escola?.id, effectiveUser?.id]);

  // Listener contínuo do securityEngine para notificar o AdminGeral via RealtimeSecurityModal
  useEffect(() => {
    const handleSecurityAnomaly = () => {
      if (currentUser?.role === 'AdminGeral') {
        setShowSecurityModal(true);
      }
    };

    window.addEventListener('sge_notify_admin_security_modal', handleSecurityAnomaly);
    window.addEventListener('sge_security_anomaly_detected', handleSecurityAnomaly);
    return () => {
      window.removeEventListener('sge_notify_admin_security_modal', handleSecurityAnomaly);
      window.removeEventListener('sge_security_anomaly_detected', handleSecurityAnomaly);
    };
  }, [currentUser?.role]);

  // Exibição automática do Tour Guiado para novos utilizadores após autenticação
  useEffect(() => {
    if (isAuthenticated && currentUser) {
      try {
        const jaViuTour = localStorage.getItem(`sge_tour_completed_${currentUser.id || currentUser.role}`);
        if (jaViuTour !== 'true') {
          const timer = setTimeout(() => {
            setShowTourModal(true);
          }, 800);
          return () => clearTimeout(timer);
        }
      } catch (err) {
        console.error('Erro ao ler estado do tour guiado:', err);
      }
    }
  }, [isAuthenticated, currentUser?.id, currentUser?.role]);

  // Alternância Multi-Escola
  const handleSelectEscola = (escolaId: string) => {
    dbService.setEscolaAtiva(escolaId);
    const escolaAtiva = dbService.getEscolaAtiva();
    setEscola(escolaAtiva);
    setEscolas(dbService.getEscolas());
    setAnosLectivos(dbService.getAnosLectivos(escolaAtiva?.id));
    setTurmas(dbService.obterTurmas());
    setDisciplinas(dbService.obterDisciplinas());
    setAlunos(dbService.obterAlunos());
    setAtribuicoes(dbService.obterAtribuicoes());
    setAvaliacoes(dbService.obterAvaliacoes());
    setNotas(dbService.obterNotas());
    setNotasConsolidadas(dbService.obterNotasConsolidadas());
    setSolicitacoes(dbService.obterSolicitacoes());
    setAssiduidade(dbService.obterAssiduidade());
    setMensagens(dbService.obterMensagens());
    setLivros(dbService.obterLivros());
    setJuris(dbService.obterJuris());
    setFuncionarios(dbService.obterFuncionarios());
    setLogs(dbService.obterLogs());
  };

  // Alternância de Ano Lectivo Multi-Ano
  const handleSelectAnoLectivo = (ano: string) => {
    dbService.setAnoLectivoActivo(ano, escola?.id);
    const escolaAtiva = dbService.getEscolaAtiva();
    const escAtualizada = { ...escolaAtiva, anoLectivoActivo: ano };
    setEscolas(dbService.getEscolas());
    setEscola(escAtualizada);
    setAnosLectivos(dbService.getAnosLectivos(escAtualizada?.id));
    setTurmas(dbService.obterTurmas());
    setDisciplinas(dbService.obterDisciplinas());
    setAlunos(dbService.obterAlunos());
    setAvaliacoes(dbService.obterAvaliacoes());
    setNotas(dbService.obterNotas());
    setNotasConsolidadas(dbService.obterNotasConsolidadas());
    setAtribuicoes(dbService.obterAtribuicoes());
    setJuris(dbService.obterJuris());
    setAssiduidade(dbService.obterAssiduidade());
    setSolicitacoes(dbService.obterSolicitacoes());
    setMensagens(dbService.obterMensagens());
    setLogs(dbService.obterLogs());
    setRegrasMAC(dbService.obterRegrasMAC());
    setTiposAvaliacao(dbService.obterTiposAvaliacao());
    if (effectiveUser?.id && escAtualizada?.id) {
      notificationService.sincronizarAgendaComServiceWorker(escAtualizada, effectiveUser).catch(() => {});
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('sge_ano_lectivo_alterado', {
          detail: { escolaId: escAtualizada?.id || escola?.id, anoLectivo: ano }
        })
      );
    }
  };

  // Alternância de Trimestre
  const handleSelectTrimestre = (trimestre: '1' | '2' | '3') => {
    const escolaAtualizada: Escola = { ...escola, trimestreActivo: trimestre };
    dbService.salvarEscola(escolaAtualizada);
    setEscola(escolaAtualizada);
  };

  // RBAC Rigoroso por Perfil conforme a nova arquitetura de menus:
  const allowedTabsPorRole: Record<UserRole, NavTab[]> = {
    AdminGeral: [
      'dashboard',
      'admin_escolas',
      'ano_lectivo',
      'periodos_letivos',
      'calendario_escolar',
      'plano_atividades',
      'provas_fiscalizacao',
      'classes',
      'cursos',
      'disciplinas',
      'turmas',
      'turnos',
      'horarios',
      'presencas',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'professores',
      'coordenacao',
      'direcao',
      'declaracoes',
      'certificados',
      'pautas',
      'boletins',
      'passes_escolares',
      'termos_exame',
      'pagamentos',
      'cobranca_rapida',
      'lembrete_whatsapp',
      'registo_anulacoes',
      'receitas_despesas',
      'relatorios_financeiros',
      'salarios',
      'relatorio_salarial',
      'minhas_financas',
      'biblioteca',
      'patrimonio',
      'estoque_limpeza',
      'mapa_ferias',
      'usuarios_perfis',
      'configuracoes',
      'auditoria_logs',
      'backup_restauro',
      'apoio_tecnico',
      'meu_perfil',
      'financeiro',
      'sistema',
      'arquitetura',
      'academico',
      'estudantes',
      'avaliacoes',
      'rh',
      'comunicacao',
      'documentos',
      'formulas_notas',
      'relatorios',
      'estatisticas'
    ],
    DiretorGeral: [
      'dashboard',
      'ano_lectivo',
      'periodos_letivos',
      'calendario_escolar',
      'plano_atividades',
      'provas_fiscalizacao',
      'formulas_notas',
      'classes',
      'cursos',
      'disciplinas',
      'turmas',
      'turnos',
      'horarios',
      'presencas',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'professores',
      'coordenacao',
      'comissao_juri',
      'comissoes_trabalho',
      'delegacao_poderes',
      'direcao',
      'declaracoes',
      'certificados',
      'pautas',
      'boletins',
      'passes_escolares',
      'termos_exame',
      'pagamentos',
      'cobranca_rapida',
      'lembrete_whatsapp',
      'registo_anulacoes',
      'receitas_despesas',
      'relatorios_financeiros',
      'salarios',
      'relatorio_salarial',
      'minhas_financas',
      'biblioteca',
      'patrimonio',
      'estoque_limpeza',
      'mapa_ferias',
      'usuarios_perfis',
      'configuracoes',
      'auditoria_logs',
      'backup_restauro',
      'apoio_tecnico',
      'meu_perfil',
      'academico',
      'estudantes',
      'avaliacoes',
      'rh',
      'financeiro',
      'comunicacao',
      'documentos',
      'sistema',
      'arquitetura',
      'relatorios',
      'estatisticas'
    ],
    SubdiretorPedagogico: [
      'dashboard',
      'ano_lectivo',
      'periodos_letivos',
      'calendario_escolar',
      'plano_atividades',
      'provas_fiscalizacao',
      'formulas_notas',
      'classes',
      'cursos',
      'disciplinas',
      'turmas',
      'turnos',
      'horarios',
      'presencas',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'professores',
      'coordenacao',
      'comissao_juri',
      'comissoes_trabalho',
      'delegacao_poderes',
      'direcao',
      'declaracoes',
      'certificados',
      'pautas',
      'boletins',
      'passes_escolares',
      'termos_exame',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'auditoria_logs',
      'meu_perfil',
      'academico',
      'estudantes',
      'avaliacoes',
      'rh',
      'comunicacao',
      'documentos',
      'arquitetura',
      'relatorios',
      'estatisticas'
    ],
    CoordenadorPedagogico: [
      'dashboard',
      'ano_lectivo',
      'periodos_letivos',
      'calendario_escolar',
      'plano_atividades',
      'provas_fiscalizacao',
      'classes',
      'cursos',
      'disciplinas',
      'turmas',
      'turnos',
      'horarios',
      'presencas',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'professores',
      'coordenacao',
      'comissao_juri',
      'comissoes_trabalho',
      'delegacao_poderes',
      'direcao',
      'declaracoes',
      'certificados',
      'pautas',
      'boletins',
      'passes_escolares',
      'termos_exame',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'auditoria_logs',
      'meu_perfil',
      'academico',
      'estudantes',
      'avaliacoes',
      'rh',
      'comunicacao',
      'documentos',
      'arquitetura',
      'relatorios',
      'estatisticas'
    ],
    SubdirectorAdministrativo: [
      'dashboard',
      'calendario_escolar',
      'plano_atividades',
      'turnos',
      'professores',
      'coordenacao',
      'rh',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'comissoes_trabalho',
      'delegacao_poderes',
      'direcao',
      'declaracoes',
      'boletins',
      'passes_escolares',
      'horarios',
      'presencas',
      'pagamentos',
      'cobranca_rapida',
      'lembrete_whatsapp',
      'registo_anulacoes',
      'receitas_despesas',
      'relatorios_financeiros',
      'salarios',
      'relatorio_salarial',
      'minhas_financas',
      'biblioteca',
      'patrimonio',
      'estoque_limpeza',
      'mapa_ferias',
      'auditoria_logs',
      'configuracoes',
      'meu_perfil',
      'estudantes',
      'financeiro',
      'comunicacao',
      'documentos',
      'arquitetura',
      'comissao_juri',
      'relatorios',
      'estatisticas'
    ],
    SubdiretorAdministrativo: [
      'dashboard',
      'calendario_escolar',
      'plano_atividades',
      'turnos',
      'professores',
      'coordenacao',
      'rh',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'comissoes_trabalho',
      'delegacao_poderes',
      'direcao',
      'declaracoes',
      'boletins',
      'passes_escolares',
      'horarios',
      'presencas',
      'pagamentos',
      'cobranca_rapida',
      'lembrete_whatsapp',
      'registo_anulacoes',
      'receitas_despesas',
      'relatorios_financeiros',
      'salarios',
      'relatorio_salarial',
      'minhas_financas',
      'biblioteca',
      'patrimonio',
      'estoque_limpeza',
      'mapa_ferias',
      'auditoria_logs',
      'configuracoes',
      'meu_perfil',
      'estudantes',
      'financeiro',
      'comunicacao',
      'documentos',
      'arquitetura',
      'comissao_juri',
      'relatorios',
      'estatisticas'
    ],
    Professor: [
      'dashboard',
      'calendario_escolar',
      'plano_atividades',
      'provas_fiscalizacao',
      'alunos',
      'horarios',
      'presencas',
      'coordenacao',
      'comissao_juri',
      'direcao',
      'pautas',
      'boletins',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'auditoria_logs',
      'meu_perfil',
      'academico',
      'estudantes',
      'avaliacoes',
      'comunicacao',
      'relatorios',
      'estatisticas'
    ],
    Secretaria: [
      'dashboard',
      'periodos_letivos',
      'calendario_escolar',
      'plano_atividades',
      'classes',
      'cursos',
      'disciplinas',
      'turmas',
      'turnos',
      'horarios',
      'presencas',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'comissao_juri',
      'direcao',
      'declaracoes',
      'certificados',
      'pautas',
      'boletins',
      'passes_escolares',
      'termos_exame',
      'pagamentos',
      'cobranca_rapida',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'mapa_ferias',
      'auditoria_logs',
      'meu_perfil',
      'academico',
      'estudantes',
      'comunicacao',
      'documentos',
      'arquitetura',
      'relatorios',
      'estatisticas'
    ],
    ChefeSecretaria: [
      'dashboard',
      'periodos_letivos',
      'calendario_escolar',
      'plano_atividades',
      'classes',
      'cursos',
      'disciplinas',
      'turmas',
      'turnos',
      'horarios',
      'presencas',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'comissao_juri',
      'direcao',
      'declaracoes',
      'certificados',
      'pautas',
      'boletins',
      'passes_escolares',
      'termos_exame',
      'pagamentos',
      'cobranca_rapida',
      'lembrete_whatsapp',
      'registo_anulacoes',
      'receitas_despesas',
      'relatorios_financeiros',
      'salarios',
      'relatorio_salarial',
      'minhas_financas',
      'biblioteca',
      'mapa_ferias',
      'usuarios_perfis',
      'auditoria_logs',
      'meu_perfil',
      'academico',
      'estudantes',
      'comunicacao',
      'documentos',
      'arquitetura',
      'relatorios',
      'estatisticas'
    ],
    Secretario: [
      'dashboard',
      'periodos_letivos',
      'calendario_escolar',
      'plano_atividades',
      'classes',
      'cursos',
      'disciplinas',
      'turmas',
      'turnos',
      'horarios',
      'presencas',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'comissao_juri',
      'direcao',
      'declaracoes',
      'certificados',
      'pautas',
      'boletins',
      'passes_escolares',
      'termos_exame',
      'pagamentos',
      'cobranca_rapida',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'mapa_ferias',
      'auditoria_logs',
      'meu_perfil',
      'academico',
      'estudantes',
      'comunicacao',
      'documentos',
      'arquitetura',
      'relatorios',
      'estatisticas'
    ],
    CoordenadorTurno: [
      'dashboard',
      'periodos_letivos',
      'calendario_escolar',
      'plano_atividades',
      'provas_fiscalizacao',
      'classes',
      'cursos',
      'disciplinas',
      'turmas',
      'turnos',
      'horarios',
      'presencas',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'professores',
      'coordenacao',
      'comissao_juri',
      'direcao',
      'pautas',
      'boletins',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'auditoria_logs',
      'meu_perfil',
      'academico',
      'estudantes',
      'avaliacoes',
      'comunicacao',
      'documentos',
      'arquitetura',
      'relatorios',
      'estatisticas'
    ],
    Encarregado: [
      'dashboard'
    ],
    SecretarioEscolar: [
      'dashboard',
      'periodos_letivos',
      'calendario_escolar',
      'plano_atividades',
      'classes',
      'cursos',
      'disciplinas',
      'turmas',
      'turnos',
      'horarios',
      'presencas',
      'alunos',
      'consultas_admissao',
      'historico_escolar',
      'arquivo_finalistas',
      'delegacao_poderes',
      'direcao',
      'declaracoes',
      'certificados',
      'pautas',
      'boletins',
      'passes_escolares',
      'termos_exame',
      'pagamentos',
      'cobranca_rapida',
      'lembrete_whatsapp',
      'registo_anulacoes',
      'receitas_despesas',
      'relatorios_financeiros',
      'salarios',
      'relatorio_salarial',
      'minhas_financas',
      'biblioteca',
      'mapa_ferias',
      'usuarios_perfis',
      'auditoria_logs',
      'meu_perfil',
      'comunicacao',
      'documentos',
      'relatorios',
      'estatisticas'
    ],
    CoordenadorDisciplina: [
      'dashboard',
      'calendario_escolar',
      'plano_atividades',
      'provas_fiscalizacao',
      'alunos',
      'historico_escolar',
      'presencas',
      'horarios',
      'direcao',
      'pautas',
      'boletins',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'auditoria_logs',
      'meu_perfil',
      'comunicacao',
      'relatorios',
      'estatisticas'
    ],
    Tesoureiro: [
      'dashboard',
      'calendario_escolar',
      'plano_atividades',
      'pagamentos',
      'cobranca_rapida',
      'lembrete_whatsapp',
      'registo_anulacoes',
      'receitas_despesas',
      'relatorios_financeiros',
      'salarios',
      'relatorio_salarial',
      'minhas_financas',
      'biblioteca',
      'patrimonio',
      'mapa_ferias',
      'auditoria_logs',
      'meu_perfil',
      'comunicacao'
    ],
    Bibliotecario: [
      'dashboard',
      'calendario_escolar',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'horarios',
      'mapa_ferias',
      'auditoria_logs',
      'meu_perfil',
      'comunicacao'
    ],
    Estagiario: [
      'dashboard',
      'calendario_escolar',
      'horarios',
      'presencas',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'mapa_ferias',
      'auditoria_logs',
      'meu_perfil',
      'comunicacao'
    ],
    TecnicoTI: [
      'dashboard',
      'calendario_escolar',
      'usuarios_perfis',
      'configuracoes',
      'auditoria_logs',
      'backup_restauro',
      'apoio_tecnico',
      'salarios',
      'minhas_financas',
      'biblioteca',
      'patrimonio',
      'mapa_ferias',
      'meu_perfil',
      'comunicacao',
      'relatorios',
      'estatisticas'
    ],
    AuxiliarLimpeza: [
      'dashboard',
      'estoque_limpeza',
      'mapa_ferias',
      'calendario_escolar',
      'comunicacao',
      'salarios',
      'minhas_financas',
      'auditoria_logs',
      'meu_perfil'
    ]
  };

  // Configuração Inicial do Administrador Geral (sem dependência de escola)
  const handleSaveSetup = (dadosAdmin: Partial<Funcionario>, dadosEscola?: Partial<Escola>) => {
    dbService.concluirSetupInicial(dadosAdmin, dadosEscola);
    setEscolas(dbService.getEscolas());
    setEscola(dbService.getEscolaAtiva());
    setFuncionarios(dbService.obterFuncionarios());
    setAuthenticatedUser(dbService.getCurrentUser());
    setActiveTab('dashboard');
    setLogs(dbService.obterLogs());
  };

  // Handlers do Ciclo de Vida de Escolas e Diretores (AdminGeral)
  const handleCriarEscola = (dados: Partial<Escola>): Escola => {
    const nova = dbService.criarEscola(dados);
    const escolasFrescas = dbService.getEscolas();
    setEscolas(escolasFrescas);
    if (!escola || !escola.id) {
      dbService.setEscolaAtiva(nova.id);
      setEscola(nova);
    }
    setLogs(dbService.obterLogs());
    return nova;
  };

  const handleSuspenderEscola = (escolaId: string, motivo: string) => {
    dbService.suspenderEscola(escolaId, motivo);
    setEscolas(dbService.getEscolas());
    if (escola?.id === escolaId) {
      setEscola(dbService.getEscolaAtiva());
    }
    setLogs(dbService.obterLogs());
  };

  const handleReativarEscola = (escolaId: string) => {
    dbService.reativarEscola(escolaId);
    setEscolas(dbService.getEscolas());
    setLogs(dbService.obterLogs());
  };

  const handleEliminarEscola = (escolaId: string) => {
    dbService.eliminarEscola(escolaId);
    setEscolas(dbService.getEscolas());
    const escRestante = dbService.getEscolaAtiva();
    setEscola(escRestante);
    setAnosLectivos(dbService.getAnosLectivos(escRestante?.id));
    setAlunos(dbService.getAlunos());
    setTurmas(dbService.getTurmas());
    setDisciplinas(dbService.getDisciplinas());
    setFuncionarios(dbService.obterFuncionarios());
    setAtribuicoes(dbService.getAtribuicoes());
    setNotasConsolidadas(dbService.getNotasConsolidadas());
    setAssiduidade(dbService.obterAssiduidade());
    setMensagens(dbService.obterMensagens());
    setSolicitacoes(dbService.obterSolicitacoes());
    setLogs(dbService.obterLogs());
  };

  const handleCriarOuAtualizarDiretor = (
    escolaIdOuDados: string | Partial<Funcionario>,
    dadosOuSenha?: any
  ): any => {
    let f: Funcionario;
    if (typeof escolaIdOuDados === 'string') {
      const escolaId = escolaIdOuDados;
      const dados = dadosOuSenha || {};
      f = dbService.criarOuAtualizarDiretorGeral(escolaId, {
        nomeCompleto: dados.nomeCompleto,
        numeroBI: dados.numeroBI,
        genero: dados.genero || 'M',
        email: dados.email,
        telefone: dados.telefone || '',
        password: dados.password,
        habilitacoes: dados.habilitacoes || ''
      });
    } else {
      f = {
        ...escolaIdOuDados,
        id: escolaIdOuDados.id || `dir-${Date.now()}`,
        role: 'DiretorGeral',
        cargo: 'Diretor Geral',
        password: dadosOuSenha || escolaIdOuDados.password || '',
        statusConta: 'Ativa',
        ativo: true
      } as Funcionario;
      dbService.salvarFuncionario(f);
    }
    setFuncionarios(dbService.obterFuncionarios());
    setEscolas(dbService.getEscolas());
    setEscola(dbService.getEscolaAtiva());
    setLogs(dbService.obterLogs());
    return f;
  };

  const handleRedefinirSenhaDiretor = (funcionarioId: string, novaSenha: string) => {
    dbService.redefinirSenhaFuncionario(funcionarioId, novaSenha);
    setFuncionarios(dbService.obterFuncionarios());
    setLogs(dbService.obterLogs());
  };

  // Handlers de Login / Logout
  const handleLogin = (user: Funcionario, escolaSelecionada: Escola, anoSelecionado: string) => {
    dbService.setCurrentUser(user);
    setAuthenticatedUser(user);
    dbService.setEscolaAtiva(escolaSelecionada.id);
    const anoFinal = anoSelecionado || escolaSelecionada.anoLectivoActivo || '';
    if (anoFinal && escolaSelecionada.id) {
      dbService.setAnoLectivoActivo(anoFinal, escolaSelecionada.id);
    }
    setEscola({ ...escolaSelecionada, anoLectivoActivo: anoFinal });
    localStorage.setItem('sge_authenticated', 'true');
    setIsAuthenticated(true);
    setAnosLectivos(dbService.getAnosLectivos(escolaSelecionada.id));
    setTurmas(dbService.obterTurmas());
    setDisciplinas(dbService.obterDisciplinas());
    setAlunos(dbService.obterAlunos());
    setNotasConsolidadas(dbService.obterNotasConsolidadas());
    startTransition(() => {
      setAtribuicoes(dbService.obterAtribuicoes());
      setTiposAvaliacao(dbService.obterTiposAvaliacao());
      setRegrasMAC(dbService.obterRegrasMAC());
      setAvaliacoes(dbService.obterAvaliacoes());
      setNotas(dbService.obterNotas());
      setSolicitacoes(dbService.obterSolicitacoes());
      setAssiduidade(dbService.obterAssiduidade());
      setMensagens(dbService.obterMensagens());
      setLivros(dbService.obterLivros());
      setJuris(dbService.obterJuris());
      setLogs(dbService.obterLogs());
    });
    const pathNorm = typeof window !== 'undefined' ? (window.location.pathname || '') : '';
    const entryRoute = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('sge_entry_route') : null;
    const querDocumentos = /\/documentos\/?$/i.test(pathNorm) || entryRoute === 'documentos';
    try { sessionStorage.removeItem('sge_entry_route'); } catch {}
    if (querDocumentos && allowedTabsPorRole[user.role]?.includes('documentos')) {
      setActiveTab('documentos');
    } else {
      setActiveTab('dashboard');
    }

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      firebaseSyncEngine.iniciarCicloInicialOnline().then(() => {
        recarregarDados();
      });
    }

    try {
      notificationService.inicializarBaselineRemoto(escolaSelecionada.id);
      const jaViuTour = localStorage.getItem(`sge_tour_completed_${user.id || user.role}`);
      if (user.role !== 'Encarregado' && jaViuTour !== 'true') {
        setTimeout(() => setShowTourModal(true), 600);
      }
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    notificationService.resetarBaseline();
    lastRawMarkersRef.current = {};
    setModoApoioTecnico(null);
    dbService.setCurrentUser(null);
    setAuthenticatedUser(null);
    setIsAuthenticated(false);
    try {
      localStorage.removeItem('sge_authenticated');
      localStorage.removeItem('sge_active_tab');
      localStorage.removeItem('sge_apoio_escola_original_id');
    } catch {}
  };

  // Handler de Atualização de Perfil pelo próprio Usuário
  const handleSalvarPerfil = (perfilAtualizado: Funcionario) => {
    dbService.setCurrentUser(perfilAtualizado);
    setAuthenticatedUser(perfilAtualizado);
    setFuncionarios(dbService.obterFuncionarios());
    setEscolas(dbService.getEscolas());
    setEscola(dbService.getEscolaAtiva());
    setLogs(dbService.obterLogs());
  };

  // Handlers de dados gerais
  const handleSalvarEscola = (escolaAtualizada: Escola) => {
    dbService.salvarEscola(escolaAtualizada);
    setEscola(escolaAtualizada);
    setEscolas(dbService.getEscolas());
  };

  const handleSalvarTurma = (turma: Turma) => {
    dbService.salvarTurma(turma);
    setTurmas(dbService.obterTurmas());
  };

  const handleEliminarTurma = (turmaId: string) => {
    dbService.eliminarTurma(turmaId);
    setTurmas(dbService.obterTurmas());
  };

  const handleSalvarDisciplina = (disc: Disciplina) => {
    dbService.salvarDisciplina(disc);
    setDisciplinas(dbService.obterDisciplinas());
  };

  const handleEliminarDisciplina = (discId: string) => {
    dbService.eliminarDisciplina(discId);
    setDisciplinas(dbService.obterDisciplinas());
  };

  const handleLimparTodasDisciplinas = () => {
    dbService.limparTodasDisciplinas(escola?.id);
    setDisciplinas(dbService.obterDisciplinas());
  };

  const handleSalvarAtribuicao = (atrib: any) => {
    dbService.salvarAtribuicao(atrib);
    setAtribuicoes(dbService.obterAtribuicoes());
  };

  const handleRemoverAtribuicao = (id: string) => {
    dbService.removerAtribuicao(id);
    setAtribuicoes(dbService.obterAtribuicoes());
  };

  const handleSalvarJuri = (juri: ComissaoJuri) => {
    dbService.salvarJuri(juri);
    setJuris(dbService.obterJuris());
    setNotasConsolidadas(dbService.obterNotasConsolidadas());
  };

  const handleEliminarJuri = (juriId: string) => {
    dbService.excluirJuri(juriId);
    setJuris(dbService.obterJuris());
  };

  const handleSalvarAluno = (aluno: Aluno) => {
    dbService.salvarAluno(aluno);
    setAlunos(dbService.obterAlunos());
  };

  const handleExcluirAluno = (alunoId: string) => {
    dbService.excluirAluno(alunoId);
    setAlunos(dbService.obterAlunos());
  };

  const handleSalvarTipoAvaliacao = (tipo: TipoAvaliacaoConfig) => {
    dbService.salvarTipoAvaliacao(tipo);
    setTiposAvaliacao(dbService.obterTiposAvaliacao());
  };

  const handleSalvarRegraMAC = (regra: RegraCalculoMAC) => {
    dbService.salvarRegraMAC(regra);
    setRegrasMAC(dbService.obterRegrasMAC());
  };

  const handleSalvarAvaliacao = (avaliacao: AvaliacaoCriada) => {
    dbService.salvarAvaliacao(avaliacao);
    setAvaliacoes(dbService.obterAvaliacoes());
  };

  const handleExcluirAvaliacao = (avaliacaoId: string) => {
    dbService.excluirAvaliacao(avaliacaoId);
    setAvaliacoes(dbService.obterAvaliacoes());
  };

  const handleSalvarNota = (nota: NotaEstudante) => {
    dbService.salvarNota(nota);
    setNotas(dbService.obterNotas());
  };

  const handleSalvarNotaConsolidada = (notaCons: NotaTrimestralConsolidada) => {
    dbService.salvarNotaConsolidada(notaCons);
    setNotasConsolidadas(dbService.obterNotasConsolidadas());
  };

  const handleSalvarSolicitacao = (solicitacao: SolicitacaoAlteracaoNota) => {
    dbService.salvarSolicitacao(solicitacao);
    setSolicitacoes(dbService.obterSolicitacoes());
    notificationService.processarSolicitacaoNota(solicitacao, effectiveUser, false);
  };

  const handleSalvarFuncionario = (func: Funcionario) => {
    dbService.salvarFuncionario(func);
    setFuncionarios(dbService.obterFuncionarios());
    if (func.role === 'DiretorGeral' || (func.cargo || '').toLowerCase().includes('diretor')) {
      setEscolas(dbService.getEscolas());
      setEscola(dbService.getEscolaAtiva());
    }
    if (authenticatedUser && authenticatedUser.id === func.id) {
      setAuthenticatedUser(dbService.getCurrentUser());
    }
  };

  const handleSalvarRegistoAssiduidade = (registo: RegistoAssiduidade) => {
    dbService.salvarAssiduidade(registo);
    setAssiduidade(dbService.obterAssiduidade());
  };

  const handleAtualizarStatusFuncionario = (id: string, status: any, motivo?: string) => {
    dbService.atualizarStatusContaFuncionario(id, status, motivo);
    setFuncionarios(dbService.obterFuncionarios());
  };

  const handleEliminarFuncionario = (id: string) => {
    dbService.eliminarFuncionario(id);
    setFuncionarios(dbService.obterFuncionarios());
    setEscolas(dbService.getEscolas());
    setEscola(dbService.getEscolaAtiva());
    setLogs(dbService.obterLogs());
  };

  const handleEnviarMensagem = (msg: Mensagem) => {
    dbService.salvarMensagem(msg);
    setMensagens(dbService.obterMensagens());
    notificationService.processarMensagem(msg, effectiveUser, false);
  };

  const handleAdicionarLivro = (livro: DocumentoBiblioteca) => {
    dbService.salvarLivro(livro);
    setLivros(dbService.obterLivros());
  };

  const handleExcluirLivro = (livroId: string) => {
    dbService.excluirLivro(livroId);
    setLivros(dbService.obterLivros());
  };

  const handleLimparLogs = () => {
    dbService.limparLogs();
    setLogs(dbService.obterLogs());
  };

  const handleRestaurarBackup = (jsonStr: string) => {
    lastRawMarkersRef.current = {};
    if (jsonStr && jsonStr !== '__REFRESH_ONLY__') {
      dbService.restaurarBackupJSON(jsonStr);
    }
    setEscolas(dbService.getEscolas());
    const escRestaurada = dbService.obterEscola();
    setEscola(escRestaurada);
    setTurmas(dbService.obterTurmas());
    setDisciplinas(dbService.obterDisciplinas());
    setFuncionarios(dbService.obterFuncionarios());
    setAlunos(dbService.obterAlunos());
    setTiposAvaliacao(dbService.obterTiposAvaliacao());
    setRegrasMAC(dbService.obterRegrasMAC());
    setAvaliacoes(dbService.obterAvaliacoes());
    setNotas(dbService.obterNotas());
    setNotasConsolidadas(dbService.obterNotasConsolidadas());
    setSolicitacoes(dbService.obterSolicitacoes());
    setAssiduidade(dbService.obterAssiduidade());
    setMensagens(dbService.obterMensagens());
    setLivros(dbService.obterLivros());
    setLogs(dbService.obterLogs());
    setJuris(dbService.obterJuris());
    setAnosLectivos(dbService.getAnosLectivos(escRestaurada?.id));
  };

  // Handlers de Apoio Técnico Emergencial (Admin Geral assumindo o papel de Diretor Geral)
  const handleIniciarApoioTecnico = (escolaId: string, solicitacaoId?: string) => {
    const listaEscolas = dbService.getEscolas();
    const esc = listaEscolas.find(e => e.id === escolaId) || escolas.find(e => e.id === escolaId);
    if (!esc) return;

    const escolaOriginalId = escola?.id && escola.id !== escolaId ? escola.id : undefined;
    try {
      if (escolaOriginalId) {
        localStorage.setItem('sge_apoio_escola_original_id', escolaOriginalId);
      } else {
        localStorage.removeItem('sge_apoio_escola_original_id');
      }
    } catch {}

    const solIdFinal = solicitacaoId || esc.sessaoApoioTecnicoAtiva?.solicitacaoId || '';
    dbService.iniciarSessaoApoioTecnico(escolaId, solIdFinal, currentUser);

    handleSelectEscola(escolaId);
    setModoApoioTecnico({
      escolaId,
      solicitacaoId: solIdFinal || undefined,
      escolaNome: esc.nomeOficial,
      escolaOriginalId
    });

    setActiveTab('dashboard');
  };

  const handleEncerrarModoApoio = (escolaIdOpcional?: string) => {
    const escolasBrutas = dbService.getEscolasBrutas();
    const idsParaEncerrar = new Set<string>();
    if (typeof escolaIdOpcional === 'string' && escolaIdOpcional.trim()) {
      idsParaEncerrar.add(escolaIdOpcional.trim());
    } else {
      if (modoApoioAtivo?.escolaId) idsParaEncerrar.add(modoApoioAtivo.escolaId);
      if (escola?.id) idsParaEncerrar.add(escola.id);
      escolasBrutas.forEach(e => {
        if (e.sessaoApoioTecnicoAtiva) idsParaEncerrar.add(e.id);
      });
    }

    idsParaEncerrar.forEach(id => {
      dbService.encerrarSessaoApoioTecnico(id, currentUser);
    });

    if (modoApoioAtivo?.solicitacaoId) {
      try {
        dbService.responderSolicitacaoApoioTecnico(
          modoApoioAtivo.solicitacaoId,
          'Concluido',
          currentUser.nomeCompleto,
          `Intervenção técnica ministerial concluída com sucesso às ${new Date().toLocaleTimeString('pt-AO')}.`
        );
      } catch {}
    }

    const originalEscolaId = modoApoioAtivo?.escolaOriginalId;
    setModoApoioTecnico(null);
    try {
      localStorage.removeItem('sge_apoio_escola_original_id');
    } catch {}

    const escolasFrescas = dbService.getEscolas();
    if (originalEscolaId && !idsParaEncerrar.has(originalEscolaId)) {
      const escOrig = escolasFrescas.find(e => e.id === originalEscolaId);
      if (escOrig) {
        dbService.setEscolaAtiva(originalEscolaId);
      }
    }

    setEscolas(dbService.getEscolas());
    setEscola(dbService.getEscolaAtiva());
    setFuncionarios(dbService.obterFuncionarios());
    setSolicitacoes(dbService.obterSolicitacoes());
    setLogs(dbService.obterLogs());
    setActiveTab('apoio_tecnico');
  };

  const handleMarcarMensagemLida = (id: string) => {
    dbService.marcarMensagemLida(id, currentUser?.id);
    notificationService.marcarPorEntidadeComoLida(id, currentUser?.id);
    setMensagens(dbService.obterMensagens());
  };

  const handleMarcarTodasMensagensLidas = () => {
    if (escola?.id) dbService.marcarTodasMensagensLidas(escola.id, currentUser?.id);
    notificationService.marcarTodasLidas(escola?.id, currentUser?.id);
    setMensagens(dbService.obterMensagens());
  };

  // Verificação de permissão de acesso à aba ativa (inclui apoio técnico para Admin Geral, delegações financeiras e comissões de júri)
  const escolaIdAtiva = escola?.id || '';
  const isGlobalNetworkScope = escolaIdAtiva === 'todas';
  const anoActivo = escola?.anoLectivoActivo || '';

  const isMembroJuriAtivo = useMemo(
    () =>
      juris.some(j =>
        j.escolaId === escola?.id &&
        (!anoActivo || j.anoLectivo === anoActivo) &&
        j.estado !== 'Encerrada' &&
        (j.membros?.some(m => m.usuarioId === currentUser?.id) || j.presidenteId === currentUser?.id || j.secretarioId === currentUser?.id)
      ),
    [juris, escola?.id, anoActivo, currentUser?.id]
  );

  const temSessaoApoioAdminGeral = Boolean(modoApoioAtivo);
  const permissoesDelegacaoComissao = useMemo(
    () => resolverPermissoesDelegacaoEComissao(effectiveUser, escola?.id || '', anoActivo),
    [effectiveUser, escola?.id, anoActivo, permissoesSyncTick, logs]
  );
  const poderesDelegados = useMemo(
    () => dbService.verificarPoderesDelegados(currentUser?.id || '', escola?.id || ''),
    [currentUser?.id, escola?.id, permissoesSyncTick, logs]
  );
  const temDelegacaoMatriculas = permissoesDelegacaoComissao.temDelegacaoMatriculas || poderesDelegados.podeMatricular;
  const temDelegacaoCobranca = permissoesDelegacaoComissao.temDelegacaoCobranca;

  const visibilidadeEfetivaUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(effectiveUser, escola),
    [effectiveUser, escola]
  );
  const ehCoordenadorTurmaAtiva = useMemo(
    () =>
      turmas.some(
        t =>
          (!escola?.id || escola.id === 'todas' || t.escolaId === escola.id) &&
          (!anoActivo || t.anoLectivo === anoActivo) &&
          t.coordenadorId === effectiveUser.id
      ) ||
      atribuicoes.some(
        a =>
          (!escola?.id || escola.id === 'todas' || a.escolaId === escola.id) &&
          (!anoActivo || a.anoLectivo === anoActivo) &&
          a.professorId === effectiveUser.id &&
          Boolean(a.ehCoordenadorTurma)
      ),
    [turmas, atribuicoes, escola?.id, anoActivo, effectiveUser.id]
  );
  const ehCoordenadorEscolarAtivo = useMemo(
    () =>
      dbService
        .getCoordenacoes(escola?.id, anoActivo)
        .some(c => (c.funcionarioId === effectiveUser.id || c.professorId === effectiveUser.id) && c.ativo !== false),
    [escola?.id, anoActivo, effectiveUser.id, permissoesSyncTick, logs]
  );
  const ehMembroComissaoTrabalhoAtiva = permissoesDelegacaoComissao.ehMembroComissaoTrabalho;
  const podeAcederDelegacoesDirecao =
    ['DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'ChefeSecretaria', 'Secretaria', 'Secretario', 'SecretarioEscolar', 'AdminGeral'].includes(effectiveUser.role) ||
    ehCoordenadorTurmaAtiva ||
    ehMembroComissaoTrabalhoAtiva ||
    permissoesDelegacaoComissao.temAlgumaDelegacao;
  const podeAcederComissoesTrabalho =
    ['DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'AdminGeral'].includes(effectiveUser.role) ||
    ehMembroComissaoTrabalhoAtiva;
  const podeAcederPlanoAtividades =
    ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Tesoureiro'].includes(effectiveUser.role) ||
    ehCoordenadorTurmaAtiva ||
    ehCoordenadorEscolarAtivo ||
    permissoesDelegacaoComissao.ehMembroAvaliacaoDesempenho ||
    permissoesDelegacaoComissao.ehMembroPersonalizada;

  const isEncarregadoPortal = effectiveUser.role === 'Encarregado' && !modoApoioAtivo;
  const activeTabEfetiva: NavTab = isEncarregadoPortal ? 'dashboard' : activeTab;
  const desbloqueadoPorDelegacaoOuComissao = permissoesDelegacaoComissao.menusDesbloqueados.has(activeTabEfetiva);

  const isAbaPermitidaBase =
    isEncarregadoPortal
      ? activeTabEfetiva === 'dashboard'
      : Boolean(modoApoioAtivo)
        ? true // No modo de apoio técnico o Administrador Geral possui acesso irrestrito a todos os menus do Diretor Geral da escola
        : (currentUser.role === 'AdminGeral' && activeTabEfetiva === 'comissao_juri'
          ? false // Administrador geral não precisa ver comissões de júri
          : (temSessaoApoioAdminGeral // Admin Geral em apoio técnico tem acesso aos outros módulos
            || desbloqueadoPorDelegacaoOuComissao
            || (activeTabEfetiva === 'comissoes_trabalho' && podeAcederComissoesTrabalho)
            || (activeTabEfetiva === 'delegacao_poderes' && podeAcederDelegacoesDirecao)
            || (activeTabEfetiva === 'direcao' && podeAcederDelegacoesDirecao)
            || (activeTabEfetiva === 'plano_atividades' && podeAcederPlanoAtividades)
            || ((activeTabEfetiva === 'pagamentos' || activeTabEfetiva === 'cobranca_rapida' || activeTabEfetiva === 'lembrete_whatsapp' || activeTabEfetiva === 'registo_anulacoes') && temDelegacaoCobranca)
            || ((activeTabEfetiva === 'alunos' || activeTabEfetiva === 'consultas_admissao' || activeTabEfetiva === 'historico_escolar' || activeTabEfetiva === 'arquivo_finalistas') && temDelegacaoMatriculas)
            || (activeTabEfetiva === 'comissao_juri' && isMembroJuriAtivo)
            || activeTabEfetiva === 'minhas_financas'
            || (activeTabEfetiva === 'relatorios' || activeTabEfetiva === 'estatisticas')
            || allowedTabsPorRole[effectiveUser.role]?.includes(activeTabEfetiva)));

  const moduloAtivoNaEscola = useMemo(
    () => dbService.isModuloAtivoNaEscola(activeTabEfetiva, escola),
    [activeTabEfetiva, escola]
  );

  const isAbaPermitida =
    !moduloAtivoNaEscola &&
    currentUser.role !== 'AdminGeral' &&
    !['comissoes_trabalho', 'delegacao_poderes', 'direcao', 'auditoria_logs', 'meu_perfil', 'minhas_financas'].includes(activeTabEfetiva)
      ? false
      : isEncarregadoPortal
      ? true
      : Boolean(modoApoioAtivo) || visibilidadeEfetivaUsuario.irrestrito || activeTabEfetiva === 'meu_perfil' || activeTabEfetiva === 'minhas_financas' || desbloqueadoPorDelegacaoOuComissao
        ? isAbaPermitidaBase
        : (activeTabEfetiva === 'auditoria_logs' || activeTabEfetiva === 'auditoria') && !visibilidadeEfetivaUsuario.dadosSensiveis.verLogsAuditoriaSistema
        ? false
        : activeTabEfetiva === 'estatisticas' && !visibilidadeEfetivaUsuario.dadosSensiveis.verEstatisticasGlobaisEscola
        ? false
        : visibilidadeEfetivaUsuario.modulosBloqueados.has(activeTabEfetiva)
        ? false
        : visibilidadeEfetivaUsuario.modulosExtrasPermitidos.has(activeTabEfetiva)
        ? true
        : isAbaPermitidaBase;

  // Isolamento Rigoroso de Dados por Escola e Ano Letivo Ativo
  // 1. Alunos estritamente da escola atual
  const alunosDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return alunos;
    return alunos.filter(a => a.escolaId === escolaIdAtiva);
  }, [isAuthenticated, alunos, escolaIdAtiva, isGlobalNetworkScope]);

  // 1.1 Alunos confirmados/matriculados estritamente no ano letivo ativo
  const alunosDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !anoActivo) return [];
    return alunosDaEscola.filter(a => (a.anoLectivo || a.anoMatricula) === anoActivo);
  }, [isAuthenticated, alunosDaEscola, anoActivo]);

  // 2. Turmas estritamente da escola atual
  const turmasDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return turmas;
    return turmas.filter(t => t.escolaId === escolaIdAtiva);
  }, [isAuthenticated, turmas, escolaIdAtiva, isGlobalNetworkScope]);

  // 2.1 Turmas do ano letivo ativo (estritamente isoladas pelo ano lectivo ativo)
  const turmasDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !anoActivo) return [];
    return turmasDaEscola.filter(t => t.anoLectivo === anoActivo);
  }, [isAuthenticated, turmasDaEscola, anoActivo]);

  // 3. Atribuições docentes estritamente da escola atual
  const atribuicoesDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return atribuicoes;
    return atribuicoes.filter(at => at.escolaId === escolaIdAtiva);
  }, [isAuthenticated, atribuicoes, escolaIdAtiva, isGlobalNetworkScope]);

  // 3.1 Atribuições docentes do ano letivo ativo (estritamente isoladas pelo ano lectivo ativo)
  const atribuicoesDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !anoActivo) return [];
    return atribuicoesDaEscola.filter(at => at.anoLectivo === anoActivo);
  }, [isAuthenticated, atribuicoesDaEscola, anoActivo]);

  // 4. Disciplinas estritamente da escola atual e do ano letivo ativo
  const disciplinasDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return disciplinas;
    return disciplinas.filter(d => d.escolaId === escolaIdAtiva);
  }, [isAuthenticated, disciplinas, escolaIdAtiva, isGlobalNetworkScope]);

  const disciplinasDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !anoActivo) return [];
    return disciplinasDaEscola.filter(d => d.anoLectivo === anoActivo);
  }, [isAuthenticated, disciplinasDaEscola, anoActivo]);

  // 5. Funcionários estritamente da escola atual (excluindo AdminGeral)
  const funcionariosDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return funcionarios.filter(f => f.role !== 'AdminGeral');
    return funcionarios.filter(f => f.escolaId === escolaIdAtiva && f.role !== 'AdminGeral');
  }, [isAuthenticated, funcionarios, escolaIdAtiva, isGlobalNetworkScope]);

  // 6. Avaliações, Júris, Mensagens, Biblioteca, Assiduidade e Solicitações estritamente da escola atual e ano ativo
  const avaliacoesDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return avaliacoes;
    return avaliacoes.filter(av => av.escolaId === escolaIdAtiva);
  }, [isAuthenticated, avaliacoes, escolaIdAtiva, isGlobalNetworkScope]);

  const avaliacoesDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !anoActivo) return [];
    return avaliacoesDaEscola.filter(av => av.anoLectivo === anoActivo);
  }, [isAuthenticated, avaliacoesDaEscola, anoActivo]);

  const jurisDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return juris;
    return juris.filter(j => j.escolaId === escolaIdAtiva);
  }, [isAuthenticated, juris, escolaIdAtiva, isGlobalNetworkScope]);

  const jurisDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !anoActivo) return [];
    return jurisDaEscola.filter(j => j.anoLectivo === anoActivo);
  }, [isAuthenticated, jurisDaEscola, anoActivo]);

  const mensagensDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return mensagens;
    return mensagens.filter(m => m.escolaId === escolaIdAtiva);
  }, [isAuthenticated, mensagens, escolaIdAtiva, isGlobalNetworkScope]);

  const mensagensDoAnoActivo = useMemo(() => {
    if (!isAuthenticated) return [];
    if (!anoActivo) return mensagensDaEscola.filter(m => !m.anoLectivo);
    return mensagensDaEscola.filter(m => m.anoLectivo === anoActivo);
  }, [isAuthenticated, mensagensDaEscola, anoActivo]);

  const livrosDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return livros;
    return livros.filter(l => l.escolaId === escolaIdAtiva);
  }, [isAuthenticated, livros, escolaIdAtiva, isGlobalNetworkScope]);

  const assiduidadeDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return assiduidade;
    const funcsIds = new Set(funcionariosDaEscola.map(f => f.id));
    return assiduidade.filter(a => a.escolaId === escolaIdAtiva || funcsIds.has(a.funcionarioId));
  }, [isAuthenticated, assiduidade, escolaIdAtiva, isGlobalNetworkScope, funcionariosDaEscola]);

  const assiduidadeDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !anoActivo) return [];
    return assiduidadeDaEscola.filter(a => a.anoLectivo === anoActivo);
  }, [isAuthenticated, assiduidadeDaEscola, anoActivo]);

  const solicitacoesDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return solicitacoes;
    return solicitacoes.filter(s => s.escolaId === escolaIdAtiva);
  }, [isAuthenticated, solicitacoes, escolaIdAtiva, isGlobalNetworkScope]);

  const solicitacoesDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !anoActivo) return [];
    return solicitacoesDaEscola.filter(s => s.anoLectivo === anoActivo);
  }, [isAuthenticated, solicitacoesDaEscola, anoActivo]);

  // 7. Notas consolidadas de todos os anos da escola (exclusivamente para certificados multi-ano e histórico) e do ano ativo
  const notasConsolidadasDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return notasConsolidadas;
    const alunosIdsMap = new Set(alunosDaEscola.map(a => a.id));
    const turmasIdsMap = new Set(turmasDaEscola.map(t => t.id));
    return notasConsolidadas.filter(n => n.escolaId === escolaIdAtiva || alunosIdsMap.has(n.alunoId) || turmasIdsMap.has(n.turmaId));
  }, [isAuthenticated, notasConsolidadas, escolaIdAtiva, isGlobalNetworkScope, alunosDaEscola, turmasDaEscola]);

  const notasConsolidadasDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva || !anoActivo) return [];
    return notasConsolidadasDaEscola.filter(n => n.anoLectivo === anoActivo);
  }, [isAuthenticated, notasConsolidadasDaEscola, escolaIdAtiva, anoActivo]);

  const notasAvaliacoesDaEscola = useMemo(() => {
    if (!isAuthenticated || !escolaIdAtiva) return [];
    if (isGlobalNetworkScope) return notas;
    const alunosIdsMap = new Set(alunosDaEscola.map(a => a.id));
    const avIdsMap = new Set(avaliacoesDaEscola.map(av => av.id));
    return notas.filter(n => alunosIdsMap.has(n.alunoId) || avIdsMap.has(n.avaliacaoId));
  }, [isAuthenticated, notas, escolaIdAtiva, isGlobalNetworkScope, alunosDaEscola, avaliacoesDaEscola]);

  const notasAvaliacoesDoAnoActivo = useMemo(() => {
    if (!isAuthenticated || !anoActivo) return [];
    const avIds = new Set(avaliacoesDoAnoActivo.map(av => av.id));
    return notasAvaliacoesDaEscola.filter(n => n.anoLectivo === anoActivo && (avIds.size === 0 || avIds.has(n.avaliacaoId) || !n.avaliacaoId));
  }, [isAuthenticated, notasAvaliacoesDaEscola, avaliacoesDoAnoActivo, anoActivo]);

  // Ecrã de Verificação Soberana Inicial contra o Firebase (Apenas se utilizador NÃO estiver autenticado)
  if (verificandoAdminOnline && !isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center font-sans relative">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-blue-900/20 via-slate-950 to-slate-950 pointer-events-none" />
        <div className="max-w-md w-full bg-slate-900/90 border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-4 relative z-10">
          <div className="w-12 h-12 rounded-xl bg-blue-500/20 text-blue-400 mx-auto flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
          </div>
          <div className="space-y-1">
            <p className="text-[10px] font-bold text-amber-400 uppercase tracking-widest">
              REPÚBLICA DE ANGOLA · MINISTÉRIO DA EDUCAÇÃO
            </p>
            <h2 className="text-sm font-bold text-white">
              SKOLA360 — Sistema de Gestão Escolar
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            A verificar existência de conta do Administrador Geral no Firestore online...
          </p>
        </div>
      </div>
    );
  }

  // 1. Verificação Primária: SÓ exibe a página de configuração inicial se verificado ONLINE
  // que NÃO existe conta de Administrador Geral (e se a internet NÃO estiver lenta nem offline).
  if (mostrarSetupInicial && !isAuthenticated) {
    return (
      <ModuleChunkErrorBoundary activeTab="setup" onResetToDashboard={() => setMostrarSetupInicial(false)}>
        <OptionalWidgetBoundary>
          <VersionUpdateBanner />
        </OptionalWidgetBoundary>
        <OptionalWidgetBoundary>
          <Suspense fallback={null}>
            <SyncProgressBarAndNotification onSyncComplete={recarregarDados} />
          </Suspense>
        </OptionalWidgetBoundary>
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#0F2942] flex items-center justify-center text-white text-xs font-semibold">
              A preparar configuração inicial...
            </div>
          }
        >
          <SystemInitialSetupView
            onSetupConcluido={(novoAdmin) => {
              setMostrarSetupInicial(false);
              setTemAdminGeral(true);
              setAuthenticatedUser(novoAdmin);
              localStorage.setItem('sge_authenticated', 'true');
              setIsAuthenticated(true);
              recarregarDados();
              setActiveTab('dashboard');
              if (typeof navigator !== 'undefined' && navigator.onLine) {
                firebaseSyncEngine.iniciarCicloInicialOnline().then(() => {
                  recarregarDados();
                });
              }
            }}
          />
        </Suspense>
      </ModuleChunkErrorBoundary>
    );
  }

  // Ecrã Oficial de Autenticação se não houver sessão ativa (virgem e sem secção de configuração do administrador)
  if (!isAuthenticated) {
    return (
      <>
        <OptionalWidgetBoundary>
          <VersionUpdateBanner />
        </OptionalWidgetBoundary>
        <OptionalWidgetBoundary>
          <Suspense fallback={null}>
            <PWAInstallNotification />
          </Suspense>
        </OptionalWidgetBoundary>
        <OptionalWidgetBoundary>
          <Suspense fallback={null}>
            <SyncProgressBarAndNotification onSyncComplete={recarregarDados} />
          </Suspense>
        </OptionalWidgetBoundary>
        <LoginView
          escolas={escolas}
          selectedEscola={escola}
          onSelectEscola={handleSelectEscola}
          anosLectivos={anosLectivos}
          selectedAno={escola?.anoLectivoActivo || ''}
          onSelectAno={handleSelectAnoLectivo}
          funcionarios={funcionarios}
          onLogin={handleLogin}
        />
      </>
    );
  }

  // Suspensão Total da Escola: bloqueia imediatamente sessões ativas (staff, direção, encarregados) caso a escola esteja suspensa
  const escolaUtilizadorAtual =
    !isAuthenticated || currentUser.role === 'AdminGeral'
      ? escola
      : currentUser.escolaId
      ? escolas.find(e => e.id === currentUser.escolaId) || escola
      : escola;

  if (
    isAuthenticated &&
    currentUser.role !== 'AdminGeral' &&
    escolaUtilizadorAtual &&
    dbService.isEscolaSuspensa(escolaUtilizadorAtual)
  ) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 font-sans relative">
        <OptionalWidgetBoundary>
          <VersionUpdateBanner />
        </OptionalWidgetBoundary>
        <div className="max-w-lg w-full bg-slate-900 border-2 border-red-500/60 rounded-2xl p-8 shadow-2xl space-y-5 text-center">
          <div className="w-16 h-16 rounded-2xl bg-red-500/20 border border-red-400/40 text-red-400 mx-auto flex items-center justify-center">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-widest text-red-400">
              Acesso e Funcionalidades Suspensos
            </p>
            <h1 className="text-xl font-black text-white">
              {escolaUtilizadorAtual.nomeOficial}
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Esta instituição de ensino encontra-se temporariamente suspensa pelo Administrador Geral. Todas as funcionalidades, emissões de documentos, notas e acessos permanecem bloqueados até à reativação oficial.
            </p>
          </div>
          {escolaUtilizadorAtual.motivoSuspensao && (
            <div className="bg-red-950/60 border border-red-800/70 rounded-xl p-3 text-left text-xs text-red-200">
              <strong className="block text-[10px] uppercase tracking-wider text-red-400 mb-0.5">
                Motivo Registado
              </strong>
              <span>{escolaUtilizadorAtual.motivoSuspensao}</span>
            </div>
          )}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <LogOut className="h-4 w-4" />
              <span>Terminar Sessão</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen w-full overflow-x-clip text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-blue-100 dark:selection:bg-blue-900/60 selection:text-blue-900 dark:selection:text-blue-100 transition-colors duration-200 ${
      uiDesignMode === 'moderno_hub' ? 'bg-[#f3f6fb] dark:bg-slate-950' : 'bg-slate-50 dark:bg-slate-950'
    }`}>
      {/* Banner persistente de verificação e atualização obrigatória de versão (version.json vs __SGE_APP_VERSION__) */}
      <OptionalWidgetBoundary>
        <VersionUpdateBanner />
      </OptionalWidgetBoundary>
      {/* Barra de Progresso e Notificação de Sincronização em Tempo Real com o Firebase */}
      <OptionalWidgetBoundary>
        <Suspense fallback={null}>
          <SyncProgressBarAndNotification onSyncComplete={recarregarDados} />
        </Suspense>
      </OptionalWidgetBoundary>
      <OptionalWidgetBoundary>
        <Suspense fallback={null}>
          <PWAInstallNotification />
        </Suspense>
      </OptionalWidgetBoundary>

      {/* Header Superior Seguro */}
      <Header
        escola={escola}
        escolas={escolas}
        onSelectEscola={handleSelectEscola}
        anosLectivos={anosLectivos}
        onSelectAnoLectivo={handleSelectAnoLectivo}
        onSelectTrimestre={handleSelectTrimestre}
        currentUser={effectiveUser}
        integrity={integrity}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        onOpenPublicPortal={() => setActiveTab('alunos')}
        onNavigateToPerfil={() => setActiveTab('meu_perfil')}
        onNavigateToComunicacao={isEncarregadoPortal ? undefined : () => setActiveTab('comunicacao')}
        onNavigateToTab={isEncarregadoPortal ? undefined : (tab, subTab) => {
          setActiveTab(tab as NavTab);
          if (subTab === 'solicitacoes' || subTab === 'auditoria_direcao') {
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('sge_open_evaluation_subtab', { detail: subTab }));
            }, 80);
          } else if (tab === 'biblioteca' || subTab === 'biblioteca') {
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('sge_open_comm_subtab', { detail: 'biblioteca' }));
            }, 80);
          }
        }}
        onLogout={handleLogout}
        onOpenSecurityEngine={effectiveUser.role === 'AdminGeral' ? () => setShowSecurityModal(true) : undefined}
        onOpenTour={isEncarregadoPortal ? undefined : () => setShowTourModal(true)}
        parentReadOnly={isEncarregadoPortal}
      />

      {/* Alerta de Regras do Firestore (quando o projeto externo sge4-8b772 tem regras travadas) */}
      {firebasePermissaoNegada && !dispensarAvisoRegras && (
        <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-orange-600 text-white px-4 py-3 shadow-md z-30 no-print border-b border-amber-400">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start space-x-3">
              <div className="p-1.5 bg-white/20 rounded-lg shrink-0 mt-0.5">
                <ShieldAlert className="h-5 w-5 text-white" />
              </div>
              <div className="text-xs">
                <p className="font-bold text-white text-sm">
                  Firebase Firestore (sge4-8b772): Regras de Acesso Requerem Publicação na Consola
                </p>
                <p className="text-amber-100 mt-0.5 leading-relaxed">
                  Para que os dados sejam gravados na nuvem do seu projeto Firebase, aceda a{' '}
                  <span className="font-mono bg-black/20 px-1 py-0.5 rounded text-white">Firebase Console &gt; Firestore Database &gt; Regras (Rules)</span>{' '}
                  e publique a regra de escrita: <code className="bg-black/30 px-1.5 py-0.5 rounded font-mono text-white font-bold">allow read, write: if true;</code>. 
                  Enquanto isso, todas as contas e alterações estão totalmente salvas e protegidas no motor offline do seu dispositivo.
                </p>
              </div>
            </div>
            <button
              onClick={() => setDispensarAvisoRegras(true)}
              className="px-3 py-1.5 bg-white/20 hover:bg-white/30 text-white font-bold text-xs rounded-lg transition-all shrink-0 self-end md:self-auto cursor-pointer"
            >
              Compreendi / Dispensar
            </button>
          </div>
        </div>
      )}

      {/* Banner de Sessão de Apoio Técnico Ativa (Admin Geral no papel de Diretor Geral da Escola) */}
      {modoApoioAtivo && (
        <div className="bg-gradient-to-r from-amber-600 via-indigo-950 to-slate-900 text-white px-4 py-3 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-30 no-print border-b-2 border-amber-400 sticky top-0">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-amber-500/20 rounded-xl border border-amber-300/40 shrink-0">
              <LifeBuoy className="h-5 w-5 text-amber-300 animate-spin-slow" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-amber-300 block">
                  🛠️ Sessão de Apoio Técnico Ativa · Acesso Direto como Diretor Geral
                </span>
                <span className="text-[10px] bg-amber-400 text-gray-950 px-2 py-0.5 rounded-full font-black">
                  SEM NECESSIDADE DE CREDENCIAIS
                </span>
              </div>
              <span className="text-xs text-amber-100 block mt-0.5">
                Instituição: <strong>{modoApoioAtivo.escolaNome || escola.nomeOficial}</strong> · Menus pedagógicos, turmas, pautas e configurações desbloqueados.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleEncerrarModoApoio(modoApoioAtivo.escolaId)}
            className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-gray-950 font-black text-xs rounded-xl shadow-md transition-all shrink-0 self-end sm:self-auto cursor-pointer flex items-center space-x-1.5"
          >
            <LogOut className="w-3.5 h-3.5 text-gray-950" />
            <span>Encerrar Apoio & Retornar ao DTI</span>
          </button>
        </div>
      )}

      {/* Banner de Interinidade Total Ativa (Poderes plenos do cargo até revogação do titular) */}
      {interinidadeAtiva && !modoApoioAtivo && (
        <div className="bg-gradient-to-r from-indigo-900 via-blue-900 to-slate-900 text-white px-4 py-2.5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-2 z-30 no-print border-b-2 border-indigo-400">
          <div className="flex items-center space-x-2.5 text-xs">
            <ShieldAlert className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              <strong>REGIME DE INTERINIDADE ATIVO:</strong> A exercer plenos poderes de{' '}
              <strong>{interinidadeAtiva.cargoDelegadoTitulo || interinidadeAtiva.cargoDelegadoRole || interinidadeAtiva.delegadoPorCargo}</strong>{' '}
              por delegação de <strong>{interinidadeAtiva.delegadoPorNome}</strong> desde {interinidadeAtiva.dataInicio}. Todos os menus do cargo encontram-se desbloqueados até revogação expressa do titular.
            </span>
          </div>
          <span className="text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded-full self-start sm:self-auto shrink-0">
            Auditoria Contínua
          </span>
        </div>
      )}

      {/* Main Container */}
      <div className="flex-1 flex w-full max-w-[1600px] mx-auto min-w-0">
        {/* Sidebar de Navegação Oficial categorizada por grupos e RBAC (Oculta totalmente para Encarregado) */}
        {!isEncarregadoPortal && (
          <Sidebar
            activeTab={activeTabEfetiva}
            onTabChange={(tab) => setActiveTab(tab)}
            userRole={effectiveUser.role}
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
            currentUser={effectiveUser}
            onLogout={handleLogout}
            onOpenTour={() => setShowTourModal(true)}
          />
        )}

        {/* Content Area com Proteção de Rotas RBAC */}
        <main className="flex-1 w-full min-w-0 p-3 sm:p-5 lg:p-6 xl:p-8 overflow-x-hidden">
          {!isAbaPermitida ? (
            <div className="bg-amber-50 dark:bg-amber-950/50 border-2 border-amber-300 dark:border-amber-800 rounded-xl p-6 text-center space-y-3 max-w-lg mx-auto mt-12">
              <div className="h-12 w-12 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 flex items-center justify-center mx-auto">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-amber-900 dark:text-amber-200">Acesso Restrito ao Perfil</h3>
              <p className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                O seu perfil de acesso atual (<strong>{currentUser.cargo || currentUser.role}</strong>) não possui permissões administrativas para trabalhar com este módulo.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="mt-2 inline-flex items-center space-x-2 px-4 py-2 bg-amber-700 text-white text-xs font-bold rounded-lg hover:bg-amber-800 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Voltar ao Painel Principal</span>
              </button>
            </div>
          ) : (
            <ModuleChunkErrorBoundary activeTab={activeTabEfetiva} onResetToDashboard={() => setActiveTab('dashboard')}>
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-20 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <div className="h-5 w-5 border-2 border-blue-600 dark:border-blue-400 border-t-transparent rounded-full animate-spin mr-2.5" />
                  <span>A carregar módulo...</span>
                </div>
              }
            >
              {/* 1. PRINCIPAL */}
              {activeTabEfetiva === 'dashboard' && (
                <Profiler id="DashboardView" onRender={onModuleProfilerRender}>
                  <DashboardView
                    escola={escola}
                    escolas={escolas}
                    currentUser={effectiveUser}
                    alunos={alunosDoAnoActivo}
                    funcionarios={funcionariosDaEscola}
                    turmas={turmasDoAnoActivo}
                    notasConsolidadas={notasConsolidadasDoAnoActivo}
                    onNavigate={(tab) => setActiveTab(tab)}
                    onOpenSecurityModal={effectiveUser.role === 'AdminGeral' ? () => setShowSecurityModal(true) : undefined}
                    onOpenTour={isEncarregadoPortal ? undefined : () => setShowTourModal(true)}
                  />
                </Profiler>
              )}

              {/* 2. ACADÊMICO (Ano Letivo, Períodos Letivos, Classes, Cursos, Disciplinas, Turmas, Turnos) */}
              {(activeTab === 'ano_lectivo' || activeTab === 'periodos_letivos' || activeTab === 'classes' || activeTab === 'cursos' || activeTab === 'disciplinas' || activeTab === 'turmas' || activeTab === 'turnos' || activeTab === 'academico') && (
                <Profiler id="AcademicManagementView" onRender={onModuleProfilerRender}>
                  <AcademicManagementView
                    escola={escola}
                    turmas={turmasDoAnoActivo}
                    disciplinas={disciplinasDoAnoActivo}
                    atribuicoes={atribuicoesDoAnoActivo}
                    funcionarios={funcionariosDaEscola}
                    juris={jurisDoAnoActivo}
                    onSalvarEscola={handleSalvarEscola}
                    onSalvarTurma={handleSalvarTurma}
                    onEliminarTurma={handleEliminarTurma}
                    onSalvarDisciplina={handleSalvarDisciplina}
                    onRecarregarDisciplinas={() => setDisciplinas(dbService.obterDisciplinas())}
                    onEliminarDisciplina={handleEliminarDisciplina}
                    onLimparDisciplinas={handleLimparTodasDisciplinas}
                    onSalvarAtribuicao={handleSalvarAtribuicao}
                    onRemoverAtribuicao={handleRemoverAtribuicao}
                    onSalvarJuri={handleSalvarJuri}
                    onNavigateToJury={() => setActiveTab('comissao_juri')}
                    initialSubTab={
                      activeTab === 'periodos_letivos' ? 'periodos' :
                      activeTab === 'classes' ? 'classes' :
                      activeTab === 'cursos' ? 'cursos' :
                      activeTab === 'disciplinas' ? 'disciplinas' :
                      activeTab === 'turmas' ? 'turmas' :
                      activeTab === 'turnos' ? 'turnos' : 'anos'
                    }
                    onAnoLectivoAlterado={handleSelectAnoLectivo}
                    onAnoLectivoEliminado={recarregarDados}
                  />
                </Profiler>
              )}

              {/* CALENDÁRIO ESCOLAR OFICIAL DO MINISTÉRIO DA EDUCAÇÃO (MED ANGOLA) */}
              {activeTab === 'calendario_escolar' && (
                <SchoolCalendarView
                  escola={escola}
                  currentUser={effectiveUser}
                />
              )}

              {/* PLANO DE ATIVIDADES E EVENTOS (HIERÁRQUICO: COORDENADORES / SECRETARIA -> SUBDIRETORES -> DIRETOR) */}
              {activeTab === 'plano_atividades' && (
                <ActivityPlanView
                  escola={escola}
                  currentUser={effectiveUser}
                  funcionarios={funcionariosDaEscola}
                  turmas={turmasDoAnoActivo}
                />
              )}

              {/* PROVAS, EXAMES, MAPAS DE FISCALIZAÇÃO E ATAS DE PROVAS */}
              {activeTab === 'provas_fiscalizacao' && (
                <ProvasFiscalizacaoView
                  escola={escola}
                  currentUser={effectiveUser}
                  turmas={turmasDoAnoActivo}
                  disciplinas={disciplinasDoAnoActivo}
                  alunos={alunosDoAnoActivo}
                  funcionarios={funcionariosDaEscola}
                  atribuicoes={atribuicoesDoAnoActivo}
                />
              )}

              {/* GESTÃO DE HORÁRIOS ESCOLARES SEM CONFLITO & NOTIFICAÇÕES A PROFESSORES */}
              {activeTab === 'horarios' && (
                <Profiler id="ScheduleTimetableView" onRender={onModuleProfilerRender}>
                  <ScheduleTimetableView
                    escola={escola}
                    currentUser={effectiveUser}
                    turmas={turmasDoAnoActivo}
                    disciplinas={disciplinasDoAnoActivo}
                    funcionarios={funcionariosDaEscola}
                    atribuicoes={atribuicoesDoAnoActivo}
                  />
                </Profiler>
              )}

              {/* FICHAS DE PRESENÇAS DOS ALUNOS E PROFESSORES (MANUAL & QR + IMPRESSÃO OFICIAL) */}
              {activeTab === 'presencas' && (
                <StudentAttendanceReportView
                  escola={escola}
                  currentUser={effectiveUser}
                  turmas={turmasDoAnoActivo}
                  alunos={alunosDoAnoActivo}
                  disciplinas={disciplinasDoAnoActivo}
                  funcionarios={funcionariosDaEscola}
                  atribuicoes={atribuicoesDoAnoActivo}
                  assiduidadeFuncionarios={assiduidadeDoAnoActivo}
                  onSalvarRegistoAssiduidade={handleSalvarRegistoAssiduidade}
                  onAtualizarAssiduidade={() => setAssiduidade(dbService.obterAssiduidade())}
                />
              )}

              {/* PASSES ESCOLARES (ESTUDANTES & FUNCIONÁRIOS) */}
              {activeTab === 'passes_escolares' && (
                <StudentPassesView
                  escola={escola}
                  alunos={alunosDoAnoActivo}
                  turmas={turmasDoAnoActivo}
                  funcionarios={funcionariosDaEscola}
                  atribuicoes={atribuicoesDoAnoActivo}
                  currentUser={effectiveUser}
                  onSalvarEscola={handleSalvarEscola}
                />
              )}

              {/* 3. GESTÃO: Alunos, Ficha 360°, Consultas de Admissão, Arquivo de Finalistas & Histórico Escolar */}
              {(activeTab === 'alunos' || activeTab === 'estudantes' || activeTab === 'historico_escolar' || activeTab === 'consultas_admissao' || activeTab === 'arquivo_finalistas') && (
                <Profiler id="StudentsView" onRender={onModuleProfilerRender}>
                  <StudentsView
                    escola={escola}
                    currentUser={effectiveUser}
                    atribuicoes={atribuicoesDoAnoActivo}
                    alunos={alunosDoAnoActivo}
                    turmas={turmasDoAnoActivo}
                    initialSubTab={
                      activeTab === 'historico_escolar' ? 'historico' :
                      activeTab === 'consultas_admissao' ? 'consultas' :
                      activeTab === 'arquivo_finalistas' ? 'arquivo' : undefined
                    }
                    onSalvarAluno={handleSalvarAluno}
                    onExcluirAluno={handleExcluirAluno}
                    onIrParaFinanceiro={(subTab) => setActiveTab(subTab === 'cobranca_rapida' ? 'cobranca_rapida' : 'pagamentos')}
                    onIrParaNotas={() => setActiveTab('avaliacoes')}
                    onIrParaDocumentos={(docTab) => setActiveTab(docTab)}
                  />
                </Profiler>
              )}

              {/* 3. GESTÃO: Professores, RH */}
              {(activeTab === 'professores' || activeTab === 'rh') && (
                <Profiler id="HumanResourcesView" onRender={onModuleProfilerRender}>
                  <HumanResourcesView
                    escola={escola}
                    currentUser={effectiveUser}
                    funcionarios={funcionariosDaEscola}
                    assiduidade={assiduidadeDoAnoActivo}
                    onSalvarFuncionario={handleSalvarFuncionario}
                    onSalvarRegistoAssiduidade={handleSalvarRegistoAssiduidade}
                    onAtualizarStatusFuncionario={handleAtualizarStatusFuncionario}
                    onRedefinirSenhaFuncionario={handleRedefinirSenhaDiretor}
                    onEliminarFuncionario={handleEliminarFuncionario}
                  />
                </Profiler>
              )}

              {/* 3.0 PRESIDÊNCIA & DIREÇÃO EXECUTIVA (DESPACHOS, ATAS & DECISÃO) */}
              {activeTab === 'direcao' && (
                <ExecutiveDirectionView
                  escola={escola}
                  currentUser={effectiveUser}
                  funcionarios={funcionariosDaEscola}
                  turmas={turmasDoAnoActivo}
                  alunos={alunosDoAnoActivo}
                  onSalvarEscola={handleSalvarEscola}
                  onNavigate={(tab) => setActiveTab(tab)}
                />
              )}

              {/* 3.0.1 COMISSÕES DE TRABALHO, SUPERVISÃO & AVALIAÇÃO DE DESEMPENHO (DIRETO) */}
              {activeTab === 'comissoes_trabalho' && (
                <WorkCommissionsModule
                  escola={escola}
                  currentUser={effectiveUser}
                  funcionarios={funcionariosDaEscola}
                  turmas={turmasDoAnoActivo}
                  onNavigate={(tab) => setActiveTab(tab)}
                />
              )}

              {/* 3.0.2 DELEGAÇÃO DE PODERES, INTERINIDADE & INTEGRIDADE (DIRETO) */}
              {activeTab === 'delegacao_poderes' && (
                <DelegationsManagementView
                  escola={escola}
                  currentUser={effectiveUser}
                  funcionarios={funcionariosDaEscola}
                  alunos={alunosDoAnoActivo}
                  onNavigate={(tab) => setActiveTab(tab)}
                />
              )}

              {/* 3. GESTÃO: Coordenação (MAC / Avaliações) */}
              {(activeTab === 'coordenacao' || activeTab === 'avaliacoes') && (
                <Profiler id="EvaluationMacView" onRender={onModuleProfilerRender}>
                  <EvaluationMacView
                    escola={escola}
                    currentUser={effectiveUser}
                    turmas={turmasDoAnoActivo}
                    atribuicoes={atribuicoesDoAnoActivo}
                    disciplinas={disciplinasDoAnoActivo}
                    alunos={alunosDoAnoActivo}
                    tiposAvaliacao={tiposAvaliacao}
                    regrasMAC={regrasMAC}
                    avaliacoes={avaliacoesDoAnoActivo}
                    notas={notasAvaliacoesDoAnoActivo}
                    notasConsolidadas={notasConsolidadasDoAnoActivo}
                    solicitacoes={solicitacoesDoAnoActivo}
                    onSalvarTipoAvaliacao={handleSalvarTipoAvaliacao}
                    onSalvarRegraMAC={handleSalvarRegraMAC}
                    onSalvarAvaliacao={handleSalvarAvaliacao}
                    onExcluirAvaliacao={handleExcluirAvaliacao}
                    onSalvarNota={handleSalvarNota}
                    onSalvarNotaConsolidada={handleSalvarNotaConsolidada}
                    onSalvarSolicitacao={handleSalvarSolicitacao}
                  />
                </Profiler>
              )}

              {/* 3.1 GESTÃO & DELIBERAÇÃO: Comissão de Júri Oficial do SGE */}
              {activeTab === 'comissao_juri' && (
                <Profiler id="JuryCommissionView" onRender={onModuleProfilerRender}>
                  <JuryCommissionView
                    escola={escola}
                    currentUser={effectiveUser}
                    comissoes={jurisDoAnoActivo}
                    turmas={turmasDoAnoActivo}
                    disciplinas={disciplinasDoAnoActivo}
                    alunos={alunosDoAnoActivo}
                    notasConsolidadas={notasConsolidadasDoAnoActivo}
                    atribuicoes={atribuicoesDoAnoActivo}
                    funcionarios={funcionariosDaEscola}
                    onSalvarComissao={handleSalvarJuri}
                    onEliminarComissao={handleEliminarJuri}
                    onVoltarParaPainel={() => setActiveTab('dashboard')}
                  />
                </Profiler>
              )}

              {/* 4. DOCUMENTOS: Declarações, Certificados, Pautas, Boletins, Termos de Exame */}
              {(activeTab === 'declaracoes' || activeTab === 'certificados' || activeTab === 'pautas' || activeTab === 'boletins' || activeTab === 'termos_exame' || activeTab === 'documentos') && (
                <Profiler id="PrintingDocumentsView" onRender={onModuleProfilerRender}>
                  <PrintingDocumentsView
                    escola={escola}
                    currentUser={effectiveUser}
                    atribuicoes={atribuicoesDoAnoActivo}
                    alunos={alunosDoAnoActivo}
                    turmas={turmasDoAnoActivo}
                    disciplinas={disciplinasDoAnoActivo}
                    notasConsolidadas={notasConsolidadasDoAnoActivo}
                    notasAvaliacoes={notasAvaliacoesDoAnoActivo}
                    avaliacoes={avaliacoesDoAnoActivo}
                    alunosHistoricoEscola={alunosDaEscola}
                    turmasHistoricoEscola={turmasDaEscola}
                    disciplinasHistoricoEscola={disciplinasDaEscola}
                    notasConsolidadasHistoricoEscola={notasConsolidadasDaEscola}
                    initialDocType={
                      activeTab === 'pautas' ? 'pautas' :
                      activeTab === 'certificados' ? 'certificado_ciclo' :
                      activeTab === 'declaracoes' ? 'declaracao_notas' :
                      activeTab === 'boletins' ? 'boletim_oficial' :
                      activeTab === 'termos_exame' ? 'termos_exame' : undefined
                    }
                  />
                </Profiler>
              )}

              {/* 4.1 RELATÓRIOS OFICIAIS & BALANÇOS MED */}
              {activeTab === 'relatorios' && (
                <Profiler id="ReportsView" onRender={onModuleProfilerRender}>
                  <ReportsView
                    escola={escola}
                    escolas={escolas}
                    currentUser={effectiveUser}
                    turmas={effectiveUser.role === 'AdminGeral' ? turmas : turmasDoAnoActivo}
                    alunos={effectiveUser.role === 'AdminGeral' ? alunos : alunosDoAnoActivo}
                    disciplinas={effectiveUser.role === 'AdminGeral' ? disciplinas : disciplinasDoAnoActivo}
                    notasConsolidadas={effectiveUser.role === 'AdminGeral' ? notasConsolidadas : notasConsolidadasDoAnoActivo}
                    funcionarios={effectiveUser.role === 'AdminGeral' ? funcionarios.filter(f => f.role !== 'AdminGeral') : funcionariosDaEscola}
                    atribuicoes={effectiveUser.role === 'AdminGeral' ? atribuicoes : atribuicoesDoAnoActivo}
                    onMudarEscola={(escId) => handleSelectEscola(escId)}
                  />
                </Profiler>
              )}

              {/* 4.2 ESTATÍSTICAS & ANALYTICS */}
              {activeTab === 'estatisticas' && (
                <Profiler id="StatisticsView" onRender={onModuleProfilerRender}>
                  <StatisticsView
                    escola={escola}
                    escolas={escolas}
                    currentUser={effectiveUser}
                    turmas={effectiveUser.role === 'AdminGeral' ? turmas : turmasDoAnoActivo}
                    alunos={effectiveUser.role === 'AdminGeral' ? alunos : alunosDoAnoActivo}
                    disciplinas={effectiveUser.role === 'AdminGeral' ? disciplinas : disciplinasDoAnoActivo}
                    notasConsolidadas={effectiveUser.role === 'AdminGeral' ? notasConsolidadas : notasConsolidadasDoAnoActivo}
                    funcionarios={effectiveUser.role === 'AdminGeral' ? funcionarios.filter(f => f.role !== 'AdminGeral') : funcionariosDaEscola}
                    atribuicoes={effectiveUser.role === 'AdminGeral' ? atribuicoes : atribuicoesDoAnoActivo}
                    onMudarEscola={(escId) => handleSelectEscola(escId)}
                  />
                </Profiler>
              )}

              {/* 5. FINANCEIRO: Pagamentos, Cobrança Rápida, WhatsApp, Anulações, Receitas vs Despesas e Relatórios */}
              {(activeTab === 'pagamentos' || activeTab === 'relatorios_financeiros' || activeTab === 'financeiro' || activeTab === 'cobranca_rapida' || activeTab === 'lembrete_whatsapp' || activeTab === 'registo_anulacoes' || activeTab === 'receitas_despesas') && (
                <Profiler id="AdministrativeFinanceView" onRender={onModuleProfilerRender}>
                  <AdministrativeFinanceView
                    escola={escola}
                    currentUser={effectiveUser}
                    alunos={alunosDoAnoActivo}
                    turmas={turmasDoAnoActivo}
                    onSalvarAluno={handleSalvarAluno}
                    initialSubTab={
                      activeTab === 'pagamentos' ? 'pagamentos' :
                      activeTab === 'cobranca_rapida' ? 'cobranca_rapida' :
                      activeTab === 'lembrete_whatsapp' ? 'lembrete_whatsapp' :
                      activeTab === 'registo_anulacoes' ? 'registo_anulacoes' :
                      activeTab === 'receitas_despesas' ? 'receitas_despesas' :
                      activeTab === 'relatorios_financeiros' ? 'relatorios' : 'visao_geral'
                    }
                  />
                </Profiler>
              )}

              {/* 5.0.1 GESTÃO DE SALÁRIOS E FOLHA SALARIAL */}
              {(activeTab === 'salarios' || activeTab === 'relatorio_salarial') && (
                <SalaryPayrollView
                  escola={escola}
                  currentUser={effectiveUser}
                  funcionarios={funcionariosDaEscola}
                  initialTab={activeTab === 'relatorio_salarial' ? 'relatorio' : 'gestao'}
                />
              )}

              {/* 5.1 FINANÇAS PESSOAIS DO UTILIZADOR (PRIVADO E ISOLADO POR UTILIZADOR) */}
              {activeTab === 'minhas_financas' && !isEncarregadoPortal && (
                <MinhasFinancasView
                  currentUser={currentUser}
                  escola={escola}
                />
              )}

              {/* 6. OUTROS: Biblioteca */}
              {(activeTab === 'biblioteca' || activeTab === 'comunicacao') && (
                <CommunicationLibraryView
                  escola={escola}
                  currentUser={effectiveUser}
                  funcionarios={funcionariosDaEscola}
                  alunos={alunosDoAnoActivo}
                  turmas={turmasDoAnoActivo}
                  mensagens={mensagensDoAnoActivo}
                  livros={livrosDaEscola}
                  initialSubTab={activeTab === 'biblioteca' ? 'biblioteca' : 'comunicados'}
                  onEnviarMensagem={handleEnviarMensagem}
                  onAdicionarLivro={handleAdicionarLivro}
                  onExcluirLivro={handleExcluirLivro}
                  onMarcarComoLida={handleMarcarMensagemLida}
                  onMarcarTodasComoLidas={handleMarcarTodasMensagensLidas}
                />
              )}

              {/* 6. OUTROS: Património Escolar, Estoque de Limpeza e Mapa de Férias */}
              {activeTab === 'patrimonio' && (
                <PatrimonyView
                  escola={escola}
                  currentUser={effectiveUser}
                />
              )}

              {activeTab === 'estoque_limpeza' && (
                <CleaningStockView
                  escola={escola}
                  currentUser={effectiveUser}
                />
              )}

              {activeTab === 'mapa_ferias' && (
                <VacationMapView
                  escola={escola}
                  currentUser={effectiveUser}
                  funcionarios={funcionariosDaEscola}
                />
              )}

              {/* 7. SISTEMA: Usuários e Perfis, Configurações, Auditoria / Logs, Backup / Restauro */}
              {(activeTab === 'usuarios_perfis' || activeTab === 'configuracoes' || activeTab === 'auditoria_logs' || activeTab === 'auditoria' || activeTab === 'backup_restauro' || activeTab === 'sistema' || activeTab === 'formulas_notas') && (
                <SystemAuditBackupView
                  escola={escola}
                  currentUser={effectiveUser}
                  logs={logs}
                  alunos={effectiveUser.role === 'AdminGeral' ? alunos : alunosDaEscola}
                  funcionarios={effectiveUser.role === 'AdminGeral' ? funcionarios : funcionariosDaEscola}
                  onLimparLogs={handleLimparLogs}
                  onRestaurarBackup={handleRestaurarBackup}
                  onAtualizarEscola={handleSalvarEscola}
                  onSalvarFuncionario={handleSalvarFuncionario}
                  onEliminarFuncionario={handleEliminarFuncionario}
                  initialTab={
                    activeTab === 'formulas_notas' ? 'formulas_notas' :
                    activeTab === 'usuarios_perfis' ? 'usuarios_perfis' :
                    activeTab === 'configuracoes' ? 'configuracoes_gerais' :
                    (activeTab === 'auditoria_logs' || activeTab === 'auditoria') ? 'auditoria' :
                    activeTab === 'backup_restauro' ? 'backup_restauracao' : 'backup_restauracao'
                  }
                />
              )}

              {/* 7. SISTEMA: Apoio Técnico DTI */}
              {activeTab === 'apoio_tecnico' && (
                <TechnicalSupportView
                  escola={escola}
                  escolas={escolas}
                  currentUser={currentUser}
                  onEscolaInspecionada={(escId: string) => {
                    handleIniciarApoioTecnico(escId);
                  }}
                  onSelecionarEscolaParaApoio={(escId: string) => {
                    handleIniciarApoioTecnico(escId);
                  }}
                  onIniciarApoioTecnico={handleIniciarApoioTecnico}
                  onEncerrarApoioTecnico={(escId?: string) => {
                    handleEncerrarModoApoio(escId);
                  }}
                />
              )}

              {/* 8. CONTA & PERFIL: Meu Perfil */}
              {activeTab === 'meu_perfil' && (
                <UserProfileView
                  currentUser={currentUser}
                  escola={escola}
                  onSalvarPerfil={handleSalvarPerfil}
                />
              )}

              {/* Submódulos Administrativos Especiais */}
              {activeTab === 'admin_escolas' && (
                <AdminGlobalSchoolsView
                  escolas={escolas}
                  funcionarios={funcionarios}
                  alunos={alunos}
                  turmas={turmas}
                  onCriarEscola={handleCriarEscola}
                  onAtualizarEscola={handleSalvarEscola}
                  onSuspenderEscola={handleSuspenderEscola}
                  onReativarEscola={handleReativarEscola}
                  onEliminarEscola={handleEliminarEscola}
                  onCriarOuAtualizarDiretor={handleCriarOuAtualizarDiretor}
                  onRedefinirSenhaDiretor={handleRedefinirSenhaDiretor}
                  onSelecionarEscolaParaInspecao={(escId: string) => {
                    handleIniciarApoioTecnico(escId);
                  }}
                  onEncerrarApoioEscola={(escId: string) => {
                    handleEncerrarModoApoio(escId);
                    setActiveTab('admin_escolas');
                  }}
                  onEliminarFuncionario={handleEliminarFuncionario}
                />
              )}

              {activeTab === 'arquitetura' && (
                <ArchitectureDocsView />
              )}
            </Suspense>
            </ModuleChunkErrorBoundary>
          )}
        </main>
      </div>

      {/* Barra de Contacto Institucional no Design 2 (apenas dados reais da escola) */}
      {uiDesignMode === 'moderno_hub' && !isEncarregadoPortal && (escola?.telefone || escola?.email || escola?.municipio || escola?.provincia) && (
        <div className="bg-[#0b1635] text-slate-300 border-t border-white/10 px-4 py-2 text-[11px] no-print">
          <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <span className="font-bold text-white truncate">{escola.nomeOficial}</span>
            <div className="flex flex-wrap items-center gap-4">
              {escola.telefone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{escola.telefone}</span>
                </span>
              )}
              {escola.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-400" />
                  <span>{escola.email}</span>
                </span>
              )}
              {(escola.municipio || escola.provincia) && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  <span>{[escola.municipio, escola.provincia].filter(Boolean).join(' · ')}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rodapé Oficial da Aplicação com Copyright, Ano Atual e Desenvolvedor Dite Zola NG */}
      <Footer variant={isDark ? 'dark' : 'light'} />

      <Suspense fallback={null}>
        {/* Modal de Configuração Inicial - Apenas chamado antes do primeiro cadastro */}
        {showSetupModal && (
          <InitialSetupModal
            isOpen={showSetupModal}
            onClose={() => setShowSetupModal(false)}
            onSaveSetup={handleSaveSetup}
            escolasExistentes={escolas}
          />
        )}

        {/* Motor de Segurança & Criptografia AES-256 em Tempo Real (Exclusivo Admin Geral) */}
        {currentUser.role === 'AdminGeral' && showSecurityModal && (
          <RealtimeSecurityModal
            isOpen={showSecurityModal}
            onClose={() => setShowSecurityModal(false)}
            onAbrirSetupInicial={() => setTemAdminGeral(false)}
            currentUserRole={currentUser.role}
          />
        )}

        {/* Tour Guiado Oficial da Dashboard e Plataforma */}
        {showTourModal && (
          <GuidedTourModal
            isOpen={showTourModal}
            onClose={() => setShowTourModal(false)}
            currentUser={effectiveUser}
            escola={escola}
            onNavigateTab={(tab) => {
              setActiveTab(tab);
              setShowTourModal(false);
            }}
          />
        )}
      </Suspense>
    </div>
  );
}
