import React, { useState, useEffect, useMemo } from 'react';
import { 
  ShieldCheck, 
  Database, 
  FileSpreadsheet, 
  Building, 
  Download, 
  Upload, 
  Trash2, 
  CheckCircle, 
  AlertTriangle,
  Plus,
  RefreshCw,
  Server,
  Cloud,
  HardDrive,
  Image as ImageIcon,
  CheckCircle2,
  X,
  FileCheck,
  Building2,
  Lock,
  Unlock,
  Search,
  Eye,
  UserCog,
  UserCheck,
  Key,
  Users,
  ShieldAlert,
  FileText,
  Calculator,
  Compass,
  MapPin,
  Globe,
  Sliders,
  Scale,
  GraduationCap,
  Sparkles,
  Award,
  Info,
  Clock,
  Layers,
  RotateCcw,
  Palette,
  PenTool
} from 'lucide-react';
import { LogAuditoria, Escola, Funcionario, Aluno, ConfiguracaoSistema, UserRole, RegraCalculoMAC, NivelEnsino, TipoDocumentoAssinaturaEscola, AjusteAssinaturaDocumento } from '../types';
import {
  dbService,
  IncrementalBackupSummary,
  ordenarLogsMaisRecentesPrimeiro,
  podeVerLogAuditoriaPorHierarquia
} from '../services/storage';
import { locationService } from '../services/locationService';
import { InsigniaAngola, obterInsigniaGlobalAdminGeral } from '../constants/insignia';
import { DocumentTemplateConfigModal } from './DocumentTemplateConfigModal';
import { PDF_DOCUMENT_DEFINITIONS } from '../utils/documentTemplateResolver';
import { avaliarExpressaoNota } from '../services/macEngine';
import { comprimirImagemBase64 } from '../utils/imageOptimizer';
import { processarAssinaturaUpload, otimizarAssinaturaExistente } from '../utils/imageCompressor';
import { SignatureAdjustmentControls } from './SignatureAdjustmentControls';
import { calcularEstiloAssinatura } from './OfficialSignatureStamp';
import {
  enforceHttpsTransport,
  getTransportSecurityInfo,
  measureLoadingPerformance,
  LoadingPerformanceMetrics
} from '../utils/securityTransport';
import { antiSpamService } from '../services/antiSpamService';
import {
  getCookieConsent,
  openLegalPolicyModal,
  resetCookieConsentBanner
} from '../services/legalPoliciesService';
import {
  periodicBackupService,
  PeriodicBackupConfig,
  PeriodicSnapshotMetadata
} from '../services/periodicBackupService';
import { appUpdateService, AppUpdateState } from '../services/appUpdateService';
import { offlineStorage } from '../services/offlineStorage';
import { ExpensePasswordWidget } from './ExpensePasswordWidget';

interface SystemAuditBackupViewProps {
  escola: Escola;
  currentUser: Funcionario;
  logs: LogAuditoria[];
  alunos: Aluno[];
  funcionarios: Funcionario[];
  initialTab?: 'backup_restauracao' | 'configuracoes_gerais' | 'interruptores_configuracao' | 'configuracoes_globais' | 'logotipo_escola' | 'auditoria' | 'excel' | 'usuarios_perfis' | 'dizeres_documentos' | 'formulas_notas' | 'geografia_territorio';
  onLimparLogs: () => void;
  onRestaurarBackup?: (jsonStr: string) => void;
  onAtualizarEscola?: (escola: Escola) => void;
  onSalvarFuncionario?: (func: Funcionario) => void;
  onEliminarFuncionario?: (funcionarioId: string) => void;
}

export const SystemAuditBackupView: React.FC<SystemAuditBackupViewProps> = ({
  escola,
  currentUser,
  logs,
  alunos,
  funcionarios,
  initialTab,
  onLimparLogs,
  onRestaurarBackup,
  onAtualizarEscola,
  onSalvarFuncionario,
  onEliminarFuncionario
}) => {
  const isAdminGeral = currentUser.role === 'AdminGeral';
  const isDiretorGeral = currentUser.role === 'DiretorGeral' || isAdminGeral;
  const podeGerirSistemaEBackup = isAdminGeral || currentUser.role === 'DiretorGeral' || currentUser.role === 'TecnicoTI';
  const podeGerirSenhaDespesas = dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id);
  const podeGerirUsuariosSecretaria = ['ChefeSecretaria', 'SecretarioEscolar'].includes(currentUser.role);

  const [activeTab, setActiveTab] = useState<'backup_restauracao' | 'configuracoes_gerais' | 'interruptores_configuracao' | 'configuracoes_globais' | 'logotipo_escola' | 'auditoria' | 'excel' | 'usuarios_perfis' | 'dizeres_documentos' | 'formulas_notas' | 'geografia_territorio'>(
    !podeGerirSistemaEBackup
      ? (initialTab === 'configuracoes_gerais' && podeGerirSenhaDespesas
          ? 'configuracoes_gerais'
          : initialTab === 'usuarios_perfis' && podeGerirUsuariosSecretaria
          ? 'usuarios_perfis'
          : initialTab === 'formulas_notas' && currentUser.role === 'SubdiretorPedagogico'
          ? 'formulas_notas'
          : 'auditoria')
      : (initialTab || 'backup_restauracao')
  );
  const [modalConfigDocOpen, setModalConfigDocOpen] = useState(false);
  const [docConfigSelecionado, setDocConfigSelecionado] = useState('pauta_trimestral');
  const [perfMetrics, setPerfMetrics] = useState<LoadingPerformanceMetrics>(() => measureLoadingPerformance());
  const [antiSpamStats, setAntiSpamStats] = useState(() => antiSpamService.obterEstatisticasAntiSpam());
  const [seoCheckStatus, setSeoCheckStatus] = useState<{ robotsOk: boolean | null; sitemapOk: boolean | null }>({ robotsOk: null, sitemapOk: null });
  const [senhaDespAtualInput, setSenhaDespAtualInput] = useState('');
  const [senhaDespNovaInput, setSenhaDespNovaInput] = useState('');
  const [senhaDespConfirmInput, setSenhaDespConfirmInput] = useState('');
  const [salvandoSenhaDesp, setSalvandoSenhaDesp] = useState(false);
  const [otimizandoAssinaturaKey, setOtimizandoAssinaturaKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      if (!podeGerirSistemaEBackup) {
        if (initialTab === 'configuracoes_gerais' && podeGerirSenhaDespesas) setActiveTab('configuracoes_gerais');
        else if (initialTab === 'usuarios_perfis' && podeGerirUsuariosSecretaria) setActiveTab('usuarios_perfis');
        else if (initialTab === 'formulas_notas' && currentUser.role === 'SubdiretorPedagogico') setActiveTab('formulas_notas');
        else setActiveTab('auditoria');
      } else {
        setActiveTab(initialTab);
      }
    }
  }, [initialTab, podeGerirSistemaEBackup, podeGerirSenhaDespesas, podeGerirUsuariosSecretaria, currentUser.role]);
  const [filtroAcao, setFiltroAcao] = useState('TODAS');
  const [filtroEscolaAudit, setFiltroEscolaAudit] = useState<string>(() => (isAdminGeral ? 'TODAS' : escola.id));
  const [buscaAudit, setBuscaAudit] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [resumoIncremental, setResumoIncremental] = useState<IncrementalBackupSummary>(() =>
    dbService.obterResumoBackupIncremental(escola.id)
  );
  const [periodicConfig, setPeriodicConfig] = useState<PeriodicBackupConfig>(() =>
    periodicBackupService.obterConfig()
  );
  const [snapshotsIDB, setSnapshotsIDB] = useState<PeriodicSnapshotMetadata[]>([]);
  const [isStoragePersisted, setIsStoragePersisted] = useState<boolean | null>(null);
  const [updateState, setUpdateState] = useState<AppUpdateState>(() => appUpdateService.getState());
  const [checkingAppUpdate, setCheckingAppUpdate] = useState(false);
  const [creatingSnapshotIDB, setCreatingSnapshotIDB] = useState(false);
  const [snapshotParaRestaurar, setSnapshotParaRestaurar] = useState<PeriodicSnapshotMetadata | null>(null);
  const [snapshotParaEliminar, setSnapshotParaEliminar] = useState<PeriodicSnapshotMetadata | null>(null);
  const [restaurandoSnapshotIDB, setRestaurandoSnapshotIDB] = useState(false);
  const [backupPendente, setBackupPendente] = useState<{
    fileName: string;
    jsonContent: string;
    validacao: Awaited<ReturnType<typeof dbService.validarBackupJSONAsync>>;
  } | null>(null);
  const [restaurandoBackupJson, setRestaurandoBackupJson] = useState(false);

  const carregarDadosSnapshotsIDB = async () => {
    const [snaps, persisted] = await Promise.all([
      periodicBackupService.listarSnapshots(isAdminGeral ? 'todas' : escola.id).catch(() => []),
      offlineStorage.verificarPersistenciaNativa().catch(() => false)
    ]);
    setSnapshotsIDB(snaps);
    setPeriodicConfig(periodicBackupService.obterConfig());
    setIsStoragePersisted(persisted);
  };

  useEffect(() => {
    const unsubUpdate = appUpdateService.subscrever((st) => setUpdateState(st));
    const onPeriodicUpdated = () => {
      carregarDadosSnapshotsIDB();
    };
    window.addEventListener('sge_periodic_backup_updated', onPeriodicUpdated);
    return () => {
      unsubUpdate();
      window.removeEventListener('sge_periodic_backup_updated', onPeriodicUpdated);
    };
  }, [escola.id, isAdminGeral]);

  useEffect(() => {
    if (activeTab === 'backup_restauracao') {
      setResumoIncremental(dbService.obterResumoBackupIncremental(escola.id));
      carregarDadosSnapshotsIDB();
    }
    if (activeTab === 'configuracoes_gerais') {
      setPerfMetrics(measureLoadingPerformance());
      setAntiSpamStats(antiSpamService.obterEstatisticasAntiSpam());
      Promise.all([
        fetch('./robots.txt').then(r => r.ok).catch(() => false),
        fetch('./sitemap.xml').then(r => r.ok).catch(() => false)
      ]).then(([robotsOk, sitemapOk]) => setSeoCheckStatus({ robotsOk, sitemapOk }));
    }
  }, [activeTab, escola.id, logs.length, alunos.length, funcionarios.length]);

  // Configuração Global do Sistema
  const [configSistema, setConfigSistema] = useState<ConfiguracaoSistema>(() => dbService.getConfiguracaoSistema());
  const [insigniaPreview, setInsigniaPreview] = useState<string>(() => {
    const direto = dbService.getConfiguracaoSistema().insigniaNacionalUrl || '';
    if (direto && direto !== '__idb_media__' && direto !== '[CHUNKED]') return direto;
    return obterInsigniaGlobalAdminGeral();
  });
  const [uiDesignMode, setUiDesignMode] = useState<'classico' | 'moderno_hub'>(() => dbService.getUiDesignMode());
  const [hubCorDestaque, setHubCorDestaque] = useState<string>(() => dbService.getHubCorDestaque());

  useEffect(() => {
    const syncDesign = () => {
      setUiDesignMode(dbService.getUiDesignMode());
      setHubCorDestaque(dbService.getHubCorDestaque());
    };
    window.addEventListener('sge_ui_design_changed', syncDesign);
    return () => window.removeEventListener('sge_ui_design_changed', syncDesign);
  }, []);

  // Logotipo da Escola do Diretor
  const [escolaData, setEscolaData] = useState<Escola>(escola);
  const [logotipoPreview, setLogotipoPreview] = useState<string>(escola.logotipoUrl || escola.logotipo || '');

  useEffect(() => {
    setEscolaData(escola);
    const logoAtual = escola.logotipoUrl || escola.logotipo || '';
    if (logoAtual && logoAtual !== '__idb_media__' && logoAtual !== '[CHUNKED]') {
      setLogotipoPreview(logoAtual);
    } else {
      const escLocal = dbService.getEscolaPorId(escola.id);
      const logoResolvido = escLocal?.logotipoUrl || escLocal?.logotipo || '';
      if (logoResolvido && logoResolvido !== '__idb_media__' && logoResolvido !== '[CHUNKED]') {
        setLogotipoPreview(logoResolvido);
      }
    }
  }, [escola]);

  useEffect(() => {
    const syncMidiasERemoto = () => {
      const cfgAtual = dbService.getConfiguracaoSistema();
      setConfigSistema(cfgAtual);
      if (cfgAtual.insigniaExcluidaExplicitamente) {
        setInsigniaPreview('');
      } else if (cfgAtual.insigniaNacionalUrl && cfgAtual.insigniaNacionalUrl !== '__idb_media__' && cfgAtual.insigniaNacionalUrl !== '[CHUNKED]') {
        setInsigniaPreview(cfgAtual.insigniaNacionalUrl);
      } else {
        setInsigniaPreview(obterInsigniaGlobalAdminGeral());
      }

      const escAtual = dbService.getEscolaPorId(escola.id) || dbService.getEscolaAtiva();
      if (escAtual && escAtual.id === escola.id) {
        setEscolaData(escAtual);
        const logoAtual = escAtual.logotipoUrl || escAtual.logotipo || '';
        setLogotipoPreview(logoAtual && logoAtual !== '__idb_media__' && logoAtual !== '[CHUNKED]' ? logoAtual : '');
      }
    };

    syncMidiasERemoto();
    window.addEventListener('sge_configuracao_sistema_atualizada', syncMidiasERemoto);
    window.addEventListener('sge_dados_atualizados_remoto', syncMidiasERemoto);
    window.addEventListener('sge_idb_hydrated', syncMidiasERemoto);
    return () => {
      window.removeEventListener('sge_configuracao_sistema_atualizada', syncMidiasERemoto);
      window.removeEventListener('sge_dados_atualizados_remoto', syncMidiasERemoto);
      window.removeEventListener('sge_idb_hydrated', syncMidiasERemoto);
    };
  }, [escola.id]);

  const [erroFeedback, setErroFeedback] = useState<string | null>(null);
  const [certConfigClasseAlvo, setCertConfigClasseAlvo] = useState<'6ª' | '9ª' | '12ª' | '13ª'>('6ª');

  const disciplinasEscolaParaCertConfig = useMemo(
    () => dbService.getDisciplinas(escola.id),
    [escola.id, activeTab]
  );

  const classesIncluidasCertAtual = useMemo(
    () => dbService.getCertificadoClassesConfig(escolaData, certConfigClasseAlvo),
    [escolaData, certConfigClasseAlvo]
  );

  const disciplinasPreviewCertConfig = useMemo(() => {
    const mapa = new Map<string, string>();
    const norm = (s: string) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
    const normCls = (c: string) =>
      norm(c).replace(/\s*classe/g, '').trim();

    const alvosNorm = new Set(classesIncluidasCertAtual.map(normCls));
    disciplinasEscolaParaCertConfig.forEach(d => {
      const clsDisc = d.classes && d.classes.length > 0 ? d.classes : d.classe ? [d.classe] : [];
      const pertence = clsDisc.some(c => alvosNorm.has(normCls(c)));
      if (!pertence) return;
      const chave = norm(d.nome);
      if (chave && !mapa.has(chave)) {
        mapa.set(chave, d.nome.trim());
      }
    });
    return Array.from(mapa.values());
  }, [classesIncluidasCertAtual, disciplinasEscolaParaCertConfig]);

  const salvarClassesCertificadoFinal = (classeFinal: '6ª' | '9ª' | '12ª' | '13ª', classesIncluidas: string[]) => {
    const todasClassesOrdem = ['Iniciação', '1ª', '2ª', '3ª', '4ª', '5ª', '6ª', '7ª', '8ª', '9ª', '10ª', '11ª', '12ª', '13ª'];
    const ordenadas = Array.from(new Set(classesIncluidas)).sort((a, b) => {
      const ia = todasClassesOrdem.indexOf(a);
      const ib = todasClassesOrdem.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    const finalLista = ordenadas.length > 0 ? ordenadas : [classeFinal];
    const atualConfig = escolaData.certificadoClassesConfig || {};
    const escolaAtualizada: Escola = {
      ...escolaData,
      certificadoClassesConfig: {
        ...atualConfig,
        [classeFinal]: {
          classeFinal,
          classesIncluidas: finalLista,
          atualizadoEm: new Date().toISOString()
        }
      }
    };
    dbService.salvarEscola(escolaAtualizada);
    setEscolaData(escolaAtualizada);
    if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
    notificar(`Certificado da ${classeFinal} Classe configurado para incluir: ${finalLista.join(', ')}.`);
  };

  const notificar = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };
  const notificarErro = (msg: string) => {
    setErroFeedback(msg);
    setTimeout(() => setErroFeedback(null), 5000);
  };

  // ==========================================
  // ESTADO & AÇÕES: EDITOR DE FÓRMULAS DE NOTAS
  // ==========================================
  const [regrasMAC, setRegrasMAC] = useState<RegraCalculoMAC[]>(() => dbService.getRegrasMAC());
  const [nivelFormulaSelecionado, setNivelFormulaSelecionado] = useState<NivelEnsino>('ICiclo');

  const [formulaTipoCalculo, setFormulaTipoCalculo] = useState<'ARITMETICA_SIMPLES' | 'PONDERADA_POR_TIPO' | 'FORMULA_CUSTOMIZADA'>('PONDERADA_POR_TIPO');
  const [minAvaliacoes, setMinAvaliacoes] = useState(3);
  const [descartarMenor, setDescartarMenor] = useState(false);

  // 1º e 2º Trimestres (Iniciais)
  const [tipoCalc1e2, setTipoCalc1e2] = useState<'ARITMETICA_SIMPLES' | 'PONDERADA_PESOS' | 'FORMULA_CUSTOMIZADA'>('PONDERADA_PESOS');
  const [pesoMac1e2, setPesoMac1e2] = useState<number>(40);
  const [pesoNpp1e2, setPesoNpp1e2] = useState<number>(30);
  const [pesoNpt1e2, setPesoNpt1e2] = useState<number>(30);
  const [expressaoCustom1e2, setExpressaoCustom1e2] = useState<string>('(MAC * 0.4) + (NPP * 0.3) + (NPT * 0.3)');

  // 3º Trimestre (Diferenciação de Encerramento)
  const [diferenciar3Tri, setDiferenciar3Tri] = useState<boolean>(true);
  const [tipoCalc3, setTipoCalc3] = useState<'ARITMETICA_SIMPLES' | 'PONDERADA_PESOS' | 'FORMULA_CUSTOMIZADA'>('PONDERADA_PESOS');
  const [pesoMac3, setPesoMac3] = useState<number>(30);
  const [pesoNpp3, setPesoNpp3] = useState<number>(30);
  const [pesoNpt3, setPesoNpt3] = useState<number>(40);
  const [expressaoCustom3, setExpressaoCustom3] = useState<string>('(MAC * 0.3) + (NPP * 0.3) + (NPT * 0.4)');

  // Classes Não Finais (Transição - Média Final Anual)
  const [tipoCalcNaoFinais, setTipoCalcNaoFinais] = useState<'ARITMETICA_SIMPLES' | 'PONDERADA_PESOS' | 'FORMULA_CUSTOMIZADA'>('ARITMETICA_SIMPLES');
  const [pesoMFT1, setPesoMFT1] = useState<number>(33);
  const [pesoMFT2, setPesoMFT2] = useState<number>(33);
  const [pesoMFT3, setPesoMFT3] = useState<number>(34);
  const [expressaoCustomNaoFinais, setExpressaoCustomNaoFinais] = useState<string>('(MT1 + MT2 + MT3) / 3');

  // Classes Finais com Exame (MF com Exame Nacional)
  const [classesFinaisSelecionadas, setClassesFinaisSelecionadas] = useState<string[]>(['6ª', '9ª', '12ª', '13ª']);
  const [tipoCalcFinais, setTipoCalcFinais] = useState<'PADRAO_MED' | 'PONDERADA_PESOS' | 'FORMULA_CUSTOMIZADA'>('PADRAO_MED');
  const [pesoMDF, setPesoMDF] = useState<number>(40);
  const [pesoNE, setPesoNE] = useState<number>(60);
  const [expressaoCustomFinais, setExpressaoCustomFinais] = useState<string>('(MDF * 0.4) + (NE * 0.6)');
  const [notaAprovacaoMin, setNotaAprovacaoMin] = useState<number>(10);
  const [notaRecursoMin, setNotaRecursoMin] = useState<number>(7);

  // Simulador Interativo em Tempo Real
  const [simMAC1, setSimMAC1] = useState<number>(14);
  const [simNPP1, setSimNPP1] = useState<number>(15);
  const [simNPT1, setSimNPT1] = useState<number>(16);

  const [simMAC2, setSimMAC2] = useState<number>(13);
  const [simNPP2, setSimNPP2] = useState<number>(14);
  const [simNPT2, setSimNPT2] = useState<number>(15);

  const [simMAC3, setSimMAC3] = useState<number>(15);
  const [simNPP3, setSimNPP3] = useState<number>(16);
  const [simNPT3, setSimNPT3] = useState<number>(17);

  const [simNE, setSimNE] = useState<number>(14);

  // Sincronização automática ao selecionar outro nível de ensino
  useEffect(() => {
    const r = regrasMAC.find(reg => reg.nivelEnsino === nivelFormulaSelecionado);
    const escala = nivelFormulaSelecionado === 'Primario' ? 10 : 20;
    const padraoAprov = escala === 10 ? 5 : 10;
    const padraoRecurso = escala === 10 ? 4 : 7;
    
    if (r) {
      setFormulaTipoCalculo(r.formulaTipo || 'PONDERADA_POR_TIPO');
      setMinAvaliacoes(r.minAvaliacoesExigidas || (nivelFormulaSelecionado === 'Primario' ? 2 : 3));
      setDescartarMenor(!!r.descartarMenorNota);

      // 1º e 2º Trimestres
      setTipoCalc1e2(r.tipoCalculoPrimeirosTrimestres || (r.pesosPrimeirosTrimestres || r.pesosTrimestre ? 'PONDERADA_PESOS' : 'ARITMETICA_SIMPLES'));
      const p1 = r.pesosPrimeirosTrimestres || r.pesosTrimestre;
      setPesoMac1e2(p1?.mac !== undefined ? p1.mac : 40);
      setPesoNpp1e2(p1?.npp !== undefined ? p1.npp : 30);
      setPesoNpt1e2(p1?.npt !== undefined ? p1.npt : 30);
      setExpressaoCustom1e2(r.formulaPrimeirosTrimestres || r.formula1Trimestre || '(MAC * 0.4) + (NPP * 0.3) + (NPT * 0.3)');

      // 3º Trimestre
      setDiferenciar3Tri(Boolean(r.pesosTerceiroTrimestre || r.formulaTerceiroTrimestre || r.formula3Trimestre));
      setTipoCalc3(r.tipoCalculoTerceiroTrimestre || (r.pesosTerceiroTrimestre ? 'PONDERADA_PESOS' : 'ARITMETICA_SIMPLES'));
      const p3 = r.pesosTerceiroTrimestre || r.pesosTrimestre;
      setPesoMac3(p3?.mac !== undefined ? p3.mac : 30);
      setPesoNpp3(p3?.npp !== undefined ? p3.npp : 30);
      setPesoNpt3(p3?.npt !== undefined ? p3.npt : 40);
      setExpressaoCustom3(r.formulaTerceiroTrimestre || r.formula3Trimestre || '(MAC * 0.3) + (NPP * 0.3) + (NPT * 0.4)');

      // Classes Não Finais
      setTipoCalcNaoFinais(r.tipoCalculoClassesNaoFinais || (r.pesosTrimestresMF ? 'PONDERADA_PESOS' : (r.formulaMediaGeralClasse ? 'FORMULA_CUSTOMIZADA' : 'ARITMETICA_SIMPLES')));
      const pMF = r.pesosTrimestresMF;
      setPesoMFT1(pMF?.t1 !== undefined ? pMF.t1 : 33);
      setPesoMFT2(pMF?.t2 !== undefined ? pMF.t2 : 33);
      setPesoMFT3(pMF?.t3 !== undefined ? pMF.t3 : 34);
      setExpressaoCustomNaoFinais(r.formulaMediaGeralClasse || '(MT1 + MT2 + MT3) / 3');

      // Classes Finais com Exame
      setClassesFinaisSelecionadas(r.classesFinaisConfiguradas || (nivelFormulaSelecionado === 'Primario' ? ['6ª'] : nivelFormulaSelecionado === 'ICiclo' ? ['9ª'] : ['12ª', '13ª']));
      setTipoCalcFinais(r.tipoCalculoClassesFinais || (r.formulaClassesFinaisExame ? 'FORMULA_CUSTOMIZADA' : 'PADRAO_MED'));
      setPesoMDF(r.pesoMDFClassesFinais !== undefined ? r.pesoMDFClassesFinais : 40);
      setPesoNE(r.pesoNEClassesFinais !== undefined ? r.pesoNEClassesFinais : 60);
      setExpressaoCustomFinais(r.formulaClassesFinaisExame || '(MDF * 0.4) + (NE * 0.6)');
      setNotaAprovacaoMin(r.notaMinimaAprovacao !== undefined ? r.notaMinimaAprovacao : padraoAprov);
      setNotaRecursoMin(r.notaMinimaExameRecurso !== undefined ? r.notaMinimaExameRecurso : padraoRecurso);
    } else {
      setMinAvaliacoes(nivelFormulaSelecionado === 'Primario' ? 2 : 3);
      setDescartarMenor(false);
      setTipoCalc1e2('PONDERADA_PESOS');
      setPesoMac1e2(40);
      setPesoNpp1e2(30);
      setPesoNpt1e2(30);
      setExpressaoCustom1e2('(MAC * 0.4) + (NPP * 0.3) + (NPT * 0.3)');

      setDiferenciar3Tri(true);
      setTipoCalc3('PONDERADA_PESOS');
      setPesoMac3(30);
      setPesoNpp3(30);
      setPesoNpt3(40);
      setExpressaoCustom3('(MAC * 0.3) + (NPP * 0.3) + (NPT * 0.4)');

      setTipoCalcNaoFinais('ARITMETICA_SIMPLES');
      setPesoMFT1(33);
      setPesoMFT2(33);
      setPesoMFT3(34);
      setExpressaoCustomNaoFinais('(MT1 + MT2 + MT3) / 3');

      setClassesFinaisSelecionadas(nivelFormulaSelecionado === 'Primario' ? ['6ª'] : nivelFormulaSelecionado === 'ICiclo' ? ['9ª'] : ['12ª', '13ª']);
      setTipoCalcFinais('PADRAO_MED');
      setPesoMDF(40);
      setPesoNE(60);
      setExpressaoCustomFinais('(MDF * 0.4) + (NE * 0.6)');
      setNotaAprovacaoMin(padraoAprov);
      setNotaRecursoMin(padraoRecurso);
    }

    const simPadrao = escala === 10 ? 7 : 14;
    setSimMAC1(simPadrao);
    setSimNPP1(simPadrao + (escala === 10 ? 0.5 : 1));
    setSimNPT1(simPadrao + (escala === 10 ? 1 : 2));
    setSimMAC2(simPadrao);
    setSimNPP2(simPadrao + (escala === 10 ? 0.5 : 1));
    setSimNPT2(simPadrao + (escala === 10 ? 1 : 2));
    setSimMAC3(simPadrao + (escala === 10 ? 0.5 : 1));
    setSimNPP3(simPadrao + (escala === 10 ? 1 : 2));
    setSimNPT3(simPadrao + (escala === 10 ? 1.5 : 3));
    setSimNE(simPadrao + (escala === 10 ? 1 : 2));
  }, [nivelFormulaSelecionado, regrasMAC]);

  // Cálculos do Simulador Interativo em Tempo Real
  const escalaMaximaNivel = nivelFormulaSelecionado === 'Primario' ? 10 : 20;

  const simCalcMT1 = useMemo(() => {
    if (tipoCalc1e2 === 'ARITMETICA_SIMPLES') {
      return Number(Math.min(escalaMaximaNivel, (simMAC1 + simNPP1 + simNPT1) / 3).toFixed(1));
    }
    if (tipoCalc1e2 === 'FORMULA_CUSTOMIZADA') {
      const r = avaliarExpressaoNota(expressaoCustom1e2, { MAC: simMAC1, NPP: simNPP1, NPT: simNPT1 });
      return r !== null ? Number(Math.min(escalaMaximaNivel, Math.max(0, r)).toFixed(1)) : 0;
    }
    const tot = (pesoMac1e2 + pesoNpp1e2 + pesoNpt1e2) || 100;
    return Number(Math.min(escalaMaximaNivel, ((simMAC1 * pesoMac1e2) + (simNPP1 * pesoNpp1e2) + (simNPT1 * pesoNpt1e2)) / tot).toFixed(1));
  }, [tipoCalc1e2, simMAC1, simNPP1, simNPT1, pesoMac1e2, pesoNpp1e2, pesoNpt1e2, expressaoCustom1e2, escalaMaximaNivel]);

  const simCalcMT2 = useMemo(() => {
    if (tipoCalc1e2 === 'ARITMETICA_SIMPLES') {
      return Number(Math.min(escalaMaximaNivel, (simMAC2 + simNPP2 + simNPT2) / 3).toFixed(1));
    }
    if (tipoCalc1e2 === 'FORMULA_CUSTOMIZADA') {
      const r = avaliarExpressaoNota(expressaoCustom1e2, { MAC: simMAC2, NPP: simNPP2, NPT: simNPT2 });
      return r !== null ? Number(Math.min(escalaMaximaNivel, Math.max(0, r)).toFixed(1)) : 0;
    }
    const tot = (pesoMac1e2 + pesoNpp1e2 + pesoNpt1e2) || 100;
    return Number(Math.min(escalaMaximaNivel, ((simMAC2 * pesoMac1e2) + (simNPP2 * pesoNpp1e2) + (simNPT2 * pesoNpt1e2)) / tot).toFixed(1));
  }, [tipoCalc1e2, simMAC2, simNPP2, simNPT2, pesoMac1e2, pesoNpp1e2, pesoNpt1e2, expressaoCustom1e2, escalaMaximaNivel]);

  const simCalcMT3 = useMemo(() => {
    if (!diferenciar3Tri) {
      if (tipoCalc1e2 === 'ARITMETICA_SIMPLES') return Number(Math.min(escalaMaximaNivel, (simMAC3 + simNPP3 + simNPT3) / 3).toFixed(1));
      if (tipoCalc1e2 === 'FORMULA_CUSTOMIZADA') {
        const r = avaliarExpressaoNota(expressaoCustom1e2, { MAC: simMAC3, NPP: simNPP3, NPT: simNPT3 });
        return r !== null ? Number(Math.min(escalaMaximaNivel, Math.max(0, r)).toFixed(1)) : 0;
      }
      const tot = (pesoMac1e2 + pesoNpp1e2 + pesoNpt1e2) || 100;
      return Number(Math.min(escalaMaximaNivel, ((simMAC3 * pesoMac1e2) + (simNPP3 * pesoNpp1e2) + (simNPT3 * pesoNpt1e2)) / tot).toFixed(1));
    }
    if (tipoCalc3 === 'ARITMETICA_SIMPLES') {
      return Number(Math.min(escalaMaximaNivel, (simMAC3 + simNPP3 + simNPT3) / 3).toFixed(1));
    }
    if (tipoCalc3 === 'FORMULA_CUSTOMIZADA') {
      const r = avaliarExpressaoNota(expressaoCustom3, { MAC: simMAC3, NPP: simNPP3, NPT: simNPT3 });
      return r !== null ? Number(Math.min(escalaMaximaNivel, Math.max(0, r)).toFixed(1)) : 0;
    }
    const tot = (pesoMac3 + pesoNpp3 + pesoNpt3) || 100;
    return Number(Math.min(escalaMaximaNivel, ((simMAC3 * pesoMac3) + (simNPP3 * pesoNpp3) + (simNPT3 * pesoNpt3)) / tot).toFixed(1));
  }, [diferenciar3Tri, tipoCalc3, tipoCalc1e2, simMAC3, simNPP3, simNPT3, pesoMac3, pesoNpp3, pesoNpt3, pesoMac1e2, pesoNpp1e2, pesoNpt1e2, expressaoCustom3, expressaoCustom1e2, escalaMaximaNivel]);

  const simCalcMDF = useMemo(() => {
    return Number(((simCalcMT1 + simCalcMT2 + simCalcMT3) / 3).toFixed(1));
  }, [simCalcMT1, simCalcMT2, simCalcMT3]);

  const simCalcMF_NaoFinais = useMemo(() => {
    if (tipoCalcNaoFinais === 'FORMULA_CUSTOMIZADA') {
      const r = avaliarExpressaoNota(expressaoCustomNaoFinais, { MT1: simCalcMT1, MT2: simCalcMT2, MT3: simCalcMT3 });
      return r !== null ? Number(Math.min(escalaMaximaNivel, Math.max(0, r)).toFixed(1)) : 0;
    }
    if (tipoCalcNaoFinais === 'PONDERADA_PESOS') {
      const tot = (pesoMFT1 + pesoMFT2 + pesoMFT3) || 100;
      return Number(Math.min(escalaMaximaNivel, ((simCalcMT1 * pesoMFT1) + (simCalcMT2 * pesoMFT2) + (simCalcMT3 * pesoMFT3)) / tot).toFixed(1));
    }
    return simCalcMDF;
  }, [tipoCalcNaoFinais, simCalcMT1, simCalcMT2, simCalcMT3, simCalcMDF, pesoMFT1, pesoMFT2, pesoMFT3, expressaoCustomNaoFinais, escalaMaximaNivel]);

  const simCalcMF_Finais = useMemo(() => {
    if (tipoCalcFinais === 'FORMULA_CUSTOMIZADA') {
      const r = avaliarExpressaoNota(expressaoCustomFinais, { MDF: simCalcMDF, NE: simNE, EXAME: simNE, MT1: simCalcMT1, MT2: simCalcMT2, MT3: simCalcMT3 });
      return r !== null ? Number(Math.min(escalaMaximaNivel, Math.max(0, r)).toFixed(1)) : 0;
    }
    const tot = (pesoMDF + pesoNE) || 100;
    return Number(Math.min(escalaMaximaNivel, ((simCalcMDF * pesoMDF) + (simNE * pesoNE)) / tot).toFixed(1));
  }, [tipoCalcFinais, simCalcMDF, simNE, pesoMDF, pesoNE, expressaoCustomFinais, escalaMaximaNivel]);

  const handleSalvarRegrasFormulaOficial = (e: React.FormEvent) => {
    e.preventDefault();
    const idRegra = `regra-${nivelFormulaSelecionado.toLowerCase()}`;
    const regraExistente = regrasMAC.find(r => r.nivelEnsino === nivelFormulaSelecionado);

    const novaRegra: RegraCalculoMAC = {
      id: regraExistente?.id || idRegra,
      escolaId: escola.id,
      nivelEnsino: nivelFormulaSelecionado,
      classe: 'Todas',
      formulaTipo: formulaTipoCalculo,
      minAvaliacoesExigidas: minAvaliacoes,
      maxAvaliacoesPermitidas: 15,
      descartarMenorNota: descartarMenor,
      
      // 1º e 2º Trimestres
      tipoCalculoPrimeirosTrimestres: tipoCalc1e2,
      pesosPrimeirosTrimestres: { mac: pesoMac1e2, npp: pesoNpp1e2, npt: pesoNpt1e2 },
      pesosTrimestre: { mac: pesoMac1e2, npp: pesoNpp1e2, npt: pesoNpt1e2 },
      formulaPrimeirosTrimestres: expressaoCustom1e2,
      formula1Trimestre: expressaoCustom1e2,
      formula2Trimestre: expressaoCustom1e2,

      // 3º Trimestre
      tipoCalculoTerceiroTrimestre: tipoCalc3,
      pesosTerceiroTrimestre: diferenciar3Tri 
        ? { mac: pesoMac3, npp: pesoNpp3, npt: pesoNpt3 }
        : { mac: pesoMac1e2, npp: pesoNpp1e2, npt: pesoNpt1e2 },
      formulaTerceiroTrimestre: expressaoCustom3,
      formula3Trimestre: expressaoCustom3,

      // Classes Não Finais (Transição)
      tipoCalculoClassesNaoFinais: tipoCalcNaoFinais,
      pesosTrimestresMF: { t1: pesoMFT1, t2: pesoMFT2, t3: pesoMFT3 },
      formulaMediaGeralClasse: expressaoCustomNaoFinais,

      // Classes Finais com Exame
      tipoCalculoClassesFinais: tipoCalcFinais,
      pesoMDFClassesFinais: pesoMDF,
      pesoNEClassesFinais: pesoNE,
      formulaClassesFinaisExame: expressaoCustomFinais,
      classesFinaisConfiguradas: classesFinaisSelecionadas,
      notaMinimaAprovacao: notaAprovacaoMin,
      notaMinimaExameRecurso: notaRecursoMin,

      versao: (regraExistente?.versao || 1) + 1,
      atualizadoEm: new Date().toISOString(),
      atualizadoPor: currentUser.nomeCompleto
    };

    dbService.salvarRegraMAC(novaRegra);
    setRegrasMAC(dbService.getRegrasMAC());
    notificar(`Regras e pesos de cálculo para ${nivelFormulaSelecionado === 'Primario' ? 'Ensino Primário' : nivelFormulaSelecionado === 'ICiclo' ? 'Iº Ciclo' : 'IIº Ciclo'} gravadas com sucesso (v${novaRegra.versao})! O motor pedagógico foi atualizado.`);
  };

  const handleRestaurarPadraoMED = () => {
    const esc = nivelFormulaSelecionado === 'Primario' ? 10 : 20;
    setFormulaTipoCalculo('PONDERADA_POR_TIPO');
    setMinAvaliacoes(nivelFormulaSelecionado === 'Primario' ? 2 : 3);
    setDescartarMenor(false);

    setTipoCalc1e2('PONDERADA_PESOS');
    setPesoMac1e2(40);
    setPesoNpp1e2(30);
    setPesoNpt1e2(30);
    setExpressaoCustom1e2('(MAC * 0.4) + (NPP * 0.3) + (NPT * 0.3)');

    setDiferenciar3Tri(true);
    setTipoCalc3('PONDERADA_PESOS');
    setPesoMac3(30);
    setPesoNpp3(30);
    setPesoNpt3(40);
    setExpressaoCustom3('(MAC * 0.3) + (NPP * 0.3) + (NPT * 0.4)');

    setTipoCalcNaoFinais('ARITMETICA_SIMPLES');
    setPesoMFT1(33);
    setPesoMFT2(33);
    setPesoMFT3(34);
    setExpressaoCustomNaoFinais('(MT1 + MT2 + MT3) / 3');

    setClassesFinaisSelecionadas(nivelFormulaSelecionado === 'Primario' ? ['6ª'] : nivelFormulaSelecionado === 'ICiclo' ? ['9ª'] : ['12ª', '13ª']);
    setTipoCalcFinais('PADRAO_MED');
    setPesoMDF(40);
    setPesoNE(60);
    setExpressaoCustomFinais('(MDF * 0.4) + (NE * 0.6)');
    setNotaAprovacaoMin(esc === 10 ? 5 : 10);
    setNotaRecursoMin(esc === 10 ? 4 : 7);

    notificar('Padrão oficial do Ministério da Educação (MED Angola) restaurado no formulário. Clique em "Salvar Regras Oficiais" para aplicar.');
  };

  // ==========================================
  // ESTADO & AÇÕES: USUÁRIOS & PERFIS RBAC
  // ==========================================
  const [listaUsuarios, setListaUsuarios] = useState<Funcionario[]>(() => {
    return isAdminGeral
      ? dbService.obterFuncionarios()
      : dbService.obterFuncionarios().filter(f => f.escolaId === escola.id && f.role !== 'AdminGeral');
  });

  useEffect(() => {
    setListaUsuarios(
      isAdminGeral
        ? funcionarios
        : funcionarios.filter(f => f.escolaId === escola.id && f.role !== 'AdminGeral')
    );
  }, [funcionarios, escola.id, isAdminGeral]);
  const [buscaUsuario, setBuscaUsuario] = useState('');
  const [filtroRoleUsuario, setFiltroRoleUsuario] = useState<string>('TODOS');
  const [filtroStatusUsuario, setFiltroStatusUsuario] = useState<string>('TODOS');
  const [usuarioParaRedefinir, setUsuarioParaRedefinir] = useState<Funcionario | null>(null);
  const [usuarioParaEliminar, setUsuarioParaEliminar] = useState<Funcionario | null>(null);
  const [novaSenhaInput, setNovaSenhaInput] = useState('');
  const [showNovoUsuarioModal, setShowNovoUsuarioModal] = useState(false);
  const [novoUserNome, setNovoUserNome] = useState('');
  const [novoUserBI, setNovoUserBI] = useState('');
  const [novoUserEmail, setNovoUserEmail] = useState('');
  const [novoUserTelefone, setNovoUserTelefone] = useState('+244 923 000 000');
  const [novoUserCargo, setNovoUserCargo] = useState('Professor');
  const [novoUserRole, setNovoUserRole] = useState<UserRole>('Professor');
  const [novoUserSenha, setNovoUserSenha] = useState('');

  const handleConfirmarEliminarUsuario = () => {
    if (!usuarioParaEliminar) return;
    if (!isAdminGeral && usuarioParaEliminar.role === 'AdminGeral') {
      notificar('Operação não autorizada para esta conta.');
      setUsuarioParaEliminar(null);
      return;
    }
    const nome = usuarioParaEliminar.nomeCompleto;
    try {
      if (onEliminarFuncionario) {
        onEliminarFuncionario(usuarioParaEliminar.id);
      } else {
        dbService.eliminarFuncionario(usuarioParaEliminar.id);
      }
      setListaUsuarios(prev => prev.filter(u => u.id !== usuarioParaEliminar.id));
      notificar(`Utilizador "${nome}" eliminado com sucesso do sistema e do Firebase.`);
    } catch {
      notificar('Erro ao eliminar utilizador. Verifique a conexão com o Firebase.');
    } finally {
      setUsuarioParaEliminar(null);
    }
  };

  const handleAlternarStatusUsuario = (usuario: Funcionario) => {
    if (!isAdminGeral && usuario.role === 'AdminGeral') {
      notificar('Operação não autorizada para esta conta.');
      return;
    }
    const novoStatus: 'Ativa' | 'Suspensa' = usuario.statusConta === 'Suspensa' ? 'Ativa' : 'Suspensa';
    try {
      dbService.atualizarStatusFuncionario(usuario.id, novoStatus);
      const atualizados = listaUsuarios.map(u => 
        u.id === usuario.id ? { ...u, statusConta: novoStatus, ativo: novoStatus === 'Ativa' } : u
      );
      setListaUsuarios(atualizados);
      notificar(`Conta de ${usuario.nomeCompleto} definida como "${novoStatus}".`);
    } catch {
      notificar('Erro ao atualizar status do usuário.');
    }
  };

  const handleSalvarRedefinicaoSenha = (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuarioParaRedefinir || !novaSenhaInput.trim()) return;
    if (!isAdminGeral && usuarioParaRedefinir.role === 'AdminGeral') {
      notificar('Operação não autorizada para esta conta.');
      setUsuarioParaRedefinir(null);
      return;
    }
    try {
      dbService.redefinirSenhaFuncionario(usuarioParaRedefinir.id, novaSenhaInput.trim());
      dbService.registarLog(
        'Redefinição de Credencial',
        `Palavra-passe de ${usuarioParaRedefinir.nomeCompleto} (${usuarioParaRedefinir.email}) redefinida por ${currentUser.nomeCompleto}.`
      );
      notificar(`Palavra-passe de ${usuarioParaRedefinir.nomeCompleto} redefinida com sucesso.`);
      setUsuarioParaRedefinir(null);
      setNovaSenhaInput('');
    } catch {
      notificar('Erro ao redefinir palavra-passe.');
    }
  };

  const handleCriarNovoUsuario = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminGeral && novoUserRole === 'AdminGeral') {
      notificar('Operação não autorizada para o perfil selecionado.');
      return;
    }
    if (!novoUserNome.trim() || !novoUserEmail.trim() || !novoUserBI.trim()) {
      notificar('Preencha os campos obrigatórios (Nome, BI e Email).');
      return;
    }
    try {
      const novo = dbService.criarFuncionarioComCredenciais({
        escolaId: escola.id,
        nomeCompleto: novoUserNome.trim(),
        numeroBI: novoUserBI.trim().toUpperCase(),
        email: novoUserEmail.trim().toLowerCase(),
        telefone: novoUserTelefone.trim(),
        cargo: novoUserCargo.trim(),
        role: novoUserRole,
        password: novoUserSenha ? novoUserSenha.trim() : '',
        ehProfessor: novoUserRole === 'Professor',
        ehAdministrativoQueLeciona: false,
        genero: 'M',
        habilitacoes: 'Licenciatura',
        criadoPorNome: currentUser.nomeCompleto
      });
      setListaUsuarios([novo, ...listaUsuarios]);
      if (onSalvarFuncionario) onSalvarFuncionario(novo);
      setShowNovoUsuarioModal(false);
      setNovoUserNome('');
      setNovoUserBI('');
      setNovoUserEmail('');
      notificar(`Utilizador ${novo.nomeCompleto} cadastrado com perfil ${novo.role}.`);
    } catch (err: any) {
      notificar(err.message || 'Erro ao cadastrar novo usuário.');
    }
  };

  // Upload da Insígnia Nacional a partir do dispositivo (Admin Geral) — Gravação e Sincronização Automática Permanente
  const handleInsigniaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      notificarErro('Por favor, selecione um ficheiro de imagem válido (PNG, JPG, SVG).');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const base64 = evt.target?.result as string;
      if (base64) {
        const base64Otimizado = await comprimirImagemBase64(base64, 440, 0.84);
        const agora = new Date().toISOString();
        setInsigniaPreview(base64Otimizado);
        const novaConfig: ConfiguracaoSistema = {
          ...configSistema,
          insigniaNacionalUrl: base64Otimizado,
          insigniaOtimizada: true,
          insigniaExcluidaExplicitamente: false,
          atualizadoEm: agora
        };
        dbService.salvarConfiguracaoSistema(novaConfig);
        setConfigSistema(novaConfig);
        notificar('Insígnia carregada, gravada em permanência e sincronizada automaticamente.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Restaurar Insígnia Padrão Vetorial do MED
  const handleRestaurarInsigniaPadrao = () => {
    setInsigniaPreview('');
    const novaConfig: ConfiguracaoSistema = {
      ...configSistema,
      insigniaNacionalUrl: '',
      insigniaChunksCount: 0,
      insigniaExcluidaExplicitamente: true,
      atualizadoEm: new Date().toISOString()
    };
    dbService.salvarConfiguracaoSistema(novaConfig);
    setConfigSistema(novaConfig);
    notificar('Restaurada a Insígnia Nacional vetorial oficial padrão.');
  };

  // Upload do Logotipo Escolar a partir do dispositivo (Diretor Geral) — Auto-Save Imediato
  const handleLogotipoEscolaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      notificarErro('Por favor, selecione um ficheiro de imagem válido (PNG, JPG, SVG).');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const base64 = evt.target?.result as string;
      if (base64) {
        const base64Otimizado = await comprimirImagemBase64(base64, 400, 0.84);
        setLogotipoPreview(base64Otimizado);
        const escolaAtualizada: Escola = {
          ...escolaData,
          logotipo: base64Otimizado,
          logotipoUrl: base64Otimizado,
          atualizadoEm: new Date().toISOString()
        };
        dbService.salvarEscola(escolaAtualizada);
        setEscolaData(escolaAtualizada);
        if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
        notificar(`Logotipo de "${escola.nomeOficial}" guardado e sincronizado automaticamente.`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoverLogotipoEscola = () => {
    setLogotipoPreview('');
    const escolaAtualizada: Escola = {
      ...escolaData,
      logotipo: '',
      logotipoUrl: '',
      atualizadoEm: new Date().toISOString()
    };
    dbService.salvarEscola(escolaAtualizada);
    setEscolaData(escolaAtualizada);
    if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
    notificar(`Logotipo de "${escola.nomeOficial}" removido.`);
  };

  const handleToggleMarcaAguaLogo = (alvo: 'passe' | 'boletim') => {
    const agora = new Date().toISOString();
    if (alvo === 'passe') {
      const atualPasse = escolaData.usarLogoFundoPasse !== undefined
        ? escolaData.usarLogoFundoPasse
        : (escolaData.configuracaoPasses?.tipoFundo ? escolaData.configuracaoPasses.tipoFundo === 'marca_dagua' : true);
      const novoValor = !atualPasse;
      const escolaAtualizada: Escola = {
        ...escolaData,
        usarLogoFundoPasse: novoValor,
        configuracaoPasses: escolaData.configuracaoPasses
          ? { ...escolaData.configuracaoPasses, tipoFundo: novoValor ? 'marca_dagua' : 'solido', atualizadoEm: agora }
          : undefined,
        configuracaoPassesFuncionarios: escolaData.configuracaoPassesFuncionarios
          ? { ...escolaData.configuracaoPassesFuncionarios, tipoFundo: novoValor ? 'marca_dagua' : 'solido', atualizadoEm: agora }
          : undefined,
        atualizadoEm: agora
      };
      dbService.salvarEscola(escolaAtualizada);
      setEscolaData(escolaAtualizada);
      if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
      notificar(`Marca d'água do logotipo nos Passes Escolares ${novoValor ? 'ativada' : 'desativada'} automaticamente.`);
    } else {
      const atualBoletim = escolaData.usarLogoFundoBoletim === true;
      const novoValor = !atualBoletim;
      const escolaAtualizada: Escola = {
        ...escolaData,
        usarLogoFundoBoletim: novoValor,
        atualizadoEm: agora
      };
      dbService.salvarEscola(escolaAtualizada);
      setEscolaData(escolaAtualizada);
      if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
      notificar(`Marca d'água do logotipo nos Boletins de Notas ${novoValor ? 'ativada' : 'desativada'} automaticamente.`);
    }
  };

  const handleAssinaturaCargoUpload = async (
    cargoKey: 'assinaturaDiretorUrl' | 'assinaturaSubdiretorPedagogicoUrl' | 'assinaturaSubdiretorAdministrativoUrl',
    cargoLabel: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notificarErro('Por favor, selecione uma imagem válida da assinatura (preferencialmente PNG transparente).');
      e.target.value = '';
      return;
    }
    const res = await processarAssinaturaUpload(file, 1200);
    if (!res.sucesso || !res.dataUrl) {
      notificarErro(res.erro || 'Não foi possível processar a imagem da assinatura.');
      e.target.value = '';
      return;
    }
    const escolaAtualizada: Escola = {
      ...escolaData,
      [cargoKey]: res.dataUrl,
      atualizadoEm: new Date().toISOString()
    };
    dbService.salvarEscola(escolaAtualizada);
    setEscolaData(escolaAtualizada);
    if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
    notificar(`Assinatura de ${cargoLabel} carregada em alta nitidez (fundo limpo e margens ajustadas), gravada e sincronizada.`);
    e.target.value = '';
  };

  const handleAjusteAssinaturaCargo = (
    cfgKey: 'assinaturaDiretorConfig' | 'assinaturaSubdiretorPedagogicoConfig' | 'assinaturaSubdiretorAdministrativoConfig',
    patch: Partial<AjusteAssinaturaDocumento>
  ) => {
    const escolaAtualizada: Escola = {
      ...escolaData,
      [cfgKey]: {
        ...(escolaData[cfgKey] || {}),
        ...patch
      },
      atualizadoEm: new Date().toISOString()
    };
    dbService.salvarEscola(escolaAtualizada);
    setEscolaData(escolaAtualizada);
    if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
  };

  const handleOtimizarAssinaturaCargo = async (
    cargoKey: 'assinaturaDiretorUrl' | 'assinaturaSubdiretorPedagogicoUrl' | 'assinaturaSubdiretorAdministrativoUrl',
    cargoLabel: string,
    corTinta?: 'original' | 'preto' | 'azul_caneta'
  ) => {
    const urlAtual = (escolaData[cargoKey] || '').trim();
    if (!urlAtual) return;
    setOtimizandoAssinaturaKey(cargoKey);
    try {
      const res = await otimizarAssinaturaExistente(urlAtual, {
        maxDimensao: 1200,
        removerFundoBranco: true,
        recortarMargens: true,
        realcarContraste: true,
        corTinta: corTinta || 'original'
      });
      if (!res.sucesso || !res.dataUrl) {
        notificarErro(res.erro || 'Não foi possível melhorar a qualidade desta assinatura.');
        return;
      }
      const escolaAtualizada: Escola = {
        ...escolaData,
        [cargoKey]: res.dataUrl,
        atualizadoEm: new Date().toISOString()
      };
      dbService.salvarEscola(escolaAtualizada);
      setEscolaData(escolaAtualizada);
      if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
      notificar(`Qualidade da assinatura de ${cargoLabel} otimizada (fundo removido, bordas recortadas e traço realçado).`);
    } finally {
      setOtimizandoAssinaturaKey(null);
    }
  };

  const handleRemoverAssinaturaCargo = (
    cargoKey: 'assinaturaDiretorUrl' | 'assinaturaSubdiretorPedagogicoUrl' | 'assinaturaSubdiretorAdministrativoUrl',
    cargoLabel: string
  ) => {
    const escolaAtualizada: Escola = {
      ...escolaData,
      [cargoKey]: '',
      atualizadoEm: new Date().toISOString()
    };
    dbService.salvarEscola(escolaAtualizada);
    setEscolaData(escolaAtualizada);
    if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
    notificar(`Assinatura de ${cargoLabel} removida.`);
  };

  const handleToggleAssinaturaDocumento = (
    docTipo: TipoDocumentoAssinaturaEscola,
    cargo: 'diretorGeral' | 'subdiretorPedagogico' | 'subdiretorAdministrativo',
    defaultOn: boolean
  ) => {
    const cfgAtual = escolaData.assinaturasDocumentosConfig || {};
    const docCfgAtual = cfgAtual[docTipo] || {};
    const valorAtual = docCfgAtual[cargo] !== undefined ? Boolean(docCfgAtual[cargo]) : defaultOn;
    const escolaAtualizada: Escola = {
      ...escolaData,
      assinaturasDocumentosConfig: {
        ...cfgAtual,
        [docTipo]: {
          ...docCfgAtual,
          [cargo]: !valorAtual
        }
      },
      atualizadoEm: new Date().toISOString()
    };
    dbService.salvarEscola(escolaAtualizada);
    setEscolaData(escolaAtualizada);
    if (onAtualizarEscola) onAtualizarEscola(escolaAtualizada);
  };

  // Exportar Backup JSON Completo (100% dados + mídias + PDFs embutidos + preferências)
  const handleExportBackup = async () => {
    notificar('A preparar cópia de segurança completa da instituição (dados, fotos, insígnias e documentos)...');
    await dbService.gerarBackupJSONCompletoAsync(escola.id);
    setResumoIncremental(dbService.obterResumoBackupIncremental(escola.id));
    notificar('Ficheiro de backup JSON completo gerado e ponto de verificação incremental atualizado.');
  };

  // Atualizar pré-visualização de alterações pendentes para Backup Incremental
  const handleAtualizarResumoIncremental = () => {
    setResumoIncremental(dbService.obterResumoBackupIncremental(escola.id));
  };

  // Exportar Backup Incremental (.json apenas com alterações/deltas)
  const handleExportBackupIncremental = () => {
    const res = dbService.gerarBackupIncrementalJSON(escola.id);
    setResumoIncremental(dbService.obterResumoBackupIncremental(escola.id));
    notificar(res.mensagem);
  };

  // Reiniciar ponto de base para Backup Incremental
  const handleReiniciarBaseIncremental = () => {
    dbService.limparCheckpointBackupIncremental(escola.id);
    setResumoIncremental(dbService.obterResumoBackupIncremental(escola.id));
    notificar('Linha de base incremental reiniciada. O próximo backup capturará todos os registos como ponto inicial.');
  };

  // Exportações Específicas em Excel e JSON
  const handleExportAlunosNotasExcel = () => {
    dbService.exportarAlunosComNotasExcel(escola.id);
    notificar('Livro Excel de Alunos com todas as notas transferido com sucesso.');
  };

  const handleExportAlunosNotasJSON = () => {
    dbService.exportarAlunosComNotasJSON(escola.id);
    notificar('Ficheiro JSON de Alunos com todas as notas transferido com sucesso.');
  };

  const handleExportFuncionariosExcel = () => {
    dbService.exportarFuncionariosCompletosExcel(escola.id);
    notificar('Quadro completo de Funcionários em Excel transferido com sucesso.');
  };

  const handleExportFuncionariosJSON = () => {
    dbService.exportarFuncionariosCompletosJSON(escola.id);
    notificar('Quadro completo de Funcionários em JSON transferido com sucesso.');
  };

  const handleExportEscolaExcel = () => {
    dbService.exportarEscolaCompletaExcel(escola.id);
    notificar(`Livro Excel completo da instituição (${escola.nomeOficial}) transferido com sucesso.`);
  };

  const handleExportEscolaJSON = async () => {
    notificar(`A empacotar cópia integral de ${escola.sigla || escola.nomeOficial} (dados e mídias)...`);
    await dbService.exportarEscolaCompletaJSONAsync(escola.id);
    notificar(`Ficheiro JSON completo da instituição (${escola.nomeOficial}) transferido com sucesso.`);
  };

  const handleExportSistemaExcel = () => {
    dbService.exportarSistemaCompletoExcel();
    notificar('Livro Excel consolidado de todo o Sistema Nacional transferido com sucesso.');
  };

  const handleExportSistemaJSON = async () => {
    notificar('A empacotar cópia mestra completa de todo o Sistema Nacional (escolas, dados, mídias e configurações)...');
    await dbService.exportarSistemaCompletoJSONAsync();
    notificar('Cópia de segurança JSON completa de todo o Sistema Nacional transferida com sucesso.');
  };

  const handleExportFuncionariosAlunosNotasExcel = async () => {
    await dbService.exportarFuncionariosAlunosNotasExcel(isAdminGeral ? undefined : escola.id);
    notificar(
      isAdminGeral
        ? 'Livro Excel completo (Funcionários, Alunos e Notas) do Sistema transferido com sucesso.'
        : `Livro Excel completo (Funcionários, Alunos e Notas) de ${escola.sigla || escola.nomeOficial} transferido com sucesso.`
    );
  };

  const handleExportFuncionariosAlunosNotasJSON = () => {
    dbService.exportarFuncionariosAlunosNotasJSON(isAdminGeral ? undefined : escola.id);
    notificar(
      isAdminGeral
        ? 'Ficheiro JSON completo (Funcionários, Alunos e Notas) do Sistema transferido com sucesso.'
        : `Ficheiro JSON completo (Funcionários, Alunos e Notas) de ${escola.sigla || escola.nomeOficial} transferido com sucesso.`
    );
  };

  // Importar / Restaurar Backup JSON (Valida integridade SHA-256 e mostra pré-visualização antes de aplicar)
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      if (!content) return;
      const validacao = await dbService.validarBackupJSONAsync(content, isAdminGeral ? undefined : escola.id);
      if (!validacao.valido) {
        notificarErro(validacao.erro || 'O ficheiro selecionado não possui um formato JSON válido do SKOLA360.');
        return;
      }
      setBackupPendente({
        fileName: file.name,
        jsonContent: content,
        validacao
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmarRestauroBackup = async () => {
    if (!backupPendente) return;
    setRestaurandoBackupJson(true);
    try {
      const ehIncremental = backupPendente.validacao.tipoBackup === 'INCREMENTAL';
      // Cria salvaguarda automática no IndexedDB antes de substituir dados
      await periodicBackupService.criarSnapshotAgora(
        'pre_atualizacao',
        `Salvaguarda automática pré-restauro (${backupPendente.fileName})`,
        isAdminGeral ? 'todas' : escola.id
      ).catch(() => null);

      const sucesso = await dbService.restaurarBackupJSONAsync(backupPendente.jsonContent);
      if (sucesso) {
        if (onRestaurarBackup) onRestaurarBackup('__REFRESH_ONLY__');
        setResumoIncremental(dbService.obterResumoBackupIncremental(escola.id));
        await carregarDadosSnapshotsIDB();
        setBackupPendente(null);
        notificar(
          ehIncremental
            ? 'Backup incremental aplicado com sucesso (registos mesclados com salvaguarda prévia criada no IndexedDB)!'
            : 'Cópia de segurança completa restaurada com sucesso (dados, mídias e configurações; salvaguarda prévia criada no IndexedDB)!'
        );
      } else {
        notificarErro('Não foi possível restaurar o backup. Verifique o conteúdo do ficheiro e tente novamente.');
      }
    } finally {
      setRestaurandoBackupJson(false);
    }
  };

  // Forçar Sincronização Nuvem / Offline
  const handleSincronizarNuvem = async () => {
    notificar('A sincronizar dados com o Firebase e armazenamento offline...');
    const res = await dbService.sincronizarComFirebase();
    notificar(res.mensagem);
    setConfigSistema(dbService.getConfiguracaoSistema());
    setResumoIncremental(dbService.obterResumoBackupIncremental(escola.id));
  };

  // ==========================================
  // SNAPSHOTS PERIÓDICOS INDEXEDDB & DOWNLOADS AGENDADOS
  // ==========================================
  const handleAtualizarPeriodicConfig = (partial: Partial<PeriodicBackupConfig>) => {
    const atualizado = periodicBackupService.salvarConfig(partial);
    setPeriodicConfig(atualizado);
    notificar('Configuração de backup periódico em IndexedDB atualizada com sucesso.');
  };

  const handleCriarSnapshotIDBAgora = async () => {
    setCreatingSnapshotIDB(true);
    try {
      const escopo = isAdminGeral ? 'todas' : escola.id;
      const motivo = isAdminGeral
        ? 'Snapshot manual completo do Sistema em IndexedDB'
        : `Snapshot manual de ${escola.sigla || escola.nomeOficial} em IndexedDB`;
      const rec = await periodicBackupService.criarSnapshotAgora('manual', motivo, escopo);
      await carregarDadosSnapshotsIDB();
      if (rec) {
        notificar(`Snapshot IndexedDB gravado (${(rec.tamanhoBytes / 1024).toFixed(1)} KB, ${rec.resumo.alunos} alunos).`);
      } else {
        notificarErro('Não foi possível gravar o snapshot no IndexedDB neste navegador.');
      }
    } finally {
      setCreatingSnapshotIDB(false);
    }
  };

  const handleDispararAutoDownloadAgora = async () => {
    setCreatingSnapshotIDB(true);
    try {
      const ok = await periodicBackupService.dispararDownloadAutomaticoAgendado(
        'Transferência agendada executada manualmente'
      );
      await carregarDadosSnapshotsIDB();
      if (ok) {
        notificar('Backup automático transferido (.json) e registado no IndexedDB!');
      } else {
        notificarErro('Não foi possível iniciar o download automático.');
      }
    } finally {
      setCreatingSnapshotIDB(false);
    }
  };

  const handleExportarSnapshotIDB = async (snap: PeriodicSnapshotMetadata) => {
    const ok = await periodicBackupService.exportarSnapshotJson(snap.id);
    if (ok) {
      notificar(`Snapshot (${new Date(snap.criadoEm).toLocaleString('pt-AO')}) exportado para .json com sucesso.`);
    } else {
      notificarErro('Não foi possível exportar este snapshot.');
    }
  };

  const handleConfirmarRestaurarSnapshotIDB = async () => {
    if (!snapshotParaRestaurar) return;
    setRestaurandoSnapshotIDB(true);
    try {
      const ok = await periodicBackupService.restaurarSnapshot(snapshotParaRestaurar.id);
      if (ok) {
        if (onRestaurarBackup) onRestaurarBackup('__REFRESH_ONLY__');
        setResumoIncremental(dbService.obterResumoBackupIncremental(escola.id));
        await carregarDadosSnapshotsIDB();
        notificar('Snapshot do IndexedDB restaurado com sucesso (cópia de segurança pré-restauro guardada).');
      } else {
        notificarErro('Erro ao restaurar o snapshot selecionado.');
      }
    } finally {
      setRestaurandoSnapshotIDB(false);
      setSnapshotParaRestaurar(null);
    }
  };

  const handleConfirmarEliminarSnapshotIDB = async () => {
    if (!snapshotParaEliminar) return;
    const ok = await periodicBackupService.eliminarSnapshot(snapshotParaEliminar.id);
    setSnapshotParaEliminar(null);
    await carregarDadosSnapshotsIDB();
    if (ok) {
      notificar('Snapshot eliminado do IndexedDB.');
    }
  };

  const handleSolicitarPersistenciaIDB = async () => {
    const ok = await offlineStorage.solicitarPersistenciaNativa();
    setIsStoragePersisted(ok);
    notificar(
      ok
        ? 'Persistência nativa do navegador ativada! Os dados offline e snapshots estão protegidos contra limpeza automática.'
        : 'O navegador manteve o modo de armazenamento padrão; exporte snapshots regularmente para segurança máxima.'
    );
  };

  const handleVerificarAtualizacaoSistema = async () => {
    setCheckingAppUpdate(true);
    try {
      const { hasUpdate, state } = await appUpdateService.verificarAtualizacaoAgora();
      setUpdateState(state);
      if (hasUpdate) {
        notificar(`Nova atualização disponível (${state.latestVersion || 'PWA'}). Clique em "Sincronizar e Atualizar Agora".`);
      } else {
        notificar('O aplicativo já se encontra atualizado na versão mais recente.');
      }
    } finally {
      setCheckingAppUpdate(false);
    }
  };

  // Alternar interruptores de configuração do Administrador Geral
  const handleToggleAdminConfig = (key: keyof ConfiguracaoSistema) => {
    const atual = !!configSistema[key];
    const novaConfig = { ...configSistema, [key]: !atual };
    dbService.salvarConfiguracaoSistema(novaConfig);
    setConfigSistema(novaConfig);
    notificar(`Parâmetro de sistema "${String(key)}" ${!atual ? 'ativado' : 'desativado'} com sucesso.`);
  };

  // Alternar interruptores de configuração da Escola (Diretor)
  const handleToggleEscolaConfig = (key: keyof Escola) => {
    const atual = !!escolaData[key];
    const novaEscola: Escola = { ...escolaData, [key]: !atual };
    dbService.salvarEscola(novaEscola);
    setEscolaData(novaEscola);
    if (onAtualizarEscola) onAtualizarEscola(novaEscola);
    notificar(`Configuração escolar "${String(key)}" ${!atual ? 'ativada' : 'desativada'} para ${escola.nomeOficial}.`);
  };

  // Exportar Excel
  const handleExportExcel = () => {
    handleExportEscolaExcel();
  };

  // Importar Excel
  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    dbService.importarDeExcel(file).then(sucesso => {
      if (sucesso) {
        notificar('Dados importados com sucesso a partir da folha de cálculo Excel!');
      } else {
        notificar('Erro ao importar ficheiro Excel. Verifique a estrutura das colunas.');
      }
    });
  };

  // Salvar Configurações Gerais
  const handleSalvarConfigSistema = (e: React.FormEvent) => {
    e.preventDefault();
    dbService.salvarConfiguracaoSistema(configSistema);
    notificar('Configurações globais do sistema gravadas com sucesso.');
  };

  const todasEscolasSistema = useMemo(() => dbService.getEscolasBrutas(), [logs]);
  const mapaNomesEscolasAudit = useMemo(() => {
    const map = new Map<string, string>();
    todasEscolasSistema.forEach(e => {
      if (e?.id) map.set(e.id, e.nomeOficial || e.nome || e.id);
    });
    if (escola?.id && !map.has(escola.id)) {
      map.set(escola.id, escola.nomeOficial || escola.nome || escola.id);
    }
    return map;
  }, [todasEscolasSistema, escola]);

  const logsVisiveis = useMemo(() => {
    const baseLogs = isAdminGeral ? dbService.getAuditoriaBruta() : logs;
    const ordenados = ordenarLogsMaisRecentesPrimeiro(baseLogs);
    if (isAdminGeral) {
      return ordenados;
    }
    return ordenados.filter(l => podeVerLogAuditoriaPorHierarquia(l, currentUser, funcionarios));
  }, [logs, isAdminGeral, currentUser, funcionarios]);

  const logsFiltrados = useMemo(() => {
    const termo = buscaAudit.trim().toLowerCase();
    return logsVisiveis.filter(l => {
      if (isAdminGeral && filtroEscolaAudit !== 'TODAS') {
        if (filtroEscolaAudit === 'ADMIN_GLOBAL') {
          if (l.escolaId !== 'ADMIN_GLOBAL' && l.escolaId !== 'SISTEMA' && Boolean(l.escolaId)) return false;
        } else if (l.escolaId !== filtroEscolaAudit) {
          return false;
        }
      }

      if (filtroAcao !== 'TODAS') {
        if (filtroAcao === 'APOIO_TECNICO') {
          if (!isAdminGeral) return false;
          const ehApoio =
            l.detalhe?.includes('[APOIO TÉCNICO AUTORIZADO') ||
            l.papel?.includes('Apoio Técnico') ||
            l.acao?.toLowerCase().includes('apoio') ||
            l.acao?.toLowerCase().includes('suporte');
          if (!ehApoio) return false;
        } else {
          const matchAcao =
            l.acao.toLowerCase().includes(filtroAcao.toLowerCase()) ||
            (l.detalhe && l.detalhe.toLowerCase().includes(filtroAcao.toLowerCase()));
          if (!matchAcao) return false;
        }
      }

      if (termo) {
        const escolaNome = mapaNomesEscolasAudit.get(l.escolaId || '') || '';
        const txt = `${l.utilizadorNome || ''} ${l.papel || ''} ${l.acao || ''} ${l.detalhe || ''} ${escolaNome}`.toLowerCase();
        if (!txt.includes(termo)) return false;
      }

      return true;
    });
  }, [logsVisiveis, isAdminGeral, filtroEscolaAudit, filtroAcao, buscaAudit, mapaNomesEscolasAudit]);

  return (
    <div className="space-y-6 pb-12">
      {/* Feedback Toast */}
      {feedback && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-xl shadow-md flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span className="text-xs font-bold">{feedback}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-emerald-700 hover:text-emerald-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {erroFeedback && (
        <div className="bg-red-50 border border-red-300 text-red-900 px-4 py-3 rounded-xl shadow-md flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            <span className="text-xs font-bold">{erroFeedback}</span>
          </div>
          <button onClick={() => setErroFeedback(null)} className="text-red-700 hover:text-red-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header com Contexto */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold mb-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-700" />
            <span>
              {isAdminGeral ? 'Administração Central do Sistema' : (currentUser.cargo || currentUser.role)} • {escola.nomeOficial}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-gray-900">
            {podeGerirSistemaEBackup ? 'Cópias de Segurança, Configurações & Auditoria' : 'Trilha de Auditoria & Segurança Hierárquica'}
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1 max-w-3xl">
            {podeGerirSistemaEBackup
              ? 'Gestão de snapshots de dados, restauração de segurança, parametrização da insígnia nacional para documentos oficiais, logotipo escolar e trilha de auditoria MED.'
              : 'Registo cronológico das suas ações e dos seus subordinados (ações mais recentes sempre no topo, respeitando a hierarquia institucional).'}
          </p>
        </div>

        {podeGerirSistemaEBackup && (
          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={handleSincronizarNuvem}
              className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all cursor-pointer"
            >
              <Cloud className="h-4 w-4" />
              <span>Sincronizar Nuvem</span>
            </button>
          </div>
        )}
      </div>

      {/* Sub-Aba Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-gray-200 bg-gray-50/80 p-1.5 rounded-xl">
        {podeGerirSistemaEBackup && (
          <button
            onClick={() => setActiveTab('backup_restauracao')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'backup_restauracao' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Database className="h-4 w-4" />
            <span>Backup & Restauração</span>
          </button>
        )}

        {(podeGerirSistemaEBackup || podeGerirSenhaDespesas) && (
          <button
            onClick={() => setActiveTab('configuracoes_gerais')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'configuracoes_gerais' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Sliders className="h-4 w-4" />
            <span>Configurações Gerais</span>
          </button>
        )}

        {podeGerirSistemaEBackup && (
          <button
            onClick={() => setActiveTab('interruptores_configuracao')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'interruptores_configuracao' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Lock className="h-4 w-4" />
            <span>Ativar / Desativar Módulos</span>
          </button>
        )}

        {isAdminGeral && (
          <button
            onClick={() => setActiveTab('configuracoes_globais')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'configuracoes_globais' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <ImageIcon className="h-4 w-4" />
            <span>Insígnia Nacional & Parâmetros</span>
          </button>
        )}

        {isDiretorGeral && (
          <button
            onClick={() => setActiveTab('logotipo_escola')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'logotipo_escola' ? 'bg-white text-indigo-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Building className="h-4 w-4" />
            <span>Logotipo, Marca d'Água & Assinaturas</span>
          </button>
        )}

        {podeGerirSistemaEBackup && (
          <button
            onClick={() => setActiveTab('dizeres_documentos')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'dizeres_documentos' ? 'bg-white text-indigo-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Dizeres & Disposição de Documentos</span>
          </button>
        )}

        <button
          onClick={() => setActiveTab('auditoria')}
          className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
            activeTab === 'auditoria' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Trilha de Auditoria ({logsVisiveis.length})</span>
        </button>

        {(podeGerirSistemaEBackup || podeGerirUsuariosSecretaria) && (
          <button
            onClick={() => setActiveTab('usuarios_perfis')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'usuarios_perfis' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <UserCog className="h-4 w-4" />
            <span>Usuários e Perfis RBAC</span>
          </button>
        )}

        {podeGerirSistemaEBackup && (
          <button
            onClick={() => setActiveTab('excel')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'excel' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Folhas Excel (.xlsx)</span>
          </button>
        )}

        {(podeGerirSistemaEBackup || currentUser.role === 'SubdiretorPedagogico') && (
          <button
            onClick={() => setActiveTab('formulas_notas')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeTab === 'formulas_notas' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Calculator className="h-4 w-4" />
            <span>Editor de Fórmulas de Notas</span>
          </button>
        )}
      </div>

      {/* ======================================================== */}
      {/* ABA: CONFIGURAÇÕES GERAIS, SEGURANÇA, PRIVACIDADE & SEO  */}
      {/* ======================================================== */}
      {activeTab === 'configuracoes_gerais' && (() => {
        const transportInfo = getTransportSecurityInfo(configSistema.forcarHTTPS !== false);
        const cookieConsent = getCookieConsent();
        const aplicarDesign = (modo: 'classico' | 'moderno_hub', cor?: string) => {
          const nextCor = cor || hubCorDestaque;
          dbService.setUiDesignMode(modo, nextCor);
          setUiDesignMode(modo);
          if (cor) setHubCorDestaque(cor);
          setConfigSistema(dbService.getConfiguracaoSistema());
          notificar(
            modo === 'moderno_hub'
              ? 'Design Moderno Integrado (HUB Pro) ativado em todo o sistema.'
              : 'Design Clássico SGE restaurado com sucesso.'
          );
        };
        return (
          <div className="space-y-6">
            {/* 0. Aparência & Modo de Design da Interface */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-gray-900 flex items-center space-x-2">
                    <Palette className="h-5 w-5 text-blue-600" />
                    <span>Aparência &amp; Modo de Design da Interface</span>
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Escolha o visual da plataforma entre o layout tradicional SGE ou o painel integrado Moderno HUB com barra lateral escura e cor personalizada.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 self-start sm:self-center">
                  Ativo: {uiDesignMode === 'moderno_hub' ? 'Moderno HUB' : 'Clássico SGE'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Opção 1: Clássico SGE */}
                <button
                  type="button"
                  onClick={() => aplicarDesign('classico')}
                  className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer space-y-2.5 ${
                    uiDesignMode === 'classico'
                      ? 'border-blue-600 bg-blue-50/60 shadow-sm'
                      : 'border-gray-200 bg-gray-50/50 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-gray-900">Design 1 — Clássico SGE</span>
                    {uiDesignMode === 'classico' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-600 text-white">Selecionado</span>
                    )}
                  </div>
                  <div className="h-14 rounded-xl border border-gray-200 bg-slate-50 p-1.5 flex gap-1.5">
                    <div className="w-10 rounded-lg bg-white border border-gray-200 p-1 space-y-1">
                      <div className="h-1.5 rounded bg-blue-600" />
                      <div className="h-1 rounded bg-gray-200" />
                      <div className="h-1 rounded bg-gray-200" />
                    </div>
                    <div className="flex-1 rounded-lg bg-white border border-gray-200 p-1.5 space-y-1">
                      <div className="h-2 w-1/2 rounded bg-slate-200" />
                      <div className="grid grid-cols-3 gap-1">
                        <div className="h-4 rounded bg-blue-50 border border-blue-100" />
                        <div className="h-4 rounded bg-emerald-50 border border-emerald-100" />
                        <div className="h-4 rounded bg-slate-50 border border-slate-100" />
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-gray-600">
                    Menu lateral claro institucional, cartões suaves e contraste oficial MED.
                  </p>
                </button>

                {/* Opção 2: Moderno Integrado (HUB Pro) */}
                <button
                  type="button"
                  onClick={() => aplicarDesign('moderno_hub')}
                  className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer space-y-2.5 ${
                    uiDesignMode === 'moderno_hub'
                      ? 'border-blue-600 bg-blue-50/60 shadow-sm'
                      : 'border-gray-200 bg-gray-50/50 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-gray-900">Design 2 — Moderno Integrado (HUB Pro)</span>
                    {uiDesignMode === 'moderno_hub' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black text-white" style={{ backgroundColor: hubCorDestaque }}>Selecionado</span>
                    )}
                  </div>
                  <div className="h-14 rounded-xl border border-slate-300 bg-[#f3f6fb] p-1.5 flex gap-1.5">
                    <div className="w-11 rounded-lg bg-[#0b1635] p-1 space-y-1">
                      <div className="h-1.5 rounded" style={{ backgroundColor: hubCorDestaque }} />
                      <div className="h-1 rounded bg-white/20" />
                      <div className="h-1 rounded bg-white/20" />
                    </div>
                    <div className="flex-1 rounded-lg bg-white border border-slate-200 p-1.5 space-y-1">
                      <div className="h-2 w-2/3 rounded bg-slate-200" />
                      <div className="grid grid-cols-3 gap-1">
                        <div className="h-4 rounded bg-blue-50 border border-blue-200" />
                        <div className="h-4 rounded bg-emerald-50 border border-emerald-200" />
                        <div className="h-4 rounded bg-rose-50 border border-rose-200" />
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-gray-600">
                    Barra lateral azul-marinho profunda, fundo #F3F6FB e realce ativo personalizável.
                  </p>
                </button>
              </div>

              {uiDesignMode === 'moderno_hub' && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
                  <span className="text-xs font-bold text-gray-700">Cor de Destaque da Barra Lateral Ativa:</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { hex: '#1d6ef2', nome: 'Azul Oficial' },
                      { hex: '#059669', nome: 'Verde Esmeralda' },
                      { hex: '#4f46e5', nome: 'Índigo Executivo' }
                    ].map((cor) => (
                      <button
                        key={cor.hex}
                        type="button"
                        onClick={() => aplicarDesign('moderno_hub', cor.hex)}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                          hubCorDestaque === cor.hex
                            ? 'border-gray-900 bg-gray-900 text-white shadow-xs'
                            : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ backgroundColor: cor.hex }} />
                        <span>{cor.nome}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 1. Parâmetros Gerais & Contacto DPO */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-gray-900 flex items-center space-x-2">
                    <Sliders className="h-5 w-5 text-blue-600" />
                    <span>Configurações Gerais da Plataforma &amp; Conformidade Legal</span>
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Parâmetros institucionais, idioma, privacidade, HTTPS obrigatório, consentimento de cookies, anti-spam e desempenho.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 self-start sm:self-center">
                  Versão Política: {configSistema.politicaVersao || '1.0 (2026)'}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  dbService.salvarConfiguracaoSistema(configSistema);
                  window.dispatchEvent(new CustomEvent('sge_configuracao_sistema_atualizada'));
                  if (configSistema.forcarHTTPS !== false) {
                    enforceHttpsTransport(true);
                  }
                  notificar('Configurações Gerais gravadas e aplicadas com sucesso.');
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Nome do Sistema</label>
                    <input
                      type="text"
                      disabled={!isAdminGeral}
                      value={configSistema.nomeSistema || 'SKOLA360'}
                      onChange={(e) => setConfigSistema({ ...configSistema, nomeSistema: e.target.value })}
                      className="w-full p-2.5 border border-gray-300 rounded-lg bg-white disabled:bg-gray-100 font-medium"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Subtítulo Oficial</label>
                    <input
                      type="text"
                      disabled={!isAdminGeral}
                      value={configSistema.subtituloSistema || ''}
                      onChange={(e) => setConfigSistema({ ...configSistema, subtituloSistema: e.target.value })}
                      className="w-full p-2.5 border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Ministério / Tutela</label>
                    <input
                      type="text"
                      disabled={!isAdminGeral}
                      value={configSistema.ministerioNome || 'Ministério da Educação (MED)'}
                      onChange={(e) => setConfigSistema({ ...configSistema, ministerioNome: e.target.value })}
                      className="w-full p-2.5 border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Email de Privacidade / DPO</label>
                    <input
                      type="email"
                      disabled={!isAdminGeral}
                      value={configSistema.emailDPO || 'privacidade@sge-ng.ao'}
                      onChange={(e) => setConfigSistema({ ...configSistema, emailDPO: e.target.value })}
                      className="w-full p-2.5 border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Telefone de Suporte &amp; DPO</label>
                    <input
                      type="text"
                      disabled={!isAdminGeral}
                      value={configSistema.telefoneSuporte || '+244 923 000 000'}
                      onChange={(e) => setConfigSistema({ ...configSistema, telefoneSuporte: e.target.value })}
                      className="w-full p-2.5 border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Fuso Horário &amp; Idioma</label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        disabled={!isAdminGeral}
                        value={configSistema.idiomaSistema || 'pt-AO'}
                        onChange={(e) => setConfigSistema({ ...configSistema, idiomaSistema: e.target.value })}
                        className="p-2.5 border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
                      >
                        <option value="pt-AO">Português (Angola)</option>
                        <option value="pt-PT">Português (Geral)</option>
                      </select>
                      <select
                        disabled={!isAdminGeral}
                        value={configSistema.fusoHorario || 'Africa/Luanda'}
                        onChange={(e) => setConfigSistema({ ...configSistema, fusoHorario: e.target.value })}
                        className="p-2.5 border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
                      >
                        <option value="Africa/Luanda">Africa/Luanda (WAT)</option>
                        <option value="UTC">UTC</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Interruptores de Segurança, HTTPS, Cookies e Anti-Spam */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  {/* Forçar HTTPS */}
                  <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-gray-900">Forçar Ligação Segura HTTPS</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          transportInfo.isHttps ? 'bg-emerald-100 text-emerald-800' : transportInfo.isLocalhost ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {transportInfo.isHttps ? 'HTTPS Ativo' : transportInfo.isLocalhost ? 'Dev Local (HTTP)' : 'HTTP'}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600">
                        Redireciona automaticamente tráfego HTTP para HTTPS em produção e aplica cabeçalho <code>upgrade-insecure-requests</code>.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!isAdminGeral}
                      onClick={() => handleToggleAdminConfig('forcarHTTPS')}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-60 ${
                        configSistema.forcarHTTPS !== false ? 'bg-emerald-600' : 'bg-gray-300'
                      }`}
                    >
                      <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${configSistema.forcarHTTPS !== false ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </div>

                  {/* Banda de Consentimento de Cookies */}
                  <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-gray-900">Banda de Consentimento de Cookies</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          configSistema.bannerCookiesAtivo !== false ? 'bg-blue-100 text-blue-800' : 'bg-gray-200 text-gray-700'
                        }`}>
                          {configSistema.bannerCookiesAtivo !== false ? 'Ativa' : 'Desativada'}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600">
                        Estado neste dispositivo: {cookieConsent.decisaoTomada ? `Aceite (${cookieConsent.preferencias ? 'Completo' : 'Essenciais'})` : 'Pendente'}.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!isAdminGeral}
                      onClick={() => {
                        handleToggleAdminConfig('bannerCookiesAtivo');
                        window.dispatchEvent(new CustomEvent('sge_configuracao_sistema_atualizada'));
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-60 ${
                        configSistema.bannerCookiesAtivo !== false ? 'bg-blue-600' : 'bg-gray-300'
                      }`}
                    >
                      <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${configSistema.bannerCookiesAtivo !== false ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </div>

                  {/* Proteção Anti-Spam */}
                  <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-gray-900">Proteção Anti-Spam &amp; Anti-Bot</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          configSistema.protecaoAntiSpamAtiva !== false ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-200 text-gray-700'
                        }`}>
                          {antiSpamStats.totalBloqueios} bloqueio(s)
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600">
                        Honeypot invisível, verificação de tempo mínimo, limite de {configSistema.limiteSubmissoesPorMinuto || 10} submissões/min e desafio humano.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!isAdminGeral}
                      onClick={() => handleToggleAdminConfig('protecaoAntiSpamAtiva')}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-60 ${
                        configSistema.protecaoAntiSpamAtiva !== false ? 'bg-indigo-600' : 'bg-gray-300'
                      }`}
                    >
                      <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${configSistema.protecaoAntiSpamAtiva !== false ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </div>

                  {/* Chaves Secretas & Enclave */}
                  <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-emerald-950">Front-end Livre de Chaves Secretas</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200 text-emerald-900">
                          WebCrypto Dinâmico
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-800">
                        Nenhuma chave privada ou palavra-passe secreta está embutida no código-fonte cliente; o enclave AES-256 usa entropia aleatória do dispositivo.
                      </p>
                    </div>
                    <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0" />
                  </div>
                </div>

                {isAdminGeral && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold cursor-pointer shadow-sm"
                    >
                      Guardar Configurações Gerais
                    </button>
                  </div>
                )}
              </form>
            </div>

            {/* 1.5 Senha Individual de Autorização de Despesas dos Fundos da Escola */}
            {podeGerirSenhaDespesas && (
              <ExpensePasswordWidget
                escola={escolaData}
                currentUser={currentUser}
                onUpdated={(escAtualizada) => {
                  setEscolaData(escAtualizada);
                  if (onAtualizarEscola) onAtualizarEscola(escAtualizada);
                }}
                onSuccessMessage={(msg) => notificar(msg)}
              />
            )}

            {/* 1.6 Estado da Versão do Aplicativo & Verificação de Atualizações */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h4 className="text-xs sm:text-sm font-black text-gray-900 flex items-center gap-2">
                  <RefreshCw className={`h-4 w-4 text-blue-600 ${checkingAppUpdate ? 'animate-spin' : ''}`} />
                  <span>Versão do Aplicativo &amp; Atualizações</span>
                </h4>
                <p className="text-[11px] text-gray-600">
                  Versão instalada: <strong className="font-mono">{updateState.currentVersion}</strong>
                  {updateState.updateAvailable && updateState.latestVersion ? ` · Disponível: ${updateState.latestVersion}` : ' · Sistema pronto para trabalhar offline'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={checkingAppUpdate}
                  onClick={handleVerificarAtualizacaoSistema}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  {checkingAppUpdate ? 'A Verificar...' : 'Verificar Atualização'}
                </button>
                {updateState.updateAvailable && (
                  <button
                    type="button"
                    onClick={() => appUpdateService.aplicarAtualizacaoESincronizar()}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black cursor-pointer shadow-xs"
                  >
                    Atualizar Agora
                  </button>
                )}
              </div>
            </div>

            {/* 2. Políticas Legais & Gestão de Consentimento */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-gray-900 flex items-center space-x-2">
                    <Scale className="h-5 w-5 text-indigo-600" />
                    <span>Políticas de Confidencialidade, Privacidade, Termos de Uso &amp; Cookies</span>
                  </h3>
                  <p className="text-xs text-gray-500">
                    Consulte ou reveja os documentos normativos exibidos aos utilizadores e encarregados de educação.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => resetCookieConsentBanner()}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer self-start sm:self-center"
                >
                  Reabrir Banda de Cookies
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => openLegalPolicyModal('confidencialidade')}
                  className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 text-left space-y-1 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-black text-blue-950 block">Política de Confidencialidade</span>
                  <span className="text-[11px] text-blue-800 block">Sigilo escolar, notas, dados de menores e RBAC.</span>
                </button>
                <button
                  type="button"
                  onClick={() => openLegalPolicyModal('privacidade')}
                  className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-left space-y-1 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-black text-emerald-950 block">Política de Privacidade</span>
                  <span className="text-[11px] text-emerald-800 block">Lei n.º 22/11 (Angola), armazenamento e direitos.</span>
                </button>
                <button
                  type="button"
                  onClick={() => openLegalPolicyModal('termos')}
                  className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 text-left space-y-1 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-black text-amber-950 block">Termos e Condições de Uso</span>
                  <span className="text-[11px] text-amber-800 block">Licença, deveres, anti-spam e responsabilidades.</span>
                </button>
                <button
                  type="button"
                  onClick={() => openLegalPolicyModal('cookies')}
                  className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 text-left space-y-1 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-black text-indigo-950 block">Política de Cookies</span>
                  <span className="text-[11px] text-indigo-800 block">Cookies técnicos, IndexedDB e preferências.</span>
                </button>
              </div>
            </div>

            {/* 3. Verificação da Velocidade de Carregamento, SEO, Favicon, Sitemap & Robots.txt */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-gray-900 flex items-center space-x-2">
                    <Sparkles className="h-5 w-5 text-emerald-600" />
                    <span>Diagnóstico de Velocidade de Carregamento &amp; SEO</span>
                  </h3>
                  <p className="text-xs text-gray-500">
                    Métricas reais da Performance API, carregamento modular lazy-loading, Favicon, <code>robots.txt</code> e <code>sitemap.xml</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPerfMetrics(measureLoadingPerformance());
                    setAntiSpamStats(antiSpamService.obterEstatisticasAntiSpam());
                    notificar('Diagnóstico de velocidade de carregamento atualizado.');
                  }}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer self-start sm:self-center"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Verificar Velocidade Agora</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">Classificação Geral</span>
                  <p className="text-base font-black text-emerald-700 mt-0.5">{perfMetrics.classificacao}</p>
                  <span className="text-[10px] text-slate-500">Atualizado às {perfMetrics.verificadoEm}</span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">Carregamento Total / FCP</span>
                  <p className="text-base font-black text-slate-900 mt-0.5">{perfMetrics.loadTotalMs} ms</p>
                  <span className="text-[10px] text-slate-500">
                    FCP: {perfMetrics.fcpMs !== null ? `${perfMetrics.fcpMs} ms` : 'Disponível no arranque'}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">TTFB / DOM Interativo</span>
                  <p className="text-base font-black text-slate-900 mt-0.5">{perfMetrics.ttfbMs} ms / {perfMetrics.domInteractiveMs} ms</p>
                  <span className="text-[10px] text-slate-500">{perfMetrics.recursosCarregados} recursos ({perfMetrics.tamanhoTransferidoKB} KB)</span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">SEO, Favicon &amp; PWA</span>
                  <p className="text-xs font-black text-slate-900 mt-1">
                    robots.txt: {seoCheckStatus.robotsOk ? 'OK' : seoCheckStatus.robotsOk === false ? 'Indisponível' : 'A verificar...'} • sitemap.xml: {seoCheckStatus.sitemapOk ? 'OK' : seoCheckStatus.sitemapOk === false ? 'Indisponível' : 'A verificar...'}
                  </p>
                  <span className="text-[10px] text-slate-500 block mt-0.5">
                    Favicon SVG/PNG/ICO ativo • Code-splitting React.lazy ativo
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================== */}
      {/* ABA 1: BACKUP E RESTAURAÇÃO DE DADOS       */}
      {/* ========================================== */}
      {activeTab === 'backup_restauracao' && (
        <div className="space-y-6">
          {/* Status do Armazenamento */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between gap-3">
              <div className="flex items-center space-x-3">
                <div className="p-3 rounded-xl bg-blue-50 text-blue-700">
                  <HardDrive className="h-6 w-6" />
                </div>
                <div>
                  <span className="text-xs font-bold text-gray-500 uppercase">Armazenamento Offline</span>
                  <p className="text-base font-black text-gray-900">IndexedDB + LocalStorage</p>
                  <span className="text-[11px] text-emerald-700 font-bold">
                    {isStoragePersisted ? 'Persistência Nativa Blindada' : '100% Operacional (Modo Offline-First)'}
                  </span>
                </div>
              </div>
              {isStoragePersisted === false && (
                <button
                  type="button"
                  onClick={handleSolicitarPersistenciaIDB}
                  className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  Blindar
                </button>
              )}
            </div>

            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center space-x-3">
              <div className="p-3 rounded-xl bg-indigo-50 text-indigo-700">
                <Cloud className="h-6 w-6" />
              </div>
              <div>
                <span className="text-xs font-bold text-gray-500 uppercase">Sincronização em Nuvem</span>
                <p className="text-base font-black text-gray-900">Firebase Firestore</p>
                <span className="text-[11px] text-indigo-700 font-bold">
                  {configSistema.ultimaSincronizacao ? new Date(configSistema.ultimaSincronizacao).toLocaleDateString('pt-AO') : 'Ativa'}
                </span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center space-x-3">
              <div className="p-3 rounded-xl bg-amber-50 text-amber-700">
                <Server className="h-6 w-6" />
              </div>
              <div>
                <span className="text-xs font-bold text-gray-500 uppercase">Modo de Operação</span>
                <p className="text-base font-black text-gray-900">
                  {configSistema.modoProducao ? 'Produção Oficial' : 'Demonstração'}
                </p>
                <span className="text-[11px] text-gray-500 font-medium">MED Angola</span>
              </div>
            </div>
          </div>

          {/* Barra de Sincronização de Atualizações da Aplicação (Todos os Navegadores) */}
          <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            updateState.updateAvailable
              ? 'bg-indigo-50 border-indigo-300'
              : 'bg-white border-gray-200 shadow-xs'
          }`}>
            <div className="flex items-center space-x-3">
              <div className={`p-2.5 rounded-xl shrink-0 ${
                updateState.updateAvailable ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}>
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-xs font-black text-gray-900">
                  {updateState.updateAvailable
                    ? `Nova Atualização Pronta para Sincronizar (${updateState.latestVersion || 'PWA'})`
                    : `Atualizações da Aplicação & Cache Multi-Navegador (${updateState.currentVersion})`}
                </h4>
                <p className="text-[11px] text-gray-600 mt-0.5">
                  Sincroniza atualizações em Chrome, Edge, Firefox e Safari preservando 100% dos dados locais em IndexedDB.
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2 shrink-0">
              {updateState.updateAvailable ? (
                <button
                  type="button"
                  onClick={() => appUpdateService.aplicarAtualizacaoESincronizar()}
                  disabled={updateState.updatingNow}
                  className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-sm cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${updateState.updatingNow ? 'animate-spin' : ''}`} />
                  <span>{updateState.updatingNow ? 'A sincronizar...' : 'Sincronizar e Atualizar Agora'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleVerificarAtualizacaoSistema}
                  disabled={checkingAppUpdate}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingAppUpdate ? 'animate-spin' : ''}`} />
                  <span>{checkingAppUpdate ? 'A verificar...' : 'Verificar Atualizações da Aplicação'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Cartões de Ação de Backup Completo, Incremental & Restauração */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 1. Criar Backup Completo */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-center space-x-3 text-blue-700">
                  <Download className="h-6 w-6 shrink-0" />
                  <div>
                    <h3 className="text-base font-bold text-gray-900">
                      {isAdminGeral ? 'Backup Completo do Sistema' : 'Backup Completo da Escola'}
                    </h3>
                    <span className="text-[10px] font-bold uppercase text-blue-700">
                      {isAdminGeral ? 'Rede Nacional 100% Integral + Linha de Base' : 'Instituição 100% Integral + Linha de Base'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {isAdminGeral
                    ? 'Exporta a totalidade do sistema em .JSON (todas as escolas, estudantes, pautas, RH, coordenações, calendários, finanças, documentos, passes e auditoria).'
                    : `Exporta 100% dos dados de ${escola.sigla || escola.nomeOficial} em .JSON (alunos, turmas, coordenações, pautas, finanças, documentos, passes, biblioteca, calendário e ocorrências).`}
                </p>
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-xs text-blue-900 space-y-1">
                  <p className="font-bold">Cobertura Integral (100%):</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                    <li>{alunos.length} Estudantes, biografia, dossiês, faltas e notas</li>
                    <li>{funcionarios.length} Funcionários, atribuições, horários e coordenações</li>
                    <li>Finanças, emolumentos, biblioteca, calendário, passes e dizeres</li>
                  </ul>
                </div>
              </div>
              <button
                onClick={isAdminGeral ? handleExportSistemaJSON : handleExportBackup}
                className="w-full py-3 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-2 shadow-md transition-all cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>{isAdminGeral ? 'Descarregar Backup Completo do Sistema (.json)' : 'Descarregar Backup Completo da Escola (.json)'}</span>
              </button>
            </div>

            {/* 2. Backup Incremental (Delta) */}
            <div className="bg-white rounded-2xl border-2 border-indigo-200 shadow-xs p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center space-x-2.5 text-indigo-700">
                    <Layers className="h-6 w-6 shrink-0" />
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Backup Incremental (Delta)</h3>
                      <span className="text-[10px] font-bold uppercase text-indigo-700">
                        Apenas Alterações · Sequência #{resumoIncremental.sequenciaAtual + 1}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={handleAtualizarResumoIncremental}
                      className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                      title="Recalcular alterações pendentes"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    {resumoIncremental.temCheckpointBase && (
                      <button
                        type="button"
                        onClick={handleReiniciarBaseIncremental}
                        className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Reiniciar linha de base incremental"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-gray-600 leading-relaxed">
                  Gera um ficheiro leve contendo <strong>exclusivamente os registos adicionados, alterados ou eliminados</strong> desde o último backup.
                </p>

                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-indigo-950">
                    <span className="inline-flex items-center space-x-1 font-semibold">
                      <Clock className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Último Ponto Base:</span>
                    </span>
                    <span className="font-bold">
                      {resumoIncremental.ultimoBackupEm
                        ? `${new Date(resumoIncremental.ultimoBackupEm).toLocaleString('pt-AO')} (${resumoIncremental.tipoUltimoBackup === 'COMPLETO' ? 'Completo' : 'Incremental'})`
                        : 'Sem base anterior'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-indigo-200/70 text-center">
                    <div className="bg-white rounded-lg p-1.5 border border-indigo-100">
                      <span className="block text-[10px] text-slate-500 font-semibold">Novos/Alterados</span>
                      <strong className="text-sm font-black text-indigo-800">{resumoIncremental.totalAdicionadosOuAlterados}</strong>
                    </div>
                    <div className="bg-white rounded-lg p-1.5 border border-indigo-100">
                      <span className="block text-[10px] text-slate-500 font-semibold">Eliminados</span>
                      <strong className="text-sm font-black text-rose-700">{resumoIncremental.totalEliminados}</strong>
                    </div>
                    <div className="bg-white rounded-lg p-1.5 border border-indigo-100">
                      <span className="block text-[10px] text-slate-500 font-semibold">Tam. Estimado</span>
                      <strong className="text-sm font-black text-emerald-700">{resumoIncremental.estimativaTamanhoKB} KB</strong>
                    </div>
                  </div>

                  {resumoIncremental.detalhesPorColecao.length > 0 ? (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {resumoIncremental.detalhesPorColecao.slice(0, 6).map((det) => (
                        <span
                          key={det.colecao}
                          className="px-2 py-0.5 bg-white border border-indigo-200 rounded text-[10px] font-bold text-indigo-900"
                        >
                          {det.rotulo}: {det.alterados > 0 ? `+${det.alterados}` : ''}{det.alterados > 0 && det.eliminados > 0 ? ' / ' : ''}{det.eliminados > 0 ? `-${det.eliminados}` : ''}
                        </span>
                      ))}
                      {resumoIncremental.detalhesPorColecao.length > 6 && (
                        <span className="px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                          +{resumoIncremental.detalhesPorColecao.length - 6} módulos
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] font-bold text-emerald-800 flex items-center space-x-1 pt-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>Nenhuma alteração pendente desde o último backup.</span>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportBackupIncremental}
                disabled={
                  resumoIncremental.temCheckpointBase &&
                  resumoIncremental.totalAdicionadosOuAlterados === 0 &&
                  resumoIncremental.totalEliminados === 0
                }
                className="w-full py-3 bg-indigo-700 hover:bg-indigo-800 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-2 shadow-md transition-all cursor-pointer"
              >
                <Layers className="h-4 w-4" />
                <span>
                  {resumoIncremental.temCheckpointBase &&
                  resumoIncremental.totalAdicionadosOuAlterados === 0 &&
                  resumoIncremental.totalEliminados === 0
                    ? 'Sem Alterações Pendentes'
                    : `Descarregar Backup Incremental (#${resumoIncremental.sequenciaAtual + 1})`}
                </span>
              </button>
            </div>

            {/* 3. Restaurar Backup (Completo ou Incremental) */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-center space-x-3 text-emerald-700">
                  <Upload className="h-6 w-6 shrink-0" />
                  <div>
                    <h3 className="text-base font-bold text-gray-900">Restaurar Cópia de Segurança</h3>
                    <span className="text-[10px] font-bold uppercase text-emerald-700">Deteta Completo ou Incremental</span>
                  </div>
                </div>
                <p className="text-xs text-gray-600 leading-relaxed">
                  Importe um ficheiro <strong>Completo</strong> (substitui o estado integral) ou um ficheiro <strong>Incremental</strong> (aplica apenas as atualizações e eliminações mantendo os restantes dados intactos).
                </p>

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  <div className="flex items-center space-x-2">
                    <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                    <span className="font-bold">Ordem Recomendada:</span>
                  </div>
                  <p className="text-[11px] mt-1">
                    Para recuperação total a partir de backups incrementais, restaure primeiro o último Backup Completo e depois os incrementais pela ordem da sequência (#001, #002...).
                  </p>
                </div>
              </div>

              <label className="w-full py-3 bg-emerald-50 hover:bg-emerald-100 border-2 border-dashed border-emerald-600 text-emerald-800 rounded-xl text-xs font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer">
                <Upload className="h-4 w-4" />
                <span>Selecionar Backup Completo ou Incremental (.json)</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* ================================================================= */}
          {/* BACKUP PERIÓDICO AUTOMÁTICO NO INDEXEDDB & DOWNLOADS AGENDADOS     */}
          {/* ================================================================= */}
          <div className="bg-white rounded-2xl border-2 border-blue-200 p-6 shadow-xs space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100 pb-4">
              <div>
                <div className="inline-flex items-center space-x-2 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-black uppercase mb-1">
                  <HardDrive className="h-3 w-3" />
                  <span>IndexedDB Blindado • Agendamento Automático</span>
                </div>
                <h3 className="text-base font-black text-gray-900">
                  Backup Periódico em IndexedDB &amp; Downloads Automáticos Agendados
                </h3>
                <p className="text-xs text-gray-600 mt-0.5">
                  Cria automaticamente snapshots completos dos dados educacionais no navegador e permite agendar downloads de segurança em ficheiro .json.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCriarSnapshotIDBAgora}
                  disabled={creatingSnapshotIDB}
                  className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${creatingSnapshotIDB ? 'animate-spin' : ''}`} />
                  <span>{creatingSnapshotIDB ? 'A gravar...' : 'Criar Snapshot IndexedDB Agora'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDispararAutoDownloadAgora}
                  disabled={creatingSnapshotIDB}
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Executar Download Agora</span>
                </button>
              </div>
            </div>

            {/* Painel de Configuração: Snapshots IDB + Auto-Download */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              {/* Esquerda: Snapshots Periódicos IndexedDB */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="font-black text-slate-900">Snapshots Periódicos no IndexedDB</h4>
                    <p className="text-[11px] text-slate-500">Salva cópias locais automáticas quando há alterações nos dados.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAtualizarPeriodicConfig({ ativado: !periodicConfig.ativado })}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                      periodicConfig.ativado
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-300 text-slate-700'
                    }`}
                  >
                    {periodicConfig.ativado ? 'Ativado' : 'Desativado'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Frequência do Snapshot</label>
                    <select
                      value={periodicConfig.intervaloSnapshotMinutos}
                      onChange={(e) => handleAtualizarPeriodicConfig({ intervaloSnapshotMinutos: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs font-semibold"
                    >
                      <option value={5}>A cada 5 minutos</option>
                      <option value={15}>A cada 15 minutos</option>
                      <option value={30}>A cada 30 minutos</option>
                      <option value={60}>A cada 1 hora</option>
                      <option value={240}>A cada 4 horas</option>
                      <option value={720}>A cada 12 horas</option>
                      <option value={1440}>A cada 24 horas</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Snapshots Retidos</label>
                    <select
                      value={periodicConfig.maxSnapshotsRetidos}
                      onChange={(e) => handleAtualizarPeriodicConfig({ maxSnapshotsRetidos: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs font-semibold"
                    >
                      <option value={10}>Últimos 10 snapshots</option>
                      <option value={20}>Últimos 20 snapshots</option>
                      <option value={30}>Últimos 30 snapshots</option>
                      <option value={50}>Últimos 50 snapshots</option>
                    </select>
                  </div>
                </div>

                <div className="text-[11px] text-slate-600 flex items-center justify-between pt-1 border-t border-slate-200/70">
                  <span>Último snapshot gravado:</span>
                  <strong className="text-slate-900">
                    {periodicConfig.ultimoSnapshotEm
                      ? new Date(periodicConfig.ultimoSnapshotEm).toLocaleString('pt-AO')
                      : 'Nenhum ainda'}
                  </strong>
                </div>
              </div>

              {/* Direita: Downloads Automáticos Agendados */}
              <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="font-black text-emerald-950">Downloads Automáticos Agendados (.JSON)</h4>
                    <p className="text-[11px] text-emerald-800">Descarrega periodicamente um ficheiro JSON para a pasta de Downloads.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAtualizarPeriodicConfig({ autoDownloadAtivado: !periodicConfig.autoDownloadAtivado })}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                      periodicConfig.autoDownloadAtivado
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-300 text-slate-700'
                    }`}
                  >
                    {periodicConfig.autoDownloadAtivado ? 'Agendado' : 'Inativo'}
                  </button>
                </div>

                <div>
                  <label className="block font-bold text-emerald-950 mb-1">Intervalo de Download Automático</label>
                  <select
                    value={periodicConfig.intervaloAutoDownloadHoras}
                    onChange={(e) => handleAtualizarPeriodicConfig({ intervaloAutoDownloadHoras: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 border border-emerald-300 rounded-lg bg-white text-xs font-semibold"
                  >
                    <option value={1}>A cada 1 hora</option>
                    <option value={6}>A cada 6 horas</option>
                    <option value={12}>A cada 12 horas</option>
                    <option value={24}>Diariamente (24 horas)</option>
                    <option value={168}>Semanalmente (7 dias)</option>
                  </select>
                </div>

                <div className="text-[11px] text-emerald-900 flex flex-col gap-0.5 pt-1 border-t border-emerald-200/70">
                  <div className="flex items-center justify-between">
                    <span>Último download automático:</span>
                    <strong>
                      {periodicConfig.ultimoAutoDownloadEm
                        ? new Date(periodicConfig.ultimoAutoDownloadEm).toLocaleString('pt-AO')
                        : 'Ainda não executado'}
                    </strong>
                  </div>
                  {periodicConfig.ultimoAutoDownloadNome && (
                    <span className="text-[10px] text-emerald-700 truncate">
                      Ficheiro: {periodicConfig.ultimoAutoDownloadNome}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Histórico de Snapshots Guardados no IndexedDB */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-gray-900 uppercase tracking-wider">
                  Snapshots Guardados no IndexedDB ({snapshotsIDB.length})
                </h4>
                <button
                  type="button"
                  onClick={carregarDadosSnapshotsIDB}
                  className="text-[11px] font-bold text-blue-700 hover:underline flex items-center space-x-1 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Atualizar Lista</span>
                </button>
              </div>

              {snapshotsIDB.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-xl bg-gray-50/60">
                  Nenhum snapshot registado ainda no IndexedDB. Clique em &quot;Criar Snapshot IndexedDB Agora&quot; ou aguarde o ciclo automático.
                </div>
              ) : (
                <div className="border border-gray-200 rounded-xl overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-gray-50 text-[11px] font-bold text-gray-600 uppercase border-b border-gray-200 sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3">Data / Hora</th>
                        <th className="py-2.5 px-3">Origem</th>
                        <th className="py-2.5 px-3">Escopo / Descrição</th>
                        <th className="py-2.5 px-3">Conteúdo</th>
                        <th className="py-2.5 px-3 text-right">Tamanho</th>
                        <th className="py-2.5 px-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {snapshotsIDB.map((snap) => (
                        <tr key={snap.id} className="hover:bg-blue-50/30">
                          <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-gray-900">
                            {new Date(snap.criadoEm).toLocaleString('pt-AO')}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              snap.origem === 'manual'
                                ? 'bg-blue-100 text-blue-800'
                                : snap.origem === 'pre_atualizacao'
                                ? 'bg-amber-100 text-amber-800'
                                : snap.origem === 'auto_download'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}>
                              {snap.origem === 'manual'
                                ? 'Manual'
                                : snap.origem === 'pre_atualizacao'
                                ? 'Pré-Atualização'
                                : snap.origem === 'auto_download'
                                ? 'Auto-Download'
                                : 'Automático'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 min-w-[200px]">
                            <p className="font-bold text-gray-800 truncate max-w-[260px]">{snap.escolaNome}</p>
                            <p className="text-[11px] text-gray-500 truncate max-w-[260px]">{snap.motivo}</p>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-gray-600">
                            {snap.resumo.alunos} al. • {snap.resumo.funcionarios} func. • {snap.resumo.notas} notas
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-right font-bold text-gray-800 tabular-nums">
                            {(snap.tamanhoBytes / 1024).toFixed(1)} KB
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center space-x-1">
                              <button
                                type="button"
                                onClick={() => handleExportarSnapshotIDB(snap)}
                                className="px-2 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                                title="Exportar este snapshot para ficheiro .json"
                              >
                                Baixar
                              </button>
                              <button
                                type="button"
                                onClick={() => setSnapshotParaRestaurar(snap)}
                                className="px-2 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                                title="Restaurar dados a partir deste snapshot"
                              >
                                Restaurar
                              </button>
                              <button
                                type="button"
                                onClick={() => setSnapshotParaEliminar(snap)}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Eliminar snapshot do IndexedDB"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal inline: Confirmar Restauro de Snapshot IndexedDB */}
            {snapshotParaRestaurar && (
              <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 space-y-4">
                  <div className="flex items-center space-x-2 text-emerald-700">
                    <RotateCcw className="h-6 w-6 shrink-0" />
                    <h3 className="text-base font-black text-gray-900">Restaurar Snapshot do IndexedDB</h3>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Pretende restaurar o snapshot de <strong>{new Date(snapshotParaRestaurar.criadoEm).toLocaleString('pt-AO')}</strong> ({snapshotParaRestaurar.escolaNome})? O sistema gravará automaticamente um snapshot de salvaguarda antes de aplicar o restauro.
                  </p>
                  <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setSnapshotParaRestaurar(null)}
                      disabled={restaurandoSnapshotIDB}
                      className="px-4 py-2 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmarRestaurarSnapshotIDB}
                      disabled={restaurandoSnapshotIDB}
                      className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer disabled:opacity-60"
                    >
                      {restaurandoSnapshotIDB ? 'A restaurar...' : 'Confirmar Restauro'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Modal inline: Confirmar Eliminação de Snapshot IndexedDB */}
            {snapshotParaEliminar && (
              <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 space-y-4">
                  <div className="flex items-center space-x-2 text-rose-600">
                    <AlertTriangle className="h-6 w-6 shrink-0" />
                    <h3 className="text-base font-black text-gray-900">Eliminar Snapshot do IndexedDB</h3>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Tem a certeza de que pretende eliminar o snapshot de <strong>{new Date(snapshotParaEliminar.criadoEm).toLocaleString('pt-AO')}</strong>? Esta ação apenas remove esta cópia guardada no navegador.
                  </p>
                  <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setSnapshotParaEliminar(null)}
                      className="px-4 py-2 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmarEliminarSnapshotIDB}
                      className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                    >
                      Confirmar Eliminação
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Módulos de Backup Específico JSON */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-black text-gray-900 flex items-center space-x-2">
                <Database className="h-4 w-4 text-indigo-600" />
                <span>Snapshots & Ficheiros de Backup em JSON (.json)</span>
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Descarregue arquivos estruturados em JSON para cópia offline, migração departamental ou auditoria oficial.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {/* 1. Alunos e Notas */}
              <div className="p-4 rounded-xl border border-blue-100 bg-blue-50/40 hover:bg-blue-50 transition-colors flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">Alunos & Notas</span>
                  <h4 className="text-xs font-bold text-gray-900 mt-2">Alunos com Todas as Notas</h4>
                  <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                    Dados biográficos e todas as notas trimestrais (MAC, NPP, PT, MT), exame e médias finais.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportAlunosNotasJSON}
                  className="mt-3 w-full py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer transition-all"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar JSON</span>
                </button>
              </div>

              {/* 2. Funcionários Completos */}
              <div className="p-4 rounded-xl border border-indigo-100 bg-indigo-50/40 hover:bg-indigo-50 transition-colors flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">Recursos Humanos</span>
                  <h4 className="text-xs font-bold text-gray-900 mt-2">Quadro Completo de RH</h4>
                  <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                    Todos os funcionários com dados civis, profissionais, bancários, acadêmicos e de saúde.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportFuncionariosJSON}
                  className="mt-3 w-full py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer transition-all"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar JSON</span>
                </button>
              </div>

              {/* 3. Pacote Unificado: Funcionários, Alunos e Notas */}
              <div className="p-4 rounded-xl border-2 border-purple-200 bg-purple-50/50 hover:bg-purple-50 transition-colors flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase text-purple-800 bg-purple-100 px-2 py-0.5 rounded-full">
                    {isAdminGeral ? 'Sistema Completo' : 'Dados da Escola'}
                  </span>
                  <h4 className="text-xs font-bold text-gray-900 mt-2">Funcionários, Alunos & Notas</h4>
                  <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                    Exportação unificada completa dos recursos humanos, estudantes e todas as notas em Excel ou JSON.
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleExportFuncionariosAlunosNotasExcel}
                    className="py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1 shadow-xs cursor-pointer transition-all"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportFuncionariosAlunosNotasJSON}
                    className="py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1 shadow-xs cursor-pointer transition-all"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>JSON</span>
                  </button>
                </div>
              </div>

              {/* 4. Escola Completa */}
              <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/40 hover:bg-emerald-50 transition-colors flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">Instituição Ativa</span>
                  <h4 className="text-xs font-bold text-gray-900 mt-2">Escola Completa Selecionada</h4>
                  <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                    Snapshot integral de {escola.sigla || escola.nomeOficial}: turmas, pautas, alunos, finanças e património.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportEscolaJSON}
                  className="mt-3 w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer transition-all"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar JSON</span>
                </button>
              </div>

              {/* 5. Sistema Completo (Exclusivo Admin Geral) */}
              {isAdminGeral && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-black uppercase text-slate-700 bg-slate-200 px-2 py-0.5 rounded-full">Rede Nacional</span>
                    <h4 className="text-xs font-bold text-gray-900 mt-2">Todo o Sistema Completo</h4>
                    <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                      Cópia mestra integral de todas as escolas, utilizadores, parametrizações e auditoria central.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportSistemaJSON}
                    className="mt-3 w-full py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer transition-all"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar JSON</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ABA: INTERRUPTORES & CHAVES DE ATIVAÇÃO / DESATIVAÇÃO    */}
      {/* ======================================================== */}
      {activeTab === 'interruptores_configuracao' && (
        <div className="space-y-6">
          {/* 1. INTERRUPTORES DO ADMINISTRADOR GERAL (MED ANGOLA) */}
          {isAdminGeral && (
            <div className="bg-white rounded-2xl border-2 border-blue-600 shadow-xs p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div className="flex items-center space-x-2.5">
                  <ShieldCheck className="h-6 w-6 text-blue-700" />
                  <div>
                    <h3 className="text-base font-black text-gray-900">
                      Chaves de Controlo do Sistema (Administrador Geral)
                    </h3>
                    <p className="text-xs text-gray-500">
                      Parâmetros ministeriais que afetam todas as instituições da rede de ensino.
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-blue-100 text-blue-800 self-start sm:self-center">
                  Gabinete Ministerial
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* 1. Modo Produção */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Modo de Produção Oficial</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        configSistema.modoProducao ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {configSistema.modoProducao ? 'Ativo' : 'Demonstração'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Quando ativado, os dados são considerados oficiais do Ministério da Educação e sujeitos a auditoria estrita.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAdminConfig('modoProducao')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      configSistema.modoProducao ? 'bg-emerald-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        configSistema.modoProducao ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 2. Sincronização em Nuvem Firebase */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Sincronização em Nuvem em Tempo Real</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        configSistema.sincronizacaoFirebaseAtiva ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {configSistema.sincronizacaoFirebaseAtiva ? 'Ativa' : 'Desativada'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Sincroniza automaticamente alterações locais com a nuvem central do MED.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAdminConfig('sincronizacaoFirebaseAtiva')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      configSistema.sincronizacaoFirebaseAtiva ? 'bg-indigo-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        configSistema.sincronizacaoFirebaseAtiva ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 3. Auditoria Forense Rigorosa */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Auditoria Forense Rigorosa (NIST SP 800-63B)</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        configSistema.modoAuditoriaForense !== false ? 'bg-purple-100 text-purple-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {configSistema.modoAuditoriaForense !== false ? 'Ativa' : 'Desativada'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Registo imutável de todas as consultas, alterações de notas e acessos sensíveis no diário criptográfico.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAdminConfig('modoAuditoriaForense')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      configSistema.modoAuditoriaForense !== false ? 'bg-purple-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        configSistema.modoAuditoriaForense !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 4. Bloqueio Preventivo por 3 Falhas */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Bloqueio Automático por Tentativas Falhadas</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        configSistema.bloqueioPorFalhasLogin !== false ? 'bg-rose-100 text-rose-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {configSistema.bloqueioPorFalhasLogin !== false ? 'Regra 3 Tentativas' : 'Desativado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Suspende temporariamente o login de utilizadores que errem a palavra-passe 3 vezes consecutivas.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAdminConfig('bloqueioPorFalhasLogin')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      configSistema.bloqueioPorFalhasLogin !== false ? 'bg-rose-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        configSistema.bloqueioPorFalhasLogin !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 5. Validação Algorítmica de BI */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Validação Algorítmica de BI Angolano</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        configSistema.validarBIComAlgoritmoNacional ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {configSistema.validarBIComAlgoritmoNacional ? 'Rigoroso' : 'Flexível'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Valida se o formato (9 dígitos + 2 letras + 3 dígitos) e código da província correspondem à DNI de Angola.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAdminConfig('validarBIComAlgoritmoNacional')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      configSistema.validarBIComAlgoritmoNacional ? 'bg-emerald-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        configSistema.validarBIComAlgoritmoNacional ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 6. Criação de Novas Escolas */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Adesão & Criação de Novas Escolas</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        configSistema.permitirAutoRegistoEscolas !== false ? 'bg-blue-100 text-blue-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {configSistema.permitirAutoRegistoEscolas !== false ? 'Permitido' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Permite cadastrar novas instituições públicas ou público-privadas na rede nacional do sistema.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAdminConfig('permitirAutoRegistoEscolas')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      configSistema.permitirAutoRegistoEscolas !== false ? 'bg-blue-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        configSistema.permitirAutoRegistoEscolas !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Ativar / Desativar Módulos Globais da Plataforma */}
              <div className="pt-4 border-t border-gray-100 space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-blue-900">
                  Ativar / Desativar Funcionalidades Globais na Rede
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {([
                    { key: 'moduloFinanceiroGlobalAtivo', label: 'Finanças & Cobranças', desc: 'Propinas, emolumentos, despesas e relatórios financeiros.' },
                    { key: 'moduloSalariosGlobalAtivo', label: 'Folha Salarial', desc: 'Processamento e pagamento de salários dos funcionários.' },
                    { key: 'moduloPassesGlobalAtivo', label: 'Passes Escolares', desc: 'Emissão de passes de alunos e funcionários com QR.' },
                    { key: 'moduloBibliotecaGlobalAtivo', label: 'Biblioteca Digital', desc: 'Acervo de manuais PDF e recursos didáticos.' },
                    { key: 'moduloRelatoriosEstatisticasGlobalAtivo', label: 'Relatórios & Estatísticas', desc: 'Painéis comparativos, gráficos e mapas MED.' },
                    { key: 'portalEncarregadosGlobalAtivo', label: 'Portal do Encarregado', desc: 'Consulta de notas e boletins pelos encarregados.' }
                  ] as const).map((item) => {
                    const ativo = configSistema[item.key] !== false;
                    return (
                      <div key={item.key} className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-gray-900">{item.label}</span>
                            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${ativo ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}>
                              {ativo ? 'Ativo' : 'Desativado'}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-600">{item.desc}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleAdminConfig(item.key)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                            ativo ? 'bg-blue-600' : 'bg-gray-300'
                          }`}
                        >
                          <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${ativo ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 2. INTERRUPTORES DO DIRETOR GERAL DA ESCOLA */}
          {isDiretorGeral && (
            <div className="bg-white rounded-2xl border-2 border-emerald-600 shadow-xs p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div className="flex items-center space-x-2.5">
                  <Building2 className="h-6 w-6 text-emerald-700" />
                  <div>
                    <h3 className="text-base font-black text-gray-900">
                      Chaves de Controlo da Escola ({escola.nomeOficial})
                    </h3>
                    <p className="text-xs text-gray-500">
                      Interruptores de autonomia do Diretor Geral para gestão académica, notas, passes e secretaria.
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-100 text-emerald-800 self-start sm:self-center">
                  Gabinete da Direção
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* 1. Matrículas e Confirmações Abertas */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Período de Matrículas & Confirmações</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        escolaData.matriculasAbertas !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {escolaData.matriculasAbertas !== false ? 'Aberto' : 'Encerrado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Permite que a Secretaria Escolar inscreva novos alunos ou confirme matrículas do ano lectivo.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleEscolaConfig('matriculasAbertas')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      escolaData.matriculasAbertas !== false ? 'bg-emerald-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        escolaData.matriculasAbertas !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 2. Janela de Lançamento de Notas Aberta */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Janela de Lançamento de Notas (Professores)</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        escolaData.lancamentoNotasAberto !== false ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {escolaData.lancamentoNotasAberto !== false ? 'Desbloqueado' : 'Pautas Bloqueadas'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Quando bloqueado, os professores não podem mais alterar as notas do trimestre sem autorização expressa da Direção.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleEscolaConfig('lancamentoNotasAberto')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      escolaData.lancamentoNotasAberto !== false ? 'bg-blue-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        escolaData.lancamentoNotasAberto !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 3. Solicitação de Alteração de Nota */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Pedidos de Retificação de Nota pelos Docentes</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        escolaData.permitirSolicitacaoAlteracaoNota !== false ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {escolaData.permitirSolicitacaoAlteracaoNota !== false ? 'Permitido' : 'Suspenso'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Habilita o formulário de pedido formal de retificação de notas para apreciação e despacho da Direção.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleEscolaConfig('permitirSolicitacaoAlteracaoNota')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      escolaData.permitirSolicitacaoAlteracaoNota !== false ? 'bg-indigo-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        escolaData.permitirSolicitacaoAlteracaoNota !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 4. Exigir Quitação de Propinas para Certificados */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Exigir Regularização de Propinas para Documentos</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        escolaData.exigirPropinaRegularizadaParaDocumentos ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {escolaData.exigirPropinaRegularizadaParaDocumentos ? 'Exigido' : 'Isento'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Bloqueia a impressão de declarações com notas e certificados caso o aluno possua propinas pendentes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleEscolaConfig('exigirPropinaRegularizadaParaDocumentos')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      escolaData.exigirPropinaRegularizadaParaDocumentos ? 'bg-emerald-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        escolaData.exigirPropinaRegularizadaParaDocumentos ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 5. Emissão de Passes Escolares com QR Code */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Emissão de Passes Escolares com QR Code</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        escolaData.emissaoPassesAtiva !== false ? 'bg-blue-100 text-blue-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {escolaData.emissaoPassesAtiva !== false ? 'Ativa' : 'Desativada'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Habilita o módulo de passes e a inclusão do código QR para validação de autenticidade no portão da instituição.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleEscolaConfig('emissaoPassesAtiva')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      escolaData.emissaoPassesAtiva !== false ? 'bg-blue-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        escolaData.emissaoPassesAtiva !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 6. Módulo Financeiro & Caixa */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Módulo Financeiro & Cobrança de Propinas</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        escolaData.moduloFinanceiroAtivo !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {escolaData.moduloFinanceiroAtivo !== false ? 'Ativo' : 'Desativado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Ativa a emissão de recibos e controlo financeiro pelo Subdirector Administrativo e Secretaria.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleEscolaConfig('moduloFinanceiroAtivo')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      escolaData.moduloFinanceiroAtivo !== false ? 'bg-emerald-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        escolaData.moduloFinanceiroAtivo !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 7. Prova do Professor (NPP) no Cálculo da Média Trimestral */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Prova do Professor (NPP) no Cálculo da MT</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        escolaData.nppAtivo !== false ? 'bg-blue-100 text-blue-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {escolaData.nppAtivo !== false ? 'MT=(MAC+NPP+NPT)/3' : 'MT=(MAC+NPT)/2'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Define a fórmula oficial de ponderação trimestral para as pautas e boletins da instituição.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleEscolaConfig('nppAtivo')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      escolaData.nppAtivo !== false ? 'bg-blue-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        escolaData.nppAtivo !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 8. Layout Oficial de Impressão dos Boletins */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-xs font-black text-gray-900">Formato Padrão de Boletins de Notas (A4)</span>
                    <p className="text-[11px] text-gray-600">
                      Escolha quantos boletins individuais são organizados por folha A4 (1, 2 ou 4 por folha).
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-white border border-gray-200 rounded-xl shrink-0">
                    {([
                      { id: '1_por_folha', label: '1 por A4' },
                      { id: '2_por_folha', label: '2 por A4' },
                      { id: '4_por_folha', label: '4 por A4' }
                    ] as const).map(opt => {
                      const atual = escolaData.layoutBoletinsPadrao || '4_por_folha';
                      const ativo = atual === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            const at: Escola = { ...escolaData, layoutBoletinsPadrao: opt.id };
                            dbService.salvarEscola(at);
                            setEscolaData(at);
                            if (onAtualizarEscola) onAtualizarEscola(at);
                            notificar(`Formato padrão de boletins definido para: ${opt.label}.`);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            ativo
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 9. Permissão de Cadastro de RH para Subdiretor Pedagógico */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Subdiretor Pedagógico Cadastrar Funcionários</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        escolaData.permitirSubdiretorCadastrarFuncionarios ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {escolaData.permitirSubdiretorCadastrarFuncionarios ? 'Autorizado' : 'Apenas Diretor Geral'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Quando ativado pelo Diretor Geral, permite ao Subdiretor Pedagógico cadastrar, homologar e editar o quadro de professores e funcionários da instituição.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleEscolaConfig('permitirSubdiretorCadastrarFuncionarios')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      escolaData.permitirSubdiretorCadastrarFuncionarios ? 'bg-emerald-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        escolaData.permitirSubdiretorCadastrarFuncionarios ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 9b. Marca d'Água do Logotipo nos Passes Escolares */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Logotipo como Marca d'Água nos Passes</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        (escolaData.usarLogoFundoPasse !== undefined ? escolaData.usarLogoFundoPasse : escolaData.configuracaoPasses?.tipoFundo !== 'solido')
                          ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {(escolaData.usarLogoFundoPasse !== undefined ? escolaData.usarLogoFundoPasse : escolaData.configuracaoPasses?.tipoFundo !== 'solido')
                          ? 'Ativo' : 'Desativado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Exibe ou oculta o logotipo institucional em marca d'água no fundo dos Passes de Estudantes e Funcionários.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleMarcaAguaLogo('passe')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      (escolaData.usarLogoFundoPasse !== undefined ? escolaData.usarLogoFundoPasse : escolaData.configuracaoPasses?.tipoFundo !== 'solido')
                        ? 'bg-indigo-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        (escolaData.usarLogoFundoPasse !== undefined ? escolaData.usarLogoFundoPasse : escolaData.configuracaoPasses?.tipoFundo !== 'solido')
                          ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 9c. Marca d'Água do Logotipo nos Boletins de Notas */}
                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-gray-900">Logotipo como Marca d'Água nos Boletins</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        escolaData.usarLogoFundoBoletim ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {escolaData.usarLogoFundoBoletim ? 'Ativo' : 'Desativado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Aplica o logotipo escolar centrado com transparência suave ao fundo dos boletins trimestrais e anuais.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleMarcaAguaLogo('boletim')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      escolaData.usarLogoFundoBoletim ? 'bg-indigo-600' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        escolaData.usarLogoFundoBoletim ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 10. Ativar / Desativar Funcionalidades e Módulos da Escola */}
                <div className="md:col-span-2 pt-3 border-t border-gray-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-900">
                      Ativar / Desativar Funcionalidades desta Escola
                    </h4>
                    <span className="text-[11px] text-gray-500">Aplicado nos menus de todos os perfis</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {([
                      { key: 'moduloSalariosAtivo', label: 'Salários dos Funcionários', desc: 'Processamento mensal, recibos e relatórios salariais.' },
                      { key: 'moduloHorariosAtivo', label: 'Horários Escolares', desc: 'Grelha de tempos letivos por turma e docente.' },
                      { key: 'moduloAssiduidadeAtivo', label: 'Chamada & Presenças', desc: 'Marcação de faltas de alunos e ponto do pessoal.' },
                      { key: 'moduloAvaliacoesAtivo', label: 'Notas & Provas (MAC)', desc: 'Avaliações contínuas, trimestrais e fiscalização.' },
                      { key: 'moduloDocumentosOficiaisAtivo', label: 'Documentos Oficiais', desc: 'Pautas, boletins, declarações, certificados e termos.' },
                      { key: 'moduloComissaoJuriAtivo', label: 'Comissão de Júri', desc: 'Sessões de deliberação, atas e critérios de júri.' },
                      { key: 'moduloBibliotecaAtivo', label: 'Biblioteca Escolar', desc: 'Manuais, livros digitais e materiais de estudo.' },
                      { key: 'moduloComunicacaoAtivo', label: 'Comunicação Interna', desc: 'Avisos, comunicados e mensagens entre setores.' },
                      { key: 'moduloPatrimonioAtivo', label: 'Património Escolar', desc: 'Inventário de bens, salas e estado de conservação.' },
                      { key: 'moduloPlanoAtividadesAtivo', label: 'Plano de Atividades', desc: 'Agenda de reuniões, supervisão e eventos.' },
                      { key: 'moduloMapaFeriasAtivo', label: 'Mapa de Férias', desc: 'Escala anual de férias de docentes e funcionários.' },
                      { key: 'moduloEstoqueLimpezaAtivo', label: 'Material de Limpeza', desc: 'Controlo de consumíveis e material de higiene.' },
                      { key: 'moduloRelatoriosEstatisticasAtivo', label: 'Relatórios & Estatísticas', desc: 'Mapas analíticos, taxas e comparativos.' },
                      { key: 'permitirBoletimNoPortalEncarregado', label: 'Boletim no Portal', desc: 'Permite aos encarregados consultar boletins online.' }
                    ] as const).map((mod) => {
                      const ativo = escolaData[mod.key] !== false;
                      return (
                        <div key={mod.key} className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 flex items-start justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-black text-gray-900">{mod.label}</span>
                              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${ativo ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}>
                                {ativo ? 'Ativo' : 'Desativado'}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-600">{mod.desc}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleEscolaConfig(mod.key)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                              ativo ? 'bg-emerald-600' : 'bg-gray-300'
                            }`}
                          >
                            <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${ativo ? 'translate-x-5' : 'translate-x-0'}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 10. Configuração de Classes Dependentes nos Certificados de Classes Finais */}
                <div className="md:col-span-2 p-5 rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-indigo-200/70 pb-3">
                    <div>
                      <div className="flex items-center space-x-2">
                        <GraduationCap className="w-5 h-5 text-indigo-700" />
                        <span className="text-sm font-black text-indigo-950">
                          Classes e Notas que Entram nos Certificados das Classes Finais
                        </span>
                      </div>
                      <p className="text-[11px] text-indigo-800 mt-0.5">
                        Escolha quais classes anteriores integram a grelha de classificações de cada certificado final (ex.: na 6ª Classe incluir 2ª, 4ª e 6ª Classe). As disciplinas de todas as classes selecionadas são unificadas automaticamente sem repetição.
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1 p-1 bg-white border border-indigo-200 rounded-xl shrink-0">
                      {(['6ª', '9ª', '12ª', '13ª'] as const).map(clsFinal => (
                        <button
                          key={`cert-tab-${clsFinal}`}
                          type="button"
                          onClick={() => setCertConfigClasseAlvo(clsFinal)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                            certConfigClasseAlvo === clsFinal
                              ? 'bg-indigo-700 text-white shadow-xs'
                              : 'text-indigo-900 hover:bg-indigo-50'
                          }`}
                        >
                          Certificado {clsFinal}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-gray-800">
                      Classes selecionadas para o Certificado da <strong className="text-indigo-800">{certConfigClasseAlvo} Classe</strong>:{' '}
                      <span className="text-indigo-700">{classesIncluidasCertAtual.join(' • ')}</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {certConfigClasseAlvo === '6ª' && (
                        <>
                          <button
                            type="button"
                            onClick={() => salvarClassesCertificadoFinal('6ª', ['2ª', '4ª', '6ª'])}
                            className="px-2.5 py-1 bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-900 rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Modelo Ciclos (2ª, 4ª, 6ª)
                          </button>
                          <button
                            type="button"
                            onClick={() => salvarClassesCertificadoFinal('6ª', ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª'])}
                            className="px-2.5 py-1 bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-900 rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            1ª à 6ª Classe
                          </button>
                        </>
                      )}
                      {certConfigClasseAlvo === '9ª' && (
                        <button
                          type="button"
                          onClick={() => salvarClassesCertificadoFinal('9ª', ['7ª', '8ª', '9ª'])}
                          className="px-2.5 py-1 bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-900 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Modelo Iº Ciclo (7ª, 8ª, 9ª)
                        </button>
                      )}
                      {certConfigClasseAlvo === '12ª' && (
                        <button
                          type="button"
                          onClick={() => salvarClassesCertificadoFinal('12ª', ['10ª', '11ª', '12ª'])}
                          className="px-2.5 py-1 bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-900 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Modelo IIº Ciclo (10ª, 11ª, 12ª)
                        </button>
                      )}
                      {certConfigClasseAlvo === '13ª' && (
                        <button
                          type="button"
                          onClick={() => salvarClassesCertificadoFinal('13ª', ['10ª', '11ª', '12ª', '13ª'])}
                          className="px-2.5 py-1 bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-900 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Modelo Técnico (10ª à 13ª)
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
                    {(['1ª', '2ª', '3ª', '4ª', '5ª', '6ª', '7ª', '8ª', '9ª', '10ª', '11ª', '12ª', '13ª'] as const).map(cls => {
                      const ativa = classesIncluidasCertAtual.includes(cls);
                      return (
                        <label
                          key={`cert-cls-${cls}`}
                          className={`flex items-center justify-center space-x-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                            ativa
                              ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
                              : 'bg-white text-gray-700 border-gray-200 hover:bg-indigo-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={ativa}
                            onChange={() => {
                              const ja = classesIncluidasCertAtual.includes(cls);
                              if (ja && classesIncluidasCertAtual.length === 1) return;
                              const proximas = ja
                                ? classesIncluidasCertAtual.filter(x => x !== cls)
                                : [...classesIncluidasCertAtual, cls];
                              salvarClassesCertificadoFinal(certConfigClasseAlvo, proximas);
                            }}
                            className="sr-only"
                          />
                          <span>{cls} Classe</span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="bg-white rounded-xl border border-indigo-200 p-3 space-y-1.5">
                    <div className="text-[11px] font-black text-indigo-950 flex items-center justify-between">
                      <span>Disciplinas Unificadas (Sem Repetição) para {certConfigClasseAlvo} Classe</span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px]">
                        {disciplinasPreviewCertConfig.length} disciplina(s)
                      </span>
                    </div>
                    {disciplinasPreviewCertConfig.length === 0 ? (
                      <p className="text-[11px] text-gray-500 italic">
                        Nenhuma disciplina cadastrada para as classes selecionadas — serão carregadas as do currículo oficial angolano ao gerar o certificado.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {disciplinasPreviewCertConfig.map(nomeDisc => (
                          <span
                            key={`prev-disc-${nomeDisc}`}
                            className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded-md text-[11px] font-semibold text-gray-800"
                          >
                            {nomeDisc}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* ABA 2: INSÍGNIA NACIONAL & PARÂMETROS (ADMIN GERAL)      */}
      {/* ======================================================== */}
      {activeTab === 'configuracoes_globais' && isAdminGeral && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-gray-900">
                Insígnia da República de Angola & Identidade Documental
              </h3>
              <p className="text-xs text-gray-500">
                A insígnia carregada fica gravada permanentemente em nuvem e offline logo após a seleção (sem necessidade de clicar em guardar).
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold shrink-0">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              {insigniaPreview ? 'Insígnia Personalizada Permanente' : 'Insígnia Oficial Padrão'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Preview Documental da Insígnia */}
            <div className="md:col-span-5 bg-slate-50 border-2 border-slate-200 rounded-2xl p-6 text-center space-y-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Pré-visualização nos Documentos Oficiais
              </span>

              {/* Insígnia Centralizada */}
              <div className="flex justify-center my-2">
                {insigniaPreview && insigniaPreview.trim() !== '' ? (
                  <img
                    src={insigniaPreview}
                    alt="Insígnia da República de Angola"
                    className="h-20 w-20 object-contain mx-auto"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <InsigniaAngola size={72} />
                )}
              </div>

              {/* Texto Oficial Centralizado abaixo da insígnia */}
              <div className="space-y-0.5 border-t border-slate-200 pt-3">
                <p className="text-sm font-black uppercase tracking-widest text-slate-900">
                  REPÚBLICA DE ANGOLA
                </p>
                <p className="text-xs font-bold uppercase text-slate-600">
                  MINISTÉRIO DA EDUCAÇÃO
                </p>
                <p className="text-xs font-semibold text-slate-800">
                  {escola.nomeOficial}
                </p>
              </div>

              <p className="text-[10px] text-slate-400 italic">
                Renderizada automaticamente e preservada em cache local, IndexedDB e Firestore.
              </p>
            </div>

            {/* Controlo de Seleção da Insígnia */}
            <div className="md:col-span-7 space-y-4">
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-blue-900 flex items-center space-x-1.5">
                    <ImageIcon className="h-4 w-4 text-blue-600" />
                    <span>Carregar Insígnia do Dispositivo</span>
                  </h4>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                    Guarda e sincroniza ao carregar
                  </span>
                </div>
                <p className="text-xs text-blue-800">
                  Selecione a imagem (PNG, SVG ou JPG). O sistema grava permanentemente e sincroniza no mesmo instante, mantendo-a ativa até que seja substituída ou restaurada.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center space-x-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-sm">
                    <Upload className="h-4 w-4" />
                    <span>Selecionar e Aplicar Automaticamente</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleInsigniaUpload}
                      className="hidden"
                    />
                  </label>

                  {insigniaPreview && (
                    <button
                      type="button"
                      onClick={handleRestaurarInsigniaPadrao}
                      className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                    >
                      Restaurar Insígnia Vetorial Padrão
                    </button>
                  )}
                </div>
              </div>

              {/* Outros Parâmetros Gerais (auto-saved on blur & submit) */}
              <form onSubmit={handleSalvarConfigSistema} className="pt-4 border-t border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                    Parâmetros de Identificação do Sistema
                  </h4>
                  <span className="text-[10px] text-gray-500 font-semibold">Auto-gravado ao alterar</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Nome do Sistema</label>
                    <input
                      type="text"
                      value={configSistema.nomeSistema}
                      onChange={(e) => setConfigSistema({ ...configSistema, nomeSistema: e.target.value })}
                      onBlur={() => dbService.salvarConfiguracaoSistema(configSistema)}
                      className="w-full p-2 border border-gray-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Ministério / Órgão</label>
                    <input
                      type="text"
                      value={configSistema.ministerioNome}
                      onChange={(e) => setConfigSistema({ ...configSistema, ministerioNome: e.target.value })}
                      onBlur={() => dbService.salvarConfiguracaoSistema(configSistema)}
                      className="w-full p-2 border border-gray-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* ABA 3: LOGOTIPO, MARCA D'ÁGUA & ASSINATURAS DA DIREÇÃO (DIRETOR)     */}
      {/* ==================================================================== */}
      {activeTab === 'logotipo_escola' && isDiretorGeral && (
        <div className="space-y-6">
          {/* Bloco A: Logotipo & Marca d'Água */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Logotipo da Escola & Marca d'Água ({escola.nomeOficial})
                </h3>
                <p className="text-xs text-gray-500">
                  Carregamento com gravação automática imediata. Ative ou desative o uso do logotipo como marca d'água de fundo nos passes escolares e boletins.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold shrink-0">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Gravação Automática Ativa
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Preview */}
              <div className="md:col-span-4 bg-slate-50 border-2 border-indigo-200 rounded-2xl p-5 text-center space-y-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block">
                  Pré-visualização do Logotipo
                </span>
                <div className="flex justify-center">
                  {logotipoPreview && logotipoPreview.trim() !== '' ? (
                    <img
                      src={logotipoPreview}
                      alt={`Logotipo da ${escola.nomeOficial}`}
                      className="h-24 w-24 object-contain rounded-xl border border-gray-300 p-1 bg-white shadow-xs"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="h-24 w-24 rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-gray-400 bg-white">
                      <Building2 className="h-8 w-8 text-gray-300" />
                      <span className="text-[9px] mt-1 font-bold">Sem Logotipo</span>
                    </div>
                  )}
                </div>
                <div className="space-y-0.5 border-t border-slate-200 pt-2">
                  <p className="text-xs font-bold text-gray-900">{escola.nomeOficial}</p>
                  <p className="text-[10px] text-gray-500">Sigla: {escola.sigla || 'ESC'}</p>
                </div>
              </div>

              {/* Upload & Marca d'Água Controls */}
              <div className="md:col-span-8 space-y-4">
                <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-indigo-950 flex items-center space-x-1.5">
                      <Upload className="h-4 w-4 text-indigo-600" />
                      <span>Selecionar Logotipo Escolar (PNG, JPG ou SVG)</span>
                    </h4>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                      Guarda e sincroniza ao selecionar
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center space-x-2 px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-sm">
                      <Upload className="h-4 w-4" />
                      <span>Selecionar Logotipo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogotipoEscolaUpload}
                        className="hidden"
                      />
                    </label>
                    {logotipoPreview && (
                      <button
                        type="button"
                        onClick={handleRemoverLogotipoEscola}
                        className="px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Remover Logotipo
                      </button>
                    )}
                  </div>
                </div>

                {/* Toggle buttons for Watermark */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-black text-gray-900">Fundo nos Passes Escolares</p>
                      <p className="text-[11px] text-gray-600">Usar logotipo em marca d'água no passe de alunos e funcionários.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleMarcaAguaLogo('passe')}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        (escolaData.usarLogoFundoPasse !== undefined ? escolaData.usarLogoFundoPasse : escolaData.configuracaoPasses?.tipoFundo !== 'solido')
                          ? 'bg-indigo-600' : 'bg-gray-300'
                      }`}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                        (escolaData.usarLogoFundoPasse !== undefined ? escolaData.usarLogoFundoPasse : escolaData.configuracaoPasses?.tipoFundo !== 'solido')
                          ? 'translate-x-5' : 'translate-x-0'
                      }`} />
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-black text-gray-900">Fundo nos Boletins de Notas</p>
                      <p className="text-[11px] text-gray-600">Usar logotipo como marca d'água centralizada no boletim.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleMarcaAguaLogo('boletim')}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        escolaData.usarLogoFundoBoletim ? 'bg-indigo-600' : 'bg-gray-300'
                      }`}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                        escolaData.usarLogoFundoBoletim ? 'translate-x-5' : 'translate-x-0'
                      }`} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bloco B: Assinaturas Oficiais da Direção e Posicionamento Real Sobre o Cargo */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <PenTool className="h-4 w-4 text-indigo-600" />
                  <span>Assinaturas Oficiais da Direção (Sobrepostas ao Cargo)</span>
                </h3>
                <p className="text-xs text-gray-500">
                  Carregue assinaturas (recomendado PNG com fundo transparente). Nos documentos habilitados, a assinatura será impressa <strong>à frente / sobre o cargo</strong> do assinante, como uma rubrica real.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {([
                {
                  key: 'assinaturaDiretorUrl' as const,
                  cfgKey: 'assinaturaDiretorConfig' as const,
                  label: 'Diretor Geral',
                  cargoTexto: 'O Director',
                  nomeTexto: escolaData.diretorGeralNome || 'Diretor(a) Geral',
                  url: escolaData.assinaturaDiretorUrl,
                  cfg: escolaData.assinaturaDiretorConfig
                },
                {
                  key: 'assinaturaSubdiretorPedagogicoUrl' as const,
                  cfgKey: 'assinaturaSubdiretorPedagogicoConfig' as const,
                  label: 'Subdiretor Pedagógico',
                  cargoTexto: 'O Subdirector Pedagógico',
                  nomeTexto: escolaData.subdiretorPedagogicoNome || 'Subdiretor(a) Pedagógico(a)',
                  url: escolaData.assinaturaSubdiretorPedagogicoUrl,
                  cfg: escolaData.assinaturaSubdiretorPedagogicoConfig
                },
                {
                  key: 'assinaturaSubdiretorAdministrativoUrl' as const,
                  cfgKey: 'assinaturaSubdiretorAdministrativoConfig' as const,
                  label: 'Subdiretor Administrativo',
                  cargoTexto: 'O Subdirector Administrativo',
                  nomeTexto: escolaData.subdiretorAdministrativoNome || escolaData.subdirectorAdministrativoNome || 'Subdiretor(a) Administrativo(a)',
                  url: escolaData.assinaturaSubdiretorAdministrativoUrl,
                  cfg: escolaData.assinaturaSubdiretorAdministrativoConfig
                }
              ]).map((sig) => {
                const logoNorm = (escolaData.logotipoUrl || (escolaData as { logotipo?: string }).logotipo || '').trim();
                const urlTrim = (sig.url || '').trim();
                const urlValida = urlTrim && urlTrim !== logoNorm && urlTrim !== '__idb_media__' && urlTrim !== '[CHUNKED]' ? urlTrim : '';
                const { style: previewImgStyle } = calcularEstiloAssinatura(sig.cfg, false);
                return (
                  <div key={sig.key} className="p-4 rounded-2xl border border-gray-200 bg-slate-50/70 space-y-3 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-gray-900">{sig.label}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${urlValida ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-600'}`}>
                          {urlValida ? 'Carregada' : 'Sem assinatura'}
                        </span>
                      </div>

                      {/* Pré-visualização Real: Assinatura à frente do cargo */}
                      <div className="bg-white border border-slate-200 rounded-xl p-5 text-center overflow-hidden min-h-[120px] flex items-center justify-center">
                        <div className="relative inline-flex flex-col items-center justify-center min-w-[170px] py-3 overflow-visible">
                          <p className="text-[11px] font-bold text-gray-900 relative z-0">{sig.cargoTexto}</p>
                          <div className="w-40 border-b border-gray-800 mt-5 relative z-0" />
                          <p className="text-[11px] font-bold text-gray-900 mt-1 relative z-0">{sig.nomeTexto}</p>
                          {urlValida && (
                            <img
                              src={urlValida}
                              alt={`Assinatura ${sig.label}`}
                              style={previewImgStyle}
                              className="pointer-events-none absolute object-contain z-10"
                              referrerPolicy="no-referrer"
                            />
                          )}
                        </div>
                      </div>

                      {urlValida && (
                        <div className="bg-white border border-slate-200 rounded-xl p-3">
                          <SignatureAdjustmentControls
                            value={sig.cfg || {}}
                            onChange={(patch) => handleAjusteAssinaturaCargo(sig.cfgKey, patch)}
                            onOptimizeImage={() => handleOtimizarAssinaturaCargo(sig.key, sig.label, sig.cfg?.corTinta)}
                            otimizando={otimizandoAssinaturaKey === sig.key}
                            accentColor="indigo"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-[11px] font-bold cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{urlValida ? 'Substituir' : 'Carregar Assinatura'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/*"
                          onChange={(e) => handleAssinaturaCargoUpload(sig.key, sig.label, e)}
                          className="hidden"
                        />
                      </label>
                      {urlValida && (
                        <button
                          type="button"
                          onClick={() => handleRemoverAssinaturaCargo(sig.key, sig.label)}
                          className="px-2.5 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-[11px] font-bold cursor-pointer"
                          title="Remover assinatura"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Matriz: Documentos Específicos onde entra cada assinatura */}
            <div className="space-y-3 pt-2 border-t border-gray-100">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-gray-800">
                  Documentos Específicos Onde Entra Cada Assinatura
                </h4>
                <span className="text-[11px] text-gray-500">Alterações gravadas automaticamente</span>
              </div>
              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-gray-200 text-gray-700">
                    <tr>
                      <th className="px-3.5 py-2.5 font-bold">Tipo de Documento Oficial</th>
                      <th className="px-3.5 py-2.5 font-bold text-center">Diretor Geral</th>
                      <th className="px-3.5 py-2.5 font-bold text-center">Subd. Pedagógico</th>
                      <th className="px-3.5 py-2.5 font-bold text-center">Subd. Administrativo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {([
                      { id: 'boletim_oficial' as TipoDocumentoAssinaturaEscola, nome: 'Boletins de Notas', defDir: true, defPed: true, defAdm: false },
                      { id: 'passes_estudante' as TipoDocumentoAssinaturaEscola, nome: 'Passes dos Estudantes', defDir: true, defPed: false, defAdm: false },
                      { id: 'passes_funcionario' as TipoDocumentoAssinaturaEscola, nome: 'Passes dos Funcionários', defDir: true, defPed: false, defAdm: false },
                      { id: 'pautas' as TipoDocumentoAssinaturaEscola, nome: 'Pautas Trimestrais e Finais', defDir: true, defPed: true, defAdm: false },
                      { id: 'certificado' as TipoDocumentoAssinaturaEscola, nome: 'Certificados Finais', defDir: true, defPed: false, defAdm: false },
                      { id: 'declaracao' as TipoDocumentoAssinaturaEscola, nome: 'Declarações de Aproveitamento / Frequência', defDir: true, defPed: false, defAdm: false },
                      { id: 'ficha_presencas' as TipoDocumentoAssinaturaEscola, nome: 'Mapas & Fichas de Presença / Faltas', defDir: true, defPed: true, defAdm: true },
                      { id: 'ficha_funcionario' as TipoDocumentoAssinaturaEscola, nome: 'Fichas & Avaliação de Funcionários', defDir: true, defPed: true, defAdm: true },
                      { id: 'estoque_limpeza' as TipoDocumentoAssinaturaEscola, nome: 'Mapas de Material de Limpeza', defDir: true, defPed: false, defAdm: true },
                      { id: 'despacho_ata_direcao' as TipoDocumentoAssinaturaEscola, nome: 'Despachos, Atas & Comissões', defDir: true, defPed: true, defAdm: true }
                    ]).map((docRow) => {
                      const docCfg = escolaData.assinaturasDocumentosConfig?.[docRow.id] || {};
                      const checkDir = docCfg.diretorGeral !== undefined ? docCfg.diretorGeral : docRow.defDir;
                      const checkPed = docCfg.subdiretorPedagogico !== undefined ? docCfg.subdiretorPedagogico : docRow.defPed;
                      const checkAdm = docCfg.subdiretorAdministrativo !== undefined ? docCfg.subdiretorAdministrativo : docRow.defAdm;
                      return (
                        <tr key={docRow.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5 font-semibold text-gray-800">{docRow.nome}</td>
                          <td className="px-3.5 py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(checkDir)}
                              onChange={() => handleToggleAssinaturaDocumento(docRow.id, 'diretorGeral', docRow.defDir)}
                              className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                          </td>
                          <td className="px-3.5 py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(checkPed)}
                              onChange={() => handleToggleAssinaturaDocumento(docRow.id, 'subdiretorPedagogico', docRow.defPed)}
                              className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                          </td>
                          <td className="px-3.5 py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(checkAdm)}
                              onChange={() => handleToggleAssinaturaDocumento(docRow.id, 'subdiretorAdministrativo', docRow.defAdm)}
                              className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* ABA 4: TRILHA DE AUDITORIA IMUTÁVEL        */}
      {/* ========================================== */}
      {activeTab === 'auditoria' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-gray-900">
                {isAdminGeral
                  ? 'Auditoria Geral do Sistema & Todas as Escolas'
                  : `Registo Imutável de Auditoria — ${escola.nomeOficial}`}
              </h3>
              <p className="text-xs text-gray-500">
                {isAdminGeral
                  ? 'Monitorização forense global de todas as instituições da rede nacional e das operações centrais do sistema'
                  : 'Rastreabilidade forense isolada e exclusiva das operações administrativas e letivas desta instituição'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-gray-400" />
                <input
                  type="text"
                  value={buscaAudit}
                  onChange={(e) => setBuscaAudit(e.target.value)}
                  placeholder="Pesquisar utilizador, ação ou detalhe..."
                  className="pl-8 pr-3 py-1.5 border border-gray-300 rounded-lg text-xs font-medium text-gray-800 focus:ring-2 focus:ring-blue-600 focus:outline-none w-52"
                />
              </div>

              {isAdminGeral && (
                <select
                  value={filtroEscolaAudit}
                  onChange={(e) => setFiltroEscolaAudit(e.target.value)}
                  className="p-2 border border-indigo-300 bg-indigo-50/50 rounded-lg text-xs font-bold text-indigo-950 focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="TODAS">Todas as Escolas & Sistema Global ({logsVisiveis.length})</option>
                  <option value="ADMIN_GLOBAL">Sistema Global (Admin Geral)</option>
                  {todasEscolasSistema.map(esc => (
                    <option key={esc.id} value={esc.id}>
                      {esc.nomeOficial || esc.nome}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={filtroAcao}
                onChange={(e) => setFiltroAcao(e.target.value)}
                className="p-2 border border-gray-300 rounded-lg text-xs font-bold text-gray-800 focus:ring-2 focus:ring-blue-600"
              >
                <option value="TODAS">Todas as Ações</option>
                {isAdminGeral && <option value="APOIO_TECNICO">Ações do Admin Geral (Apoio Técnico)</option>}
                <option value="Autenticação">Autenticação</option>
                <option value="Aluno">Gestão de Alunos</option>
                <option value="Nota">Lançamento de Notas</option>
                <option value="Relatório">Relatórios</option>
                <option value="Coordenação">Coordenações</option>
                <option value="Backup">Backups</option>
                <option value="Financeiro">Financeiro</option>
              </select>

              {isAdminGeral && (
                <button
                  onClick={onLimparLogs}
                  className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center space-x-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Limpar Logs</span>
                </button>
              )}
            </div>
          </div>

          {isAdminGeral && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Total Global Auditado</span>
                <span className="text-lg font-black text-slate-900">{logsVisiveis.length} registos</span>
              </div>
              <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-indigo-700 block">Escolas com Registos</span>
                <span className="text-lg font-black text-indigo-950">
                  {new Set(logsVisiveis.map(l => l.escolaId).filter(id => id && id !== 'ADMIN_GLOBAL' && id !== 'SISTEMA')).size} escolas
                </span>
              </div>
              <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-amber-800 block">Registos Filtrados Atuais</span>
                <span className="text-lg font-black text-amber-950">{logsFiltrados.length} exibidos</span>
              </div>
            </div>
          )}

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-gray-200 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-3">Data / Hora</th>
                  {isAdminGeral && <th className="py-3 px-3">Escola / Âmbito</th>}
                  <th className="py-3 px-3">Utilizador / Papel</th>
                  <th className="py-3 px-3">Ação</th>
                  <th className="py-3 px-3">Detalhes</th>
                  <th className="py-3 px-3 font-mono">Endereço IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {logsFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={isAdminGeral ? 6 : 5} className="py-8 text-center text-gray-500 font-medium">
                      Nenhum registo de auditoria encontrado para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  logsFiltrados.map((log) => {
                    const ehGlobal = !log.escolaId || log.escolaId === 'ADMIN_GLOBAL' || log.escolaId === 'SISTEMA';
                    const escolaLabel = ehGlobal
                      ? 'Sistema Global'
                      : (mapaNomesEscolasAudit.get(log.escolaId) || log.escolaId);
                    return (
                      <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3 font-mono text-gray-600 whitespace-nowrap">
                          {log.dataHora}
                        </td>
                        {isAdminGeral && (
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              ehGlobal
                                ? 'bg-purple-100 text-purple-800 border-purple-200'
                                : 'bg-blue-50 text-blue-800 border-blue-200'
                            }`}>
                              {escolaLabel}
                            </span>
                          </td>
                        )}
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-gray-900">{log.utilizadorNome}</div>
                          <span className="text-[10px] text-blue-700 font-semibold">{log.papel}</span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-800">
                          {log.acao}
                        </td>
                        <td className="py-2.5 px-3 text-gray-600 max-w-md">
                          {log.detalhe?.includes('[APOIO TÉCNICO AUTORIZADO') && (
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-black bg-indigo-100 text-indigo-800 border border-indigo-200 mr-1.5 mb-1">
                              Apoio Técnico DTI
                            </span>
                          )}
                          <span>{log.detalhe}</span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-gray-500 text-[11px]">
                          {log.ip}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ABA: USUÁRIOS, PERFIS & CONTROLO DE ACESSO RBAC         */}
      {/* ======================================================== */}
      {activeTab === 'usuarios_perfis' && (
        <div className="space-y-6">
          {/* Header & Ações */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center space-x-2 text-blue-700">
                <UserCog className="h-6 w-6" />
                <h3 className="text-base font-black text-gray-900">
                  Gestão de Utilizadores, Credenciais & Controlo de Acesso (RBAC)
                </h3>
              </div>
              <p className="text-xs text-gray-500 max-w-2xl leading-relaxed">
                Administração centralizada de credenciais de login, suspensão preventiva de contas, redefinição de palavras-passe e auditoria de papéis oficiais no SKOLA360.
              </p>
            </div>

            <button
              onClick={() => setShowNovoUsuarioModal(true)}
              className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Cadastrar Nova Conta</span>
            </button>
          </div>

          {/* Cartões Estatísticos de Utilizadores */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block">Total de Contas</span>
              <p className="text-2xl font-black text-gray-900 mt-1">{listaUsuarios.length}</p>
              <span className="text-[11px] text-gray-500">Na base de dados oficial</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block">Contas Ativas</span>
              <p className="text-2xl font-black text-emerald-700 mt-1">
                {listaUsuarios.filter(u => u.statusConta !== 'Suspensa').length}
              </p>
              <span className="text-[11px] text-emerald-700 font-bold">Com acesso normal autorizado</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block">Contas Suspensas</span>
              <p className="text-2xl font-black text-rose-700 mt-1">
                {listaUsuarios.filter(u => u.statusConta === 'Suspensa').length}
              </p>
              <span className="text-[11px] text-rose-700 font-bold">Acesso bloqueado</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block">Direção & Coordenação</span>
              <p className="text-2xl font-black text-indigo-700 mt-1">
                {listaUsuarios.filter(u => (isAdminGeral ? ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdirectorAdministrativo', 'CoordenadorPedagogico'] : ['DiretorGeral', 'SubdiretorPedagogico', 'SubdirectorAdministrativo', 'CoordenadorPedagogico']).includes(u.role)).length}
              </p>
              <span className="text-[11px] text-indigo-700 font-bold">Nível executivo</span>
            </div>
          </div>

          {/* Filtros e Busca */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[200px] flex-1">
                <Search className="h-4 w-4 absolute left-3 top-3 text-gray-400" />
                <input
                  type="text"
                  placeholder="Pesquisar por nome, BI, email ou cargo..."
                  value={buscaUsuario}
                  onChange={(e) => setBuscaUsuario(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              <select
                value={filtroRoleUsuario}
                onChange={(e) => setFiltroRoleUsuario(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white"
              >
                <option value="TODOS">Todos os Perfis (RBAC)</option>
                {isAdminGeral && <option value="AdminGeral">Administrador Geral</option>}
                <option value="DiretorGeral">Diretor Geral</option>
                <option value="SubdiretorPedagogico">Subdiretor Pedagógico</option>
                <option value="SubdirectorAdministrativo">Subdirector Administrativo</option>
                <option value="CoordenadorPedagogico">Coordenador Pedagógico</option>
                <option value="CoordenadorTurno">Coordenador de Turno</option>
                <option value="Professor">Professor</option>
                <option value="Secretaria">Secretaria</option>
                <option value="ChefeSecretaria">Chefe de Secretaria</option>
                <option value="AuxiliarLimpeza">Auxiliar de Limpeza</option>
                <option value="Encarregado">Encarregado</option>
              </select>

              <select
                value={filtroStatusUsuario}
                onChange={(e) => setFiltroStatusUsuario(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white"
              >
                <option value="TODOS">Todos os Estados</option>
                <option value="Ativa">Contas Ativas</option>
                <option value="Suspensa">Contas Suspensas</option>
              </select>
            </div>
          </div>

          {/* Tabela de Utilizadores */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-700 font-bold border-b border-gray-200 uppercase text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Utilizador / Identificação</th>
                    <th className="py-3 px-4">Contactos</th>
                    <th className="py-3 px-4">Cargo / Função</th>
                    <th className="py-3 px-4">Perfil RBAC</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Ações de Segurança</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {listaUsuarios
                    .filter(u => {
                      const termo = buscaUsuario.toLowerCase();
                      const matchBusca = u.nomeCompleto.toLowerCase().includes(termo) ||
                        (u.email || '').toLowerCase().includes(termo) ||
                        (u.numeroBI || '').toLowerCase().includes(termo) ||
                        (u.cargo || '').toLowerCase().includes(termo);
                      const matchRole = filtroRoleUsuario === 'TODOS' || u.role === filtroRoleUsuario;
                      const matchStatus = filtroStatusUsuario === 'TODOS' || 
                        (filtroStatusUsuario === 'Ativa' ? u.statusConta !== 'Suspensa' : u.statusConta === 'Suspensa');
                      return matchBusca && matchRole && matchStatus;
                    })
                    .map((usuario) => (
                      <tr key={usuario.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center text-xs shrink-0">
                              {usuario.nomeCompleto.charAt(0)}
                            </div>
                            <div>
                              <span className="font-bold text-gray-900 block">{usuario.nomeCompleto}</span>
                              <span className="text-[11px] text-gray-500 font-mono">{usuario.numeroBI || 'Sem BI'}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-gray-600">
                          <div>{usuario.email}</div>
                          <span className="text-[11px] text-gray-500">{usuario.telefone}</span>
                        </td>

                        <td className="py-3 px-4 text-gray-800 font-medium">
                          {usuario.cargo}
                        </td>

                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                            usuario.role === 'AdminGeral' ? 'bg-purple-100 text-purple-900' :
                            usuario.role === 'DiretorGeral' ? 'bg-blue-100 text-blue-900' :
                            usuario.role === 'SubdiretorPedagogico' || usuario.role === 'CoordenadorPedagogico' ? 'bg-indigo-100 text-indigo-900' :
                            usuario.role === 'Professor' ? 'bg-amber-100 text-amber-900' :
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {usuario.role}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center">
                          {(!isAdminGeral && usuario.role === 'AdminGeral') ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500">Protegida</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAlternarStatusUsuario(usuario)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-all ${
                                usuario.statusConta === 'Suspensa'
                                  ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                                  : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              }`}
                            >
                              {usuario.statusConta === 'Suspensa' ? 'Suspensa' : 'Ativa'}
                            </button>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          {(!isAdminGeral && usuario.role === 'AdminGeral') ? null : (
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                onClick={() => {
                                  setUsuarioParaRedefinir(usuario);
                                  setNovaSenhaInput('');
                                }}
                                className="px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-[11px] font-bold flex items-center space-x-1 transition-all cursor-pointer"
                                title="Redefinir Senha de Acesso"
                              >
                                <Key className="h-3 w-3 text-amber-600" />
                                <span>Senha</span>
                              </button>

                              <button
                                onClick={() => handleAlternarStatusUsuario(usuario)}
                                className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                  usuario.statusConta === 'Suspensa'
                                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                }`}
                                title={usuario.statusConta === 'Suspensa' ? 'Reativar Conta' : 'Suspender Acesso'}
                              >
                                {usuario.statusConta === 'Suspensa' ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                              </button>

                              {(isAdminGeral || isDiretorGeral) && usuario.id !== currentUser.id && usuario.role !== 'AdminGeral' && (
                                <button
                                  onClick={() => setUsuarioParaEliminar(usuario)}
                                  className="p-1.5 rounded-lg text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 transition-all cursor-pointer"
                                  title="Eliminar Utilizador do Sistema e do Firebase"
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Matriz Interativa de Permissões RBAC (Padrão MED) */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
            <div className="flex items-center space-x-2 text-slate-800">
              <ShieldCheck className="h-5 w-5 text-blue-700" />
              <h4 className="text-sm font-black text-gray-900">
                Matriz de Permissões e Controlo de Acesso Baseado em Papéis (RBAC - MED Angola)
              </h4>
            </div>
            <p className="text-xs text-gray-500">
              Mapeamento regulamentar das prerrogativas concedidas a cada função no Sistema de Gestão Escolar:
            </p>

            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-white font-bold text-[10px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Módulo / Função</th>
                    <th className="py-2.5 px-3 text-center">Admin Geral</th>
                    <th className="py-2.5 px-3 text-center">Diretor Geral</th>
                    <th className="py-2.5 px-3 text-center">Sub. Pedagógico</th>
                    <th className="py-2.5 px-3 text-center">Sub. Administ.</th>
                    <th className="py-2.5 px-3 text-center">Professor</th>
                    <th className="py-2.5 px-3 text-center">Secretaria</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-[11px]">
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-gray-900">Gestão de Turmas e Disciplinas</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Total</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Total</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Total</td>
                    <td className="py-2 px-3 text-center text-gray-400">Consulta</td>
                    <td className="py-2 px-3 text-center text-gray-400">Atribuídas</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Edição</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-gray-900">Lançamento de Notas MAC / Trimestres</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Auditoria</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Homologação</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Homologação</td>
                    <td className="py-2 px-3 text-center text-gray-400">-</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Lançamento</td>
                    <td className="py-2 px-3 text-center text-gray-400">Consulta</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-gray-900">Comissões de Júri & Deliberações</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Supervisão</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Presidente</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Vogal/Coord.</td>
                    <td className="py-2 px-3 text-center text-gray-400">Membro</td>
                    <td className="py-2 px-3 text-center text-blue-600 font-bold">Membro Júri</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Apoio/Secret.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-gray-900">Pautas, Boletins e Certificados</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Total</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Assinatura</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Visto</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Visto</td>
                    <td className="py-2 px-3 text-center text-blue-600 font-bold">Pautas Turma</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Emissão</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-gray-900">Livro de Ponto & Assiduidade Docente</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Auditoria</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Assinatura</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Assinatura</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Assinatura</td>
                    <td className="py-2 px-3 text-center text-gray-400">Consulta</td>
                    <td className="py-2 px-3 text-center text-gray-400">-</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-gray-900">Caixa, Propinas & Gestão Financeira</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Auditoria</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Supervisão</td>
                    <td className="py-2 px-3 text-center text-gray-400">-</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Gestão Caixa</td>
                    <td className="py-2 px-3 text-center text-gray-400">-</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Recebimento</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-gray-900">Segurança, Backups & Auditoria Forense</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Total</td>
                    <td className="py-2 px-3 text-center text-emerald-600 font-bold">Escola</td>
                    <td className="py-2 px-3 text-center text-gray-400">-</td>
                    <td className="py-2 px-3 text-center text-gray-400">-</td>
                    <td className="py-2 px-3 text-center text-gray-400">-</td>
                    <td className="py-2 px-3 text-center text-gray-400">-</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* MODAL REDEFINIR SENHA */}
          {usuarioParaRedefinir && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl p-6 space-y-4 animate-in zoom-in-95">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <div className="flex items-center space-x-2">
                    <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
                      <Key className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-gray-900">Redefinir Palavra-Passe</h3>
                      <p className="text-xs text-gray-500">{usuarioParaRedefinir.nomeCompleto}</p>
                    </div>
                  </div>
                  <button onClick={() => setUsuarioParaRedefinir(null)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <form onSubmit={handleSalvarRedefinicaoSenha} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Nova Palavra-Passe *</label>
                    <input
                      type="text"
                      required
                      placeholder="Introduza a nova palavra-passe"
                      value={novaSenhaInput}
                      onChange={(e) => setNovaSenhaInput(e.target.value)}
                      className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:outline-none font-mono"
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        const aleatoria = `Educa@${Math.floor(1000 + Math.random() * 9000)}!`;
                        setNovaSenhaInput(aleatoria);
                      }}
                      className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Gerar Senha Segura
                    </button>
                    <span className="text-[11px] text-gray-500">Mínimo 6 caracteres</span>
                  </div>

                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px]">
                    A alteração é imediata e será averbada no livro de auditoria forense com o carimbo do operador atual.
                  </div>

                  <div className="flex justify-end space-x-2 pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setUsuarioParaRedefinir(null)}
                      className="px-4 py-2 border border-gray-300 rounded-xl font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl font-bold flex items-center space-x-1 shadow-sm cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Atualizar Senha</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* MODAL ELIMINAR UTILIZADOR */}
          {usuarioParaEliminar && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-red-200 space-y-4 animate-in zoom-in-95">
                <div className="flex items-center space-x-3 pb-3 border-b border-gray-100">
                  <div className="p-2.5 bg-red-100 text-red-700 rounded-xl">
                    <Trash2 className="h-6 w-6 text-red-600" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-gray-900">Eliminar Conta de Utilizador</h3>
                    <p className="text-xs text-red-600 font-semibold">Exclusão Permanente no Sistema e no Firebase</p>
                  </div>
                </div>

                <p className="text-xs text-gray-700 leading-relaxed">
                  Tem a certeza de que deseja eliminar o utilizador <strong>{usuarioParaEliminar.nomeCompleto}</strong> ({usuarioParaEliminar.cargo} - {usuarioParaEliminar.role})?
                </p>

                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 space-y-1">
                  <p>• O acesso ({usuarioParaEliminar.email}) será revogado imediatamente.</p>
                  <p>• O perfil será apagado de todos os dispositivos e do banco de dados na Cloud.</p>
                </div>

                <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setUsuarioParaEliminar(null)}
                    className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmarEliminarUsuario}
                    className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Confirmar Eliminação</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL CADASTRAR NOVO UTILIZADOR */}
          {showNovoUsuarioModal && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl p-6 space-y-4 animate-in zoom-in-95">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <div className="flex items-center space-x-2">
                    <div className="p-2 bg-blue-100 text-blue-800 rounded-xl">
                      <UserCog className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-gray-900">Cadastrar Nova Conta de Acesso</h3>
                      <p className="text-xs text-gray-500">Credenciais e atribuição de papel RBAC</p>
                    </div>
                  </div>
                  <button onClick={() => setShowNovoUsuarioModal(false)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <form onSubmit={handleCriarNovoUsuario} className="space-y-3.5 text-xs">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Nome Completo *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: João Baptista da Silva"
                      value={novoUserNome}
                      onChange={(e) => setNovoUserNome(e.target.value)}
                      className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Número do BI *</label>
                      <input
                        type="text"
                        required
                        placeholder="001928374LA049"
                        value={novoUserBI}
                        onChange={(e) => setNovoUserBI(e.target.value)}
                        className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:outline-none uppercase"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Telefone</label>
                      <input
                        type="text"
                        value={novoUserTelefone}
                        onChange={(e) => setNovoUserTelefone(e.target.value)}
                        className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Correio Eletrónico (Email de Login) *</label>
                    <input
                      type="email"
                      required
                      placeholder="utilizador@escola.gov.ao"
                      value={novoUserEmail}
                      onChange={(e) => setNovoUserEmail(e.target.value)}
                      className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Perfil de Acesso (RBAC) *</label>
                      <select
                        value={novoUserRole}
                        onChange={(e) => {
                          const r = e.target.value as UserRole;
                          setNovoUserRole(r);
                          setNovoUserCargo(
                            r === 'Professor' ? 'Professor' :
                            r === 'DiretorGeral' ? 'Diretor Geral' :
                            r === 'SubdiretorPedagogico' ? 'Subdiretor Pedagógico' :
                            r === 'SubdirectorAdministrativo' ? 'Subdirector Administrativo' :
                            r === 'CoordenadorPedagogico' ? 'Coordenador Pedagógico' :
                            r === 'CoordenadorTurno' ? 'Coordenador de Turno' :
                            r === 'Secretaria' ? 'Técnico de Secretaria' :
                            r === 'AuxiliarLimpeza' ? 'Auxiliar de Limpeza' :
                            r === 'ChefeSecretaria' ? 'Chefe de Secretaria' : 'Encarregado'
                          );
                        }}
                        className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white font-bold"
                      >
                        <option value="Professor">Professor</option>
                        <option value="Secretaria">Secretaria</option>
                        <option value="ChefeSecretaria">Chefe de Secretaria</option>
                        <option value="CoordenadorPedagogico">Coordenador Pedagógico</option>
                        <option value="CoordenadorTurno">Coordenador de Turno</option>
                        <option value="SubdiretorPedagogico">Subdiretor Pedagógico</option>
                        <option value="SubdirectorAdministrativo">Subdirector Administrativo</option>
                        <option value="AuxiliarLimpeza">Auxiliar de Limpeza</option>
                        <option value="DiretorGeral">Diretor Geral</option>
                        {isAdminGeral && <option value="AdminGeral">Administrador Geral</option>}
                        <option value="Encarregado">Encarregado</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Cargo Oficial</label>
                      <input
                        type="text"
                        value={novoUserCargo}
                        onChange={(e) => setNovoUserCargo(e.target.value)}
                        className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Palavra-Passe Inicial *</label>
                    <input
                      type="text"
                      required
                      value={novoUserSenha}
                      onChange={(e) => setNovoUserSenha(e.target.value)}
                      className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:outline-none font-mono"
                    />
                  </div>

                  <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setShowNovoUsuarioModal(false)}
                      className="px-4 py-2 border border-gray-300 rounded-xl font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl font-bold flex items-center space-x-1.5 shadow-sm cursor-pointer"
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>Criar Conta Oficial</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================== */}
      {/* ABA 5: IMPORTAÇÃO E EXPORTAÇÃO EXCEL       */}
      {/* ========================================== */}
      {activeTab === 'excel' && (
        <div className="space-y-6">
          <div className="p-4 bg-emerald-50 border-2 border-emerald-600 rounded-2xl flex items-start space-x-3">
            <FileSpreadsheet className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-emerald-900">
                Sincronização em Massa com Folhas de Cálculo Excel (.xlsx)
              </h4>
              <p className="text-xs text-emerald-800 mt-0.5">
                Exporte ou importe listas completas de estudantes, turmas e professores para integração com administrações municipais de educação.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-4">
              <h3 className="text-base font-bold text-gray-900 flex items-center space-x-2">
                <Download className="h-5 w-5 text-emerald-600" />
                <span>Exportar Dados da Escola (.xlsx)</span>
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Gera um livro Excel completo contendo tabelas de estudantes, turmas e professores com os respetivos identificadores MED.
              </p>
              <button
                onClick={handleExportExcel}
                className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-2 shadow-sm transition-all cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Descarregar Livro Excel Completo</span>
              </button>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-4">
              <h3 className="text-base font-bold text-gray-900 flex items-center space-x-2">
                <Upload className="h-5 w-5 text-blue-600" />
                <span>Importar Lista Excel (.xlsx)</span>
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Carregue listas de estudantes fornecidas por outras instituições com mapeamento automático de colunas e turmas.
              </p>
              <label className="w-full py-3 bg-blue-50 hover:bg-blue-100 border-2 border-dashed border-blue-600 text-blue-800 rounded-xl text-xs font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer">
                <Upload className="h-4 w-4" />
                <span>Selecionar Folha Excel (.xlsx)</span>
                <input
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={handleImportExcel}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Livros de Cálculo e Relatórios Específicos em Excel */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-black text-gray-900 flex items-center space-x-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                <span>Livros e Folhas de Cálculo Específicas em Excel (.xlsx)</span>
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Descarregue livros formatados por setor pedagógico e administrativo, em plena conformidade com as exigências dos Serviços Provinciais de Educação.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {/* 1. Alunos com Todas as Notas */}
              <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/40 hover:bg-emerald-50 transition-colors flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">Alunos & Pautas</span>
                  <h4 className="text-xs font-bold text-gray-900 mt-2">Alunos com Todas as Notas</h4>
                  <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                    Livro detalhado por disciplina com 1T, 2T, 3T (MAC, NPP quando ativa, PT, MT), Exame (NE nas classes finais) e Média Final (MF).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportAlunosNotasExcel}
                  className="mt-3 w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer transition-all"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar Excel</span>
                </button>
              </div>

              {/* 2. Quadro Completo de Funcionários */}
              <div className="p-4 rounded-xl border border-indigo-100 bg-indigo-50/40 hover:bg-indigo-50 transition-colors flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">Recursos Humanos</span>
                  <h4 className="text-xs font-bold text-gray-900 mt-2">Quadro Completo de RH</h4>
                  <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                    Todos os funcionários com dados civis, BI, NIF, categoria, carreira docente, dados bancários (IBAN) e saúde.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportFuncionariosExcel}
                  className="mt-3 w-full py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer transition-all"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar Excel</span>
                </button>
              </div>

              {/* 3. Pacote Unificado: Funcionários, Alunos e Notas */}
              <div className="p-4 rounded-xl border-2 border-purple-200 bg-purple-50/50 hover:bg-purple-50 transition-colors flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase text-purple-800 bg-purple-100 px-2 py-0.5 rounded-full">
                    {isAdminGeral ? 'Sistema Completo' : 'Dados da Escola'}
                  </span>
                  <h4 className="text-xs font-bold text-gray-900 mt-2">Funcionários, Alunos & Notas</h4>
                  <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                    Livro completo com quadros de funcionários, alunos e todas as notas em Excel (.xlsx) ou JSON (.json).
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleExportFuncionariosAlunosNotasExcel}
                    className="py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1 shadow-xs cursor-pointer transition-all"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportFuncionariosAlunosNotasJSON}
                    className="py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1 shadow-xs cursor-pointer transition-all"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>JSON</span>
                  </button>
                </div>
              </div>

              {/* 4. Escola Completa */}
              <div className="p-4 rounded-xl border border-blue-100 bg-blue-50/40 hover:bg-blue-50 transition-colors flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">Instituição Ativa</span>
                  <h4 className="text-xs font-bold text-gray-900 mt-2">Escola Completa Selecionada</h4>
                  <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                    7 folhas homologadas: Identificação, Alunos, Pauta Geral, Quadro Docente, Turmas, Livro de Caixa e Património.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportEscolaExcel}
                  className="mt-3 w-full py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer transition-all"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar Excel</span>
                </button>
              </div>

              {/* 5. Todo o Sistema Completo (Exclusivo Admin Geral) */}
              {isAdminGeral && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-black uppercase text-slate-700 bg-slate-200 px-2 py-0.5 rounded-full">Rede Nacional</span>
                    <h4 className="text-xs font-bold text-gray-900 mt-2">Todo o Sistema Completo</h4>
                    <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                      Consolidação executiva de toda a rede nacional: balanço geral, todas as escolas, turmas, alunos e funcionários.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportSistemaExcel}
                    className="mt-3 w-full py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer transition-all"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar Excel</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA: DIZERES E DISPOSIÇÃO OFICIAL DE TODOS OS DOCUMENTOS (COM PREVIEW)    */}
      {/* ========================================================================= */}
      {activeTab === 'dizeres_documentos' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Header & Banner Informativo */}
          <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-blue-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30">
                  Prerrogativa da Direção & Administração
                </span>
                <span className="text-xs text-blue-200 font-semibold">{escola.nomeOficial}</span>
              </div>
              <h3 className="text-xl font-black text-white mt-1">
                Dizeres, Fórmulas Legais & Disposição de Documentos
              </h3>
              <p className="text-xs text-blue-200/90 mt-1 max-w-2xl leading-relaxed">
                Personalize os textos de abertura, dizeres legais, fórmulas de encerramento, rodapés e a disposição das assinaturas e carimbos para cada modelo documental emitido pela instituição. Cada documento possui pré-visualização ao vivo em tempo real.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setDocConfigSelecionado('pauta_trimestral');
                setModalConfigDocOpen(true);
              }}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center space-x-2 shrink-0 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-amber-300" />
              <span>Abrir Configurador Geral</span>
            </button>
          </div>

          {/* Grid de Modelos Oficiais de Documentos com Pré-visualização */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {PDF_DOCUMENT_DEFINITIONS.map(doc => {
              const configsAtuais = dbService.getConfiguracoesDocumentos(escola.id);
              const customizado = configsAtuais[doc.id];
              const orientacaoEfetiva = customizado?.disposicao?.orientacao || doc.orientacaoPadrao;
              const orientacaoLabel = orientacaoEfetiva === 'paisagem' ? 'A4 Paisagem (Horizontal)' : 'A4 Retrato (Vertical)';

              return (
                <div 
                  key={doc.id}
                  className="bg-white rounded-2xl border border-gray-200 shadow-xs hover:shadow-md hover:border-indigo-300 transition-all p-5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-black bg-indigo-50 text-indigo-800 border border-indigo-200">
                        {doc.categoria}
                      </span>
                      <span className="text-[10px] text-gray-500 font-semibold">
                        {orientacaoLabel}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-black text-gray-900">
                        {doc.titulo}
                      </h4>
                      <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                        {doc.descricao}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-gray-100 text-[11px] space-y-1">
                      <p className="text-gray-500">
                        <strong>Assinaturas:</strong> {doc.assinaturas}
                      </p>
                      <div className="flex items-center space-x-2 pt-1">
                        <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                          customizado 
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-gray-100 text-gray-700'
                        }`}>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>{customizado ? 'Dizeres Personalizados' : 'Padrão Ministerial Activo'}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDocConfigSelecionado(doc.id);
                        setModalConfigDocOpen(true);
                      }}
                      className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-xl text-xs font-bold transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-indigo-700" />
                      <span>Configurar & Pré-visualizar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA: EDITOR DE FÓRMULAS DE CÁLCULO DE NOTAS (ADMINISTRADOR GERAL / DIREÇÃO) */}
      {/* ========================================================================= */}
      {activeTab === 'formulas_notas' && (
        <div className="space-y-6">
          {/* Banner de Cabeçalho do Editor */}
          <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white p-6 rounded-2xl shadow-xl border border-purple-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 bg-purple-500/30 border border-purple-400 text-purple-200 text-xs font-bold rounded-full flex items-center space-x-1.5">
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Editor Oficial de Fórmulas & Pesos de Notas</span>
                </span>
                <span className="px-2.5 py-0.5 bg-indigo-950/80 border border-indigo-400/40 text-indigo-300 text-xs font-bold rounded-full font-mono">
                  Regras Versão v{regrasMAC.find(r => r.nivelEnsino === nivelFormulaSelecionado)?.versao || 1}
                </span>
                <span className="px-2.5 py-0.5 bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs font-bold rounded-full">
                  Escala: 0 a {escalaMaximaNivel} valores
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                Parametrização Central das Fórmulas de Avaliação
              </h3>
              <p className="text-xs sm:text-sm text-purple-200/80 max-w-3xl leading-relaxed">
                Defina com precisão regulamentar os pesos específicos para MAC, Provas do Professor (NPP), Provas Trimestrais (NPT) e Média Final (MF) por nível de ensino. Diferencie os cálculos do 1º/2º trimestre e do 3º trimestre, bem como o tratamento de classes finais com exame vs. classes de transição.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRestaurarPadraoMED}
                className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 border border-white/20 cursor-pointer"
                title="Repor parâmetros estritos do Ministério da Educação (MED Angola)"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Restaurar Padrão MED</span>
              </button>
            </div>
          </div>

          {/* Seletor do Nível de Ensino */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { 
                id: 'Primario' as NivelEnsino, 
                label: 'Ensino Primário', 
                classes: '1ª à 6ª Classe', 
                escala: 'Escala 0 a 10 valores',
                aprovacao: 'Aprovação: ≥ 5.0'
              },
              { 
                id: 'ICiclo' as NivelEnsino, 
                label: 'Iº Ciclo Secundário', 
                classes: '7ª à 9ª Classe', 
                escala: 'Escala 0 a 20 valores',
                aprovacao: 'Aprovação: ≥ 10.0'
              },
              { 
                id: 'IICiclo' as NivelEnsino, 
                label: 'IIº Ciclo (Geral & Técnico)', 
                classes: '10ª à 13ª Classe', 
                escala: 'Escala 0 a 20 valores',
                aprovacao: 'Aprovação: ≥ 10.0'
              }
            ].map((nv) => {
              const selecionado = nivelFormulaSelecionado === nv.id;
              return (
                <button
                  key={`btn-nv-${nv.id}`}
                  type="button"
                  onClick={() => setNivelFormulaSelecionado(nv.id)}
                  className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer relative overflow-hidden ${
                    selecionado 
                      ? 'bg-purple-50/70 border-purple-600 shadow-md ring-2 ring-purple-500/20' 
                      : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-xs font-black uppercase tracking-wider ${selecionado ? 'text-purple-900' : 'text-gray-700'}`}>
                      {nv.label}
                    </span>
                    {selecionado && (
                      <span className="p-1 bg-purple-600 text-white rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-gray-900">{nv.classes}</div>
                  <div className="flex items-center space-x-2 text-[11px] text-gray-500 mt-1 font-mono">
                    <span>{nv.escala}</span>
                    <span>•</span>
                    <span className={selecionado ? 'text-purple-700 font-bold' : ''}>{nv.aprovacao}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSalvarRegrasFormulaOficial} className="space-y-6">
            {/* GRID PRINCIPAL: 1º e 2º Trimestre vs 3º Trimestre */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* ========================================================= */}
              {/* BLOCO A: 1º e 2º TRIMESTRES (TRIMESTRES INICIAIS)         */}
              {/* ========================================================= */}
              <div className="bg-white p-5 rounded-2xl border-2 border-indigo-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                  <div className="flex items-center space-x-2 text-indigo-900">
                    <Sliders className="w-5 h-5 text-indigo-600" />
                    <div>
                      <h4 className="text-sm font-black uppercase tracking-wide">1º e 2º Trimestres (Iniciais)</h4>
                      <p className="text-[11px] text-gray-500">Cálculo da Média Trimestral (MT1 e MT2)</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 text-[10px] font-bold rounded">
                    Trimestres 1 & 2
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Método de Cálculo da MT (1º e 2º Trimestres) *
                  </label>
                  <select
                    value={tipoCalc1e2}
                    onChange={(e) => setTipoCalc1e2(e.target.value as any)}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-xs font-bold bg-white focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="PONDERADA_PESOS">Ponderação por Pesos % (Padrão MED: MAC 40%, NPP 30%, NPT 30%)</option>
                    <option value="ARITMETICA_SIMPLES">Média Aritmética Simples: (MAC + NPP + NPT) / 3</option>
                    <option value="FORMULA_CUSTOMIZADA">Expressão Matemática Personalizada da Instituição</option>
                  </select>
                </div>

                {tipoCalc1e2 === 'PONDERADA_PESOS' && (
                  <div className="p-3.5 bg-indigo-50/60 rounded-xl border border-indigo-200 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold text-indigo-950">
                      <span>Pesos Percentuais dos Componentes:</span>
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                        (pesoMac1e2 + pesoNpp1e2 + pesoNpt1e2 === 100)
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}>
                        Soma: {pesoMac1e2 + pesoNpp1e2 + pesoNpt1e2}%
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="text-[10px] font-bold text-gray-700 block mb-1">Peso MAC (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={pesoMac1e2}
                          onChange={(e) => setPesoMac1e2(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-700 block mb-1">Peso NPP / Prof (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={pesoNpp1e2}
                          onChange={(e) => setPesoNpp1e2(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-700 block mb-1">Peso NPT / Prova (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={pesoNpt1e2}
                          onChange={(e) => setPesoNpt1e2(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {tipoCalc1e2 === 'FORMULA_CUSTOMIZADA' && (
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Fórmula Expressa dos 1º e 2º Trimestres *
                    </label>
                    <input
                      type="text"
                      required
                      value={expressaoCustom1e2}
                      onChange={(e) => setExpressaoCustom1e2(e.target.value)}
                      placeholder="(MAC * 0.4) + (NPP * 0.3) + (NPT * 0.3)"
                      className="w-full p-2.5 border border-gray-300 rounded-xl font-mono text-xs bg-white text-indigo-950 font-bold focus:ring-2 focus:ring-indigo-600"
                    />
                    <span className="text-[10px] text-gray-500 mt-1 block">
                      Variáveis permitidas: <code>MAC</code>, <code>NPP</code>, <code>NPT</code>. Exemplo: <code>(MAC*0.4) + (NPP*0.3) + (NPT*0.3)</code>
                    </span>
                  </div>
                )}

                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-[11px] text-gray-600">
                  <strong>Padrão Regulamentar:</strong> A Prova do Professor (NPP) e a Prova Trimestral (NPT) ponderam-se juntamente à Média das Avaliações Contínuas (MAC).
                </div>
              </div>

              {/* ========================================================= */}
              {/* BLOCO B: 3º TRIMESTRE (DIFERENCIAÇÃO DE ENCERRAMENTO)     */}
              {/* ========================================================= */}
              <div className="bg-white p-5 rounded-2xl border-2 border-purple-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-purple-100 pb-3">
                  <div className="flex items-center space-x-2 text-purple-900">
                    <Sparkles className="w-5 h-5 text-purple-600" />
                    <div>
                      <h4 className="text-sm font-black uppercase tracking-wide">3º Trimestre (Diferenciação)</h4>
                      <p className="text-[11px] text-gray-500">Cálculo específico da Média do 3º Trimestre (MT3)</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 bg-purple-100 text-purple-800 text-[10px] font-bold rounded">
                    Encerramento
                  </span>
                </div>

                <div className="flex items-center justify-between p-3 bg-purple-50/70 border border-purple-200 rounded-xl">
                  <div>
                    <span className="text-xs font-bold text-purple-950 block">
                      Diferenciar Regra do 3º Trimestre
                    </span>
                    <span className="text-[10px] text-purple-700">
                      Permite atribuir peso reforçado à Prova Final Trimestral ou fórmula especial
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={diferenciar3Tri}
                      onChange={(e) => setDiferenciar3Tri(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                  </label>
                </div>

                {diferenciar3Tri ? (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Método de Cálculo da MT (3º Trimestre) *
                      </label>
                      <select
                        value={tipoCalc3}
                        onChange={(e) => setTipoCalc3(e.target.value as any)}
                        className="w-full p-2.5 border border-gray-300 rounded-xl text-xs font-bold bg-white focus:ring-2 focus:ring-purple-600"
                      >
                        <option value="PONDERADA_PESOS">Ponderação com NPT Reforçada (MAC 30%, NPP 30%, NPT 40%)</option>
                        <option value="ARITMETICA_SIMPLES">Média Aritmética Simples: (MAC + NPP + NPT) / 3</option>
                        <option value="FORMULA_CUSTOMIZADA">Expressão Matemática Personalizada do 3º Trimestre</option>
                      </select>
                    </div>

                    {tipoCalc3 === 'PONDERADA_PESOS' && (
                      <div className="p-3.5 bg-purple-50/60 rounded-xl border border-purple-200 space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-bold text-purple-950">
                          <span>Pesos Diferenciados do 3º Trimestre:</span>
                          <span className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                            (pesoMac3 + pesoNpp3 + pesoNpt3 === 100)
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}>
                            Soma: {pesoMac3 + pesoNpp3 + pesoNpt3}%
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <label className="text-[10px] font-bold text-gray-700 block mb-1">Peso MAC (%)</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={pesoMac3}
                              onChange={(e) => setPesoMac3(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-gray-700 block mb-1">Peso NPP / Prof (%)</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={pesoNpp3}
                              onChange={(e) => setPesoNpp3(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-gray-700 block mb-1">Peso NPT Final (%)</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={pesoNpt3}
                              onChange={(e) => setPesoNpt3(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white text-purple-900"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {tipoCalc3 === 'FORMULA_CUSTOMIZADA' && (
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Fórmula Expressa do 3º Trimestre *
                        </label>
                        <input
                          type="text"
                          required
                          value={expressaoCustom3}
                          onChange={(e) => setExpressaoCustom3(e.target.value)}
                          placeholder="(MAC * 0.3) + (NPP * 0.3) + (NPT * 0.4)"
                          className="w-full p-2.5 border border-gray-300 rounded-xl font-mono text-xs bg-white text-purple-950 font-bold focus:ring-2 focus:ring-purple-600"
                        />
                        <span className="text-[10px] text-gray-500 mt-1 block">
                          Variáveis: <code>MAC</code>, <code>NPP</code>, <code>NPT</code>. Ex: <code>(MAC*0.3)+(NPP*0.3)+(NPT*0.4)</code>
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-600 text-center">
                    ℹ️ O 3º Trimestre utilizará as mesmas regras e pesos configurados para os 1º e 2º trimestres.
                  </div>
                )}
              </div>
            </div>

            {/* GRID MÉDIA FINAL: Classes Não Finais (Transição) vs Classes Finais com Exame */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* ========================================================= */}
              {/* BLOCO C: CLASSES NÃO FINAIS (CLASSES DE TRANSIÇÃO - MF)   */}
              {/* ========================================================= */}
              <div className="bg-white p-5 rounded-2xl border-2 border-emerald-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
                  <div className="flex items-center space-x-2 text-emerald-900">
                    <GraduationCap className="w-5 h-5 text-emerald-600" />
                    <div>
                      <h4 className="text-sm font-black uppercase tracking-wide">Classes Não Finais (Transição)</h4>
                      <p className="text-[11px] text-gray-500">Média Final Anual (MF) sem prova de exame (ex: 7ª, 8ª, 10ª, 11ª)</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded">
                    Transição Anual
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Cálculo da Média Final nas Classes de Transição *
                  </label>
                  <select
                    value={tipoCalcNaoFinais}
                    onChange={(e) => setTipoCalcNaoFinais(e.target.value as any)}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-xs font-bold bg-white focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="ARITMETICA_SIMPLES">Média Aritmética Simples dos Trimestres: (MT1 + MT2 + MT3) / 3</option>
                    <option value="PONDERADA_PESOS">Média Ponderada com Peso Crescente nos Trimestres</option>
                    <option value="FORMULA_CUSTOMIZADA">Expressão Matemática Personalizada de Transição</option>
                  </select>
                </div>

                {tipoCalcNaoFinais === 'PONDERADA_PESOS' && (
                  <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-950">
                      <span>Ponderação Percentual por Trimestre na MF:</span>
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                        (pesoMFT1 + pesoMFT2 + pesoMFT3 === 100)
                          ? 'bg-emerald-200 text-emerald-900 border border-emerald-300 font-bold'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}>
                        Soma: {pesoMFT1 + pesoMFT2 + pesoMFT3}%
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="text-[10px] font-bold text-gray-700 block mb-1">1º Tri / MT1 (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={pesoMFT1}
                          onChange={(e) => setPesoMFT1(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-700 block mb-1">2º Tri / MT2 (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={pesoMFT2}
                          onChange={(e) => setPesoMFT2(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-700 block mb-1">3º Tri / MT3 (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={pesoMFT3}
                          onChange={(e) => setPesoMFT3(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {tipoCalcNaoFinais === 'FORMULA_CUSTOMIZADA' && (
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Expressão Matemática da Média Geral *
                    </label>
                    <input
                      type="text"
                      required
                      value={expressaoCustomNaoFinais}
                      onChange={(e) => setExpressaoCustomNaoFinais(e.target.value)}
                      placeholder="(MT1 + MT2 + MT3) / 3"
                      className="w-full p-2.5 border border-gray-300 rounded-xl font-mono text-xs bg-white text-emerald-950 font-bold focus:ring-2 focus:ring-emerald-600"
                    />
                    <span className="text-[10px] text-gray-500 mt-1 block">
                      Variáveis permitidas: <code>MT1</code>, <code>MT2</code>, <code>MT3</code>. Ex: <code>(MT1*0.2) + (MT2*0.3) + (MT3*0.5)</code>
                    </span>
                  </div>
                )}

                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-[11px] text-gray-600">
                  <strong>Regra MED:</strong> Estudantes transitam de classe quando a MF é igual ou superior a {escalaMaximaNivel === 10 ? '5.0 valores' : '10.0 valores'} e não acumulam reprovações eliminatórias.
                </div>
              </div>

              {/* ========================================================= */}
              {/* BLOCO D: CLASSES FINAIS COM EXAME (MF COM EXAME NACIONAL) */}
              {/* ========================================================= */}
              <div className="bg-white p-5 rounded-2xl border-2 border-amber-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-amber-100 pb-3">
                  <div className="flex items-center space-x-2 text-amber-900">
                    <Scale className="w-5 h-5 text-amber-600" />
                    <div>
                      <h4 className="text-sm font-black uppercase tracking-wide">Classes Finais com Exame (MF)</h4>
                      <p className="text-[11px] text-gray-500">Ponderação da Frequência (MDF) com a Nota de Exame (NE)</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-900 text-[10px] font-bold rounded">
                    Exame / Conclusão
                  </span>
                </div>

                {/* Seleção das Classes Finais */}
                <div>
                  <span className="block text-xs font-bold text-gray-700 mb-1.5">
                    Classes Consideradas Classes Finais de Exame neste Nível:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {['6ª', '9ª', '12ª', '13ª'].map(cls => {
                      const marcada = classesFinaisSelecionadas.includes(cls);
                      return (
                        <label 
                          key={`cls-final-${cls}`}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all flex items-center space-x-1.5 ${
                            marcada 
                              ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs' 
                              : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={marcada}
                            onChange={(e) => {
                              if (e.target.checked) setClassesFinaisSelecionadas([...classesFinaisSelecionadas, cls]);
                              else setClassesFinaisSelecionadas(classesFinaisSelecionadas.filter(c => c !== cls));
                            }}
                            className="sr-only"
                          />
                          <span>{cls} Classe</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Pesos MDF e NE */}
                <div className="p-3.5 bg-amber-50/60 rounded-xl border border-amber-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-950">
                    <span>Ponderação entre Frequência e Exame (Padrão Oficial MED):</span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-bold border border-amber-300">
                      Total: {pesoMDF + pesoNE}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="text-[10px] font-bold text-gray-700 block mb-1">
                        Peso Média Frequência / MDF (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={pesoMDF}
                        onChange={(e) => setPesoMDF(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white font-mono"
                      />
                      <span className="text-[9px] text-gray-500 mt-0.5 block">Padrão MED: 40%</span>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-700 block mb-1">
                        Peso Nota Exame / NE (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={pesoNE}
                        onChange={(e) => setPesoNE(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white text-amber-900 font-mono"
                      />
                      <span className="text-[9px] text-gray-500 mt-0.5 block">Padrão MED: 60%</span>
                    </div>
                  </div>
                </div>

                {/* Critérios de Nota Mínima */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-gray-700 block mb-1">
                      Nota Mínima de Aprovação no Exame
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={escalaMaximaNivel}
                      value={notaAprovacaoMin}
                      onChange={(e) => setNotaAprovacaoMin(parseFloat(e.target.value) || 10)}
                      className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-700 block mb-1">
                      Nota Mínima para Recurso
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={escalaMaximaNivel}
                      value={notaRecursoMin}
                      onChange={(e) => setNotaRecursoMin(parseFloat(e.target.value) || 7)}
                      className="w-full p-2 text-center font-bold border border-gray-300 rounded-lg bg-white text-rose-700"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* ========================================================= */}
            {/* BLOCO E: GOVERNANÇA DA MAC & AVALIAÇÕES CONTÍNUAS         */}
            {/* ========================================================= */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-4">
              <div className="flex items-center space-x-2 text-gray-900 border-b border-gray-100 pb-3">
                <ShieldCheck className="w-5 h-5 text-purple-600" />
                <h4 className="text-sm font-black uppercase tracking-wide">
                  Governança das Avaliações Contínuas (MAC) & Validações
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Mínimo de Avaliações Contínuas Exigidas por Trimestre
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="8"
                    value={minAvaliacoes}
                    onChange={(e) => setMinAvaliacoes(Math.max(1, parseInt(e.target.value) || 2))}
                    className="w-full p-2.5 border border-gray-300 rounded-xl font-bold bg-white"
                  />
                  <span className="text-[10px] text-gray-500 mt-1 block">
                    Se o professor lançar menos avaliações, a pauta exibirá advertência de pendência regulamentar.
                  </span>
                </div>

                <div className="flex items-center space-x-3 pt-4">
                  <input
                    type="checkbox"
                    id="chk-descartar-menor"
                    checked={descartarMenor}
                    onChange={(e) => setDescartarMenor(e.target.checked)}
                    className="h-4 w-4 text-purple-600 border-gray-300 rounded"
                  />
                  <label htmlFor="chk-descartar-menor" className="font-bold text-gray-800 cursor-pointer">
                    Descartar a menor nota obtida pelo estudante (quando houver mais avaliações que o mínimo exigido)
                  </label>
                </div>
              </div>
            </div>

            {/* ========================================================= */}
            {/* BLOCO F: SIMULADOR INTERATIVO EM TEMPO REAL AO VIVO       */}
            {/* ========================================================= */}
            <div className="p-6 bg-slate-950 text-white rounded-3xl shadow-2xl border border-slate-800 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/30">
                    <Calculator className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-white">Simulador Interativo de Fórmulas ao Vivo</h4>
                    <p className="text-xs text-slate-400">
                      Teste valores de exemplo para validar instantaneamente o comportamento do motor pedagógico antes de aplicar.
                    </p>
                  </div>
                </div>

                <span className="px-3 py-1 bg-emerald-950 text-emerald-400 border border-emerald-600/40 text-xs font-bold rounded-full font-mono">
                  Escala Máxima: 0 a {escalaMaximaNivel} val.
                </span>
              </div>

              {/* Grid de Inputs de Simulação */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                {/* 1º Trimestre */}
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-2">
                  <div className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider flex items-center justify-between">
                    <span>1º Trimestre</span>
                    <span className="font-mono text-indigo-400 font-bold">{simCalcMT1} val</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">MAC</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={escalaMaximaNivel}
                        value={simMAC1}
                        onChange={(e) => setSimMAC1(parseFloat(e.target.value) || 0)}
                        className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-white text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">NPP</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={escalaMaximaNivel}
                        value={simNPP1}
                        onChange={(e) => setSimNPP1(parseFloat(e.target.value) || 0)}
                        className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-white text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">NPT</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={escalaMaximaNivel}
                        value={simNPT1}
                        onChange={(e) => setSimNPT1(parseFloat(e.target.value) || 0)}
                        className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-white text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* 2º Trimestre */}
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-2">
                  <div className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider flex items-center justify-between">
                    <span>2º Trimestre</span>
                    <span className="font-mono text-indigo-400 font-bold">{simCalcMT2} val</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">MAC</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={escalaMaximaNivel}
                        value={simMAC2}
                        onChange={(e) => setSimMAC2(parseFloat(e.target.value) || 0)}
                        className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-white text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">NPP</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={escalaMaximaNivel}
                        value={simNPP2}
                        onChange={(e) => setSimNPP2(parseFloat(e.target.value) || 0)}
                        className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-white text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">NPT</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={escalaMaximaNivel}
                        value={simNPT2}
                        onChange={(e) => setSimNPT2(parseFloat(e.target.value) || 0)}
                        className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-white text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* 3º Trimestre */}
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-2">
                  <div className="text-[11px] font-bold text-purple-300 uppercase tracking-wider flex items-center justify-between">
                    <span>3º Trimestre</span>
                    <span className="font-mono text-purple-400 font-bold">{simCalcMT3} val</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">MAC</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={escalaMaximaNivel}
                        value={simMAC3}
                        onChange={(e) => setSimMAC3(parseFloat(e.target.value) || 0)}
                        className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-white text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">NPP</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={escalaMaximaNivel}
                        value={simNPP3}
                        onChange={(e) => setSimNPP3(parseFloat(e.target.value) || 0)}
                        className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-white text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">NPT</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={escalaMaximaNivel}
                        value={simNPT3}
                        onChange={(e) => setSimNPT3(parseFloat(e.target.value) || 0)}
                        className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-white text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Exame Final */}
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-2">
                  <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center justify-between">
                    <span>Exame Nacional / Final</span>
                    <span className="font-mono text-amber-400 font-bold">{simNE} val</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block mb-0.5">Nota de Exame (NE)</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={escalaMaximaNivel}
                      value={simNE}
                      onChange={(e) => setSimNE(parseFloat(e.target.value) || 0)}
                      className="w-full p-1.5 bg-slate-800 border border-slate-700 rounded text-center font-bold text-amber-400 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Resultados Finais Calculados */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-800">
                {/* 1. Média de Frequência Anual */}
                <div className="p-4 bg-slate-900/90 rounded-2xl border border-slate-800 text-center space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Média de Frequência (MDF)
                  </span>
                  <div className="text-2xl font-black font-mono text-blue-400">
                    {simCalcMDF} <span className="text-xs text-slate-500 font-sans">val.</span>
                  </div>
                  <span className="text-[11px] text-slate-400 block">
                    (MT1 + MT2 + MT3) / 3
                  </span>
                </div>

                {/* 2. Classes de Transição (Não Finais) */}
                <div className="p-4 bg-slate-900/90 rounded-2xl border border-slate-800 text-center space-y-1">
                  <span className="text-[10px] uppercase font-bold text-emerald-400 block">
                    Classes de Transição (Não Finais)
                  </span>
                  <div className="text-2xl font-black font-mono text-emerald-400">
                    {simCalcMF_NaoFinais} <span className="text-xs text-slate-500 font-sans">val.</span>
                  </div>
                  <div className={`text-xs font-black px-2 py-0.5 rounded-full inline-block ${
                    simCalcMF_NaoFinais >= (escalaMaximaNivel === 10 ? 5 : 10)
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/40'
                      : 'bg-rose-950 text-rose-300 border border-rose-600/40'
                  }`}>
                    {simCalcMF_NaoFinais >= (escalaMaximaNivel === 10 ? 5 : 10) ? '✓ Transita de Classe' : '✗ Não Transita'}
                  </div>
                </div>

                {/* 3. Classes com Exame (Finais) */}
                <div className="p-4 bg-slate-900/90 rounded-2xl border border-slate-800 text-center space-y-1">
                  <span className="text-[10px] uppercase font-bold text-amber-400 block">
                    Classes Finais com Exame (MF)
                  </span>
                  <div className="text-2xl font-black font-mono text-amber-400">
                    {simCalcMF_Finais} <span className="text-xs text-slate-500 font-sans">val.</span>
                  </div>
                  <div className={`text-xs font-black px-2 py-0.5 rounded-full inline-block ${
                    simCalcMF_Finais >= notaAprovacaoMin
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/40'
                      : simCalcMF_Finais >= notaRecursoMin
                        ? 'bg-amber-950 text-amber-300 border border-amber-600/40'
                        : 'bg-rose-950 text-rose-300 border border-rose-600/40'
                  }`}>
                    {simCalcMF_Finais >= notaAprovacaoMin 
                      ? '✓ Aprovado / Conclui' 
                      : simCalcMF_Finais >= notaRecursoMin 
                        ? '⚠ Recurso / Exame' 
                        : '✗ Reprovado'}
                  </div>
                </div>
              </div>
            </div>

            {/* BOTÕES DE GRAVAÇÃO */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-gray-200">
              <div className="flex items-center space-x-2 text-xs text-gray-500">
                <Info className="w-4 h-4 text-purple-600 shrink-0" />
                <span>
                  As alterações gravadas serão imediatamente aplicadas aos boletins, pautas oficiais e cálculos de notas do SGE.
                </span>
              </div>

              <div className="flex items-center space-x-3 shrink-0">
                <button
                  type="button"
                  onClick={handleRestaurarPadraoMED}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Repor Padrão MED
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center space-x-2 shadow-md cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  <span>Salvar Regras Oficiais de Cálculo</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      {modalConfigDocOpen && (
        <DocumentTemplateConfigModal
          escola={escola}
          isOpen={modalConfigDocOpen}
          onClose={() => setModalConfigDocOpen(false)}
          initialDocType={docConfigSelecionado}
          onSaved={() => notificar('Dizeres e disposição do documento guardados com sucesso!')}
        />
      )}
      {backupPendente && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
              <div className="flex items-center space-x-2.5">
                <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="text-base font-black text-gray-900">Pré-visualização &amp; Integridade do Backup</h3>
                  <p className="text-[11px] text-gray-500 break-all">{backupPendente.fileName}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={restaurandoBackupJson}
                onClick={() => setBackupPendente(null)}
                className="p-1.5 rounded-lg hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-500">Tipo</div>
                <div className="text-xs font-black text-slate-900 mt-0.5">{backupPendente.validacao.tipoBackup}</div>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-500">Escopo</div>
                <div className="text-xs font-black text-slate-900 mt-0.5">{backupPendente.validacao.escopoBackup}</div>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-500">Tamanho</div>
                <div className="text-xs font-black text-slate-900 mt-0.5">
                  {(backupPendente.validacao.tamanhoBytes / 1024).toFixed(1)} KB
                </div>
              </div>
              <div className={`p-2 rounded-xl border ${
                backupPendente.validacao.integridade === 'verificada'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : backupPendente.validacao.integridade === 'falhou'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}>
                <div className="text-[10px] font-bold uppercase opacity-75">SHA-256</div>
                <div className="text-xs font-black mt-0.5">
                  {backupPendente.validacao.integridade === 'verificada'
                    ? 'Verificado'
                    : backupPendente.validacao.integridade === 'falhou'
                      ? 'Alterado'
                      : 'Legado'}
                </div>
              </div>
            </div>

            {backupPendente.validacao.dataExportacao && (
              <p className="text-xs text-gray-600">
                <strong>Exportado em:</strong> {new Date(backupPendente.validacao.dataExportacao).toLocaleString('pt-AO')} • <strong>Versão:</strong> {backupPendente.validacao.versaoSGE}
              </p>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto">
              {Object.entries(backupPendente.validacao.contagens).map(([chave, qtd]) => (
                <div key={chave} className="p-2 rounded-lg bg-blue-50/70 border border-blue-100 text-center">
                  <div className="text-sm font-black text-blue-950">{qtd}</div>
                  <div className="text-[10px] font-semibold text-blue-800 capitalize">{chave.replace(/([A-Z])/g, ' $1')}</div>
                </div>
              ))}
            </div>

            {backupPendente.validacao.avisos.length > 0 && (
              <div className={`p-3 rounded-xl border text-xs space-y-1 ${
                backupPendente.validacao.integridade === 'falhou'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}>
                {backupPendente.validacao.avisos.map((av, idx) => (
                  <p key={idx} className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{av}</span>
                  </p>
                ))}
              </div>
            )}

            <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
              Antes de aplicar este restauro, o sistema gravará automaticamente um <strong>snapshot de salvaguarda no IndexedDB</strong> com o estado atual dos dados.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                disabled={restaurandoBackupJson}
                onClick={() => setBackupPendente(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={restaurandoBackupJson}
                onClick={handleConfirmarRestauroBackup}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-black cursor-pointer inline-flex items-center gap-1.5"
              >
                {restaurandoBackupJson ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{restaurandoBackupJson ? 'A restaurar...' : 'Confirmar e Restaurar Agora'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
