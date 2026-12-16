import React, { useState, useMemo, useEffect } from 'react';
import { 
  DollarSign, 
  Receipt, 
  TrendingUp, 
  TrendingDown, 
  AlertTriangle, 
  Package, 
  FileText, 
  BarChart3, 
  Settings, 
  Plus, 
  Search, 
  Download, 
  Printer, 
  CheckCircle2, 
  Clock, 
  X, 
  CreditCard, 
  Calendar, 
  ShieldCheck, 
  Trash2, 
  User, 
  Building2,
  PieChart as PieIcon,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  ClipboardCheck,
  Info,
  UserCheck,
  Coins,
  Edit,
  CheckSquare,
  Square,
  Zap,
  MessageCircle,
  History,
  Scale,
  Copy,
  ExternalLink,
  Lock,
  KeyRound
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  AreaChart,
  Area,
  ComposedChart,
  Line,
  CartesianGrid,
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { 
  Escola, 
  Funcionario, 
  Aluno, 
  Turma, 
  TransacaoFinanceira, 
  DespesaEscolar, 
  ItemPatrimonio, 
  ConfiguracaoFinanceiraEscola, 
  TipoPagamentoEscolar, 
  MetodoPagamentoEscolar, 
  CategoriaDespesaEscolar, 
  CategoriaPatrimonio,
  DelegacaoCobrancaFinanceira,
  TipoEmolumento,
  ItemEmolumentoConfig,
  PresencaAlunoItem,
  RegistoSalario
} from '../types';
import { dbService } from '../services/storage';
import { InsigniaAngola } from '../constants/insignia';
import { downloadElementAsPdf, imprimirElementoDiretamente } from '../utils/pdfGenerator';
import { OfficialQrCode, gerarPayloadQrDocumento } from '../utils/qrCodeUtils';
import { AngolaDateInput } from './AngolaDateInput';
import {
  calcularEvolucaoFinanceiraMensal,
  calcularComparativoFinanceiroDetalhado,
  calcularDistribuicaoReceitasPorCategoria,
  normalizarMovimentosReceita
} from '../utils/financialAnalytics';
import { FeeReceiptsA4Modal, ReciboEmolumentoA4Item } from './FeeReceiptsA4Sheet';
import { ExpensePasswordWidget } from './ExpensePasswordWidget';
import {
  normalizarClasse,
  isEnsinoPrimario,
  isPrimeiroCiclo,
  isSegundoCiclo,
  CLASSES_ENSINO_PRIMARIO,
  CLASSES_PRIMEIRO_CICLO,
  CLASSES_SEGUNDO_CICLO
} from '../services/academicHierarchyService';
import { sanitizeSearchInput, safeSearchMatch } from '../utils/securitySanitizer';
import { obterNomeDiretorGeral, obterTituloDiretorGeral } from '../utils/directorHelper';
import { formatarDataAngolana, formatarDataHoraAngolana } from '../utils/dateFormat';
import { resolverOrientacaoPdfDocumento } from '../utils/documentTemplateResolver';
import { resolverPermissoesDelegacaoEComissao } from '../utils/delegationAndCommissionHelper';

interface AdministrativeFinanceViewProps {
  escola: Escola;
  currentUser: Funcionario;
  alunos: Aluno[];
  turmas: Turma[];
  onSalvarAluno?: (aluno: Aluno) => void;
  initialSubTab?:
    | 'visao_geral'
    | 'pagamentos'
    | 'despesas'
    | 'devedores'
    | 'patrimonio'
    | 'configuracao'
    | 'relatorios'
    | 'cobranca_rapida'
    | 'lembrete_whatsapp'
    | 'registo_anulacoes'
    | 'receitas_despesas';
}

export const AdministrativeFinanceView: React.FC<AdministrativeFinanceViewProps> = ({
  escola,
  currentUser,
  alunos,
  turmas,
  onSalvarAluno,
  initialSubTab
}) => {
  // Delegações Financeiras & Comissões
  const [delegacoesLista, setDelegacoesLista] = useState<DelegacaoCobrancaFinanceira[]>(() =>
    dbService.getDelegacoesCobranca(escola.id)
  );
  const [permissoesRefreshTick, setPermissoesRefreshTick] = useState(0);

  useEffect(() => {
    const syncPermissoes = (e?: Event) => {
      if (e && e instanceof CustomEvent && e.detail?.key) {
        const k = String(e.detail.key);
        if (
          k !== 'sge_delegacoes_cobranca' &&
          k !== 'sge_delegacoes_poderes' &&
          k !== 'sge_comissoes_trabalho'
        ) {
          return;
        }
      }
      setDelegacoesLista(dbService.getDelegacoesCobranca(escola.id));
      setPermissoesRefreshTick(t => t + 1);
    };
    window.addEventListener('sge_local_write', syncPermissoes as EventListener);
    window.addEventListener('sge_dados_atualizados_remoto', syncPermissoes);
    return () => {
      window.removeEventListener('sge_local_write', syncPermissoes as EventListener);
      window.removeEventListener('sge_dados_atualizados_remoto', syncPermissoes);
    };
  }, [escola.id]);

  const permissoesDC = useMemo(
    () => resolverPermissoesDelegacaoEComissao(currentUser, escola.id, escola.anoLectivoActivo),
    [currentUser, escola.id, escola.anoLectivoActivo, delegacoesLista, permissoesRefreshTick]
  );

  const minhaDelegacao = delegacoesLista.find(d => d.funcionarioId === currentUser.id && d.ativo);
  const minhaDelegacaoPoderes = permissoesDC.delegacoesAtivas.find(d => d.tipo === 'CobrancaEmolumentos');
  const isDirecao = ['DiretorGeral', 'AdminGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo'].includes(currentUser.role);
  const isUsuarioDelegado = Boolean((minhaDelegacao || permissoesDC.temDelegacaoCobranca) && !isDirecao);
  const ehComissaoPatrimonioFinancas = Boolean(permissoesDC.ehMembroPatrimonioFinancas && !isDirecao);
  const podeAnularRecibo = isDirecao || Boolean(minhaDelegacao?.permitirAnulacao);

  const abasPermitidasConjunto = useMemo(() => {
    const set = new Set<string>();
    if (isDirecao) {
      [
        'visao_geral', 'pagamentos', 'despesas', 'devedores', 'patrimonio',
        'configuracao', 'relatorios', 'delegacoes', 'emolumentos', 'cobranca_rapida',
        'lembrete_whatsapp', 'registo_anulacoes', 'receitas_despesas'
      ].forEach(a => set.add(a));
      return set;
    }
    if (isUsuarioDelegado) {
      ['pagamentos', 'cobranca_rapida', 'devedores', 'lembrete_whatsapp', 'registo_anulacoes'].forEach(a => set.add(a));
    }
    if (ehComissaoPatrimonioFinancas) {
      ['visao_geral', 'patrimonio', 'receitas_despesas', 'relatorios', 'registo_anulacoes', 'devedores', 'despesas'].forEach(a => set.add(a));
    }
    if (set.size === 0) {
      set.add('visao_geral');
    }
    return set;
  }, [isDirecao, isUsuarioDelegado, ehComissaoPatrimonioFinancas]);

  const podeVerAba = (aba: string): boolean => isDirecao || abasPermitidasConjunto.has(aba);

  // Abas do Módulo do Subdirector Administrativo, Comissões e Delegações
  const [activeSubTab, setActiveSubTab] = useState<
    | 'visao_geral'
    | 'pagamentos'
    | 'despesas'
    | 'devedores'
    | 'patrimonio'
    | 'configuracao'
    | 'relatorios'
    | 'delegacoes'
    | 'emolumentos'
    | 'cobranca_rapida'
    | 'lembrete_whatsapp'
    | 'registo_anulacoes'
    | 'receitas_despesas'
  >(() => {
    if (initialSubTab && (isDirecao || abasPermitidasConjunto.has(initialSubTab))) {
      return initialSubTab;
    }
    if (isUsuarioDelegado) return initialSubTab === 'cobranca_rapida' ? 'cobranca_rapida' : 'pagamentos';
    return initialSubTab || 'visao_geral';
  });

  useEffect(() => {
    if (!isDirecao && !abasPermitidasConjunto.has(activeSubTab)) {
      const primeira = Array.from(abasPermitidasConjunto)[0] as typeof activeSubTab | undefined;
      if (primeira) setActiveSubTab(primeira);
    }
  }, [isDirecao, abasPermitidasConjunto, activeSubTab]);

  useEffect(() => {
    if (initialSubTab && (isDirecao || abasPermitidasConjunto.has(initialSubTab))) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab, isDirecao, abasPermitidasConjunto]);

  // Dados carregados da persistência por escola e ano lectivo
  const [transacoes, setTransacoes] = useState<TransacaoFinanceira[]>(() => 
    dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo)
  );
  const [despesas, setDespesas] = useState<DespesaEscolar[]>(() => 
    dbService.getDespesasEscolares(escola.id, escola.anoLectivoActivo)
  );
  const [patrimonio, setPatrimonio] = useState<ItemPatrimonio[]>(() => 
    dbService.getPatrimonio(escola.id)
  );
  const [configFinanceira, setConfigFinanceira] = useState<ConfiguracaoFinanceiraEscola>(() => 
    dbService.getConfiguracaoFinanceira(escola.id)
  );
  const [emolumentosCustomizados, setEmolumentosCustomizados] = useState<ItemEmolumentoConfig[]>(() => 
    dbService.getEmolumentosPersonalizados(escola.id)
  );
  const [presencasAlunos, setPresencasAlunos] = useState<PresencaAlunoItem[]>(() =>
    dbService.obterPresencasAlunos(undefined, undefined, escola.id, escola.anoLectivoActivo)
  );
  const [salariosFolha, setSalariosFolha] = useState<RegistoSalario[]>(() =>
    dbService.getRegistosSalarios(escola.id, escola.anoLectivoActivo)
  );
  const [quickSearch, setQuickSearch] = useState('');
  const [quickAlunoId, setQuickAlunoId] = useState('');
  const [quickSelectedEmolIds, setQuickSelectedEmolIds] = useState<string[]>([]);
  const [whatsBusca, setWhatsBusca] = useState('');
  const [whatsTemplate, setWhatsTemplate] = useState(
    'Prezado(a) Encarregado(a), a {ESCOLA} informa que o(a) estudante {ALUNO} ({CLASSE}) apresenta um saldo pendente de {DIVIDA} referente ao ano letivo {ANO}. Agradecemos a regularização na Secretaria/Caixa.'
  );
  const [copiadoWaId, setCopiadoWaId] = useState<string | null>(null);
  const [anulacoesBusca, setAnulacoesBusca] = useState('');

  const [configSistema, setConfigSistema] = useState(() => dbService.getConfiguracaoSistema());
  useEffect(() => {
    const syncConfig = () => {
      setConfigSistema(dbService.getConfiguracaoSistema());
      setPresencasAlunos(dbService.obterPresencasAlunos(undefined, undefined, escola.id, escola.anoLectivoActivo));
      setTransacoes(dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo));
      setDespesas(dbService.getDespesasEscolares(escola.id, escola.anoLectivoActivo));
      setSalariosFolha(dbService.getRegistosSalarios(escola.id, escola.anoLectivoActivo));
      setConfigFinanceira(dbService.getConfiguracaoFinanceira(escola.id));
    };
    const handleLocalWrite = (e: Event) => {
      const key = (e as CustomEvent<{ key?: string }>).detail?.key;
      if (key === 'sge_presencas_alunos') {
        setPresencasAlunos(dbService.obterPresencasAlunos(undefined, undefined, escola.id, escola.anoLectivoActivo));
      } else if (key === 'sge_configuracoes_financeiras') {
        setConfigFinanceira(dbService.getConfiguracaoFinanceira(escola.id));
      } else if (key === 'sge_transacoes_financeiras') {
        setTransacoes(dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo));
      } else if (key === 'sge_registos_salarios') {
        setSalariosFolha(dbService.getRegistosSalarios(escola.id, escola.anoLectivoActivo));
      }
    };
    window.addEventListener('sge_dados_atualizados_remoto', syncConfig);
    window.addEventListener('sge_ano_lectivo_alterado', syncConfig);
    window.addEventListener('sge_local_write', handleLocalWrite);
    return () => {
      window.removeEventListener('sge_dados_atualizados_remoto', syncConfig);
      window.removeEventListener('sge_ano_lectivo_alterado', syncConfig);
      window.removeEventListener('sge_local_write', handleLocalWrite);
    };
  }, [escola.id, escola.anoLectivoActivo]);

  // Recarrega todos os dados financeiros sempre que o Diretor alternar o ano lectivo ou a escola ativa
  useEffect(() => {
    setTransacoes(dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo));
    setDespesas(dbService.getDespesasEscolares(escola.id, escola.anoLectivoActivo));
    setSalariosFolha(dbService.getRegistosSalarios(escola.id, escola.anoLectivoActivo));
    setPatrimonio(dbService.getPatrimonio(escola.id));
    setConfigFinanceira(dbService.getConfiguracaoFinanceira(escola.id));
    setEmolumentosCustomizados(dbService.getEmolumentosPersonalizados(escola.id));
    setDelegacoesLista(dbService.getDelegacoesCobranca(escola.id));
    setPresencasAlunos(dbService.obterPresencasAlunos(undefined, undefined, escola.id, escola.anoLectivoActivo));
    setRecibosMatriculaPorFolha(dbService.getRecibosMatriculaPorFolhaA4(escola.id));
    setRecibosEmolumentosPorFolha(dbService.getRecibosEmolumentosPorFolhaA4(escola.id));
    setFiltroTurmaDevedor('TODAS');
    setSelectedRecibosA4Ids([]);
  }, [escola.id, escola.anoLectivoActivo]);

  // Estados de feedback
  const [feedback, setFeedback] = useState<string | null>(null);
  const notificar = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  // Modais de Novos Emolumentos Criados pelo Diretor
  const [showNovoEmolumentoModal, setShowNovoEmolumentoModal] = useState(false);
  const [emolIdEdit, setEmolIdEdit] = useState<string | null>(null);
  const [emolNome, setEmolNome] = useState('');
  const [emolValorKz, setEmolValorKz] = useState<number>(5000);
  const [emolValorTexto, setEmolValorTexto] = useState<string>('5000');
  const [emolPeriodicidade, setEmolPeriodicidade] = useState<'Unico' | 'Mensal' | 'Anual' | 'Por_Solicitacao'>('Por_Solicitacao');
  const [emolNiveis, setEmolNiveis] = useState<Array<'Todos' | 'Primario' | 'ICiclo' | 'IICiclo'>>(['Todos']);
  const [emolClasses, setEmolClasses] = useState<string[]>(['Todas']);
  const [emolObrigatorio, setEmolObrigatorio] = useState(false);
  const [emolPermitirParcial, setEmolPermitirParcial] = useState(true);
  const [emolDiaVencimento, setEmolDiaVencimento] = useState<number>(10);
  const [emolMultaPct, setEmolMultaPct] = useState<number>(10);
  const [emolDescricao, setEmolDescricao] = useState('');
  const [erroModalEmolumento, setErroModalEmolumento] = useState<string | null>(null);
  const [erroModalDespesa, setErroModalDespesa] = useState<string | null>(null);
  const [erroModalEliminarDespesa, setErroModalEliminarDespesa] = useState<string | null>(null);
  const [despSenhaAutorizacao, setDespSenhaAutorizacao] = useState('');
  const [elimDespSenhaAutorizacao, setElimDespSenhaAutorizacao] = useState('');
  const [novaSenhaDespInline, setNovaSenhaDespInline] = useState('');
  const [confSenhaDespInline, setConfSenhaDespInline] = useState('');
  const [showGerirSenhaDespesasModal, setShowGerirSenhaDespesasModal] = useState(false);
  const [isOnlineNet, setIsOnlineNet] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [finOfflineLista, setFinOfflineLista] = useState(() => dbService.getFinanceiroOfflinePendente());
  const [escolaRef, setEscolaRef] = useState<Escola>(escola);

  useEffect(() => {
    setEscolaRef(escola);
  }, [escola]);

  useEffect(() => {
    const syncNet = () => {
      setIsOnlineNet(typeof navigator !== 'undefined' ? navigator.onLine : true);
      setFinOfflineLista(dbService.getFinanceiroOfflinePendente());
    };
    window.addEventListener('online', syncNet);
    window.addEventListener('offline', syncNet);
    window.addEventListener('sge_alerta_financeiro_offline', syncNet);
    window.addEventListener('sge_financeiro_offline_sincronizado', syncNet);
    return () => {
      window.removeEventListener('online', syncNet);
      window.removeEventListener('offline', syncNet);
      window.removeEventListener('sge_alerta_financeiro_offline', syncNet);
      window.removeEventListener('sge_financeiro_offline_sincronizado', syncNet);
    };
  }, []);
  const [perspetivaGraficoFin, setPerspetivaGraficoFin] = useState<'mensal' | 'anual'>('mensal');
  const [emolumentoParaExcluirId, setEmolumentoParaExcluirId] = useState<string | null>(null);
  const [patrimonioParaEliminar, setPatrimonioParaEliminar] = useState<{ id: string; nome: string } | null>(null);

  // Configuração de Recibos por Folha A4 (Matrícula/Confirmação e Emolumentos/Propinas)
  const [recibosMatriculaPorFolha, setRecibosMatriculaPorFolha] = useState<number>(() =>
    dbService.getRecibosMatriculaPorFolhaA4(escola.id)
  );
  const [recibosEmolumentosPorFolha, setRecibosEmolumentosPorFolha] = useState<number>(() =>
    dbService.getRecibosEmolumentosPorFolhaA4(escola.id)
  );

  // Relatório Financeiro (Resumido vs Detalhado + Período / Ano Completo + Orientação)
  const [relatorioTipo, setRelatorioTipo] = useState<'resumido' | 'detalhado'>('resumido');
  const [relatorioEscopo, setRelatorioEscopo] = useState<'ano_completo' | 'periodo'>('ano_completo');
  const [relatorioDataInicio, setRelatorioDataInicio] = useState<string>(() => `${new Date().toISOString().slice(0, 7)}-01`);
  const [relatorioDataFim, setRelatorioDataFim] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [relatorioOrientacao, setRelatorioOrientacao] = useState<'portrait' | 'landscape'>(() =>
    resolverOrientacaoPdfDocumento(
      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'mapa_financeiro'),
      'portrait'
    )
  );
  const [isExportingRelPdf, setIsExportingRelPdf] = useState(false);

  // Modais
  const [showNovoPagamentoModal, setShowNovoPagamentoModal] = useState(false);
  const [showNovaDespesaModal, setShowNovaDespesaModal] = useState(false);
  const [showNovoPatrimonioModal, setShowNovoPatrimonioModal] = useState(false);
  const [reciboParaImprimir, setReciboParaImprimir] = useState<TransacaoFinanceira | null>(null);
  const [recibosLoteEmitidos, setRecibosLoteEmitidos] = useState<TransacaoFinanceira[]>([]);
  const [selectedRecibosA4Ids, setSelectedRecibosA4Ids] = useState<string[]>([]);
  const [showRecibosA4Modal, setShowRecibosA4Modal] = useState(false);

  const parseValorLivre = (raw: string | number): number => {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    const limpo = String(raw || '').trim().replace(/\s+/g, '').replace(',', '.');
    const n = Number(limpo);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
  };

  const MESES_ANO_LETIVO_PADRAO = [
    'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto'
  ];

  const mesesPropinasConfigurados = useMemo(() => {
    const ativos = configFinanceira.mesesPropinasAtivos;
    if (ativos && ativos.length > 0) return ativos;
    return ['Setembro', 'Outubro', 'Novembro', 'Dezembro', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho'];
  }, [configFinanceira.mesesPropinasAtivos]);

  const handleToggleMesPropina = (mes: string) => {
    setConfigFinanceira(prev => {
      const atuais = (prev.mesesPropinasAtivos && prev.mesesPropinasAtivos.length > 0)
        ? prev.mesesPropinasAtivos
        : ['Setembro', 'Outubro', 'Novembro', 'Dezembro', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho'];
      const existe = atuais.includes(mes);
      if (existe && atuais.length <= 1) return prev;
      const atualizados = existe
        ? atuais.filter(m => m !== mes)
        : MESES_ANO_LETIVO_PADRAO.filter(m => atuais.includes(m) || m === mes);
      const novaConfig = { ...prev, mesesPropinasAtivos: atualizados, atualizadoEm: new Date().toISOString() };
      dbService.salvarConfiguracaoFinanceira(novaConfig);
      return novaConfig;
    });
  };

  const getNivelAcademicoClasse = (classe?: string): 'Primario' | 'ICiclo' | 'IICiclo' => {
    if (isEnsinoPrimario(classe)) return 'Primario';
    if (isPrimeiroCiclo(classe)) return 'ICiclo';
    if (isSegundoCiclo(classe)) return 'IICiclo';
    return 'ICiclo';
  };

  const formatarLabelNivel = (nivel: string): string => {
    if (nivel === 'Primario') return 'Ensino Primário';
    if (nivel === 'ICiclo') return 'Iº Ciclo';
    if (nivel === 'IICiclo') return 'IIº Ciclo';
    return 'Todos os Níveis';
  };

  const emolumentoAplicaAoAluno = (emol: ItemEmolumentoConfig, classeAluno?: string): boolean => {
    if (emol.ativo === false) return false;
    const cls = (classeAluno || '').trim();
    if (!cls) return true;

    const niveis = emol.niveisAcademicos || [];
    if (niveis.length > 0 && !niveis.includes('Todos')) {
      const nivelAluno = getNivelAcademicoClasse(cls);
      if (!niveis.includes(nivelAluno)) return false;
    }

    const classesAbr = emol.classesAbrangidas || [];
    if (classesAbr.length > 0 && !classesAbr.includes('Todas')) {
      const matchCls = classesAbr.some(c => normalizarClasse(c) === normalizarClasse(cls));
      if (!matchCls) return false;
    }
    return true;
  };

  const valorBaseEmolumentoParaClasse = (emol: ItemEmolumentoConfig, classeAluno?: string): number => {
    const cls = (classeAluno || '').trim();
    if (cls && emol.valoresPorClasse) {
      if (Number(emol.valoresPorClasse[cls]) > 0) return Number(emol.valoresPorClasse[cls]);
      const matchKey = Object.keys(emol.valoresPorClasse).find(k => normalizarClasse(k) === normalizarClasse(cls));
      if (matchKey && Number(emol.valoresPorClasse[matchKey]) > 0) return Number(emol.valoresPorClasse[matchKey]);
    }
    return Number(emol.valorPadraoKz || 0);
  };

  const resolverTaxaFaltaInjustificada = (classeAluno?: string): number => {
    const cfg = configFinanceira.taxasFaltaInjustificada;
    if (!cfg || cfg.ativo === false) return 0;
    const cls = (classeAluno || '').trim();
    if (cls && cfg.porClasse) {
      if (Number(cfg.porClasse[cls]) > 0) return Number(cfg.porClasse[cls]);
      const matchKey = Object.keys(cfg.porClasse).find(k => normalizarClasse(k) === normalizarClasse(cls));
      if (matchKey && Number(cfg.porClasse[matchKey]) > 0) return Number(cfg.porClasse[matchKey]);
    }
    const nivel = getNivelAcademicoClasse(cls);
    const valNivel = Number(cfg.porNivel?.[nivel] || 0);
    if (valNivel > 0) return valNivel;
    return Number(cfg.valorPadraoKz || 0);
  };

  const contarFaltasInjustificadasAluno = (aluno: Aluno): number => {
    const anoActivo = (escola.anoLectivoActivo || '').trim();
    return presencasAlunos.filter(p => {
      if (p.alunoId !== aluno.id) return false;
      if (p.estado !== 'Falta_Injustificada') return false;
      if (escola.id !== 'todas' && p.escolaId && p.escolaId !== escola.id) return false;
      if (anoActivo && p.anoLectivo !== anoActivo) return false;
      return true;
    }).length;
  };

  const obterEmolumentoVirtualFaltas = (alunoIdSel: string): ItemEmolumentoConfig | null => {
    if (!alunoIdSel) return null;
    const alunoSel = alunos.find(a => a.id === alunoIdSel);
    if (!alunoSel) return null;
    const turmaSel = turmas.find(t => t.id === alunoSel.turmaId);
    const clsKey = alunoSel.classeId || turmaSel?.classe || '';
    const qtdFaltas = contarFaltasInjustificadasAluno(alunoSel);
    const taxaUnit = resolverTaxaFaltaInjustificada(clsKey);
    const previstoFaltas = Math.round(qtdFaltas * taxaUnit * 100) / 100;
    if (previstoFaltas <= 0) return null;
    return {
      id: 'emol-falta-injustificada',
      escolaId: escola.id,
      nome: 'Taxa de Falta Injustificada',
      descricao: `${qtdFaltas} falta(s) injustificada(s) × ${taxaUnit.toLocaleString('pt-AO')} Kz (${clsKey || formatarLabelNivel(getNivelAcademicoClasse(clsKey))})`,
      valorPadraoKz: previstoFaltas,
      periodicidade: 'Por_Solicitacao',
      classesAbrangidas: ['Todas'],
      niveisAcademicos: ['Todos'],
      obrigatorio: true,
      permitirPagamentoParcial: true,
      ativo: true,
      dataCriacao: new Date().toISOString()
    };
  };

  // Catálogo estrito: reconhece APENAS emolumentos efetivamente cadastrados pela Direção da escola
  const emolumentosAtivosRegistrados = useMemo(
    () => emolumentosCustomizados.filter(e => e.ativo !== false && e.nome?.trim()),
    [emolumentosCustomizados]
  );

  const emolumentosCatalogoCompleto = useMemo(() => {
    return emolumentosAtivosRegistrados.map(e => ({
      id: e.id,
      nome: e.nome.trim() as TipoEmolumento,
      valorPadraoKz: e.valorPadraoKz || 0,
      isMensal: e.periodicidade === 'Mensal' || e.nome.toLowerCase().includes('propina'),
      config: e
    }));
  }, [emolumentosAtivosRegistrados]);

  const todosEmolumentosDisponiveis: TipoEmolumento[] = useMemo(() => {
    return emolumentosCatalogoCompleto.map(e => e.nome);
  }, [emolumentosCatalogoCompleto]);

  // Estados de Delegação de Cobrança
  const [showNovaDelegacaoModal, setShowNovaDelegacaoModal] = useState(false);
  const [delFuncionarioId, setDelFuncionarioId] = useState('');
  const [delEmolumentos, setDelEmolumentos] = useState<TipoEmolumento[]>([]);
  const [delLimiteKz, setDelLimiteKz] = useState<number | undefined>(undefined);
  const [delPermitirAnulacao, setDelPermitirAnulacao] = useState(false);
  const [delObservacoes, setDelObservacoes] = useState('');

  const emolumentosPermitidosFormulario = useMemo(() => {
    if (isUsuarioDelegado && minhaDelegacao && minhaDelegacao.emolumentosPermitidos?.length > 0) {
      return todosEmolumentosDisponiveis.filter(nome =>
        minhaDelegacao.emolumentosPermitidos.some(p => p.toLowerCase() === nome.toLowerCase())
      );
    }
    return todosEmolumentosDisponiveis;
  }, [isUsuarioDelegado, minhaDelegacao, todosEmolumentosDisponiveis]);

  // Estados Formulário Pagamento (Suporta seleção múltipla de emolumentos e vários meses de propina)
  const [pagAlunoId, setPagAlunoId] = useState('');
  const [pagEmolumentoId, setPagEmolumentoId] = useState('');
  const [pagEmolumentoIds, setPagEmolumentoIds] = useState<string[]>([]);
  const [pagTipo, setPagTipo] = useState<TipoPagamentoEscolar>(() => {
    return (todosEmolumentosDisponiveis[0] as TipoPagamentoEscolar) || ('' as any);
  });
  const [pagMes, setPagMes] = useState<string>(() => {
    const iniciais = configFinanceira.mesesPropinasAtivos && configFinanceira.mesesPropinasAtivos.length > 0
      ? configFinanceira.mesesPropinasAtivos
      : ['Setembro', 'Outubro', 'Novembro', 'Dezembro', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho'];
    return iniciais[0] || 'Setembro';
  });
  const [pagMesesSelecionados, setPagMesesSelecionados] = useState<string[]>(() => {
    const iniciais = configFinanceira.mesesPropinasAtivos && configFinanceira.mesesPropinasAtivos.length > 0
      ? configFinanceira.mesesPropinasAtivos
      : ['Setembro', 'Outubro', 'Novembro', 'Dezembro', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho'];
    return iniciais[0] ? [iniciais[0]] : ['Setembro'];
  });
  const [pagValoresPorLinha, setPagValoresPorLinha] = useState<Record<string, number>>({});
  const [pagModalidade, setPagModalidade] = useState<'Total' | 'Parcial'>('Total');
  const [pagValor, setPagValor] = useState<number>(0);
  const [pagMetodo, setPagMetodo] = useState<MetodoPagamentoEscolar>('Multicaixa / TPA');
  const [pagComprovativo, setPagComprovativo] = useState('');
  const [pagObservacao, setPagObservacao] = useState('');

  const alunoSelecionadoPagamento = useMemo(
    () => alunos.find(a => a.id === pagAlunoId),
    [alunos, pagAlunoId]
  );

  const classeAlunoPagamento = useMemo(() => {
    if (!alunoSelecionadoPagamento) return '';
    const t = turmas.find(tm => tm.id === alunoSelecionadoPagamento.turmaId);
    return alunoSelecionadoPagamento.classeId || t?.classe || '';
  }, [alunoSelecionadoPagamento, turmas]);

  const emolumentosAplicaveisAoAluno = useMemo(() => {
    const base = emolumentosAtivosRegistrados.filter(em => {
      if (isUsuarioDelegado && minhaDelegacao && minhaDelegacao.emolumentosPermitidos?.length > 0) {
        const permitido = minhaDelegacao.emolumentosPermitidos.some(
          p => p.toLowerCase() === em.nome.trim().toLowerCase()
        );
        if (!permitido) return false;
      }
      if (classeAlunoPagamento) {
        return emolumentoAplicaAoAluno(em, classeAlunoPagamento);
      }
      return true;
    });
    const virtFaltas = pagAlunoId ? obterEmolumentoVirtualFaltas(pagAlunoId) : null;
    if (virtFaltas) {
      return [...base, virtFaltas];
    }
    return base;
  }, [emolumentosAtivosRegistrados, isUsuarioDelegado, minhaDelegacao, classeAlunoPagamento, pagAlunoId, presencasAlunos, configFinanceira.taxasFaltaInjustificada]);

  useEffect(() => {
    if (emolumentosAplicaveisAoAluno.length === 0) {
      if (pagEmolumentoId) setPagEmolumentoId('');
      if (pagEmolumentoIds.length > 0) setPagEmolumentoIds([]);
      if (pagTipo) setPagTipo('' as any);
      return;
    }
    const validIds = new Set(emolumentosAplicaveisAoAluno.map(e => e.id));
    const filtrados = pagEmolumentoIds.filter(id => validIds.has(id));
    if (filtrados.length === 0) {
      const atual = emolumentosAplicaveisAoAluno.find(
        e => (pagEmolumentoId && e.id === pagEmolumentoId) || e.nome.trim().toLowerCase() === String(pagTipo || '').trim().toLowerCase()
      ) || emolumentosAplicaveisAoAluno[0];
      setPagEmolumentoId(atual.id);
      setPagEmolumentoIds([atual.id]);
      setPagTipo(atual.nome.trim() as TipoPagamentoEscolar);
    } else if (filtrados.length !== pagEmolumentoIds.length) {
      setPagEmolumentoIds(filtrados);
      setPagEmolumentoId(filtrados[0]);
    }
  }, [emolumentosAplicaveisAoAluno]);

  useEffect(() => {
    if (mesesPropinasConfigurados.length > 0) {
      if (!mesesPropinasConfigurados.includes(pagMes)) {
        setPagMes(mesesPropinasConfigurados[0]);
      }
      setPagMesesSelecionados(prev => {
        const val = prev.filter(m => mesesPropinasConfigurados.includes(m));
        return val.length > 0 ? val : [mesesPropinasConfigurados[0]];
      });
    }
  }, [mesesPropinasConfigurados]);

  const emolumentosSelecionadosModal = useMemo(() => {
    const idsSet = new Set(pagEmolumentoIds);
    const list = emolumentosAplicaveisAoAluno.filter(e => idsSet.has(e.id));
    if (list.length > 0) return list;
    const single =
      emolumentosAplicaveisAoAluno.find(e => e.id === pagEmolumentoId) ||
      emolumentosAplicaveisAoAluno.find(e => e.nome.trim().toLowerCase() === String(pagTipo || '').trim().toLowerCase());
    return single ? [single] : [];
  }, [emolumentosAplicaveisAoAluno, pagEmolumentoIds, pagEmolumentoId, pagTipo]);

  const emolumentoSelecionadoModal = useMemo(
    () => emolumentosSelecionadosModal[0] || null,
    [emolumentosSelecionadosModal]
  );

  const pagTipoEhMensal = useMemo(() => {
    if (emolumentosSelecionadosModal.length > 0) {
      return emolumentosSelecionadosModal.some(
        em => em.periodicidade === 'Mensal' || em.nome.toLowerCase().includes('propina')
      );
    }
    return String(pagTipo || '').toLowerCase().includes('propina');
  }, [emolumentosSelecionadosModal, pagTipo]);

  const resolverValorPadraoEmolumento = (tipoPag: string, alunoIdSel: string, emolIdSel?: string): number | null => {
    const alunoSel = alunos.find(a => a.id === alunoIdSel);
    const turmaSel = alunoSel ? turmas.find(t => t.id === alunoSel.turmaId) : undefined;
    const clsKey = alunoSel?.classeId || turmaSel?.classe || '';
    const emol =
      (emolIdSel ? emolumentosAtivosRegistrados.find(e => e.id === emolIdSel) : undefined) ||
      emolumentosAtivosRegistrados.find(e => e.nome.trim().toLowerCase() === (tipoPag || '').trim().toLowerCase());
    if (!emol) return null;
    return valorBaseEmolumentoParaClasse(emol, clsKey);
  };

  const calcularSaldoEmolumentoAluno = (
    alunoIdSel: string,
    emol: ItemEmolumentoConfig | null,
    mesRef?: string
  ): { valorPrevisto: number; jaPago: number; saldoRestante: number } => {
    if (!emol) return { valorPrevisto: 0, jaPago: 0, saldoRestante: 0 };
    const alunoSel = alunos.find(a => a.id === alunoIdSel);
    const turmaSel = alunoSel ? turmas.find(t => t.id === alunoSel.turmaId) : undefined;
    const clsKey = alunoSel?.classeId || turmaSel?.classe || '';
    const valorPrevisto = emol.id === 'emol-falta-injustificada'
      ? Number(emol.valorPadraoKz || 0)
      : valorBaseEmolumentoParaClasse(emol, clsKey);
    if (!alunoIdSel) return { valorPrevisto, jaPago: 0, saldoRestante: valorPrevisto };

    const ehMensal = emol.periodicidade === 'Mensal' || emol.nome.toLowerCase().includes('propina');
    const mesAlvoLower = (mesRef || '').trim().toLowerCase();

    const pagos = transacoes.filter(t => {
      if (t.status !== 'Confirmado' || t.alunoId !== alunoIdSel) return false;
      const mesmoEmol =
        (t.emolumentoId && t.emolumentoId === emol.id) ||
        t.tipo.trim().toLowerCase() === emol.nome.trim().toLowerCase();
      if (!mesmoEmol) return false;
      if (ehMensal && mesAlvoLower) {
        const tMes = (t.mesReferencia || '').trim().toLowerCase();
        return tMes === mesAlvoLower || tMes.startsWith(mesAlvoLower);
      }
      return true;
    });

    const jaPago = pagos.reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0);
    const saldoRestante = Math.max(0, valorPrevisto - jaPago);
    return { valorPrevisto, jaPago, saldoRestante };
  };

  // Estados Formulário Despesa
  const [despDescricao, setDespDescricao] = useState('');
  const [despCategoria, setDespCategoria] = useState<CategoriaDespesaEscolar>('Combustível / Gerador');
  const [despValor, setDespValor] = useState<number>(50000);
  const [despBeneficiario, setDespBeneficiario] = useState('');
  const [despMetodo, setDespMetodo] = useState<MetodoPagamentoEscolar>('Transferência Bancária');
  const [despComprovativo, setDespComprovativo] = useState('');
  const [despObservacao, setDespObservacao] = useState('');

  // Estados Formulário Património
  const [patNome, setPatNome] = useState('');
  const [patCategoria, setPatCategoria] = useState<CategoriaPatrimonio>('Mobiliário Escolar (Carteiras/Secretárias)');
  const [patSala, setPatSala] = useState('');
  const [patQuantidade, setPatQuantidade] = useState<number>(1);
  const [patEstado, setPatEstado] = useState<'Novo' | 'Em Uso' | 'Bom' | 'Regular' | 'Danificado' | 'Para Abate'>('Bom');
  const [patValor, setPatValor] = useState<number>(150000);
  const [patResponsavel, setPatResponsavel] = useState(currentUser.nomeCompleto);

  // Estados de Revisão de Património (Continuidade Plurianual)
  const [itemParaRevisar, setItemParaRevisar] = useState<ItemPatrimonio | null>(null);
  const [revEstado, setRevEstado] = useState<'Novo' | 'Em Uso' | 'Bom' | 'Regular' | 'Danificado' | 'Para Abate' | 'Já Não Existe / Abatido'>('Bom');
  const [revStatus, setRevStatus] = useState<'Confirmado' | 'Em Uso' | 'Danificado' | 'Inexistente' | 'Para_Abate'>('Confirmado');
  const [revQtd, setRevQtd] = useState<number>(1);
  const [revLocalDestino, setRevLocalDestino] = useState<string>('');
  const [revObs, setRevObs] = useState('');
  const [isExportingPatPdf, setIsExportingPatPdf] = useState(false);
  const [patrimonioOrientacaoPdf, setPatrimonioOrientacaoPdf] = useState<'portrait' | 'landscape'>(() =>
    resolverOrientacaoPdfDocumento(
      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'mapa_financeiro'),
      'landscape'
    )
  );

  const handleBaixarPdfPatrimonioFin = async () => {
    const el = document.getElementById('financeiro-patrimonio-inventario-pdf');
    if (!el || isExportingPatPdf) return;
    setIsExportingPatPdf(true);
    try {
      const sigla = (escola.sigla || escola.nomeOficial || 'SGE').replace(/[^a-zA-Z0-9_-]/g, '_');
      const ano = (escola.anoLectivoActivo || new Date().getFullYear().toString()).replace(/[^a-zA-Z0-9_-]/g, '_');
      await downloadElementAsPdf(el, `Inventario_Patrimonio_${sigla}_${ano}.pdf`, {
        orientation: patrimonioOrientacaoPdf,
        format: 'a4',
        marginMm: 10
      });
      notificar('Inventário de Património exportado em PDF com sucesso!');
    } catch (err) {
      console.error('Falha ao gerar PDF do inventário patrimonial:', err);
      window.print();
    } finally {
      setIsExportingPatPdf(false);
    }
  };

  const handleSalvarRevisaoPatrimonio = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemParaRevisar) return;
    const qtdDisp = Math.max(1, Number(itemParaRevisar.quantidade || 1));
    const qtdMover = Math.min(qtdDisp, Math.max(1, Math.floor(Number(revQtd || qtdDisp))));
    const estadoFinal: any =
      revStatus === 'Inexistente'
        ? 'Já Não Existe / Abatido'
        : revStatus === 'Em Uso'
        ? 'Em Uso'
        : revEstado;

    if (qtdMover < qtdDisp || itemParaRevisar.estadoConservacao === 'Novo' || revStatus === 'Inexistente' || revStatus === 'Em Uso') {
      const res = dbService.movimentarQuantidadePatrimonio({
        itemId: itemParaRevisar.id,
        destinoEstado: estadoFinal,
        quantidadeMover: qtdMover,
        novaLocalizacao: revLocalDestino.trim() || itemParaRevisar.localizacao || itemParaRevisar.salaLocalizacao,
        responsavel: currentUser.nomeCompleto,
        observacoes: revObs,
        statusInventario: revStatus
      });
      notificar(res.mensagem);
    } else {
      dbService.revisarItemPatrimonio(
        itemParaRevisar.id,
        estadoFinal,
        revStatus,
        currentUser.nomeCompleto,
        revObs
      );
      notificar(`Revisão de inventário para "${itemParaRevisar.nomeItem || itemParaRevisar.designacao}" registada com sucesso.`);
    }
    setPatrimonio(dbService.getPatrimonio(escola.id));
    setItemParaRevisar(null);
    setRevObs('');
  };

  // Filtros de busca com sanitização e proteção anti-ReDoS
  const [buscaPagamento, setBuscaPagamento] = useState('');
  const [buscaDespesa, setBuscaDespesa] = useState('');
  const [buscaPatrimonio, setBuscaPatrimonio] = useState('');
  const [filtroTurmaDevedor, setFiltroTurmaDevedor] = useState('TODAS');
  const [pesquisaDevedor, setPesquisaDevedor] = useState('');
  const [filtroEstadoDivida, setFiltroEstadoDivida] = useState<'TODOS' | 'PARCIAIS' | 'SEM_PAGAMENTO'>('TODOS');

  const todasClasses = useMemo(() => [
    'Iniciação',
    ...CLASSES_ENSINO_PRIMARIO.filter(c => c !== 'Iniciação'),
    ...CLASSES_PRIMEIRO_CICLO,
    ...CLASSES_SEGUNDO_CICLO
  ], []);

  const [modalPagFiltroClasse, setModalPagFiltroClasse] = useState('TODAS');
  const [modalPagBuscaAluno, setModalPagBuscaAluno] = useState('');
  const [mostrarTodosAnosPagamento, setMostrarTodosAnosPagamento] = useState(false);
  const [mostrarAnosPassadosDevedores, setMostrarAnosPassadosDevedores] = useState(false);
  const [pagQuitacaoTotal, setPagQuitacaoTotal] = useState(false);

  // Estados para Edição de Pagamentos pela Direção com Auditoria
  const [transacaoParaEditar, setTransacaoParaEditar] = useState<TransacaoFinanceira | null>(null);
  const [showEditarPagamentoModal, setShowEditarPagamentoModal] = useState(false);
  const [editValor, setEditValor] = useState<number>(0);
  const [editMetodo, setEditMetodo] = useState<MetodoPagamentoEscolar>('Transferência Bancária');
  const [editComprovativo, setEditComprovativo] = useState('');
  const [editMesReferencia, setEditMesReferencia] = useState('');
  const [editMotivoAuditoria, setEditMotivoAuditoria] = useState('');

  const handleAbrirEditarPagamento = (t: TransacaoFinanceira) => {
    setTransacaoParaEditar(t);
    setEditValor(t.valorTotalKz || t.valorKz || 0);
    setEditMetodo(t.metodoPagamento || 'Transferência Bancária');
    setEditComprovativo(t.numeroBordero || t.comprovativo || '');
    setEditMesReferencia(t.mesReferencia || '');
    setEditMotivoAuditoria('');
    setShowEditarPagamentoModal(true);
  };

  const sincronizarStatusDividaAluno = (alunoIdAlvo?: string, listaTransacoesAtual?: TransacaoFinanceira[]) => {
    if (!alunoIdAlvo) return;
    const al = alunos.find(a => a.id === alunoIdAlvo);
    if (!al || al.propinaStatus === 'Isento' || al.estado === 'Desistente' || al.estado === 'Transferido') return;
    const det = obterDetalhesDividaAluno(al, listaTransacoesAtual);
    const novoStatus: Aluno['propinaStatus'] = !det.ehDevedor && det.saldoAnualRestante <= 0.01 ? 'Regularizada' : 'Pendente';
    if (al.propinaStatus !== novoStatus) {
      const atualizado: Aluno = { ...al, propinaStatus: novoStatus, escolaId: al.escolaId || escola.id };
      dbService.salvarAluno(atualizado);
      if (onSalvarAluno) onSalvarAluno(atualizado);
    }
  };

  const handleSalvarEdicaoPagamento = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transacaoParaEditar) return;
    if (!editMotivoAuditoria.trim()) {
      notificar('O motivo da auditoria/retificação é obrigatório por normas de prestação de contas.');
      return;
    }
    const sucesso = dbService.editarTransacaoComAuditoria(
      transacaoParaEditar.id,
      {
        valorTotalKz: editValor,
        valorKz: editValor,
        metodoPagamento: editMetodo,
        numeroBordero: editComprovativo,
        mesReferencia: editMesReferencia
      },
      currentUser.nomeCompleto,
      editMotivoAuditoria.trim()
    );

    if (sucesso) {
      const atualizadas = dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo);
      setTransacoes(atualizadas);
      sincronizarStatusDividaAluno(transacaoParaEditar.alunoId, atualizadas);
      setShowEditarPagamentoModal(false);
      setTransacaoParaEditar(null);
      notificar(`Recibo N.º ${transacaoParaEditar.numeroRecibo} editado e auditado com sucesso.`);
    } else {
      notificar('Falha ao atualizar o pagamento.');
    }
  };

  // Estados para Eliminar / Anular Pagamentos e Despesas com Auditoria (Direção)
  const [transacaoParaEliminar, setTransacaoParaEliminar] = useState<TransacaoFinanceira | null>(null);
  const [showEliminarPagamentoModal, setShowEliminarPagamentoModal] = useState(false);
  const [motivoEliminarPagamento, setMotivoEliminarPagamento] = useState('');

  const [despesaParaEliminar, setDespesaParaEliminar] = useState<DespesaEscolar | null>(null);
  const [showEliminarDespesaModal, setShowEliminarDespesaModal] = useState(false);
  const [motivoEliminarDespesa, setMotivoEliminarDespesa] = useState('');

  const handleAbrirEliminarPagamento = (t: TransacaoFinanceira) => {
    setTransacaoParaEliminar(t);
    setMotivoEliminarPagamento('');
    setShowEliminarPagamentoModal(true);
  };

  const handleConfirmarEliminarPagamento = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transacaoParaEliminar) return;
    if (!motivoEliminarPagamento.trim()) {
      notificar('O motivo da anulação/eliminação do pagamento é obrigatório.');
      return;
    }
    const alunoIdAfetado = transacaoParaEliminar.alunoId;
    const sucesso = dbService.eliminarTransacaoFinanceira(
      transacaoParaEliminar.id,
      currentUser.nomeCompleto,
      motivoEliminarPagamento.trim()
    );
    if (sucesso) {
      if (isUsuarioDelegado) {
        try {
          dbService.registarAcaoDelegada({
            escolaId: escola.id,
            funcionarioId: currentUser.id,
            funcionarioNome: currentUser.nomeCompleto,
            tipo: 'CobrancaEmolumentos',
            acao: 'Anulacao',
            alunoNome: transacaoParaEliminar.alunoNome || 'Discente',
            alunoId: transacaoParaEliminar.alunoId,
            valorCobrado: transacaoParaEliminar.valorTotalKz,
            numeroRecibo: transacaoParaEliminar.numeroRecibo,
            formaPagamento: transacaoParaEliminar.metodoPagamento,
            detalhes: `Anulação/Eliminação de recibo nº ${transacaoParaEliminar.numeroRecibo} (${transacaoParaEliminar.tipo} · ${transacaoParaEliminar.valorTotalKz.toLocaleString('pt-AO')} Kz). Motivo: ${motivoEliminarPagamento.trim()}`
          });
        } catch {}
      }
      const atualizadas = dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo);
      setTransacoes(atualizadas);
      sincronizarStatusDividaAluno(alunoIdAfetado, atualizadas);
      setShowEliminarPagamentoModal(false);
      setTransacaoParaEliminar(null);
      notificar(`Recibo N.º ${transacaoParaEliminar.numeroRecibo} eliminado/anulado com sucesso.`);
    } else {
      notificar('Erro ao eliminar a transação financeira.');
    }
  };

  const handleAbrirEliminarDespesa = (d: DespesaEscolar) => {
    setDespesaParaEliminar(d);
    setMotivoEliminarDespesa('');
    setElimDespSenhaAutorizacao('');
    setErroModalEliminarDespesa(null);
    setShowEliminarDespesaModal(true);
  };

  const handleConfirmarEliminarDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!despesaParaEliminar) return;
    setErroModalEliminarDespesa(null);
    if (!motivoEliminarDespesa.trim()) {
      setErroModalEliminarDespesa('O motivo da anulação/eliminação da despesa é obrigatório.');
      return;
    }
    if (!dbService.escolaTemSenhaDespesas(escola.id)) {
      setErroModalEliminarDespesa('Nenhuma senha de autorização de despesas foi definida pela Direção/Administração em Configurações.');
      return;
    }
    const podeGerir = dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id);
    const senhaValida = await dbService.verificarSenhaDespesasUsuario(
      escola.id,
      elimDespSenhaAutorizacao,
      podeGerir && dbService.usuarioTemSenhaDespesas(escola.id, currentUser.id) ? currentUser.id : undefined
    );
    if (!senhaValida) {
      setErroModalEliminarDespesa('Senha de autorização de despesas incorreta. Verifique com a Direção da escola.');
      return;
    }
    const sucesso = dbService.eliminarDespesaEscolar(
      despesaParaEliminar.id,
      currentUser.nomeCompleto,
      motivoEliminarDespesa.trim()
    );
    if (sucesso) {
      setDespesas(dbService.getDespesasEscolares(escola.id, escola.anoLectivoActivo));
      setShowEliminarDespesaModal(false);
      setDespesaParaEliminar(null);
      setElimDespSenhaAutorizacao('');
      notificar(`Despesa "${despesaParaEliminar.descricao}" eliminada com sucesso.`);
    } else {
      setErroModalEliminarDespesa('Erro ao eliminar a despesa.');
    }
  };

  const alunosParaPagamento = useMemo(() => {
    let list = alunos.filter(a => a.escolaId === escola.id || escola.id === 'todas');
    // Por padrão institucional, apenas alunos do ano letivo ativo aparecem para pagamentos
    if (!mostrarTodosAnosPagamento) {
      const anoActivo = escola.anoLectivoActivo || '';
      if (anoActivo) {
        list = list.filter(a => a.anoLectivo === anoActivo || a.anoMatricula === anoActivo);
      }
    }
    if (modalPagFiltroClasse !== 'TODAS') {
      list = list.filter(a => {
        const t = turmas.find(tm => tm.id === a.turmaId);
        const cl = t ? normalizarClasse(t.classe) : normalizarClasse(a.classeId);
        return cl === normalizarClasse(modalPagFiltroClasse);
      });
    }
    if (modalPagBuscaAluno.trim()) {
      list = list.filter(a => 
        safeSearchMatch(a.nomeCompleto, modalPagBuscaAluno) ||
        safeSearchMatch(a.codigoMatricula, modalPagBuscaAluno) ||
        safeSearchMatch(a.numeroProcesso, modalPagBuscaAluno) ||
        safeSearchMatch(a.numeroBI, modalPagBuscaAluno)
      );
    }
    return [...list].sort((a, b) =>
      (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
    );
  }, [alunos, escola.id, escola.anoLectivoActivo, mostrarTodosAnosPagamento, modalPagFiltroClasse, modalPagBuscaAluno, turmas]);

  // Cálculo real e transparente de dívidas com base EXCLUSIVA nos emolumentos cadastrados aplicáveis à Classe & Nível Académico
  const obterDetalhesDividaAluno = (aluno: Aluno, transacoesLista: TransacaoFinanceira[] = transacoes) => {
    if (aluno.estado === 'Desistente' || aluno.estado === 'Transferido') {
      return {
        valorMensalidade: 0,
        totalPagoPropinas: 0,
        valorAnualTotal: 0,
        saldoAnualRestante: 0,
        valorPagoNaParcelaAtual: 0,
        faltaPagarParcelaAtual: 0,
        saldoDevedor: 0,
        mesesCompletosPagos: 0,
        temPagamentoParcial: false,
        faltasInjustificadasCount: 0,
        dividaFaltasInjustificadasKz: 0,
        itensPendentes: [] as Array<{
          emolumento: ItemEmolumentoConfig;
          previstoTotal: number;
          pago: number;
          restante: number;
          proximaParcela: number;
          parcial: boolean;
        }>,
        ehDevedor: false
      };
    }

    const turma = turmas.find(t => t.id === aluno.turmaId);
    const classeKey = aluno.classeId || turma?.classe || '';
    const emolumentosAluno = emolumentosAtivosRegistrados.filter(e => emolumentoAplicaAoAluno(e, classeKey));
    const totalMesesLetivos = Math.max(1, mesesPropinasConfigurados.length || 10);

    let valorAnualTotal = 0;
    let totalPagoAplicavel = 0;
    let temPagamentoParcial = false;
    let faltaPagarParcelaAtual = 0;
    let valorMensalidadeRef = 0;

    const itensPendentes: Array<{
      emolumento: ItemEmolumentoConfig;
      previstoTotal: number;
      pago: number;
      restante: number;
      proximaParcela: number;
      parcial: boolean;
    }> = [];

    emolumentosAluno.forEach(emol => {
      const unitario = valorBaseEmolumentoParaClasse(emol, classeKey);
      const ehMensal = emol.periodicidade === 'Mensal' || emol.nome.toLowerCase().includes('propina');
      if (ehMensal && valorMensalidadeRef === 0) valorMensalidadeRef = unitario;

      const pagamentosItem = transacoesLista.filter(
        t =>
          t.status === 'Confirmado' &&
          t.alunoId === aluno.id &&
          ((t.emolumentoId && t.emolumentoId === emol.id) ||
            t.tipo.trim().toLowerCase() === emol.nome.trim().toLowerCase())
      );
      const pagoItem = Math.round(pagamentosItem.reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0) * 100) / 100;

      let previstoItem = 0;
      if (ehMensal && (emol.obrigatorio || emol.nome.toLowerCase().includes('propina'))) {
        previstoItem = unitario * totalMesesLetivos;
      } else if (emol.obrigatorio) {
        previstoItem = unitario;
      } else if (pagoItem > 0 && pagoItem < unitario - 0.01) {
        // Emolumento facultativo com pagamento parcial iniciado mantém dívida até liquidação total
        previstoItem = unitario;
      }

      previstoItem = Math.round(previstoItem * 100) / 100;
      if (previstoItem <= 0) return;

      valorAnualTotal += previstoItem;
      totalPagoAplicavel += Math.min(pagoItem, previstoItem);
      const restanteBruto = previstoItem - pagoItem;
      const restanteItem = restanteBruto <= 0.01 ? 0 : Math.round(restanteBruto * 100) / 100;

      if (restanteItem > 0) {
        const pagoNaParcela = unitario > 0 ? pagoItem % unitario : 0;
        const ehParcial = pagoNaParcela > 0.01 || (pagoItem > 0 && pagoItem < previstoItem - 0.01 && !ehMensal);
        if (ehParcial) temPagamentoParcial = true;
        const proximaParcela =
          pagoNaParcela > 0.01
            ? Math.max(0, Math.round((unitario - pagoNaParcela) * 100) / 100)
            : Math.min(unitario, restanteItem);

        itensPendentes.push({
          emolumento: emol,
          previstoTotal: previstoItem,
          pago: pagoItem,
          restante: restanteItem,
          proximaParcela,
          parcial: ehParcial
        });
      }
    });

    // Sincronização automática: Taxa por Faltas Injustificadas do aluno (Classe / Nível Académico)
    const faltasInjustificadasCount = contarFaltasInjustificadasAluno(aluno);
    const taxaFaltaUnit = resolverTaxaFaltaInjustificada(classeKey);
    const previstoFaltas = Math.round(faltasInjustificadasCount * taxaFaltaUnit * 100) / 100;
    let dividaFaltasInjustificadasKz = 0;

    if (previstoFaltas > 0) {
      const pagamentosFaltas = transacoesLista.filter(
        t =>
          t.status === 'Confirmado' &&
          t.alunoId === aluno.id &&
          (t.emolumentoId === 'emol-falta-injustificada' ||
            t.tipo.trim().toLowerCase() === 'taxa de falta injustificada')
      );
      const pagoFaltas = Math.round(pagamentosFaltas.reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0) * 100) / 100;
      valorAnualTotal += previstoFaltas;
      totalPagoAplicavel += Math.min(pagoFaltas, previstoFaltas);
      dividaFaltasInjustificadasKz = Math.max(0, Math.round((previstoFaltas - pagoFaltas) * 100) / 100);

      if (dividaFaltasInjustificadasKz > 0.01) {
        if (pagoFaltas > 0.01) temPagamentoParcial = true;
        itensPendentes.push({
          emolumento: {
            id: 'emol-falta-injustificada',
            escolaId: escola.id,
            nome: 'Taxa de Falta Injustificada',
            descricao: `${faltasInjustificadasCount} falta(s) injustificada(s) × ${taxaFaltaUnit.toLocaleString('pt-AO')} Kz`,
            valorPadraoKz: previstoFaltas,
            periodicidade: 'Por_Solicitacao',
            classesAbrangidas: ['Todas'],
            niveisAcademicos: ['Todos'],
            obrigatorio: true,
            permitirPagamentoParcial: true,
            ativo: true,
            dataCriacao: new Date().toISOString()
          },
          previstoTotal: previstoFaltas,
          pago: pagoFaltas,
          restante: dividaFaltasInjustificadasKz,
          proximaParcela: dividaFaltasInjustificadasKz,
          parcial: pagoFaltas > 0.01
        });
      }
    }

    // Sincronização automática: Taxa de Transporte do Aluno (quando configurada na Ficha 360°)
    const taxaTransportePrevista = Math.max(0, Number(aluno.taxaTransporteKz || 0));
    if (taxaTransportePrevista > 0) {
      const pagamentosTransp = transacoesLista.filter(
        t =>
          t.status === 'Confirmado' &&
          t.alunoId === aluno.id &&
          (t.emolumentoId === 'emol-transporte-escolar' ||
            t.tipo.trim().toLowerCase() === 'taxa de transporte escolar')
      );
      const pagoTransp = Math.round(pagamentosTransp.reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0) * 100) / 100;
      valorAnualTotal += taxaTransportePrevista;
      totalPagoAplicavel += Math.min(pagoTransp, taxaTransportePrevista);
      const dividaTransp = Math.max(0, Math.round((taxaTransportePrevista - pagoTransp) * 100) / 100);
      if (dividaTransp > 0.01) {
        if (pagoTransp > 0.01) temPagamentoParcial = true;
        itensPendentes.push({
          emolumento: {
            id: 'emol-transporte-escolar',
            escolaId: escola.id,
            nome: 'Taxa de Transporte Escolar',
            descricao: `Transporte escolar anual (${escola.anoLectivoActivo})`,
            valorPadraoKz: taxaTransportePrevista,
            periodicidade: 'Anual',
            classesAbrangidas: ['Todas'],
            niveisAcademicos: ['Todos'],
            obrigatorio: true,
            permitirPagamentoParcial: true,
            ativo: true,
            dataCriacao: new Date().toISOString()
          },
          previstoTotal: taxaTransportePrevista,
          pago: pagoTransp,
          restante: dividaTransp,
          proximaParcela: dividaTransp,
          parcial: pagoTransp > 0.01
        });
      }
    }

    const saldoBruto = valorAnualTotal - totalPagoAplicavel;
    const saldoAnualRestante = saldoBruto <= 0.01 ? 0 : Math.round(saldoBruto * 100) / 100;
    if (itensPendentes.length > 0) {
      faltaPagarParcelaAtual = itensPendentes[0].proximaParcela;
    }

    const mesesCompletosPagos = valorMensalidadeRef > 0 ? Math.floor((totalPagoAplicavel + 0.01) / valorMensalidadeRef) : 0;
    const quitouTotalidade = (emolumentosAluno.length > 0 || previstoFaltas > 0) && valorAnualTotal > 0 && saldoAnualRestante <= 0;
    const temRegraObrigatoria = valorAnualTotal > 0;

    const ehDevedor =
      aluno.propinaStatus !== 'Isento' &&
      !quitouTotalidade &&
      (itensPendentes.length > 0 ||
        (temRegraObrigatoria && saldoAnualRestante > 0) ||
        (!temRegraObrigatoria && (aluno.propinaStatus === 'Pendente' || (aluno.propinaStatus as string) === 'Em Atraso')));

    return {
      valorMensalidade: valorMensalidadeRef,
      totalPagoPropinas: totalPagoAplicavel,
      valorAnualTotal: Math.round(valorAnualTotal * 100) / 100,
      saldoAnualRestante,
      valorPagoNaParcelaAtual: itensPendentes[0]?.pago || 0,
      faltaPagarParcelaAtual,
      saldoDevedor: saldoAnualRestante > 0 ? saldoAnualRestante : faltaPagarParcelaAtual,
      mesesCompletosPagos,
      temPagamentoParcial,
      faltasInjustificadasCount,
      dividaFaltasInjustificadasKz,
      itensPendentes,
      ehDevedor
    };
  };

  const recibosEscola = useMemo(() => {
    const anoRef = (escola.anoLectivoActivo || '').trim();
    return dbService.getRecibos(escola.id, anoRef || undefined).filter(
      r => r.escolaId === escola.id && (!anoRef || r.anoLectivo === anoRef)
    );
  }, [escola.id, escola.anoLectivoActivo, transacoes]);

  // Cálculos Financeiros Reais
  const totalReceitas = useMemo(() => {
    return normalizarMovimentosReceita(transacoes, recibosEscola).reduce((acc, curr) => acc + curr.valorKz, 0);
  }, [transacoes, recibosEscola]);

  const totalDespesas = useMemo(() => {
    return despesas.reduce((acc, curr) => acc + (curr.valorKz || 0), 0);
  }, [despesas]);

  const saldoEmCaixa = totalReceitas - totalDespesas;

  const totalPatrimonioValor = useMemo(() => {
    return patrimonio.reduce((acc, curr) => acc + ((curr.valorEstimadoKz || 0) * (curr.quantidade || 1)), 0);
  }, [patrimonio]);

  // Alunos Devedores / Inadimplência:
  // REGRA MED: Aluno que paga apenas uma parte continua obrigatoriamente na lista de devedores!
  // Só desaparece quando pagar a totalidade das suas dívidas.
  const devedores = useMemo(() => {
    const anoActivo = escola.anoLectivoActivo || '';
    const alunosDaEscola = alunos.filter(a => 
      a.escolaId === escola.id || 
      escola.id === 'todas'
    );

    return alunosDaEscola.filter(aluno => {
      if (aluno.propinaStatus === 'Isento') return false;
      if (aluno.estado === 'Desistente' || aluno.estado === 'Transferido') return false;
      if (filtroTurmaDevedor !== 'TODAS' && aluno.turmaId !== filtroTurmaDevedor) return false;

      const turmaDoAluno = turmas.find(t => t.id === aluno.turmaId);
      const anoDoAluno = aluno.anoLectivo || aluno.anoMatricula || turmaDoAluno?.anoLectivo || '';
      if (!mostrarAnosPassadosDevedores && anoActivo && anoDoAluno !== anoActivo) {
        return false;
      }

      const det = obterDetalhesDividaAluno(aluno);

      if (filtroEstadoDivida === 'PARCIAIS' && !det.temPagamentoParcial) return false;
      if (filtroEstadoDivida === 'SEM_PAGAMENTO' && det.totalPagoPropinas > 0) return false;

      if (pesquisaDevedor.trim()) {
        const termo = pesquisaDevedor.toLowerCase().trim();
        const nomeMatch = aluno.nomeCompleto.toLowerCase().includes(termo);
        const matMatch = aluno.codigoMatricula.toLowerCase().includes(termo);
        const biMatch = (aluno.numeroBI || aluno.numeroDocumento || '').toLowerCase().includes(termo);
        if (!nomeMatch && !matMatch && !biMatch) return false;
      }

      return det.ehDevedor;
    });
  }, [alunos, escola.id, escola.anoLectivoActivo, mostrarAnosPassadosDevedores, transacoes, filtroTurmaDevedor, emolumentosAtivosRegistrados, mesesPropinasConfigurados, turmas, pesquisaDevedor, filtroEstadoDivida]);

  const totalEmDividaEstimado = useMemo(() => {
    return devedores.reduce((acc, aluno) => {
      const det = obterDetalhesDividaAluno(aluno);
      return acc + (det.saldoAnualRestante > 0 ? det.saldoAnualRestante : det.saldoDevedor);
    }, 0);
  }, [devedores, transacoes, emolumentosAtivosRegistrados, mesesPropinasConfigurados]);

  // Submissão de Novo Pagamento (Suporta vários emolumentos e vários meses simultaneamente)
  const construirLinhasPagamento = (
    alunoSelId: string,
    emolsSel: ItemEmolumentoConfig[],
    mesesSel: string[],
    valoresCustom: Record<string, number>,
    modalidadeGeral: 'Total' | 'Parcial',
    valorUnicoManual: number
  ) => {
    const linhas: Array<{
      key: string;
      emolumento: ItemEmolumentoConfig;
      mes?: string;
      saldoCtx: { valorPrevisto: number; jaPago: number; saldoRestante: number };
      valorCobrar: number;
    }> = [];

    const mesesLista = mesesSel.length > 0 ? mesesSel : [pagMes || mesesPropinasConfigurados[0] || 'Setembro'];
    emolsSel.forEach(emol => {
      const ehMensal = emol.periodicidade === 'Mensal' || emol.nome.toLowerCase().includes('propina');
      const mesesParaItem = ehMensal ? mesesLista : [undefined];
      mesesParaItem.forEach(mesItem => {
        const key = `${emol.id}::${mesItem || ''}`;
        const saldoCtx = calcularSaldoEmolumentoAluno(alunoSelId, emol, mesItem);
        const padraoLinha = saldoCtx.saldoRestante > 0 ? saldoCtx.saldoRestante : saldoCtx.valorPrevisto;
        const valCalc = valoresCustom[key] !== undefined
          ? Math.max(0, Number(valoresCustom[key]))
          : (modalidadeGeral === 'Parcial' && emol.permitirPagamentoParcial !== false
              ? Math.max(1, Math.round((padraoLinha / 2) * 100) / 100)
              : padraoLinha);
        linhas.push({
          key,
          emolumento: emol,
          mes: mesItem,
          saldoCtx,
          valorCobrar: valCalc
        });
      });
    });

    if (linhas.length === 1 && valorUnicoManual > 0 && valoresCustom[linhas[0].key] === undefined) {
      linhas[0].valorCobrar = valorUnicoManual;
    }

    return linhas;
  };

  const linhasPagamentoModal = useMemo(
    () =>
      construirLinhasPagamento(
        pagAlunoId,
        emolumentosSelecionadosModal,
        pagMesesSelecionados,
        pagValoresPorLinha,
        pagModalidade,
        pagValor
      ),
    [pagAlunoId, emolumentosSelecionadosModal, pagMesesSelecionados, pagValoresPorLinha, pagModalidade, pagValor, transacoes, mesesPropinasConfigurados, pagMes]
  );

  const totalCobrarModal = useMemo(() => {
    if (linhasPagamentoModal.length === 0) return 0;
    if (linhasPagamentoModal.length === 1 && pagValor > 0) return pagValor;
    return Math.round(linhasPagamentoModal.reduce((acc, l) => acc + Math.max(0, l.valorCobrar), 0) * 100) / 100;
  }, [linhasPagamentoModal, pagValor]);

  const handleRegistrarPagamento = (e: React.FormEvent) => {
    e.preventDefault();
    const aluno = alunos.find(a => a.id === pagAlunoId);
    if (!aluno) {
      notificar('Por favor, selecione o aluno.');
      return;
    }

    const emolVirtualFaltas = obterEmolumentoVirtualFaltas(aluno.id);
    if (emolumentosAtivosRegistrados.length === 0 && !emolVirtualFaltas) {
      notificar('Não existem emolumentos cadastrados nesta escola. Cadastre primeiro na aba Emolumentos.');
      return;
    }

    const linhasEfetivas = linhasPagamentoModal.map(l => ({
      ...l,
      valorCobrar: linhasPagamentoModal.length === 1 && pagValor > 0 ? pagValor : l.valorCobrar
    })).filter(l => l.valorCobrar > 0);

    if (linhasEfetivas.length === 0) {
      notificar('Selecione pelo menos um emolumento (e mês, se aplicável) com valor superior a 0 Kz.');
      return;
    }

    const turma = turmas.find(t => t.id === aluno.turmaId);
    const classeAluno = aluno.classeId || turma?.classe || '';

    for (const linha of linhasEfetivas) {
      const emolConfig = linha.emolumento;
      if (!emolumentoAplicaAoAluno(emolConfig, classeAluno)) {
        const niveisTxt = (emolConfig.niveisAcademicos || ['Todos']).map(formatarLabelNivel).join(', ');
        const classesTxt = (emolConfig.classesAbrangidas || ['Todas']).join(', ');
        notificar(
          `Cobrança Inválida! "${emolConfig.nome}" destina-se apenas a: Nível (${niveisTxt}) • Classes (${classesTxt}). O aluno pertence à ${classeAluno || 'classe não definida'}.`
        );
        return;
      }
      const ehParcialLinha =
        linha.valorCobrar + 0.01 < (linha.saldoCtx.saldoRestante > 0 ? linha.saldoCtx.saldoRestante : linha.saldoCtx.valorPrevisto) ||
        pagModalidade === 'Parcial';
      if (ehParcialLinha && emolConfig.permitirPagamentoParcial === false) {
        notificar(`O emolumento "${emolConfig.nome}" está configurado para aceitar apenas pagamento total.`);
        return;
      }
    }

    const totalGeralCobrado = Math.round(linhasEfetivas.reduce((acc, l) => acc + l.valorCobrar, 0) * 100) / 100;
    if (minhaDelegacao?.valorMaximoPorCobrancaKz && totalGeralCobrado > minhaDelegacao.valorMaximoPorCobrancaKz) {
      notificar(`Valor total de ${totalGeralCobrado.toLocaleString('pt-AO')} Kz excede o limite máximo autorizado pelo Diretor Geral (${minhaDelegacao.valorMaximoPorCobrancaKz.toLocaleString('pt-AO')} Kz).`);
      return;
    }

    const anoAtualRec = new Date().getFullYear();
    let seqBase = transacoes.length + 1;
    const timestampBase = Date.now();
    const criadas: TransacaoFinanceira[] = [];
    const resumoLoteTxt = linhasEfetivas.length > 1
      ? `Pagamento conjunto (${linhasEfetivas.length} itens · Total ${totalGeralCobrado.toLocaleString('pt-AO')} Kz)`
      : '';

    linhasEfetivas.forEach((linha, idx) => {
      const emolConfig = linha.emolumento;
      const saldoCtx = linha.saldoCtx;
      const acumulado = Math.round((saldoCtx.jaPago + linha.valorCobrar) * 100) / 100;
      const restantePos = Math.max(0, Math.round((saldoCtx.valorPrevisto - acumulado) * 100) / 100);
      const modalidadeFinal: 'Total' | 'Parcial' =
        restantePos > 0.01 || (linhasEfetivas.length === 1 && pagModalidade === 'Parcial') ? 'Parcial' : 'Total';

      const numeroRecibo = `REC-${anoAtualRec}-${String(seqBase + idx).padStart(4, '0')}`;
      const partesObs = [
        pagObservacao?.trim(),
        resumoLoteTxt,
        minhaDelegacao ? `Cobrança efetuada sob delegação executiva da Direção (${minhaDelegacao.delegadoPorNome})` : ''
      ].filter(Boolean);
      const obsFinal = partesObs.join(' · ');

      const novaTransacao: TransacaoFinanceira = {
        id: `trans-${timestampBase}-${idx}`,
        escolaId: escola.id,
        alunoId: aluno.id,
        alunoNome: aluno.nomeCompleto,
        codigoMatricula: aluno.codigoMatricula,
        turmaNome: turma?.nome || aluno.classeId,
        classe: classeAluno,
        nivelAcademico: getNivelAcademicoClasse(classeAluno),
        emolumentoId: emolConfig.id,
        tipo: emolConfig.nome.trim() as TipoPagamentoEscolar,
        mesReferencia: linha.mes ? `${linha.mes}${escola.anoLectivoActivo ? ` (${escola.anoLectivoActivo})` : ''}` : undefined,
        anoLectivo: escola.anoLectivoActivo,
        valorKz: linha.valorCobrar,
        multaKz: 0,
        valorTotalKz: linha.valorCobrar,
        valorPrevistoKz: saldoCtx.valorPrevisto,
        valorPagoAcumuladoKz: acumulado,
        saldoDevedorRestanteKz: restantePos,
        modalidadePagamento: modalidadeFinal,
        metodoPagamento: pagMetodo,
        numeroComprovativo: pagComprovativo || undefined,
        numeroRecibo,
        dataHora: formatarDataHoraAngolana(new Date()),
        operadorId: currentUser.id,
        operadorNome: currentUser.nomeCompleto,
        status: 'Confirmado',
        observacao: obsFinal || undefined,
        observacoes: obsFinal || undefined
      };

      dbService.salvarTransacaoFinanceira(novaTransacao);
      criadas.push(novaTransacao);
    });

    const novasTransacoes = dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo);
    setTransacoes(novasTransacoes);

    // Atualiza propinaStatus considerando o saldo real recalculado após os pagamentos
    const detApos = obterDetalhesDividaAluno(aluno, novasTransacoes);
    const quitouTodasDividas =
      aluno.propinaStatus === 'Isento' ||
      pagQuitacaoTotal ||
      (!detApos.ehDevedor && detApos.saldoAnualRestante <= 0.01);

    const alunoAtualizado: Aluno = {
      ...aluno,
      propinaStatus: aluno.propinaStatus === 'Isento' ? 'Isento' : quitouTodasDividas ? 'Regularizada' : 'Pendente',
      escolaId: aluno.escolaId || escola.id
    };
    dbService.salvarAluno(alunoAtualizado);
    if (onSalvarAluno) {
      onSalvarAluno(alunoAtualizado);
    }

    try {
      const poderes = dbService.verificarPoderesDelegados(currentUser.id, escola.id);
      if (poderes.podeCobrarEmolumentos || isUsuarioDelegado) {
        criadas.forEach(tr => {
          dbService.registarAcaoDelegada({
            escolaId: escola.id,
            funcionarioId: currentUser.id,
            funcionarioNome: currentUser.nomeCompleto,
            tipo: 'CobrancaEmolumentos',
            acao: 'Cobranca',
            alunoNome: aluno?.nomeCompleto || 'Discente',
            alunoId: aluno?.id,
            valorCobrado: tr.valorTotalKz,
            numeroRecibo: tr.numeroRecibo,
            formaPagamento: pagMetodo,
            detalhes: `Recebimento ${tr.modalidadePagamento?.toLowerCase()} de emolumento (${tr.tipo}${tr.mesReferencia ? ` · ${tr.mesReferencia}` : ''}) de ${tr.valorTotalKz.toLocaleString('pt-AO')} Kz (Recibo nº ${tr.numeroRecibo}).`
          });
        });
      }
    } catch {}

    setShowNovoPagamentoModal(false);
    setPagValoresPorLinha({});
    setRecibosLoteEmitidos(criadas);
    setReciboParaImprimir(criadas[0] || null);
    setFinOfflineLista(dbService.getFinanceiroOfflinePendente());
    const prefixoOffline = typeof navigator !== 'undefined' && !navigator.onLine
      ? 'ATENÇÃO OFFLINE: Salvo localmente no dispositivo — ligue-se à internet e sincronize para evitar perda definitiva dos dados. '
      : '';
    if (criadas.length > 1) {
      notificar(
        `${prefixoOffline}${criadas.length} recibos emitidos num total de ${totalGeralCobrado.toLocaleString('pt-AO')} Kz (${criadas.map(c => c.numeroRecibo).join(', ')}).`
      );
    } else if (criadas[0]) {
      const c0 = criadas[0];
      notificar(
        `${prefixoOffline}Pagamento ${c0.modalidadePagamento} registado! Recibo nº ${c0.numeroRecibo} emitido${c0.saldoDevedorRestanteKz && c0.saldoDevedorRestanteKz > 0 ? ` • Saldo em dívida neste item: ${c0.saldoDevedorRestanteKz.toLocaleString('pt-AO')} Kz` : ''}.`
      );
    }
  };

  // Gestão de Novos Tipos de Emolumentos Criados pelo Diretor
  const handleSalvarNovoEmolumento = (e: React.FormEvent) => {
    e.preventDefault();
    setErroModalEmolumento(null);
    if (!emolNome.trim()) {
      setErroModalEmolumento('Por favor, informe o nome do emolumento.');
      return;
    }
    const valorFinal = parseValorLivre(emolValorTexto || emolValorKz);
    if (valorFinal <= 0 || Number.isNaN(valorFinal)) {
      setErroModalEmolumento('Informe um valor válido superior a 0 Kz (aceita qualquer valor inteiro ou decimal).');
      return;
    }
    if (emolNiveis.length === 0) {
      setErroModalEmolumento('Selecione pelo menos um nível académico ou marque "Todos".');
      return;
    }
    if (emolClasses.length === 0) {
      setErroModalEmolumento('Selecione ao menos uma classe abrangida ou marque "Todas".');
      return;
    }

    const item: ItemEmolumentoConfig = {
      id: emolIdEdit || `emol-${Date.now()}`,
      escolaId: escola.id,
      nome: emolNome.trim(),
      valorPadraoKz: valorFinal,
      periodicidade: emolPeriodicidade,
      niveisAcademicos: emolNiveis,
      classesAbrangidas: emolClasses,
      obrigatorio: emolObrigatorio,
      permitirPagamentoParcial: emolPermitirParcial,
      diaVencimento: emolDiaVencimento,
      multaAtrasoPercentual: emolMultaPct,
      descricao: emolDescricao.trim(),
      ativo: true,
      criadoPorNome: currentUser.nomeCompleto,
      dataCriacao: new Date().toISOString().split('T')[0]
    };

    dbService.salvarEmolumentoPersonalizado(item);
    setEmolumentosCustomizados(dbService.getEmolumentosPersonalizados(escola.id));
    setShowNovoEmolumentoModal(false);
    setEmolIdEdit(null);
    setEmolNome('');
    setEmolValorKz(5000);
    setEmolValorTexto('5000');
    setEmolNiveis(['Todos']);
    setEmolClasses(['Todas']);
    setEmolPermitirParcial(true);
    setEmolDescricao('');
    notificar(`Emolumento "${item.nome}" (${item.valorPadraoKz.toLocaleString('pt-AO')} Kz) configurado e validado com sucesso!`);
  };

  const handleExcluirEmolumento = (id: string) => {
    setEmolumentoParaExcluirId(id);
  };

  const confirmarExcluirEmolumento = () => {
    if (!emolumentoParaExcluirId) return;
    dbService.removerEmolumentoPersonalizado(escola.id, emolumentoParaExcluirId);
    setEmolumentosCustomizados(dbService.getEmolumentosPersonalizados(escola.id));
    setEmolumentoParaExcluirId(null);
    notificar('Emolumento removido com sucesso.');
  };

  // Gestão de Delegações Financeiras da Escola
  const handleSalvarNovaDelegacao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!delFuncionarioId || delEmolumentos.length === 0) {
      notificar('Selecione o colaborador e ao menos um emolumento para delegar.');
      return;
    }
    const funcs = dbService.getFuncionarios();
    const func = funcs.find(f => f.id === delFuncionarioId);
    if (!func) return;

    const novaDelegacao: DelegacaoCobrancaFinanceira = {
      id: `del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      escolaId: escola.id,
      funcionarioId: func.id,
      funcionarioNome: func.nomeCompleto,
      cargo: func.cargo || func.role,
      role: func.role,
      ativo: true,
      emolumentosPermitidos: delEmolumentos,
      valorMaximoPorCobrancaKz: delLimiteKz && delLimiteKz > 0 ? delLimiteKz : undefined,
      permitirAnulacao: delPermitirAnulacao,
      dataDelegacao: new Date().toISOString(),
      delegadoPorNome: obterNomeDiretorGeral(escola) || currentUser.nomeCompleto,
      observacoes: delObservacoes || undefined
    };

    dbService.salvarDelegacaoCobranca(escola.id, novaDelegacao);
    setDelegacoesLista(dbService.getDelegacoesCobranca(escola.id));
    setShowNovaDelegacaoModal(false);
    setDelFuncionarioId('');
    setDelObservacoes('');
    notificar(`Cobranças financeiras delegadas com sucesso ao colaborador "${func.nomeCompleto}" (${novaDelegacao.cargo})!`);
  };

  const handleRevogarDelegacao = (delId: string) => {
    dbService.removerDelegacaoCobranca(escola.id, delId);
    setDelegacoesLista(dbService.getDelegacoesCobranca(escola.id));
    notificar('Delegação financeira revogada pelo Diretor Geral.');
  };

  // Submissão de Nova Despesa (protegida por Senha de Autorização de Despesas)
  const handleRegistrarDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModalDespesa(null);
    if (!despDescricao || despValor <= 0) {
      setErroModalDespesa('Preencha a descrição e um valor maior que zero para a despesa.');
      return;
    }

    const podeGerirSenha = dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id);
    const temSenhaPropria = podeGerirSenha && dbService.usuarioTemSenhaDespesas(escola.id, currentUser.id);
    const temSenhaEscola = dbService.escolaTemSenhaDespesas(escola.id);

    if ((podeGerirSenha && !temSenhaPropria) || (!podeGerirSenha && !temSenhaEscola)) {
      if (!podeGerirSenha) {
        setErroModalDespesa('A Direção (Diretor, Subdiretores ou Interino) deve definir primeiro a senha de autorização de despesas em Configurações.');
        return;
      }
      if (novaSenhaDespInline !== confSenhaDespInline) {
        setErroModalDespesa('A confirmação da nova senha de despesas não coincide.');
        return;
      }
      const resCria = await dbService.definirSenhaDespesasUsuario(escola.id, novaSenhaDespInline, currentUser);
      if (!resCria.sucesso) {
        setErroModalDespesa(resCria.erro || 'Senha inválida. Deve ter pelo menos 10 dígitos, maiúsculas, minúsculas, números, especiais e ser diferente da senha de login.');
        return;
      }
      if (resCria.escola) setEscolaRef(resCria.escola);
    } else {
      const senhaValida = await dbService.verificarSenhaDespesasUsuario(
        escola.id,
        despSenhaAutorizacao,
        podeGerirSenha ? currentUser.id : undefined
      );
      if (!senhaValida) {
        setErroModalDespesa('Senha de autorização de despesas incorreta. Utilize a sua senha pessoal de despesas.');
        return;
      }
    }

    const novaDespesa: DespesaEscolar = {
      id: `desp-${Date.now()}`,
      escolaId: escola.id,
      anoLectivo: escola.anoLectivoActivo,
      descricao: despDescricao,
      categoria: despCategoria,
      valorKz: despValor,
      dataHora: formatarDataHoraAngolana(new Date()),
      beneficiario: despBeneficiario || 'Fornecedor Credenciado',
      metodoPagamento: despMetodo,
      numeroComprovativo: despComprovativo || undefined,
      registadoPorNome: currentUser.nomeCompleto,
      aprovadoPorNome: obterNomeDiretorGeral(escola),
      observacao: despObservacao || undefined
    };

    dbService.salvarDespesaEscolar(novaDespesa);
    setDespesas(dbService.getDespesasEscolares(escola.id, escola.anoLectivoActivo));
    setFinOfflineLista(dbService.getFinanceiroOfflinePendente());
    setShowNovaDespesaModal(false);
    setDespDescricao('');
    setDespSenhaAutorizacao('');
    setNovaSenhaDespInline('');
    setConfSenhaDespInline('');
    const prefixoOffline = typeof navigator !== 'undefined' && !navigator.onLine
      ? 'ATENÇÃO OFFLINE: Despesa guardada no dispositivo — sincronize assim que tiver internet para não perder dados financeiros sensíveis! '
      : '';
    notificar(`${prefixoOffline}Despesa de ${despValor.toLocaleString('pt-AO')} Kz debitada e autorizada com sucesso.`);
  };

  // Submissão de Tombamento de Património
  const handleRegistrarPatrimonio = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patNome.trim()) return;

    const codigoTombamento = `PAT-${escola.sigla || 'ESC'}-${new Date().getFullYear()}-${String(patrimonio.length + 1).padStart(3, '0')}`;

    const novoItem: ItemPatrimonio = {
      id: `pat-${Date.now()}`,
      escolaId: escola.id,
      codigoTombamento,
      nomeItem: patNome,
      categoria: patCategoria,
      salaLocalizacao: patSala || 'Geral / Almoxarifado',
      quantidade: patQuantidade,
      estadoConservacao: patEstado,
      dataAquisicao: new Date().toISOString().split('T')[0],
      valorEstimadoKz: patValor,
      responsavelNome: patResponsavel
    };

    dbService.salvarItemPatrimonio(novoItem);
    setPatrimonio(dbService.getPatrimonio(escola.id));
    setShowNovoPatrimonioModal(false);
    setPatNome('');
    notificar(`Item patrimonial tombado com o código ${codigoTombamento}.`);
  };

  const handleEliminarPatrimonio = (id: string, nome: string) => {
    setPatrimonioParaEliminar({ id, nome });
  };

  const confirmarEliminarPatrimonio = () => {
    if (!patrimonioParaEliminar) return;
    dbService.eliminarItemPatrimonio(patrimonioParaEliminar.id);
    setPatrimonio(dbService.getPatrimonio(escola.id));
    setPatrimonioParaEliminar(null);
    notificar(`Item removido do inventário patrimonial.`);
  };

  // Salvar Configurações Financeiras
  const handleSalvarConfigFinanceira = (e: React.FormEvent) => {
    e.preventDefault();
    const matQtd = dbService.salvarRecibosMatriculaPorFolhaA4(escola.id, recibosMatriculaPorFolha);
    const emolQtd = dbService.salvarRecibosEmolumentosPorFolhaA4(escola.id, recibosEmolumentosPorFolha);
    const novaConfig: ConfiguracaoFinanceiraEscola = {
      ...configFinanceira,
      recibosMatriculaPorFolhaA4: matQtd,
      recibosEmolumentosPorFolhaA4: emolQtd,
      atualizadoEm: new Date().toISOString()
    };
    dbService.salvarConfiguracaoFinanceira(novaConfig);
    setConfigFinanceira(novaConfig);
    notificar('Tabela de propinas, taxas, recibos por folha A4 e parâmetros bancários atualizados com sucesso.');
  };

  // Dados reais para gráficos (Recharts) - Mensal e Anual comparativo
  const dadosGraficoMensal = useMemo(() => {
    return calcularEvolucaoFinanceiraMensal({
      transacoes,
      recibos: recibosEscola,
      despesas,
      anoLectivo: escola.anoLectivoActivo
    });
  }, [transacoes, recibosEscola, despesas, escola.anoLectivoActivo]);

  const dadosGraficoComparativoLinked = useMemo(() => {
    if (perspetivaGraficoFin === 'anual') {
      const todasTransacoes = dbService.getTransacoesFinanceiras(escola.id);
      const todosRecibos = dbService.getRecibos(escola.id).filter(r => r.escolaId === escola.id);
      const todasDespesas = dbService.getDespesasEscolares(escola.id);
      const todosSalarios = dbService.getRegistosSalarios(escola.id);
      return calcularComparativoFinanceiroDetalhado({
        transacoes: todasTransacoes,
        recibos: todosRecibos,
        despesas: todasDespesas,
        salarios: todosSalarios,
        anoLectivo: escola.anoLectivoActivo,
        perspetiva: 'anual'
      });
    }
    return calcularComparativoFinanceiroDetalhado({
      transacoes,
      recibos: recibosEscola,
      despesas,
      salarios: salariosFolha,
      anoLectivo: escola.anoLectivoActivo,
      perspetiva: 'mensal'
    });
  }, [perspetivaGraficoFin, escola.id, escola.anoLectivoActivo, transacoes, recibosEscola, despesas, salariosFolha]);

  const dadosGraficoCategorias = useMemo(() => {
    return calcularDistribuicaoReceitasPorCategoria({
      transacoes,
      recibos: recibosEscola
    });
  }, [transacoes, recibosEscola]);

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

      {/* Cabeçalho Institucional do Subdirector Administrativo */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold mb-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
            <span>Subdirecção Administrativa & Financeira • {escola.nomeOficial}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-gray-900">
            Gestão Financeira, Controlo de Propinas & Património
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1 max-w-3xl">
            Módulo oficial de arrecadação de receitas, emissão de recibos, controlo de despesas correntes, gestão de alunos devedores e inventário patrimonial tombado.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const primEmol = emolumentosAplicaveisAoAluno[0] || emolumentosAtivosRegistrados[0];
              setPagEmolumentoId(primEmol?.id || '');
              setPagEmolumentoIds(primEmol ? [primEmol.id] : []);
              setPagTipo((primEmol?.nome as TipoPagamentoEscolar) || ('' as any));
              setPagMesesSelecionados(mesesPropinasConfigurados[0] ? [mesesPropinasConfigurados[0]] : ['Setembro']);
              setPagValoresPorLinha({});
              setPagModalidade('Total');
              setPagQuitacaoTotal(false);
              if (primEmol && pagAlunoId) {
                const ctx = calcularSaldoEmolumentoAluno(pagAlunoId, primEmol, mesesPropinasConfigurados[0] || pagMes);
                setPagValor(ctx.saldoRestante > 0 ? ctx.saldoRestante : ctx.valorPrevisto);
              } else if (primEmol) {
                setPagValor(primEmol.valorPadraoKz || 0);
              } else {
                setPagValor(0);
              }
              setShowNovoPagamentoModal(true);
            }}
            className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Registar Pagamento / Recibo</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNovaDespesaModal(true)}
            className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all cursor-pointer"
          >
            <TrendingDown className="h-4 w-4" />
            <span>Lançar Despesa</span>
          </button>
        </div>
      </div>

      {/* Aviso Crítico de Pagamentos/Despesas em Modo Offline */}
      {(!isOnlineNet || finOfflineLista.length > 0) && (
        <div className="bg-rose-50 dark:bg-rose-950/60 border-2 border-amber-400 text-rose-950 dark:text-rose-100 p-4 rounded-2xl flex items-start gap-3 shadow-xs">
          <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-amber-300 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <p className="font-black text-rose-800 dark:text-amber-200">
              {!isOnlineNet
                ? 'Modo Offline Ativo — Cuidado com Dados Financeiros Sensíveis'
                : `Atenção: ${finOfflineLista.length} Movimento(s) Financeiro(s) Offline Pendente(s) de Sincronização`}
            </p>
            <p className="leading-relaxed">
              Pagamentos e despesas efetuados sem ligação à internet ficam guardados apenas neste dispositivo até a sincronização com o servidor. Por serem dados financeiros sensíveis, a limpeza do navegador ou perda do dispositivo antes de sincronizar pode causar constrangimentos graves e perda definitiva dos dados.
            </p>
          </div>
        </div>
      )}

      {/* Banner de Delegação Financeira ou Comissão de Património & Finanças */}
      {(isUsuarioDelegado || ehComissaoPatrimonioFinancas) && (
        <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white p-4 rounded-2xl shadow-sm border border-blue-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-blue-500/20 text-blue-200 rounded-xl border border-blue-400/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-blue-300 block">
                {isUsuarioDelegado
                  ? 'Módulo Financeiro sob Delegação Executiva da Direção Geral'
                  : 'Comissão de Património & Finanças · Supervisão Operacional'}
              </span>
              <p className="text-xs text-white">
                {minhaDelegacao ? (
                  <>
                    Autorizado a efetuar cobranças de:{' '}
                    <strong>
                      {minhaDelegacao.emolumentosPermitidos?.length > 0
                        ? minhaDelegacao.emolumentosPermitidos.join(', ')
                        : 'Todos os emolumentos ativos'}
                    </strong>
                    {minhaDelegacao.valorMaximoPorCobrancaKz
                      ? ` · Limite: ${minhaDelegacao.valorMaximoPorCobrancaKz.toLocaleString('pt-AO')} Kz por recibo`
                      : ''}
                  </>
                ) : minhaDelegacaoPoderes ? (
                  <>
                    Delegação ativa de cobrança de emolumentos escolares com registo automático em auditoria.
                  </>
                ) : (
                  <>
                    Acesso desbloqueado às áreas de Património, Receitas vs Despesas, Registo de Anulações e Relatórios Financeiros com auditoria contínua.
                  </>
                )}
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-blue-500/30 border border-blue-300/40 text-blue-100 self-start sm:self-auto whitespace-nowrap">
            {minhaDelegacao?.delegadoPorNome
              ? `Delegado por: ${minhaDelegacao.delegadoPorNome}`
              : minhaDelegacaoPoderes?.delegadoPorNome
              ? `Delegado por: ${minhaDelegacaoPoderes.delegadoPorNome}`
              : 'Auditoria Ativa'}
          </span>
        </div>
      )}

      {/* Navegação de Sub-Abas */}
      <div className="flex flex-wrap gap-1.5 border-b border-gray-200 bg-gray-50/80 p-1.5 rounded-xl">
        {podeVerAba('visao_geral') && (
          <button
            onClick={() => setActiveSubTab('visao_geral')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'visao_geral' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Painel Financeiro</span>
          </button>
        )}

        {podeVerAba('pagamentos') && (
          <button
            onClick={() => setActiveSubTab('pagamentos')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'pagamentos' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Receipt className="h-4 w-4" />
            <span>Pagamentos & Recibos ({transacoes.length})</span>
            {isUsuarioDelegado && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-amber-100 text-amber-800 ml-1">
                Delegado
              </span>
            )}
          </button>
        )}

        {podeVerAba('cobranca_rapida') && (
          <button
            onClick={() => setActiveSubTab('cobranca_rapida')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'cobranca_rapida' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Zap className="h-4 w-4 text-emerald-600" />
            <span>Cobrança Rápida</span>
          </button>
        )}

        {podeVerAba('despesas') && (
          <button
            onClick={() => setActiveSubTab('despesas')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'despesas' ? 'bg-white text-rose-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <TrendingDown className="h-4 w-4" />
            <span>Despesas & Caixa ({despesas.length})</span>
          </button>
        )}

        {podeVerAba('devedores') && (
          <button
            onClick={() => setActiveSubTab('devedores')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'devedores' ? 'bg-white text-amber-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <AlertTriangle className="h-4 w-4" />
            <span>Alunos Devedores ({devedores.length})</span>
          </button>
        )}

        {podeVerAba('lembrete_whatsapp') && (
          <button
            onClick={() => setActiveSubTab('lembrete_whatsapp')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'lembrete_whatsapp' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <MessageCircle className="h-4 w-4 text-emerald-600" />
            <span>Lembrete WhatsApp</span>
          </button>
        )}

        {podeVerAba('registo_anulacoes') && (
          <button
            onClick={() => setActiveSubTab('registo_anulacoes')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'registo_anulacoes' ? 'bg-white text-rose-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <History className="h-4 w-4 text-rose-600" />
            <span>Registo de Anulações ({transacoes.filter(t => t.status === 'Anulado').length})</span>
          </button>
        )}

        {podeVerAba('receitas_despesas') && (
          <button
            onClick={() => setActiveSubTab('receitas_despesas')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'receitas_despesas' ? 'bg-white text-indigo-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Scale className="h-4 w-4 text-indigo-600" />
            <span>Receitas vs Despesas</span>
          </button>
        )}

        {podeVerAba('patrimonio') && (
          <button
            onClick={() => setActiveSubTab('patrimonio')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'patrimonio' ? 'bg-white text-indigo-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Package className="h-4 w-4" />
            <span>Património & Inventário ({patrimonio.length})</span>
          </button>
        )}

        {podeVerAba('configuracao') && (
          <button
            onClick={() => setActiveSubTab('configuracao')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'configuracao' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Settings className="h-4 w-4" />
            <span>Tabela de Propinas & Taxas</span>
          </button>
        )}

        {isDirecao && (
          <button
            onClick={() => setActiveSubTab('emolumentos')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'emolumentos' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Coins className="h-4 w-4 text-emerald-600" />
            <span>Emolumentos & Serviços ({todosEmolumentosDisponiveis.length})</span>
          </button>
        )}

        {isDirecao && (
          <button
            onClick={() => setActiveSubTab('delegacoes')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'delegacoes' ? 'bg-white text-indigo-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <UserCheck className="h-4 w-4" />
            <span>Delegações de Cobrança ({delegacoesLista.length})</span>
          </button>
        )}

        {podeVerAba('relatorios') && (
          <button
            onClick={() => setActiveSubTab('relatorios')}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center space-x-2 transition-all cursor-pointer ${
              activeSubTab === 'relatorios' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Balanço & Estatísticas</span>
          </button>
        )}
      </div>

      {/* ========================================== */}
      {/* ABA 1: VISÃO GERAL & PAINEL FINANCEIRO     */}
      {/* ========================================== */}
      {activeSubTab === 'visao_geral' && (
        <div className="space-y-6">
          {/* 4 Cards de Métricas Principais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Receitas Arrecadadas</span>
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                  <ArrowUpRight className="h-5 w-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-emerald-700 mt-2">
                {totalReceitas.toLocaleString('pt-AO')} <span className="text-xs text-gray-500 font-bold">Kz</span>
              </p>
              <div className="flex items-center space-x-1 text-[11px] text-emerald-700 font-medium mt-1">
                <span>Total de pagamentos confirmados</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Despesas Correntes</span>
                <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
                  <ArrowDownRight className="h-5 w-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-rose-700 mt-2">
                {totalDespesas.toLocaleString('pt-AO')} <span className="text-xs text-gray-500 font-bold">Kz</span>
              </p>
              <div className="flex items-center space-x-1 text-[11px] text-rose-700 font-medium mt-1">
                <span>Combustível, material e manutenção</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Saldo em Caixa / Banco</span>
                <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                  <DollarSign className="h-5 w-5" />
                </div>
              </div>
              <p className={`text-2xl font-black mt-2 ${saldoEmCaixa >= 0 ? 'text-blue-900' : 'text-red-700'}`}>
                {saldoEmCaixa.toLocaleString('pt-AO')} <span className="text-xs text-gray-500 font-bold">Kz</span>
              </p>
              <div className="flex items-center space-x-1 text-[11px] text-blue-700 font-medium mt-1">
                <span>Disponibilidade líquida atual</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Total em Dívida</span>
                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-amber-800 mt-2">
                {totalEmDividaEstimado.toLocaleString('pt-AO')} <span className="text-xs text-gray-500 font-bold">Kz</span>
              </p>
              <div className="flex items-center space-x-1 text-[11px] text-amber-700 font-medium mt-1">
                <span>{devedores.length} estudantes com propina pendente</span>
              </div>
            </div>
          </div>

          {/* Gráficos Recharts (Comparativo Mensal & Anual de Valores Atrelados) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-gray-900 dark:text-white">
                    {perspetivaGraficoFin === 'mensal'
                      ? 'Comparativo Mensal: Valores Atrelados & Fluxo Ondulado'
                      : 'Perspetiva Anual Comparativa (Multi-Ano)'}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    {perspetivaGraficoFin === 'mensal'
                      ? `Propinas, Emolumentos, Despesas, Salários e Saldo Líquido mês a mês (${escola.anoLectivoActivo})`
                      : 'Comparação consolidada de receitas, salários, despesas e saldo entre anos letivos'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setPerspetivaGraficoFin('mensal')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      perspetivaGraficoFin === 'mensal'
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                    }`}
                  >
                    Mensal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPerspetivaGraficoFin('anual')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      perspetivaGraficoFin === 'anual'
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                    }`}
                  >
                    Anual
                  </button>
                </div>
              </div>

              {dadosGraficoComparativoLinked.length === 0 ? (
                <div className="h-72 flex flex-col items-center justify-center text-center bg-slate-50 dark:bg-slate-800/50 border border-dashed border-gray-200 dark:border-slate-700 rounded-xl p-6">
                  <BarChart3 className="h-8 w-8 text-gray-300 dark:text-slate-600 mb-2" />
                  <p className="text-xs font-bold text-gray-700 dark:text-slate-300">Sem lançamentos financeiros neste período</p>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-1">Os períodos com receitas, salários ou despesas confirmadas aparecerão aqui automaticamente.</p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={dadosGraficoComparativoLinked}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="periodo" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                        <Tooltip
                          formatter={(v: any, name: any) => [`${Number(v).toLocaleString('pt-AO')} Kz`, name]}
                          contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '12px', border: '1px solid #334155', fontSize: '12px' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="Propinas" name="Propinas" stackId="rec" fill="#2563eb" radius={[0, 0, 0, 0]} />
                        <Bar dataKey="Emolumentos" name="Emolumentos" stackId="rec" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Salarios" name="Salários" stackId="desp" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                        <Bar dataKey="OutrasDespesas" name="Outras Despesas" stackId="desp" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                        <Line type="monotone" dataKey="Saldo" name="Saldo Líquido" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Curva Ondulada de Tendência ({perspetivaGraficoFin === 'mensal' ? 'Evolução Mensal' : 'Evolução Anual'})
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Receitas vs Despesas vs Saldo Acumulado</span>
                    </div>
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={dadosGraficoComparativoLinked}>
                          <defs>
                            <linearGradient id="finWaveRec" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#2563eb" stopOpacity={0.38} />
                              <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                            </linearGradient>
                            <linearGradient id="finWaveDesp" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.32} />
                              <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                            </linearGradient>
                            <linearGradient id="finWaveSaldo" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                              <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="periodo" stroke="#94a3b8" fontSize={11} />
                          <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                          <Tooltip
                            formatter={(v: any, name: any) => [`${Number(v).toLocaleString('pt-AO')} Kz`, name]}
                            contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '12px', border: '1px solid #334155', fontSize: '12px' }}
                          />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Area type="monotone" dataKey="Receitas" name="Receitas Totais" stroke="#2563eb" strokeWidth={2.5} fill="url(#finWaveRec)" />
                          <Area type="monotone" dataKey="Despesas" name="Despesas Totais" stroke="#f43f5e" strokeWidth={2.5} fill="url(#finWaveDesp)" />
                          <Area type="monotone" dataKey="SaldoAcumulado" name="Saldo Acumulado" stroke="#10b981" strokeWidth={2.5} fill="url(#finWaveSaldo)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">Distribuição das Receitas</h3>
                  <PieIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                <p className="text-xs text-gray-500 dark:text-slate-400 mb-4">Origem real dos fundos arrecadados</p>

                {dadosGraficoCategorias.length === 0 ? (
                  <div className="h-48 flex flex-col items-center justify-center text-center bg-slate-50 dark:bg-slate-800/50 border border-dashed border-gray-200 dark:border-slate-700 rounded-xl p-4">
                    <p className="text-xs font-bold text-gray-600 dark:text-slate-300">Sem receitas confirmadas</p>
                  </div>
                ) : (
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={dadosGraficoCategorias}
                          innerRadius={50}
                          outerRadius={75}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {dadosGraficoCategorias.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(v: any, _name: any, props: any) => [
                            `${v}% (${Number(props?.payload?.valorKz || 0).toLocaleString('pt-AO')} Kz)`,
                            props?.payload?.name || ''
                          ]}
                          contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '10px', border: '1px solid #334155', fontSize: '11px' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {dadosGraficoCategorias.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-gray-100 dark:border-slate-800 text-xs">
                  {dadosGraficoCategorias.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 min-w-0">
                        <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="text-gray-600 dark:text-slate-300 truncate">{item.name}</span>
                      </div>
                      <span className="font-bold text-gray-900 dark:text-white tabular-nums shrink-0">
                        {item.value}% ({item.valorKz.toLocaleString('pt-AO')} Kz)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Resumo Rápido de Património */}
          <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-6 rounded-2xl shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center space-x-4">
              <div className="h-12 w-12 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
                <Package className="h-6 w-6 text-indigo-300" />
              </div>
              <div>
                <h4 className="text-base font-bold">Património Físico da Instituição</h4>
                <p className="text-xs text-slate-300">
                  Total de {patrimonio.length} lotes de bens tombados • Valor inventariado: <strong>{totalPatrimonioValor.toLocaleString('pt-AO')} Kz</strong>
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveSubTab('patrimonio')}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0"
            >
              Consultar Inventário
            </button>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* ABA 2: PAGAMENTOS & EMISSÃO DE RECIBOS     */}
      {/* ========================================== */}
      {activeSubTab === 'pagamentos' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-gray-900">Histórico de Pagamentos & Recibos Emitidos</h3>
              <p className="text-xs text-gray-500">Registo contínuo de entradas financeiras da escola</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  value={buscaPagamento}
                  onChange={(e) => setBuscaPagamento(sanitizeSearchInput(e.target.value, 80))}
                  maxLength={80}
                  placeholder="Buscar recibo, aluno ou matrícula..."
                  className="pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 w-56 sm:w-64"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowRecibosA4Modal(true)}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shrink-0"
              >
                <Receipt className="h-4 w-4" />
                <span>
                  {selectedRecibosA4Ids.length > 0
                    ? `Folha A4 (${selectedRecibosA4Ids.length} Recibos)`
                    : `${recibosEmolumentosPorFolha} Recibos / Folha A4`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const defaultEmol = emolumentosAplicaveisAoAluno[0] || emolumentosAtivosRegistrados[0];
                  setPagEmolumentoId(defaultEmol?.id || '');
                  setPagEmolumentoIds(defaultEmol ? [defaultEmol.id] : []);
                  setPagTipo((defaultEmol?.nome as TipoPagamentoEscolar) || ('' as any));
                  setPagMesesSelecionados(mesesPropinasConfigurados[0] ? [mesesPropinasConfigurados[0]] : ['Setembro']);
                  setPagValoresPorLinha({});
                  setPagModalidade('Total');
                  setPagQuitacaoTotal(false);
                  if (defaultEmol) {
                    const ctx = calcularSaldoEmolumentoAluno(pagAlunoId, defaultEmol, pagMes);
                    setPagValor(ctx.saldoRestante > 0 ? ctx.saldoRestante : ctx.valorPrevisto);
                  } else {
                    setPagValor(0);
                  }
                  setShowNovoPagamentoModal(true);
                }}
                className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Novo Pagamento</span>
              </button>
            </div>
          </div>

          {/* Seletor Rápido da Direção: Meses do Ano Letivo para Pagamento de Propinas */}
          {isDirecao && (
            <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <Calendar className="h-4 w-4 text-blue-700" />
                  <span className="text-xs font-black text-blue-950">
                    Meses do Ano Letivo Ativos para Propinas ({mesesPropinasConfigurados.length}/12 meses)
                  </span>
                </div>
                <span className="text-[11px] text-blue-700 font-semibold">
                  Selecione quais meses entram na cobrança de propinas da escola
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MESES_ANO_LETIVO_PADRAO.map(mes => {
                  const ativo = mesesPropinasConfigurados.includes(mes);
                  return (
                    <button
                      key={`pag-mes-toggle-${mes}`}
                      type="button"
                      onClick={() => handleToggleMesPropina(mes)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        ativo
                          ? 'bg-blue-600 text-white border-blue-700 shadow-2xs'
                          : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                      }`}
                    >
                      {mes}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tabela de Transações */}
          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-gray-200 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-2.5 w-8 text-center">A4</th>
                  <th className="py-3 px-3">Recibo N.º</th>
                  <th className="py-3 px-3">Aluno / Processo</th>
                  <th className="py-3 px-3">Turma / Classe</th>
                  <th className="py-3 px-3">Tipo / Referência</th>
                  <th className="py-3 px-3">Valor (Kz)</th>
                  <th className="py-3 px-3">Método</th>
                  <th className="py-3 px-3">Data / Atendente</th>
                  <th className="py-3 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {transacoes
                  .filter(t => 
                    t.alunoNome.toLowerCase().includes(buscaPagamento.toLowerCase()) ||
                    t.numeroRecibo.toLowerCase().includes(buscaPagamento.toLowerCase()) ||
                    t.codigoMatricula.toLowerCase().includes(buscaPagamento.toLowerCase())
                  )
                  .map((t) => {
                    const isChecked = selectedRecibosA4Ids.includes(t.id);
                    return (
                    <tr key={t.id} className={`hover:bg-slate-50/80 transition-colors ${isChecked ? 'bg-emerald-50/50' : ''}`}>
                      <td className="py-2.5 px-2.5 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedRecibosA4Ids(prev =>
                              prev.includes(t.id) ? prev.filter(id => id !== t.id) : [...prev, t.id]
                            )
                          }
                          className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                          title="Selecionar para folha A4 de 8 recibos"
                        >
                          {isChecked ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-gray-400" />}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-700">
                        {t.numeroRecibo}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-gray-900">{t.alunoNome}</div>
                        <div className="text-[10px] text-gray-500 font-mono">{t.codigoMatricula}</div>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-gray-700">
                        {t.turmaNome || t.classe}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-slate-800">{t.tipo}</span>
                        {t.mesReferencia && (
                          <span className="block text-[10px] text-gray-500">{t.mesReferencia}</span>
                        )}
                        {t.modalidadePagamento === 'Parcial' && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-bold">
                            Parcial{t.saldoDevedorRestanteKz && t.saldoDevedorRestanteKz > 0 ? ` • Resta ${t.saldoDevedorRestanteKz.toLocaleString('pt-AO')} Kz` : ''}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-emerald-700">
                        {t.valorTotalKz.toLocaleString()} Kz
                      </td>
                      <td className="py-2.5 px-3 text-gray-600">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800">
                          {t.metodoPagamento}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-gray-900 font-medium">{formatarDataHoraAngolana(t.dataHora)}</div>
                        <div className="text-[10px] text-gray-500">{t.operadorNome}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setReciboParaImprimir(t)}
                            className="px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                          >
                            <Printer className="h-3 w-3" />
                            <span>Ver Recibo</span>
                          </button>
                          {isDirecao && (
                            <button
                              type="button"
                              onClick={() => handleAbrirEditarPagamento(t)}
                              className="px-2.5 py-1 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                              title="Retificar Pagamento com Registo de Auditoria"
                            >
                              <Edit className="h-3 w-3" />
                              <span>Editar</span>
                            </button>
                          )}
                          {podeAnularRecibo && (
                            <button
                              type="button"
                              onClick={() => handleAbrirEliminarPagamento(t)}
                              className="px-2.5 py-1 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                              title="Apagar ou anular registo de pagamento feito por descuido"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Apagar</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* ABA 3: DESPESAS ESCOLARES                  */}
      {/* ========================================== */}
      {activeSubTab === 'despesas' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-gray-900">Registo e Justificação de Despesas</h3>
              <p className="text-xs text-gray-500">Saídas de caixa, combustível do gerador, manutenção e material de expediente</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  value={buscaDespesa}
                  onChange={(e) => setBuscaDespesa(e.target.value)}
                  placeholder="Buscar despesa ou fornecedor..."
                  className="pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-rose-600 w-56 sm:w-64"
                />
              </div>
              {dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id) && (
                <button
                  type="button"
                  onClick={() => {
                    setShowGerirSenhaDespesasModal(true);
                  }}
                  className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shrink-0"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{dbService.usuarioTemSenhaDespesas(escola.id, currentUser.id) ? 'Minha Senha de Despesas' : 'Criar Minha Senha'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDespSenhaAutorizacao('');
                  setErroModalDespesa(null);
                  setShowNovaDespesaModal(true);
                }}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Nova Despesa</span>
              </button>
            </div>
          </div>

          {/* Tabela de Despesas */}
          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-gray-200 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-3">Descrição da Despesa</th>
                  <th className="py-3 px-3">Categoria</th>
                  <th className="py-3 px-3">Beneficiário / Fornecedor</th>
                  <th className="py-3 px-3">Valor (Kz)</th>
                  <th className="py-3 px-3">Método / Comprovativo</th>
                  <th className="py-3 px-3">Data / Autorização</th>
                  <th className="py-3 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {despesas
                  .filter(d => 
                    d.descricao.toLowerCase().includes(buscaDespesa.toLowerCase()) ||
                    d.beneficiario.toLowerCase().includes(buscaDespesa.toLowerCase())
                  )
                  .map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-gray-900">{d.descricao}</div>
                        {d.observacao && <div className="text-[10px] text-gray-500 italic">{d.observacao}</div>}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200">
                          {d.categoria}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-gray-700">
                        {d.beneficiario}
                      </td>
                      <td className="py-2.5 px-3 font-black text-rose-700">
                        -{d.valorKz.toLocaleString()} Kz
                      </td>
                      <td className="py-2.5 px-3 text-gray-600">
                        <div>{d.metodoPagamento}</div>
                        {d.numeroComprovativo && (
                          <div className="text-[10px] text-gray-500 font-mono">Doc: {d.numeroComprovativo}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-gray-900">{d.dataHora}</div>
                        <div className="text-[10px] text-gray-500">Aprovado: {d.aprovadoPorNome}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {isDirecao && (
                          <button
                            type="button"
                            onClick={() => handleAbrirEliminarDespesa(d)}
                            className="px-2.5 py-1 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                            title="Apagar despesa registada por descuido"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Apagar</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* ABA 4: ALUNOS DEVEDORES                    */}
      {/* ========================================== */}
      {activeSubTab === 'devedores' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center space-x-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <h3 className="text-base font-bold text-gray-900">
                  Controlo de Inadimplência & Propinas Pendentes
                </h3>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Alunos com mensalidades em aberto e aplicação de coima legal por atraso (10% MED).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Pesquisa Rápida */}
              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={pesquisaDevedor}
                  onChange={(e) => setPesquisaDevedor(e.target.value)}
                  placeholder="Pesquisar por nome, matrícula, BI..."
                  className="pl-8 pr-3 py-1.5 border border-gray-300 rounded-lg text-xs font-semibold text-gray-900 focus:ring-2 focus:ring-amber-500 w-full"
                />
              </div>

              {/* Filtro por Situação de Pagamento */}
              <select
                value={filtroEstadoDivida}
                onChange={(e) => setFiltroEstadoDivida(e.target.value as any)}
                className="p-1.5 border border-gray-300 rounded-lg text-xs font-bold text-gray-800 focus:ring-2 focus:ring-amber-500"
              >
                <option value="TODOS">Todos os Devedores ({devedores.length})</option>
                <option value="PARCIAIS">Apenas com Dívida Parcial</option>
                <option value="SEM_PAGAMENTO">Sem Nenhum Pagamento</option>
              </select>

              <label className="flex items-center space-x-1.5 text-xs text-gray-700 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={mostrarAnosPassadosDevedores}
                  onChange={(e) => setMostrarAnosPassadosDevedores(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                <span>Incluir anos anteriores</span>
              </label>

              <div className="flex items-center space-x-2">
                <label className="text-xs font-bold text-gray-600">Turma:</label>
                <select
                  value={filtroTurmaDevedor}
                  onChange={(e) => setFiltroTurmaDevedor(e.target.value)}
                  className="p-1.5 border border-gray-300 rounded-lg text-xs font-bold text-gray-800 focus:ring-2 focus:ring-amber-500"
                >
                  <option value="TODAS">Todas as Turmas</option>
                  {turmas.map(t => (
                    <option key={t.id} value={t.id}>{t.nome} ({t.classe})</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-amber-50/70 text-amber-950 font-bold border-b border-amber-200 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-3">Estudante</th>
                  <th className="py-3 px-3">Nº Matrícula</th>
                  <th className="py-3 px-3">Turma / Classe</th>
                  <th className="py-3 px-3">Situação da Dívida</th>
                  <th className="py-3 px-3">Encarregado / Contacto</th>
                  <th className="py-3 px-3">Saldo Devedor</th>
                  <th className="py-3 px-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {devedores.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-gray-500 bg-amber-50/20">
                      <div className="flex flex-col items-center justify-center space-y-2 max-w-md mx-auto">
                        <AlertTriangle className="h-10 w-10 text-amber-500/70" />
                        <h4 className="font-bold text-gray-800 text-sm">Nenhum Aluno Devedor Encontrado</h4>
                        <p className="text-xs text-gray-500 text-center">
                          Não foram localizados alunos com pendências financeiras para os filtros ativos. Verifique se a turma selecionada possui estudantes ou marque a opção "Incluir anos anteriores".
                        </p>
                        <div className="pt-2 flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setFiltroTurmaDevedor('TODAS');
                              setPesquisaDevedor('');
                              setFiltroEstadoDivida('TODOS');
                              setMostrarAnosPassadosDevedores(true);
                            }}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs shadow-xs cursor-pointer"
                          >
                            Redefinir Filtros & Ver Todos os Alunos
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  devedores.map((aluno) => {
                    const turma = turmas.find(t => t.id === aluno.turmaId);
                    const det = obterDetalhesDividaAluno(aluno);
                    const itemPrincipal = det.itensPendentes[0];
                    const valorParcela = itemPrincipal?.proximaParcela || det.faltaPagarParcelaAtual || 0;
                    const valorACobrarTotal = det.saldoAnualRestante > 0 ? det.saldoAnualRestante : valorParcela;
                    return (
                      <tr key={aluno.id} className="hover:bg-amber-50/30 transition-colors">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-gray-900">{aluno.nomeCompleto}</div>
                          <div className="text-[10px] text-gray-500">BI: {aluno.numeroBI || aluno.numeroDocumento}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-gray-700">
                          {aluno.codigoMatricula}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-gray-800">
                          {turma?.nome || aluno.classeId}
                        </td>
                        <td className="py-2.5 px-3 space-y-1">
                          {det.temPagamentoParcial ? (
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              ⚠️ Dívida Parcial Ativa
                            </span>
                          ) : det.totalPagoPropinas === 0 ? (
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                              Sem Nenhum Pagamento
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                              Emolumentos Pendentes
                            </span>
                          )}
                          <div className="text-[10px] text-emerald-700 font-semibold">
                            Já pagou: {det.totalPagoPropinas.toLocaleString('pt-AO')} Kz
                          </div>
                          {det.faltasInjustificadasCount > 0 && det.dividaFaltasInjustificadasKz > 0 && (
                            <div className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded px-1.5 py-0.5 inline-block">
                              {det.faltasInjustificadasCount} falta(s) injustificada(s) • {det.dividaFaltasInjustificadasKz.toLocaleString('pt-AO')} Kz
                            </div>
                          )}
                          {det.itensPendentes.slice(0, 3).map(it => (
                            <div key={it.emolumento.id} className="text-[10px] text-gray-600">
                              • {it.emolumento.nome}: falta <strong>{it.restante.toLocaleString('pt-AO')} Kz</strong>
                            </div>
                          ))}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-gray-800">{aluno.nomeEncarregado || 'Encarregado de Educação'}</div>
                          <div className="text-[10px] text-gray-500">{aluno.telefoneEncarregado || '+244 923 000 000'}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-black text-rose-700 text-xs">
                            {valorACobrarTotal.toLocaleString('pt-AO')} Kz
                          </div>
                          {valorParcela > 0 && valorParcela < valorACobrarTotal && (
                            <div className="text-[10px] text-amber-800 font-bold">
                              Parcela / Item atual: {valorParcela.toLocaleString('pt-AO')} Kz
                            </div>
                          )}
                          <div className="text-[10px] text-gray-500">
                            Previsto total: {det.valorAnualTotal.toLocaleString('pt-AO')} Kz
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center space-x-1">
                            <button
                              type="button"
                              onClick={() => {
                                const alvoEmol = itemPrincipal?.emolumento || emolumentosAtivosRegistrados.find(e => emolumentoAplicaAoAluno(e, aluno.classeId || turma?.classe)) || null;
                                setPagAlunoId(aluno.id);
                                setPagEmolumentoId(alvoEmol?.id || '');
                                setPagEmolumentoIds(alvoEmol ? [alvoEmol.id] : []);
                                setPagTipo((alvoEmol?.nome as TipoPagamentoEscolar) || ('' as any));
                                setPagMesesSelecionados([mesesPropinasConfigurados[0] || pagMes || 'Setembro']);
                                setPagValoresPorLinha({});
                                setPagModalidade('Total');
                                setPagValor(valorParcela > 0 ? valorParcela : valorACobrarTotal);
                                setPagQuitacaoTotal(valorParcela >= valorACobrarTotal);
                                setShowNovoPagamentoModal(true);
                              }}
                              className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                              title="Cobrar valor total da parcela ou dívida"
                            >
                              Cobrar Total
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const alvoEmol = itemPrincipal?.emolumento || emolumentosAtivosRegistrados.find(e => emolumentoAplicaAoAluno(e, aluno.classeId || turma?.classe)) || null;
                                const sugerido = Math.max(1000, Math.round((valorParcela > 0 ? valorParcela : valorACobrarTotal) / 2));
                                setPagAlunoId(aluno.id);
                                setPagEmolumentoId(alvoEmol?.id || '');
                                setPagEmolumentoIds(alvoEmol ? [alvoEmol.id] : []);
                                setPagTipo((alvoEmol?.nome as TipoPagamentoEscolar) || ('' as any));
                                setPagMesesSelecionados([mesesPropinasConfigurados[0] || pagMes || 'Setembro']);
                                setPagValoresPorLinha({});
                                setPagModalidade('Parcial');
                                setPagValor(sugerido);
                                setPagQuitacaoTotal(false);
                                setShowNovoPagamentoModal(true);
                              }}
                              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                              title="Cobrar prestação parcial e manter saldo restante em dívida"
                            >
                              Cobrar Parcial
                            </button>
                          </div>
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

      {/* ========================================== */}
      {/* ABA 5: PATRIMÓNIO & INVENTÁRIO             */}
      {/* ========================================== */}
      {activeSubTab === 'patrimonio' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4">
          {/* Banner de Continuidade de Património Multi-Ano */}
          <div className="p-4 bg-indigo-50 border-2 border-indigo-400 rounded-2xl flex items-start space-x-3 shadow-xs">
            <Info className="h-5 w-5 text-indigo-700 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-indigo-950">
                Património Permanente & Revisão Plurianual
              </h4>
              <p className="text-xs text-indigo-900 mt-0.5 leading-relaxed">
                Ao contrário dos dados escolares transitórios (alunos e turmas que se renovam a cada ano letivo), o <strong>património físico da instituição continua permanentemente</strong>. Utilize o botão de revisão (<ClipboardCheck className="inline h-3.5 w-3.5 text-indigo-700 mx-0.5" />) para auditar cada item, atualizar o estado de conservação ou sinalizar bens danificados e extraviados/inexistentes (abate de inventário).
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-gray-900">Inventário Físico & Tombamento Patrimonial</h3>
              <p className="text-xs text-gray-500">Mobiliário, carteiras escolares, geradores, computadores e equipamentos da escola</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  value={buscaPatrimonio}
                  onChange={(e) => setBuscaPatrimonio(e.target.value)}
                  placeholder="Buscar bem tombado ou sala..."
                  className="pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-600 w-64"
                />
              </div>
              <select
                value={patrimonioOrientacaoPdf}
                onChange={(e) => setPatrimonioOrientacaoPdf(e.target.value as 'portrait' | 'landscape')}
                className="px-2.5 py-2 border border-gray-300 rounded-lg text-xs font-bold bg-white text-gray-800 cursor-pointer"
                title="Orientação da folha do inventário"
              >
                <option value="landscape">Paisagem</option>
                <option value="portrait">Retrato</option>
              </select>
              <button
                type="button"
                onClick={handleBaixarPdfPatrimonioFin}
                disabled={isExportingPatPdf}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shrink-0"
              >
                <Download className="h-4 w-4" />
                <span>{isExportingPatPdf ? 'A gerar PDF...' : 'Baixar PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNovoPatrimonioModal(true)}
                className="px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Tombar Novo Item</span>
              </button>
            </div>
          </div>

          <div id="financeiro-patrimonio-inventario-pdf" data-doc-root="true" className="overflow-x-auto border border-gray-200 rounded-xl bg-white">
            <div data-pdf-fixed-header="true" data-pdf-center-insignia="true" className="hidden print:block text-center px-4 pt-4 pb-3 border-b-2 border-gray-900 space-y-1">
              <div className="flex justify-center mb-1">
                <InsigniaAngola size={42} />
              </div>
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-900">REPÚBLICA DE ANGOLA</p>
              <h4 className="text-sm font-black uppercase text-gray-900">{escola.nomeOficial}</h4>
              <p className="text-xs font-black uppercase text-gray-900 underline">INVENTÁRIO OFICIAL DE PATRIMÓNIO</p>
              <p className="text-[10px] text-gray-700">Ano Lectivo: {escola.anoLectivoActivo || '—'}</p>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-gray-200 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-3">Código Tombamento</th>
                  <th className="py-3 px-3">Descrição do Bem</th>
                  <th className="py-3 px-3">Categoria</th>
                  <th className="py-3 px-3">Localização / Sala</th>
                  <th className="py-3 px-3">Qtd</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-3">Valor Estimado</th>
                  <th className="py-3 px-3 text-right no-print">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {patrimonio
                  .filter(p => {
                    const nome = p.designacao || p.nomeItem || '';
                    const cod = p.codigoTombo || p.codigoTombamento || '';
                    const sala = p.localizacao || p.salaLocalizacao || '';
                    return nome.toLowerCase().includes(buscaPatrimonio.toLowerCase()) ||
                           cod.toLowerCase().includes(buscaPatrimonio.toLowerCase()) ||
                           sala.toLowerCase().includes(buscaPatrimonio.toLowerCase());
                  })
                  .map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                        {p.codigoTombo || p.codigoTombamento}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-gray-900">{p.designacao || p.nomeItem}</div>
                        <div className="text-[10px] text-gray-500">Adquirido em: {p.dataAquisicao}</div>
                        {p.revisadoEm && (
                          <div className="text-[9px] text-indigo-600 font-medium mt-0.5">
                            Revisado em {p.revisadoEm} {p.revisadoPor ? `(${p.revisadoPor})` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-gray-700 font-medium">
                        {p.categoria}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-gray-800">
                        {p.localizacao || p.salaLocalizacao}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-gray-900">
                        {p.quantidade} un.
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          p.estadoConservacao === 'Novo' ? 'bg-emerald-100 text-emerald-800' :
                          p.estadoConservacao === 'Em Uso' ? 'bg-cyan-100 text-cyan-900' :
                          p.estadoConservacao === 'Bom' ? 'bg-blue-100 text-blue-800' :
                          p.estadoConservacao === 'Regular' ? 'bg-amber-100 text-amber-800' :
                          'bg-rose-100 text-rose-800'
                        }`}>
                          {p.estadoConservacao}
                        </span>
                        {p.statusInventario && p.statusInventario !== 'Confirmado' && (
                          <span className="block mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-800">
                            {p.statusInventario === 'Inexistente' ? '❌ Inexistente' : p.statusInventario === 'Em Uso' ? '🔄 Em Uso' : p.statusInventario === 'Danificado' ? '⚠️ Danificado' : '🗑️ Para Abate'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-gray-900">
                        {(p.valorEstimadoKz || 0).toLocaleString()} Kz
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap no-print">
                        <button
                          onClick={() => {
                            setItemParaRevisar(p);
                            setRevEstado(p.estadoConservacao as any || 'Bom');
                            setRevStatus((p.statusInventario as any) || (p.estadoConservacao === 'Novo' ? 'Em Uso' : 'Confirmado'));
                            setRevQtd(p.quantidade || 1);
                            setRevLocalDestino(p.localizacao || p.salaLocalizacao || '');
                            setRevObs('');
                          }}
                          className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg cursor-pointer transition-colors mr-1"
                          title="Revisar Estado / Subtrair Qtd (Em Uso / Danificado / Inexistente)"
                        >
                          <ClipboardCheck className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleEliminarPatrimonio(p.id, p.designacao || p.nomeItem || 'Item')}
                          className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                          title="Remover / Abate de Património"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {/* Modal de Revisão Anual de Património */}
          {itemParaRevisar && (
            <div className="fixed inset-0 bg-gray-900/50 z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-200 animate-in fade-in">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
                  <h3 className="text-base font-bold text-gray-900 flex items-center space-x-2">
                    <ClipboardCheck className="h-5 w-5 text-indigo-600" />
                    <span>Revisão Anual de Património</span>
                  </h3>
                  <button onClick={() => setItemParaRevisar(null)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="bg-gray-50 p-3 rounded-xl mb-4 text-xs space-y-1">
                  <div><strong>Item:</strong> {itemParaRevisar.designacao || itemParaRevisar.nomeItem}</div>
                  <div><strong>Tombamento:</strong> <span className="font-mono text-indigo-700">{itemParaRevisar.codigoTombo || itemParaRevisar.codigoTombamento}</span></div>
                  <div><strong>Quantidade Disponível:</strong> {itemParaRevisar.quantidade} un. • <strong>Estado Atual:</strong> {itemParaRevisar.estadoConservacao}</div>
                </div>

                <form onSubmit={handleSalvarRevisaoPatrimonio} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Status de Existência / Destino *</label>
                    <select
                      value={revStatus}
                      onChange={(e) => {
                        const val = e.target.value as any;
                        setRevStatus(val);
                        if (val === 'Em Uso') setRevEstado('Em Uso');
                        else if (val === 'Inexistente') setRevEstado('Já Não Existe / Abatido');
                        else if (val === 'Danificado') setRevEstado('Danificado');
                        else if (val === 'Para_Abate') setRevEstado('Para Abate');
                      }}
                      className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      <option value="Confirmado">✅ Confirmado (Existe e Localizado)</option>
                      <option value="Em Uso">🔄 Colocar em Uso (Subtrai do Stock)</option>
                      <option value="Danificado">⚠️ Danificado / Necessita Reparação</option>
                      <option value="Inexistente">❌ Já Não Existe / Inexistente (Subtrai do Stock)</option>
                      <option value="Para_Abate">🗑️ Para Abate Oficial de Património</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Quantidade a Subtrair / Rever *</label>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, itemParaRevisar.quantidade)}
                        value={revQtd}
                        onChange={(e) => setRevQtd(Math.min(Math.max(1, itemParaRevisar.quantidade), Math.max(1, Number(e.target.value) || 1)))}
                        className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold text-indigo-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Estado Físico *</label>
                      <select
                        value={revEstado}
                        onChange={(e) => setRevEstado(e.target.value as any)}
                        className="w-full p-2 border border-gray-300 rounded-lg text-xs cursor-pointer"
                      >
                        <option value="Novo">Novo</option>
                        <option value="Em Uso">Em Uso</option>
                        <option value="Bom">Bom</option>
                        <option value="Regular">Regular</option>
                        <option value="Danificado">Mau / Danificado</option>
                        <option value="Para Abate">Para Abate</option>
                        <option value="Já Não Existe / Abatido">Já Não Existe / Abatido</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Localização / Sala Destino</label>
                    <input
                      type="text"
                      value={revLocalDestino}
                      onChange={(e) => setRevLocalDestino(e.target.value)}
                      placeholder="Ex: Sala 02"
                      className="w-full p-2 border border-gray-300 rounded-lg text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Observações da Vistoria</label>
                    <textarea
                      rows={2}
                      value={revObs}
                      onChange={(e) => setRevObs(e.target.value)}
                      placeholder="Ex: Entregue à sala de aulas, tampo quebrado ou extraviado..."
                      className="w-full p-2 border border-gray-300 rounded-lg text-xs"
                    />
                  </div>

                  <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setItemParaRevisar(null)}
                      className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-lg cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg cursor-pointer shadow-xs"
                    >
                      Salvar Revisão
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================== */}
      {/* ABA 6: CONFIGURAÇÃO FINANCEIRA             */}
      {/* ========================================== */}
      {activeSubTab === 'configuracao' && (
        <form onSubmit={handleSalvarConfigFinanceira} className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-6">
          <div>
            <h3 className="text-base font-bold text-gray-900">Parâmetros Financeiros, Propinas & Taxas da Instituição</h3>
            <p className="text-xs text-gray-500">Definição dos valores padrão para o ano lectivo em curso</p>
          </div>

          {/* Tabela de Propinas por Classe */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
              Tabela de Propinas Mensais por Classe (Kz)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {Object.entries(configFinanceira.propinasPorClasse).map(([classe, valor]) => (
                <div key={classe} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <label className="block text-xs font-bold text-slate-700">{classe} Classe</label>
                  <input
                    type="number"
                    value={valor}
                    onChange={(e) => {
                      const novo = Number(e.target.value);
                      setConfigFinanceira(prev => ({
                        ...prev,
                        propinasPorClasse: {
                          ...prev.propinasPorClasse,
                          [classe]: novo
                        }
                      }));
                    }}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Seleção dos Meses do Ano Letivo para Pagamento de Propinas */}
          <div className="space-y-3 pt-3 border-t border-gray-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                  Meses do Ano Letivo Aplicáveis às Propinas ({mesesPropinasConfigurados.length} meses selecionados)
                </h4>
                <p className="text-[11px] text-gray-500">
                  Marque os meses do calendário escolar em que os alunos pagam propinas (ex.: Setembro a Julho). Estes meses refletem-se nos pagamentos, devedores e portal do encarregado.
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setConfigFinanceira(prev => ({ ...prev, mesesPropinasAtivos: ['Setembro', 'Outubro', 'Novembro', 'Dezembro', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho'] }))}
                  className="text-[11px] font-bold px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg cursor-pointer"
                >
                  Padrão MED (Set–Jul)
                </button>
                <button
                  type="button"
                  onClick={() => setConfigFinanceira(prev => ({ ...prev, mesesPropinasAtivos: [...MESES_ANO_LETIVO_PADRAO] }))}
                  className="text-[11px] font-bold px-2.5 py-1 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Todos (12 Meses)
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {MESES_ANO_LETIVO_PADRAO.map(mes => {
                const selecionado = mesesPropinasConfigurados.includes(mes);
                return (
                  <button
                    key={`cfg-mes-${mes}`}
                    type="button"
                    onClick={() => handleToggleMesPropina(mes)}
                    className={`flex items-center justify-center space-x-1.5 p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      selecionado
                        ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                        : 'bg-slate-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {selecionado ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
                    <span>{mes}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Taxas Administrativas & Serviços */}
          <div className="space-y-3 pt-3 border-t border-gray-100">
            <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
              Emolumentos & Taxas de Secretaria (Kz)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Taxa de Matrícula</label>
                <input
                  type="number"
                  value={configFinanceira.taxaMatricula}
                  onChange={(e) => setConfigFinanceira({ ...configFinanceira, taxaMatricula: Number(e.target.value) })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Taxa de Confirmação</label>
                <input
                  type="number"
                  value={configFinanceira.taxaConfirmacao}
                  onChange={(e) => setConfigFinanceira({ ...configFinanceira, taxaConfirmacao: Number(e.target.value) })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Declaração com Notas</label>
                <input
                  type="number"
                  value={configFinanceira.taxaDeclaracaoComNotas}
                  onChange={(e) => setConfigFinanceira({ ...configFinanceira, taxaDeclaracaoComNotas: Number(e.target.value) })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Declaração sem Notas</label>
                <input
                  type="number"
                  value={configFinanceira.taxaDeclaracaoSemNotas}
                  onChange={(e) => setConfigFinanceira({ ...configFinanceira, taxaDeclaracaoSemNotas: Number(e.target.value) })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Certificado de Habilitações</label>
                <input
                  type="number"
                  value={configFinanceira.taxaCertificado}
                  onChange={(e) => setConfigFinanceira({ ...configFinanceira, taxaCertificado: Number(e.target.value) })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Cartão de Estudante (Passe)</label>
                <input
                  type="number"
                  value={configFinanceira.taxaCartaoEstudante}
                  onChange={(e) => setConfigFinanceira({ ...configFinanceira, taxaCartaoEstudante: Number(e.target.value) })}
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold"
                />
              </div>
            </div>
          </div>

          {/* Taxa por Falta Injustificada (Por Nível Académico ou Classe — Sincronizado com Assiduidade) */}
          <div className="space-y-3 pt-3 border-t border-gray-100 bg-rose-50/40 p-4 rounded-xl border border-rose-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-black text-rose-950 uppercase tracking-wider">
                  Taxa por Falta Injustificada (Assiduidade ↔ Dívidas do Aluno)
                </h4>
                <p className="text-[11px] text-rose-800">
                  Cada falta injustificada registada nas turmas multiplica-se pela taxa da respetiva Classe (ou Nível Académico, se a classe estiver a 0) e reflete automaticamente na dívida do aluno.
                </p>
              </div>
              <label className="inline-flex items-center space-x-2 text-xs font-bold text-rose-950 cursor-pointer shrink-0 bg-white px-3 py-1.5 rounded-lg border border-rose-200">
                <input
                  type="checkbox"
                  checked={configFinanceira.taxasFaltaInjustificada?.ativo !== false}
                  onChange={(e) =>
                    setConfigFinanceira(prev => ({
                      ...prev,
                      taxasFaltaInjustificada: {
                        ...(prev.taxasFaltaInjustificada || {}),
                        ativo: e.target.checked
                      }
                    }))
                  }
                  className="rounded text-rose-600 focus:ring-rose-500"
                />
                <span>Cobrança Automática Ativa</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-2.5 bg-white border border-rose-200 rounded-xl space-y-1">
                <label className="block text-[11px] font-bold text-gray-800">Valor Padrão Geral (Kz / falta)</label>
                <input
                  type="number"
                  min={0}
                  value={configFinanceira.taxasFaltaInjustificada?.valorPadraoKz ?? 0}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    setConfigFinanceira(prev => ({
                      ...prev,
                      taxasFaltaInjustificada: {
                        ...(prev.taxasFaltaInjustificada || { ativo: true }),
                        valorPadraoKz: val
                      }
                    }));
                  }}
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-black text-rose-700"
                />
              </div>

              {([
                { key: 'Primario' as const, label: 'Nível: Ensino Primário (Kz)' },
                { key: 'ICiclo' as const, label: 'Nível: Iº Ciclo (7ª–9ª) (Kz)' },
                { key: 'IICiclo' as const, label: 'Nível: IIº Ciclo (10ª–13ª) (Kz)' }
              ]).map((nv) => (
                <div key={`falta-niv-${nv.key}`} className="p-2.5 bg-white border border-rose-200 rounded-xl space-y-1">
                  <label className="block text-[11px] font-bold text-gray-800">{nv.label}</label>
                  <input
                    type="number"
                    min={0}
                    value={configFinanceira.taxasFaltaInjustificada?.porNivel?.[nv.key] ?? 0}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      setConfigFinanceira(prev => ({
                        ...prev,
                        taxasFaltaInjustificada: {
                          ...(prev.taxasFaltaInjustificada || { ativo: true }),
                          porNivel: {
                            ...(prev.taxasFaltaInjustificada?.porNivel || {}),
                            [nv.key]: val
                          }
                        }
                      }));
                    }}
                    className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold text-gray-900"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold text-rose-900">
                Valor Específico por Classe (Kz / falta — se 0, utiliza o valor do respetivo Nível Académico):
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                {todasClasses.map(cls => (
                  <div key={`falta-cls-${cls}`} className="p-2 bg-white border border-rose-100 rounded-lg space-y-1">
                    <label className="block text-[10px] font-bold text-gray-700">{cls === 'Iniciação' ? cls : `${cls} Classe`}</label>
                    <input
                      type="number"
                      min={0}
                      value={configFinanceira.taxasFaltaInjustificada?.porClasse?.[cls] ?? 0}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setConfigFinanceira(prev => ({
                          ...prev,
                          taxasFaltaInjustificada: {
                            ...(prev.taxasFaltaInjustificada || { ativo: true }),
                            porClasse: {
                              ...(prev.taxasFaltaInjustificada?.porClasse || {}),
                              [cls]: val
                            }
                          }
                        }));
                      }}
                      className="w-full p-1.5 border border-gray-300 rounded text-xs font-bold text-slate-900"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Dados Bancários & Cobrança */}
          <div className="space-y-3 pt-3 border-t border-gray-100">
            <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
              Coordenadas Bancárias & Regras de Cobrança
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Banco Oficial da Escola</label>
                <input
                  type="text"
                  value={configFinanceira.bancoNome}
                  onChange={(e) => setConfigFinanceira({ ...configFinanceira, bancoNome: e.target.value })}
                  placeholder="Ex: Banco BAI / BFA"
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">IBAN Institucional</label>
                <input
                  type="text"
                  value={configFinanceira.ibanEscola}
                  onChange={(e) => setConfigFinanceira({ ...configFinanceira, ibanEscola: e.target.value })}
                  placeholder="AO06.0040.0000.xxxx.xxxx.xxxx.x"
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Dia Limite de Pagamento</label>
                <div className="flex items-center space-x-2">
                  <span className="text-xs text-gray-500">Até ao dia</span>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={configFinanceira.diaLimitePagamento}
                    onChange={(e) => setConfigFinanceira({ ...configFinanceira, diaLimitePagamento: Number(e.target.value) })}
                    className="w-20 p-2 border border-gray-300 rounded-lg text-xs font-bold"
                  />
                  <span className="text-xs text-gray-500">de cada mês</span>
                </div>
              </div>
            </div>
          </div>

          {/* Configuração de Recibos por Folha A4 (Matrícula & Emolumentos) */}
          <div className="space-y-3 pt-3 border-t border-gray-100">
            <div>
              <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                Configuração de Emissão de Recibos em Folha A4
              </h4>
              <p className="text-[11px] text-gray-500">
                Defina quantos recibos devem caber por folha A4 na impressão e exportação em PDF de Matrículas/Confirmações e Propinas/Emolumentos.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-blue-950">
                  Recibos de Matrícula / Confirmação por Folha A4 (2 a 6)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[2, 3, 4, 5, 6].map((qtd) => (
                    <button
                      key={`cfg-mat-a4-${qtd}`}
                      type="button"
                      onClick={() => setRecibosMatriculaPorFolha(qtd)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer transition-colors tabular-nums ${
                        recibosMatriculaPorFolha === qtd
                          ? 'bg-blue-700 text-white border-blue-800 shadow-xs'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-blue-100'
                      }`}
                    >
                      {qtd} / A4
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-emerald-950">
                  Recibos de Propinas & Emolumentos por Folha A4 (2 a 6)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[2, 3, 4, 5, 6].map((qtd) => (
                    <button
                      key={`cfg-emol-a4-${qtd}`}
                      type="button"
                      onClick={() => setRecibosEmolumentosPorFolha(qtd)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer transition-colors tabular-nums ${
                        recibosEmolumentosPorFolha === qtd
                          ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-emerald-100'
                      }`}
                    >
                      {qtd} / A4
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-gray-200">
            <button
              type="submit"
              className="px-6 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer transition-all"
            >
              Salvar Alterações de Configuração
            </button>
          </div>
        </form>
      )}

      {/* =================================================== */}
      {/* ABA: GESTÃO DE EMOLUMENTOS & TAXAS PELO DIRETOR GERAL */}
      {/* =================================================== */}
      {activeSubTab === 'emolumentos' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div>
              <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold mb-1">
                <Coins className="h-3.5 w-3.5 text-emerald-600" />
                <span>Gestão Oficial de Emolumentos · Prerrogativa do Gabinete da Direção</span>
              </div>
              <h3 className="text-base font-black text-gray-900">
                Catálogo de Emolumentos, Serviços & Classes Abrangidas
              </h3>
              <p className="text-xs text-gray-500 max-w-2xl mt-0.5">
                Crie e configure novos tipos de emolumentos a cobrar, especifique as classes abrangidas, periodicidade, vencimentos, multas e restrições. O sistema valida automaticamente se cada aluno pertence às classes autorizadas no momento do recebimento.
              </p>
            </div>

            {isDirecao && (
              <button
                type="button"
                onClick={() => {
                  setEmolIdEdit(null);
                  setEmolNome('');
                  setEmolValorKz(5000);
                  setEmolValorTexto('5000');
                  setEmolPeriodicidade('Por_Solicitacao');
                  setEmolNiveis(['Todos']);
                  setEmolClasses(['Todas']);
                  setEmolObrigatorio(false);
                  setEmolPermitirParcial(true);
                  setEmolDiaVencimento(10);
                  setEmolMultaPct(10);
                  setEmolDescricao('');
                  setShowNovoEmolumentoModal(true);
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
              >
                <Plus className="h-4 w-4" />
                <span>Criar Novo Emolumento</span>
              </button>
            )}
          </div>

          {/* Lista de Emolumentos Configurados */}
          <div className="border border-gray-200 rounded-xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-700 font-bold border-b border-gray-200">
                  <tr>
                    <th className="p-3">Emolumento / Serviço</th>
                    <th className="p-3">Valor Padrão (Kz)</th>
                    <th className="p-3">Periodicidade</th>
                    <th className="p-3">Nível Académico & Classes</th>
                    <th className="p-3">Vencimento & Multa</th>
                    <th className="p-3">Regras & Modalidade</th>
                    <th className="p-3">Estado</th>
                    <th className="p-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {/* Emolumentos Exclusivos Configurados pelo Diretor da Escola */}
                  {emolumentosCustomizados.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center bg-gray-50/50">
                        <div className="max-w-md mx-auto space-y-3">
                          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                            <Coins className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-gray-900">Nenhum Emolumento Cadastrado no Sistema</h4>
                            <p className="text-xs text-gray-500 mt-1">
                              O sistema reconhece exclusivamente os emolumentos oficialmente cadastrados pela Direção, por Classe ou Nível Académico. Cadastre aqui as propinas e taxas autorizadas para liberar cobranças e recibos.
                            </p>
                          </div>
                          {isDirecao && (
                            <button
                              type="button"
                              onClick={() => {
                                setEmolIdEdit(null);
                                setEmolNome('');
                                setEmolValorKz(5000);
                                setEmolValorTexto('5000');
                                setEmolPeriodicidade('Por_Solicitacao');
                                setEmolNiveis(['Todos']);
                                setEmolClasses(['Todas']);
                                setEmolObrigatorio(false);
                                setEmolPermitirParcial(true);
                                setEmolDiaVencimento(10);
                                setEmolMultaPct(10);
                                setEmolDescricao('');
                                setShowNovoEmolumentoModal(true);
                              }}
                              className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-xs cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Configurar Primeiro Emolumento</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Emolumentos Customizados criados pela Direção */}
                  {emolumentosCustomizados.map((emol) => (
                    <tr key={emol.id} className="hover:bg-blue-50/30">
                      <td className="p-3 font-medium">
                        <div className="font-black text-gray-950 flex items-center space-x-1.5">
                          <Coins className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{emol.nome}</span>
                        </div>
                        {emol.descricao && (
                          <div className="text-[10px] text-gray-500 max-w-xs">{emol.descricao}</div>
                        )}
                        <div className="text-[9px] text-gray-400 mt-0.5 font-mono">
                          Criado por {emol.criadoPorNome || 'Diretor'} em {emol.dataCriacao}
                        </div>
                      </td>
                      <td className="p-3 font-mono font-black text-emerald-800">
                        {emol.valorPadraoKz.toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                          {emol.periodicidade}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {(emol.niveisAcademicos || ['Todos']).map(nv => (
                            <span key={`nv-${emol.id}-${nv}`} className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 border border-blue-200 text-blue-800">
                              {formatarLabelNivel(nv)}
                            </span>
                          ))}
                          {emol.classesAbrangidas?.includes('Todas') ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Todas as Classes
                            </span>
                          ) : (
                            emol.classesAbrangidas?.map(c => (
                              <span key={c} className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-100 border border-gray-300 text-gray-800">
                                {c}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-[11px] text-gray-700">
                        Dia {emol.diaVencimento || 10} • Multa: {emol.multaAtrasoPercentual || 10}%
                      </td>
                      <td className="p-3">
                        <div className="space-y-0.5 text-[10px]">
                          {emol.obrigatorio && (
                            <span className="block text-amber-800 font-bold">⚠️ Obrigatório</span>
                          )}
                          {emol.permitirPagamentoParcial !== false ? (
                            <span className="block text-indigo-700 font-semibold">Aceita Parcial e Total</span>
                          ) : (
                            <span className="block text-gray-700 font-semibold">Apenas Pagamento Total</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          emol.ativo !== false 
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                            : 'bg-gray-100 text-gray-600 border border-gray-300'
                        }`}>
                          {emol.ativo !== false ? 'Activo' : 'Desactivado'}
                        </span>
                      </td>
                      <td className="p-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEmolIdEdit(emol.id);
                            setEmolNome(emol.nome);
                            setEmolValorKz(emol.valorPadraoKz);
                            setEmolValorTexto(String(emol.valorPadraoKz ?? ''));
                            setEmolPeriodicidade(emol.periodicidade);
                            setEmolNiveis(emol.niveisAcademicos && emol.niveisAcademicos.length > 0 ? emol.niveisAcademicos : ['Todos']);
                            setEmolClasses(emol.classesAbrangidas || ['Todas']);
                            setEmolObrigatorio(!!emol.obrigatorio);
                            setEmolPermitirParcial(emol.permitirPagamentoParcial !== false);
                            setEmolDiaVencimento(emol.diaVencimento || 10);
                            setEmolMultaPct(emol.multaAtrasoPercentual || 10);
                            setEmolDescricao(emol.descricao || '');
                            setShowNovoEmolumentoModal(true);
                          }}
                          className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                          title="Editar Emolumento"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExcluirEmolumento(emol.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Eliminar Emolumento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* ABA 8: DELEGAÇÕES DE COBRANÇA FINANCEIRA DA ESCOLA */}
      {/* =================================================== */}
      {activeSubTab === 'delegacoes' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div>
              <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-xs font-bold mb-1">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                <span>Norma Financeira MED · Prerrogativa do Gabinete da Direção</span>
              </div>
              <h3 className="text-base font-black text-gray-900">
                Delegações de Cobrança Financeira (Subdiretor, Secretário ou Professor)
              </h3>
              <p className="text-xs text-gray-500 max-w-2xl mt-0.5">
                O Diretor Geral pode delegar a cobrança de propinas e emolumentos específicos quando necessário. O colaborador delegado verá unicamente o menu de cobrança com os emolumentos autorizados e as restrições impostas.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowNovaDelegacaoModal(true)}
              className="px-4 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <Plus className="h-4 w-4" />
              <span>Nova Delegação de Cobrança</span>
            </button>
          </div>

          {/* Cards Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-100">
              <span className="text-xs font-bold text-indigo-900">Delegações Ativas</span>
              <div className="text-2xl font-black text-indigo-950 mt-1">
                {delegacoesLista.filter(d => d.ativo).length}
              </div>
              <p className="text-[11px] text-indigo-700 mt-0.5">Colaboradores credenciados</p>
            </div>

            <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-100">
              <span className="text-xs font-bold text-emerald-900">Emolumentos Arrecadáveis</span>
              <div className="text-2xl font-black text-emerald-950 mt-1">
                {todosEmolumentosDisponiveis.length}
              </div>
              <p className="text-[11px] text-emerald-700 mt-0.5">Tipos parametrizados</p>
            </div>

            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
              <span className="text-xs font-bold text-gray-700">Responsabilidade Jurídica</span>
              <div className="text-xs font-black text-gray-900 mt-1">
                {obterNomeDiretorGeral(escola)}
              </div>
              <p className="text-[11px] text-gray-500 mt-0.5">Titular da delegação executiva</p>
            </div>
          </div>

          {/* Tabela de Delegações */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase text-gray-400 tracking-wider">
              Registo de Colaboradores com Cobrança Delegada
            </h4>

            {delegacoesLista.length === 0 ? (
              <div className="p-8 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-300 space-y-2">
                <UserCheck className="h-8 w-8 text-gray-400 mx-auto" />
                <p className="text-xs font-bold text-gray-800">Nenhuma delegação financeira cadastrada</p>
                <p className="text-xs text-gray-500 max-w-md mx-auto">
                  Clique em "Nova Delegação de Cobrança" para autorizar o Subdiretor Pedagógico, Secretário ou Professor a efetuar cobranças no sistema.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b border-gray-200">
                    <tr>
                      <th className="p-3">Colaborador / Cargo</th>
                      <th className="p-3">Emolumentos Autorizados</th>
                      <th className="p-3">Limite por Recibo</th>
                      <th className="p-3">Anulação</th>
                      <th className="p-3">Data & Outorga</th>
                      <th className="p-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {delegacoesLista.map(del => (
                      <tr key={del.id} className="hover:bg-gray-50/80 transition-colors">
                        <td className="p-3">
                          <strong className="text-gray-900 block">{del.funcionarioNome}</strong>
                          <span className="text-[10px] text-indigo-700 font-bold bg-indigo-50 px-1.5 py-0.5 rounded-md inline-block mt-0.5">
                            {del.cargo || del.role}
                          </span>
                        </td>
                        <td className="p-3 max-w-xs">
                          <div className="flex flex-wrap gap-1">
                            {del.emolumentosPermitidos.map(em => (
                              <span key={em} className="text-[10px] bg-blue-50 text-blue-800 px-1.5 py-0.5 rounded font-semibold border border-blue-100">
                                {em}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="p-3 font-mono font-bold text-gray-800">
                          {del.valorMaximoPorCobrancaKz 
                            ? `${del.valorMaximoPorCobrancaKz.toLocaleString('pt-AO')} Kz` 
                            : 'Sem Limite'}
                        </td>
                        <td className="p-3">
                          {del.permitirAnulacao ? (
                            <span className="text-emerald-700 font-bold text-[10px] bg-emerald-50 px-1.5 py-0.5 rounded">
                              Permitido
                            </span>
                          ) : (
                            <span className="text-red-700 font-bold text-[10px] bg-red-50 px-1.5 py-0.5 rounded">
                              Bloqueado
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-gray-600">
                          <span className="block">{formatarDataAngolana(del.dataDelegacao, 'curto')}</span>
                          <span className="text-[10px] text-gray-400">Por {del.delegadoPorNome}</span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRevogarDelegacao(del.id)}
                            className="text-xs font-bold text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                          >
                            Revogar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* ABA 7: RELATÓRIO FINANCEIRO & BALANÇO      */}
      {/* ========================================== */}
      {activeSubTab === 'relatorios' && (() => {
        const parseDataRegistro = (raw?: string): Date | null => {
          if (!raw) return null;
          const s = String(raw).trim();
          const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (iso) {
            const d = new Date(`${iso[1]}-${iso[2]}-${iso[3]}T12:00:00`);
            return isNaN(d.getTime()) ? null : d;
          }
          const pt = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
          if (pt) {
            const d = new Date(`${pt[3]}-${pt[2]}-${pt[1]}T12:00:00`);
            return isNaN(d.getTime()) ? null : d;
          }
          const fallback = new Date(s);
          return isNaN(fallback.getTime()) ? null : fallback;
        };

        const dtInicio = relatorioEscopo === 'periodo' && relatorioDataInicio
          ? new Date(`${relatorioDataInicio}T00:00:00`)
          : null;
        const dtFim = relatorioEscopo === 'periodo' && relatorioDataFim
          ? new Date(`${relatorioDataFim}T23:59:59`)
          : null;

        const estaNoPeriodo = (dataStr?: string) => {
          if (relatorioEscopo === 'ano_completo') return true;
          const d = parseDataRegistro(dataStr);
          if (!d) return false;
          if (dtInicio && d < dtInicio) return false;
          if (dtFim && d > dtFim) return false;
          return true;
        };

        const transacoesRelatorio = transacoes.filter(
          (t) => t.status === 'Confirmado' && estaNoPeriodo(t.dataHora)
        );
        const despesasRelatorio = despesas.filter((d) => estaNoPeriodo(d.dataHora));

        const totalReceitasRel = transacoesRelatorio.reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0);
        const totalDespesasRel = despesasRelatorio.reduce((acc, d) => acc + (d.valorKz || 0), 0);
        const saldoRel = totalReceitasRel - totalDespesasRel;

        const receitasPorEmolumento = Object.entries(
          transacoesRelatorio.reduce<Record<string, { qtd: number; total: number }>>((acc, t) => {
            const k = (t.tipo || 'Outros').trim();
            if (!acc[k]) acc[k] = { qtd: 0, total: 0 };
            acc[k].qtd += 1;
            acc[k].total += (t.valorTotalKz || t.valorKz || 0);
            return acc;
          }, {})
        ).sort((a, b) => b[1].total - a[1].total);

        const receitasPorMetodo = Object.entries(
          transacoesRelatorio.reduce<Record<string, { qtd: number; total: number }>>((acc, t) => {
            const k = (t.metodoPagamento || 'Numerário / Cash').trim();
            if (!acc[k]) acc[k] = { qtd: 0, total: 0 };
            acc[k].qtd += 1;
            acc[k].total += (t.valorTotalKz || t.valorKz || 0);
            return acc;
          }, {})
        ).sort((a, b) => b[1].total - a[1].total);

        const despesasPorCategoria = Object.entries(
          despesasRelatorio.reduce<Record<string, { qtd: number; total: number }>>((acc, d) => {
            const k = (d.categoria || 'Outras Despesas').trim();
            if (!acc[k]) acc[k] = { qtd: 0, total: 0 };
            acc[k].qtd += 1;
            acc[k].total += (d.valorKz || 0);
            return acc;
          }, {})
        ).sort((a, b) => b[1].total - a[1].total);

        const periodoDescricao =
          relatorioEscopo === 'ano_completo'
            ? `Ano Lectivo Completo (${escola.anoLectivoActivo || 'Actual'})`
            : `Período de ${relatorioDataInicio || '—'} a ${relatorioDataFim || '—'}`;

        const handleExportarRelatorioPdf = async () => {
          const el = document.getElementById('financeiro-relatorio-oficial-pdf');
          if (!el || isExportingRelPdf) return;
          setIsExportingRelPdf(true);
          try {
            const sigla = (escola.sigla || 'ESCOLA').replace(/[^a-zA-Z0-9_-]/g, '_');
            const tipoNome = relatorioTipo === 'detalhado' ? 'Detalhado' : 'Resumido';
            await downloadElementAsPdf(el, `Relatorio_Financeiro_${tipoNome}_${sigla}.pdf`, {
              orientation: relatorioOrientacao,
              format: 'a4',
              marginMm: 10
            });
            notificar(`Relatório Financeiro (${tipoNome}) exportado em PDF com sucesso!`);
          } catch (err) {
            console.error('Erro PDF relatório financeiro:', err);
            window.print();
          } finally {
            setIsExportingRelPdf(false);
          }
        };

        const handleExportarRelatorioExcel = async () => {
          const XLSX = await import('xlsx');
          const wb = XLSX.utils.book_new();

          XLSX.utils.book_append_sheet(
            wb,
            XLSX.utils.json_to_sheet([
              {
                'Instituição': escola.nomeOficial,
                'Ano Lectivo': escola.anoLectivoActivo || '',
                'Modalidade': relatorioTipo === 'detalhado' ? 'Detalhado' : 'Resumido',
                'Âmbito': periodoDescricao,
                'Total Receitas (Kz)': totalReceitasRel,
                'Total Despesas (Kz)': totalDespesasRel,
                'Saldo Líquido (Kz)': saldoRel,
                'Dívida Activa Estimada (Kz)': totalEmDividaEstimado,
                'Nº de Devedores': devedores.length,
                'Qtd. Recibos': transacoesRelatorio.length,
                'Qtd. Despesas': despesasRelatorio.length
              }
            ]),
            'Resumo_Financeiro'
          );

          XLSX.utils.book_append_sheet(
            wb,
            XLSX.utils.json_to_sheet(
              receitasPorEmolumento.length > 0
                ? receitasPorEmolumento.map(([emol, info]) => ({
                    'Emolumento / Taxa': emol,
                    'Qtd. Cobranças': info.qtd,
                    'Total Arrecadado (Kz)': info.total
                  }))
                : [{ 'Info': 'Sem receitas no período selecionado' }]
            ),
            'Receitas_Por_Emolumento'
          );

          XLSX.utils.book_append_sheet(
            wb,
            XLSX.utils.json_to_sheet(
              despesasPorCategoria.length > 0
                ? despesasPorCategoria.map(([cat, info]) => ({
                    'Categoria de Despesa': cat,
                    'Qtd. Lançamentos': info.qtd,
                    'Total Despendido (Kz)': info.total
                  }))
                : [{ 'Info': 'Sem despesas no período selecionado' }]
            ),
            'Despesas_Por_Categoria'
          );

          if (relatorioTipo === 'detalhado') {
            XLSX.utils.book_append_sheet(
              wb,
              XLSX.utils.json_to_sheet(
                transacoesRelatorio.length > 0
                  ? transacoesRelatorio.map((t) => ({
                      'Recibo': t.numeroRecibo,
                      'Data/Hora': t.dataHora,
                      'Estudante': t.alunoNome,
                      'Matrícula': t.codigoMatricula || '',
                      'Classe / Turma': t.turmaNome || t.classe || '',
                      'Emolumento': t.tipo,
                      'Referência': t.mesReferencia || '',
                      'Modalidade': t.modalidadePagamento || 'Total',
                      'Método': t.metodoPagamento,
                      'Operador': t.operadorNome,
                      'Valor (Kz)': t.valorTotalKz || t.valorKz || 0
                    }))
                  : [{ 'Info': 'Sem recibos no período' }]
              ),
              'Detalhes_Receitas'
            );

            XLSX.utils.book_append_sheet(
              wb,
              XLSX.utils.json_to_sheet(
                despesasRelatorio.length > 0
                  ? despesasRelatorio.map((d) => ({
                      'Data/Hora': d.dataHora,
                      'Categoria': d.categoria,
                      'Descrição': d.descricao,
                      'Beneficiário': d.beneficiario || '',
                      'Método': d.metodoPagamento || '',
                      'Registado Por': d.registadoPorNome || '',
                      'Valor (Kz)': d.valorKz || 0
                    }))
                  : [{ 'Info': 'Sem despesas no período' }]
              ),
              'Detalhes_Despesas'
            );
          }

          const sigla = (escola.sigla || 'ESCOLA').replace(/[^a-zA-Z0-9_-]/g, '_');
          const tipoNome = relatorioTipo === 'detalhado' ? 'Detalhado' : 'Resumido';
          XLSX.writeFile(wb, `Relatorio_Financeiro_${tipoNome}_${sigla}.xlsx`);
          notificar(`Relatório Financeiro (${tipoNome}) exportado em Excel (.xlsx)!`);
        };

        return (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-6">
            {/* Barra de Configuração e Exportação */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Relatório & Balanço Financeiro Oficial
                </h3>
                <p className="text-xs text-gray-500">
                  Escolha entre relatório resumido ou detalhado, por período específico ou ano lectivo completo.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={relatorioOrientacao}
                  onChange={(e) => setRelatorioOrientacao(e.target.value as 'portrait' | 'landscape')}
                  className="px-2.5 py-2 border border-gray-300 rounded-xl text-xs font-bold bg-white text-gray-800 cursor-pointer"
                  title="Orientação da folha"
                >
                  <option value="portrait">Retrato</option>
                  <option value="landscape">Paisagem</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('financeiro-relatorio-oficial-pdf');
                    if (el) {
                      imprimirElementoDiretamente(
                        el,
                        `Relatorio_Financeiro_${relatorioTipo}_${escola.sigla || 'ESCOLA'}`,
                        { orientation: relatorioOrientacao, format: 'a4', marginMm: 10 }
                      );
                    }
                  }}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingRelPdf}
                  onClick={handleExportarRelatorioPdf}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{isExportingRelPdf ? 'A gerar PDF...' : 'Baixar PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportarRelatorioExcel}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <FileText className="h-4 w-4" />
                  <span>Excel (XLSX)</span>
                </button>
              </div>
            </div>

            {/* Filtros de Tipo e Período */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 md:grid-cols-12 gap-3 items-end no-print text-xs">
              <div className="md:col-span-3">
                <label className="block font-bold text-slate-700 mb-1">Tipo de Relatório</label>
                <div className="grid grid-cols-2 gap-1 bg-white p-1 border border-slate-300 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setRelatorioTipo('resumido')}
                    className={`py-1.5 rounded-md font-bold cursor-pointer transition-colors ${
                      relatorioTipo === 'resumido' ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Resumido
                  </button>
                  <button
                    type="button"
                    onClick={() => setRelatorioTipo('detalhado')}
                    className={`py-1.5 rounded-md font-bold cursor-pointer transition-colors ${
                      relatorioTipo === 'detalhado' ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Detalhado
                  </button>
                </div>
              </div>

              <div className="md:col-span-4">
                <label className="block font-bold text-slate-700 mb-1">Período de Análise</label>
                <div className="grid grid-cols-2 gap-1 bg-white p-1 border border-slate-300 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setRelatorioEscopo('ano_completo')}
                    className={`py-1.5 rounded-md font-bold cursor-pointer transition-colors ${
                      relatorioEscopo === 'ano_completo' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Ano Lectivo Completo
                  </button>
                  <button
                    type="button"
                    onClick={() => setRelatorioEscopo('periodo')}
                    className={`py-1.5 rounded-md font-bold cursor-pointer transition-colors ${
                      relatorioEscopo === 'periodo' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Por Período
                  </button>
                </div>
              </div>

              {relatorioEscopo === 'periodo' && (
                <>
                  <div className="md:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">Data Início</label>
                    <input
                      type="date"
                      value={relatorioDataInicio}
                      onChange={(e) => setRelatorioDataInicio(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block font-bold text-slate-700 mb-1">Data Fim</label>
                    <input
                      type="date"
                      value={relatorioDataFim}
                      onChange={(e) => setRelatorioDataFim(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Documento Imprimível / Exportável */}
            <div
              id="financeiro-relatorio-oficial-pdf"
              data-doc-root="true"
              className="p-6 bg-slate-50 border border-slate-200 rounded-2xl space-y-5 documento-oficial-print print:bg-white print:border-0"
            >
              <div data-pdf-fixed-header="true" data-pdf-center-insignia="true" className="text-center space-y-1">
                <div className="flex justify-center mb-2">
                  {configSistema.insigniaNacionalUrl && configSistema.insigniaNacionalUrl.trim() !== '' ? (
                    <img src={configSistema.insigniaNacionalUrl} alt="Insígnia" className="h-14 w-14 object-contain mx-auto" />
                  ) : (
                    <InsigniaAngola size={56} />
                  )}
                </div>
                <p className="text-xs font-extrabold uppercase tracking-widest text-amber-600">República de Angola</p>
                <h4 className="text-sm font-black text-slate-900 uppercase">{escola.nomeOficial}</h4>
                <p className="text-xs font-bold uppercase text-slate-800">
                  RELATÓRIO FINANCEIRO {relatorioTipo === 'detalhado' ? 'DETALHADO' : 'RESUMIDO'}
                </p>
                <p className="text-xs text-slate-600">
                  Subdirecção Administrativa • {periodoDescricao}
                </p>
              </div>

              {/* KPIs Consolidados */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-200">
                <div className="p-3.5 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Total Arrecadado ({transacoesRelatorio.length} recibos)</span>
                  <span className="text-lg font-black text-emerald-700">{totalReceitasRel.toLocaleString('pt-AO')} Kz</span>
                </div>
                <div className="p-3.5 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Total Despendido ({despesasRelatorio.length} saídas)</span>
                  <span className="text-lg font-black text-rose-700">{totalDespesasRel.toLocaleString('pt-AO')} Kz</span>
                </div>
                <div className="p-3.5 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Saldo Líquido do Período</span>
                  <span className={`text-lg font-black ${saldoRel >= 0 ? 'text-blue-900' : 'text-rose-700'}`}>
                    {saldoRel.toLocaleString('pt-AO')} Kz
                  </span>
                </div>
                <div className="p-3.5 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Dívida Activa ({devedores.length} alunos)</span>
                  <span className="text-lg font-black text-amber-800">{totalEmDividaEstimado.toLocaleString('pt-AO')} Kz</span>
                </div>
              </div>

              {/* Quadros Resumo por Rubrica, Método e Categoria */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                  <h5 className="text-xs font-black uppercase text-emerald-800 border-b border-slate-100 pb-1.5">
                    Receitas por Emolumento / Rubrica
                  </h5>
                  {receitasPorEmolumento.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">Sem cobranças registadas neste período.</p>
                  ) : (
                    <table className="w-full text-xs text-left">
                      <thead className="text-[10px] uppercase text-slate-500 border-b">
                        <tr>
                          <th className="py-1.5">Emolumento</th>
                          <th className="py-1.5 text-center">Qtd</th>
                          <th className="py-1.5 text-right">Valor Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {receitasPorEmolumento.map(([nome, info]) => (
                          <tr key={`rel-em-${nome}`}>
                            <td className="py-1.5 font-semibold text-slate-800">{nome}</td>
                            <td className="py-1.5 text-center text-slate-600">{info.qtd}</td>
                            <td className="py-1.5 text-right font-mono font-bold text-emerald-700">
                              {info.total.toLocaleString('pt-AO')} Kz
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {receitasPorMetodo.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                      {receitasPorMetodo.map(([metodo, info]) => (
                        <span key={`rel-met-${metodo}`} className="text-[10px] bg-slate-100 px-2 py-0.5 rounded font-semibold text-slate-700">
                          {metodo}: <strong>{info.total.toLocaleString('pt-AO')} Kz</strong> ({info.qtd})
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                  <h5 className="text-xs font-black uppercase text-rose-800 border-b border-slate-100 pb-1.5">
                    Despesas por Categoria
                  </h5>
                  {despesasPorCategoria.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">Sem despesas registadas neste período.</p>
                  ) : (
                    <table className="w-full text-xs text-left">
                      <thead className="text-[10px] uppercase text-slate-500 border-b">
                        <tr>
                          <th className="py-1.5">Categoria</th>
                          <th className="py-1.5 text-center">Qtd</th>
                          <th className="py-1.5 text-right">Valor Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {despesasPorCategoria.map(([cat, info]) => (
                          <tr key={`rel-cat-${cat}`}>
                            <td className="py-1.5 font-semibold text-slate-800">{cat}</td>
                            <td className="py-1.5 text-center text-slate-600">{info.qtd}</td>
                            <td className="py-1.5 text-right font-mono font-bold text-rose-700">
                              {info.total.toLocaleString('pt-AO')} Kz
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Secção Detalhada: Movimentos Discriminados */}
              {relatorioTipo === 'detalhado' && (
                <div className="space-y-4">
                  <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                    <h5 className="text-xs font-black uppercase text-slate-900 border-b border-slate-200 pb-1.5">
                      Detalhamento de Receitas & Recibos ({transacoesRelatorio.length})
                    </h5>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] text-left">
                        <thead className="bg-slate-50 text-[10px] uppercase text-slate-600 border-b">
                          <tr>
                            <th className="py-2 px-2">Recibo</th>
                            <th className="py-2 px-2">Data</th>
                            <th className="py-2 px-2">Estudante / Turma</th>
                            <th className="py-2 px-2">Emolumento</th>
                            <th className="py-2 px-2">Método</th>
                            <th className="py-2 px-2 text-right">Valor (Kz)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {transacoesRelatorio.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-4 text-center text-slate-500">
                                Nenhum pagamento encontrado no período selecionado.
                              </td>
                            </tr>
                          ) : (
                            transacoesRelatorio.map((t) => (
                              <tr key={`det-rec-${t.id}`}>
                                <td className="py-1.5 px-2 font-mono font-bold text-blue-800">{t.numeroRecibo}</td>
                                <td className="py-1.5 px-2 text-slate-600">{t.dataHora}</td>
                                <td className="py-1.5 px-2 font-semibold text-slate-900">
                                  {t.alunoNome} <span className="text-[10px] text-slate-500">({t.turmaNome || t.classe || '—'})</span>
                                </td>
                                <td className="py-1.5 px-2 text-slate-800">
                                  {t.tipo}{t.mesReferencia ? ` (${t.mesReferencia})` : ''}
                                  {t.modalidadePagamento === 'Parcial' && (
                                    <span className="ml-1 text-[9px] font-bold text-amber-700">[Parcial]</span>
                                  )}
                                </td>
                                <td className="py-1.5 px-2 text-slate-600">{t.metodoPagamento}</td>
                                <td className="py-1.5 px-2 text-right font-mono font-bold text-emerald-700">
                                  {(t.valorTotalKz || t.valorKz || 0).toLocaleString('pt-AO')} Kz
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                    <h5 className="text-xs font-black uppercase text-slate-900 border-b border-slate-200 pb-1.5">
                      Detalhamento de Despesas ({despesasRelatorio.length})
                    </h5>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] text-left">
                        <thead className="bg-slate-50 text-[10px] uppercase text-slate-600 border-b">
                          <tr>
                            <th className="py-2 px-2">Data</th>
                            <th className="py-2 px-2">Categoria</th>
                            <th className="py-2 px-2">Descrição</th>
                            <th className="py-2 px-2">Beneficiário</th>
                            <th className="py-2 px-2 text-right">Valor (Kz)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {despesasRelatorio.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-4 text-center text-slate-500">
                                Nenhuma despesa encontrada no período selecionado.
                              </td>
                            </tr>
                          ) : (
                            despesasRelatorio.map((d) => (
                              <tr key={`det-desp-${d.id}`}>
                                <td className="py-1.5 px-2 text-slate-600">{d.dataHora}</td>
                                <td className="py-1.5 px-2 font-semibold text-slate-800">{d.categoria}</td>
                                <td className="py-1.5 px-2 text-slate-700">{d.descricao}</td>
                                <td className="py-1.5 px-2 text-slate-600">{d.beneficiario || '—'}</td>
                                <td className="py-1.5 px-2 text-right font-mono font-bold text-rose-700">
                                  {(d.valorKz || 0).toLocaleString('pt-AO')} Kz
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-4 text-xs text-slate-600 space-y-2">
                <p>
                  <strong>Observações Contabilísticas:</strong> Todas as receitas foram arrecadadas mediante a emissão de recibos numerados sequencialmente em conformidade com as normas administrativas vigentes. As despesas possuem comprovativos anexos em arquivo físico na secretaria da instituição.
                </p>
                <div data-pdf-fixed-signatures="true" className="pt-8 flex justify-between text-center">
                  <div>
                    <div className="w-48 border-t border-slate-400 mx-auto" />
                    <p className="pt-1 font-bold">{currentUser.nomeCompleto}</p>
                    <p className="text-[10px] text-slate-500">O Subdirector Administrativo</p>
                  </div>
                  <div>
                    <div className="w-48 border-t border-slate-400 mx-auto" />
                    <p className="pt-1 font-bold">{obterNomeDiretorGeral(escola)}</p>
                    <p className="text-[10px] text-slate-500">{obterTituloDiretorGeral(escola)}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================================================== */}
      {/* ABA: COBRANÇA RÁPIDA (BALCÃO DE ATENDIMENTO POS)  */}
      {/* ================================================== */}
      {activeSubTab === 'cobranca_rapida' && (() => {
        const termo = quickSearch.toLowerCase().trim();
        const alunosBusca = alunos
          .filter(a => (a.escolaId === escola.id || escola.id === 'todas') && a.estado !== 'Desistente' && a.estado !== 'Transferido')
          .filter(a => {
            if (!termo) return true;
            return (
              a.nomeCompleto.toLowerCase().includes(termo) ||
              (a.codigoMatricula || '').toLowerCase().includes(termo) ||
              (a.numeroBI || a.numeroDocumento || '').toLowerCase().includes(termo)
            );
          })
          .slice(0, 20);
        const alunoAlvo = alunos.find(a => a.id === quickAlunoId) || alunosBusca[0] || null;
        const detAlvo = alunoAlvo ? obterDetalhesDividaAluno(alunoAlvo) : null;
        const turmaAlvo = alunoAlvo ? turmas.find(t => t.id === alunoAlvo.turmaId) : undefined;

        return (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                    <Zap className="h-5 w-5 text-emerald-600" />
                    <span>Cobrança Rápida de Balcão (Ano: {escola.anoLectivoActivo})</span>
                  </h3>
                  <p className="text-xs text-gray-500">
                    Pesquise o estudante pelo nome ou matrícula, consulte as rubricas em aberto e emita o recibo em 1 clique.
                  </p>
                </div>
                <div className="relative w-full sm:w-80">
                  <Search className="h-4 w-4 absolute left-3 top-2.5 text-gray-400" />
                  <input
                    type="text"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(sanitizeSearchInput(e.target.value, 80))}
                    placeholder="Nome, nº de matrícula ou BI do aluno..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Lista Rápida de Estudantes */}
                <div className="lg:col-span-5 border border-gray-200 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto divide-y divide-gray-100">
                  {alunosBusca.length === 0 ? (
                    <div className="p-6 text-center text-xs text-gray-500">Nenhum estudante encontrado.</div>
                  ) : (
                    alunosBusca.map(al => {
                      const tr = turmas.find(t => t.id === al.turmaId);
                      const selecionado = alunoAlvo?.id === al.id;
                      return (
                        <button
                          key={`qk-${al.id}`}
                          type="button"
                          onClick={() => setQuickAlunoId(al.id)}
                          className={`w-full text-left p-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            selecionado ? 'bg-emerald-50 border-l-4 border-emerald-600' : 'hover:bg-gray-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-gray-900 truncate">{al.nomeCompleto}</p>
                            <p className="text-[11px] text-gray-500 font-mono">
                              {al.codigoMatricula} · {al.classeId || tr?.classe || '—'} {tr ? `(${tr.nome})` : ''}
                            </p>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            al.propinaStatus === 'Regularizada'
                              ? 'bg-emerald-100 text-emerald-800'
                              : al.propinaStatus === 'Isento'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {al.propinaStatus}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Painel do Aluno Selecionado */}
                <div className="lg:col-span-7 border border-gray-200 rounded-xl p-4 space-y-4 bg-slate-50/50">
                  {!alunoAlvo || !detAlvo ? (
                    <div className="py-16 text-center text-xs text-gray-500">
                      Selecione um estudante à esquerda para visualizar as taxas pendentes.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-3">
                        <div>
                          <h4 className="text-sm font-black text-gray-950">{alunoAlvo.nomeCompleto}</h4>
                          <p className="text-xs text-gray-500">
                            {alunoAlvo.classeId || turmaAlvo?.classe} · {turmaAlvo?.nome || 'Sem Turma'} · Matrícula: {alunoAlvo.codigoMatricula}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const clsAlvo = alunoAlvo.classeId || turmaAlvo?.classe || '';
                            const baseValidos = emolumentosAtivosRegistrados.filter(em => emolumentoAplicaAoAluno(em, clsAlvo));
                            const prim = baseValidos[0] || emolumentosAtivosRegistrados[0];
                            const primeiroMes = mesesPropinasConfigurados[0] || pagMes || 'Setembro';
                            setPagAlunoId(alunoAlvo.id);
                            setPagEmolumentoId(prim?.id || '');
                            setPagEmolumentoIds(prim ? [prim.id] : []);
                            setPagTipo((prim?.nome as TipoPagamentoEscolar) || ('' as any));
                            setPagMesesSelecionados([primeiroMes]);
                            setPagValoresPorLinha({});
                            setPagModalidade('Total');
                            if (prim) {
                              const ctx = calcularSaldoEmolumentoAluno(alunoAlvo.id, prim, primeiroMes);
                              setPagValor(ctx.saldoRestante > 0 ? ctx.saldoRestante : ctx.valorPrevisto);
                            } else {
                              setPagValor(0);
                            }
                            setPagQuitacaoTotal(false);
                            setShowNovoPagamentoModal(true);
                          }}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Cobrar Outro Emolumento</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div className="p-3 bg-white rounded-xl border border-blue-200">
                          <span className="text-[10px] font-bold uppercase text-gray-500 block">Previsto Anual</span>
                          <span className="text-sm font-black text-blue-700 tabular-nums">
                            {detAlvo.valorAnualTotal.toLocaleString('pt-AO')} Kz
                          </span>
                        </div>
                        <div className="p-3 bg-white rounded-xl border border-emerald-200">
                          <span className="text-[10px] font-bold uppercase text-gray-500 block">Total Pago</span>
                          <span className="text-sm font-black text-emerald-700 tabular-nums">
                            {detAlvo.totalPagoPropinas.toLocaleString('pt-AO')} Kz
                          </span>
                        </div>
                        <div className="p-3 bg-white rounded-xl border border-rose-200">
                          <span className="text-[10px] font-bold uppercase text-gray-500 block">Em Dívida</span>
                          <span className="text-sm font-black text-rose-700 tabular-nums">
                            {detAlvo.saldoAnualRestante.toLocaleString('pt-AO')} Kz
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h5 className="text-[11px] font-black uppercase text-gray-500">
                            Rubricas Pendentes para Liquidação
                          </h5>
                          {detAlvo.itensPendentes.length > 0 && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const allIds = detAlvo.itensPendentes.map(i => i.emolumento.id);
                                  const todosMarcados = allIds.every(id => quickSelectedEmolIds.includes(id));
                                  setQuickSelectedEmolIds(todosMarcados ? [] : allIds);
                                }}
                                className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                              >
                                {detAlvo.itensPendentes.every(i => quickSelectedEmolIds.includes(i.emolumento.id))
                                  ? 'Desmarcar Todos'
                                  : 'Selecionar Todos'}
                              </button>
                              {quickSelectedEmolIds.length > 0 && (() => {
                                const itensMarcados = detAlvo.itensPendentes.filter(i => quickSelectedEmolIds.includes(i.emolumento.id));
                                const somaMarcados = itensMarcados.reduce((acc, i) => acc + i.restante, 0);
                                if (itensMarcados.length === 0) return null;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPagAlunoId(alunoAlvo.id);
                                      const idsMarcados = itensMarcados.map(i => i.emolumento.id);
                                      setPagEmolumentoId(idsMarcados[0]);
                                      setPagEmolumentoIds(idsMarcados);
                                      setPagTipo(itensMarcados[0].emolumento.nome as TipoPagamentoEscolar);
                                      setPagMesesSelecionados([mesesPropinasConfigurados[0] || pagMes || 'Setembro']);
                                      setPagValoresPorLinha({});
                                      setPagModalidade('Total');
                                      setPagValor(itensMarcados[0].restante);
                                      setPagQuitacaoTotal(false);
                                      setShowNovoPagamentoModal(true);
                                    }}
                                    className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-black cursor-pointer shadow-2xs"
                                  >
                                    Cobrar {itensMarcados.length} Itens ({somaMarcados.toLocaleString('pt-AO')} Kz)
                                  </button>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                        {detAlvo.itensPendentes.length === 0 ? (
                          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 text-center">
                            Sem dívidas pendentes obrigatórias neste ano letivo.
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-56 overflow-y-auto">
                            {detAlvo.itensPendentes.map((item, idx) => {
                              const marcado = quickSelectedEmolIds.includes(item.emolumento.id);
                              return (
                                <div
                                  key={`qk-item-${item.emolumento.id}-${idx}`}
                                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs transition-colors ${
                                    marcado ? 'bg-blue-50/70 border-blue-300' : 'bg-white border-gray-200'
                                  }`}
                                >
                                  <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={marcado}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setQuickSelectedEmolIds(prev => [...prev, item.emolumento.id]);
                                        } else {
                                          setQuickSelectedEmolIds(prev => prev.filter(id => id !== item.emolumento.id));
                                        }
                                      }}
                                      className="rounded text-blue-600 focus:ring-blue-500 shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <p className="font-bold text-gray-900 truncate">
                                        {item.emolumento.nome}
                                      </p>
                                      <p className="text-[10px] text-gray-500">
                                        Pago: {item.pago.toLocaleString('pt-AO')} Kz · Resta: <strong className="text-rose-700">{item.restante.toLocaleString('pt-AO')} Kz</strong>
                                      </p>
                                    </div>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPagAlunoId(alunoAlvo.id);
                                      setPagEmolumentoId(item.emolumento.id);
                                      setPagEmolumentoIds([item.emolumento.id]);
                                      setPagTipo(item.emolumento.nome as TipoPagamentoEscolar);
                                      setPagMesesSelecionados([mesesPropinasConfigurados[0] || pagMes || 'Setembro']);
                                      setPagValoresPorLinha({});
                                      setPagValor(item.restante);
                                      setPagModalidade('Total');
                                      setPagQuitacaoTotal(false);
                                      setShowNovoPagamentoModal(true);
                                    }}
                                    className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                                  >
                                    Cobrar {item.restante.toLocaleString('pt-AO')} Kz
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================================================== */}
      {/* ABA: LEMBRETE WHATSAPP A ENCARREGADOS              */}
      {/* ================================================== */}
      {activeSubTab === 'lembrete_whatsapp' && (() => {
        const listaWa = devedores.filter(a => {
          const t = whatsBusca.toLowerCase().trim();
          if (!t) return true;
          return a.nomeCompleto.toLowerCase().includes(t) || (a.codigoMatricula || '').toLowerCase().includes(t);
        });

        const montarMensagemWa = (aluno: Aluno, saldo: number) => {
          const turmaAl = turmas.find(t => t.id === aluno.turmaId);
          return whatsTemplate
            .replace(/\{ALUNO\}/g, aluno.nomeCompleto)
            .replace(/\{CLASSE\}/g, `${aluno.classeId || turmaAl?.classe || ''}${turmaAl ? ` ${turmaAl.nome}` : ''}`.trim())
            .replace(/\{DIVIDA\}/g, `${saldo.toLocaleString('pt-AO')} Kz`)
            .replace(/\{ESCOLA\}/g, escola.nomeOficial)
            .replace(/\{ANO\}/g, escola.anoLectivoActivo || '');
        };

        const normalizarTelefoneWa = (tel?: string) => {
          const digits = String(tel || '').replace(/\D/g, '');
          if (!digits) return '';
          if (digits.startsWith('244')) return digits;
          if (digits.length === 9 && digits.startsWith('9')) return `244${digits}`;
          return digits;
        };

        return (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-emerald-600" />
                  <span>Lembretes de Cobrança via WhatsApp ({listaWa.length} Devedores)</span>
                </h3>
                <p className="text-xs text-gray-500">
                  Envie avisos de propinas e taxas pendentes diretamente aos encarregados de educação.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  value={whatsBusca}
                  onChange={(e) => setWhatsBusca(sanitizeSearchInput(e.target.value, 60))}
                  placeholder="Filtrar estudante..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-xl"
                />
              </div>
            </div>

            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5 text-xs">
              <label className="font-bold text-emerald-950 block">
                Modelo da Mensagem (Variáveis: {'{ALUNO}'}, {'{CLASSE}'}, {'{DIVIDA}'}, {'{ESCOLA}'}, {'{ANO}'})
              </label>
              <textarea
                rows={2}
                value={whatsTemplate}
                onChange={(e) => setWhatsTemplate(e.target.value)}
                className="w-full p-2.5 border border-emerald-300 rounded-lg bg-white text-xs text-gray-800"
              />
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-gray-200">
                  <tr>
                    <th className="py-2.5 px-3">Estudante / Classe</th>
                    <th className="py-2.5 px-3">Encarregado / Telefone</th>
                    <th className="py-2.5 px-3 text-right">Saldo em Dívida</th>
                    <th className="py-2.5 px-3 text-right">Ações WhatsApp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {listaWa.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-gray-500">
                        Nenhum estudante devedor para enviar lembrete.
                      </td>
                    </tr>
                  ) : (
                    listaWa.map(aluno => {
                      const det = obterDetalhesDividaAluno(aluno);
                      const saldo = det.saldoAnualRestante > 0 ? det.saldoAnualRestante : det.saldoDevedor;
                      const telRaw = aluno.telefoneEncarregado || aluno.telefone || '';
                      const telWa = normalizarTelefoneWa(telRaw);
                      const msg = montarMensagemWa(aluno, saldo);
                      const tr = turmas.find(t => t.id === aluno.turmaId);
                      return (
                        <tr key={`wa-${aluno.id}`} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-gray-900">{aluno.nomeCompleto}</p>
                            <p className="text-[10px] text-gray-500">{aluno.classeId || tr?.classe} {tr ? `· ${tr.nome}` : ''}</p>
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-gray-800">{aluno.nomeEncarregado || 'Encarregado'}</p>
                            <p className="text-[11px] font-mono text-gray-600">{telRaw || 'Sem contacto'}</p>
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-rose-700 tabular-nums">
                            {saldo.toLocaleString('pt-AO')} Kz
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(msg).catch(() => {});
                                  setCopiadoWaId(aluno.id);
                                  setTimeout(() => setCopiadoWaId(null), 2000);
                                }}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                                <span>{copiadoWaId === aluno.id ? 'Copiado!' : 'Copiar'}</span>
                              </button>
                              {telWa ? (
                                <a
                                  href={`https://wa.me/${telWa}?text=${encodeURIComponent(msg)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Abrir WhatsApp</span>
                                </a>
                              ) : (
                                <span className="text-[10px] text-gray-400 px-2">Sem nº WhatsApp</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* ================================================== */}
      {/* ABA: REGISTO DE ANULAÇÕES DE RECIBOS               */}
      {/* ================================================== */}
      {activeSubTab === 'registo_anulacoes' && (() => {
        const tBusca = anulacoesBusca.toLowerCase().trim();
        const anuladas = transacoes
          .filter(t => t.status === 'Anulado')
          .filter(t => {
            if (!tBusca) return true;
            return (
              t.alunoNome.toLowerCase().includes(tBusca) ||
              t.numeroRecibo.toLowerCase().includes(tBusca) ||
              (t.anuladoPorNome || '').toLowerCase().includes(tBusca) ||
              (t.motivoAnulacao || '').toLowerCase().includes(tBusca)
            );
          });
        const totalAnuladoKz = anuladas.reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0);
        const localidadeData = `${escola.municipio || escola.provincia || 'Luanda'}, ${formatarDataAngolana(new Date(), 'extenso')}`;

        return (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <History className="w-5 h-5 text-rose-600" />
                  <span>Registo de Anulações e Estornos Financeiros ({anuladas.length})</span>
                </h3>
                <p className="text-xs text-gray-500">
                  Trilha de auditoria de recibos anulados por erro de lançamento ou retificação no ano letivo {escola.anoLectivoActivo}.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                  <input
                    type="text"
                    value={anulacoesBusca}
                    onChange={(e) => setAnulacoesBusca(sanitizeSearchInput(e.target.value, 60))}
                    placeholder="Buscar recibo, aluno ou motivo..."
                    className="pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-xl w-56"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('mapa-anulacoes-print');
                    const oriFin = resolverOrientacaoPdfDocumento(
                      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'mapa_financeiro'),
                      'landscape'
                    );
                    if (el) imprimirElementoDiretamente(el, `Registo_Anulacoes_${escola.anoLectivoActivo}`, { orientation: oriFin, format: 'a4' });
                  }}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Registo</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-rose-700 block">Recibos Anulados</span>
                <span className="text-2xl font-black text-rose-900 tabular-nums">{anuladas.length}</span>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-slate-600 block">Montante Total Anulado</span>
                <span className="text-2xl font-black text-slate-900 tabular-nums">{totalAnuladoKz.toLocaleString('pt-AO')} Kz</span>
              </div>
            </div>

            <div id="mapa-anulacoes-print" className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-gray-200">
                  <tr>
                    <th className="py-2.5 px-3">Recibo Nº</th>
                    <th className="py-2.5 px-3">Estudante / Classe</th>
                    <th className="py-2.5 px-3">Rubrica</th>
                    <th className="py-2.5 px-3 text-right">Valor Anulado</th>
                    <th className="py-2.5 px-3">Anulado Por / Data</th>
                    <th className="py-2.5 px-3">Motivo Justificado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {anuladas.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-gray-500">
                        Nenhuma anulação de recibo registada neste ano letivo.
                      </td>
                    </tr>
                  ) : (
                    anuladas.map(t => (
                      <tr key={`anul-${t.id}`} className="hover:bg-rose-50/30">
                        <td className="py-2.5 px-3 font-mono font-bold text-rose-700 line-through">{t.numeroRecibo}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-gray-900">{t.alunoNome}</p>
                          <p className="text-[10px] text-gray-500">{t.classe || t.turmaNome || '—'}</p>
                        </td>
                        <td className="py-2.5 px-3 text-gray-800">{t.tipo}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-rose-700 tabular-nums">
                          {(t.valorTotalKz || t.valorKz || 0).toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="py-2.5 px-3 text-gray-700">
                          <span className="font-bold block">{t.anuladoPorNome || t.operadorNome}</span>
                          <span className="text-[10px] text-gray-500">{t.anuladoEm ? formatarDataHoraAngolana(t.anuladoEm) : t.dataHora}</span>
                        </td>
                        <td className="py-2.5 px-3 text-gray-700">{t.motivoAnulacao || t.observacao || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <div className="hidden print:block text-center font-bold py-4 text-xs">{localidadeData}</div>
            </div>
          </div>
        );
      })()}

      {/* ================================================== */}
      {/* ABA: RECEITAS VS DESPESAS (BALANÇO CONSOLIDADO)    */}
      {/* ================================================== */}
      {activeSubTab === 'receitas_despesas' && (() => {
        const salariosPagosExtra = salariosFolha.filter(
          s => s.statusPagamento === 'Pago' && !despesas.some(d => d.observacao?.includes(s.id))
        );
        const totalSalariosPagosRh = salariosPagosExtra.reduce((acc, s) => acc + (s.liquidoKz || 0), 0);
        const totalSaidasConsolidadas = totalDespesas + totalSalariosPagosRh;
        const resultadoLiquido = totalReceitas - totalSaidasConsolidadas;
        const localidadeData = `${escola.municipio || escola.provincia || 'Luanda'}, ${formatarDataAngolana(new Date(), 'extenso')}`;

        const comparativoDados = [
          { nome: 'Receitas (Taxas & Propinas)', Valor: totalReceitas },
          { nome: 'Despesas Correntes', Valor: totalDespesas },
          { nome: 'Folha Salarial (RH Extra)', Valor: totalSalariosPagosRh },
          { nome: 'Resultado Líquido', Valor: Math.max(0, resultadoLiquido) }
        ];

        return (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
                <div>
                  <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                    <Scale className="w-5 h-5 text-indigo-600" />
                    <span>Receitas vs Despesas & Folha Salarial ({escola.anoLectivoActivo})</span>
                  </h3>
                  <p className="text-xs text-gray-500">
                    Comparativo financeiro integral combinando entradas de propinas/emolumentos, despesas operacionais e folha salarial paga.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('receitas-vs-despesas-print');
                    const oriFin = resolverOrientacaoPdfDocumento(
                      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'mapa_financeiro'),
                      'portrait'
                    );
                    if (el) imprimirElementoDiretamente(el, `Receitas_vs_Despesas_${escola.anoLectivoActivo}`, { orientation: oriFin, format: 'a4' });
                  }}
                  className="px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir Balanço</span>
                </button>
              </div>

              <div id="receitas-vs-despesas-print" className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[10px] font-bold uppercase text-emerald-700 block">Receitas Totais</span>
                    <span className="text-xl font-black text-emerald-900 tabular-nums">{totalReceitas.toLocaleString('pt-AO')} Kz</span>
                  </div>
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
                    <span className="text-[10px] font-bold uppercase text-rose-700 block">Despesas Correntes</span>
                    <span className="text-xl font-black text-rose-900 tabular-nums">{totalDespesas.toLocaleString('pt-AO')} Kz</span>
                  </div>
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                    <span className="text-[10px] font-bold uppercase text-amber-800 block">Folha Salarial Paga (RH)</span>
                    <span className="text-xl font-black text-amber-950 tabular-nums">{totalSalariosPagosRh.toLocaleString('pt-AO')} Kz</span>
                  </div>
                  <div className={`p-4 rounded-xl border ${resultadoLiquido >= 0 ? 'bg-blue-50 border-blue-200' : 'bg-red-50 border-red-200'}`}>
                    <span className="text-[10px] font-bold uppercase text-slate-600 block">Resultado Líquido</span>
                    <span className={`text-xl font-black tabular-nums ${resultadoLiquido >= 0 ? 'text-blue-800' : 'text-red-700'}`}>
                      {resultadoLiquido.toLocaleString('pt-AO')} Kz
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 no-print">
                  <div className="h-64 w-full border border-gray-200 rounded-xl p-3">
                    <p className="text-[11px] font-bold text-slate-700 mb-2">Resumo Consolidado ({escola.anoLectivoActivo})</p>
                    <ResponsiveContainer width="100%" height="90%">
                      <BarChart data={comparativoDados}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="nome" stroke="#64748b" fontSize={10} />
                        <YAxis stroke="#64748b" fontSize={10} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                        <Tooltip formatter={(v: any) => [`${Number(v).toLocaleString('pt-AO')} Kz`, 'Montante']} />
                        <Bar dataKey="Valor" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="h-64 w-full border border-gray-200 rounded-xl p-3">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[11px] font-bold text-slate-700">
                        Curva Ondulada ({perspetivaGraficoFin === 'mensal' ? 'Mensal' : 'Anual'})
                      </p>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setPerspetivaGraficoFin('mensal')}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            perspetivaGraficoFin === 'mensal' ? 'bg-indigo-700 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Mensal
                        </button>
                        <button
                          type="button"
                          onClick={() => setPerspetivaGraficoFin('anual')}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            perspetivaGraficoFin === 'anual' ? 'bg-indigo-700 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Anual
                        </button>
                      </div>
                    </div>
                    <ResponsiveContainer width="100%" height="88%">
                      <AreaChart data={dadosGraficoComparativoLinked}>
                        <defs>
                          <linearGradient id="balRecWave" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="balDespWave" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="periodo" stroke="#64748b" fontSize={10} />
                        <YAxis stroke="#64748b" fontSize={10} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                        <Tooltip formatter={(v: any, n: any) => [`${Number(v).toLocaleString('pt-AO')} Kz`, n]} />
                        <Area type="monotone" dataKey="Receitas" name="Receitas" stroke="#10b981" strokeWidth={2} fill="url(#balRecWave)" />
                        <Area type="monotone" dataKey="Despesas" name="Despesas" stroke="#f43f5e" strokeWidth={2} fill="url(#balDespWave)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="text-center font-bold pt-2 text-xs text-slate-900">{localidadeData}</div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================== */}
      {/* MODAL: REGISTAR NOVO PAGAMENTO             */}
      {/* ========================================== */}
      {showNovoPagamentoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-gray-200 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center space-x-2 text-blue-700">
                <Receipt className="h-5 w-5" />
                <h3 className="text-base font-bold text-gray-900">Lançar Pagamento & Emitir Recibo</h3>
              </div>
              <button onClick={() => setShowNovoPagamentoModal(false)} className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRegistrarPagamento} className="space-y-4 text-xs">
              {!isOnlineNet && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-400 text-amber-950 font-semibold flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Modo Offline: este pagamento é um dado financeiro sensível e ficará retido localmente até sincronizar com o servidor.
                  </span>
                </div>
              )}
              {/* Seleção do Aluno com Hierarquia de Classe e Pesquisa */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block font-bold text-gray-700">Selecionar Estudante *</label>
                  <div className="flex items-center space-x-2">
                    <label className="flex items-center space-x-1 text-[11px] text-gray-600 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mostrarTodosAnosPagamento}
                        onChange={(e) => setMostrarTodosAnosPagamento(e.target.checked)}
                        className="rounded text-blue-600"
                      />
                      <span>Incluir anos anteriores</span>
                    </label>
                    <span className="text-[10px] text-gray-500 font-semibold">
                      ({alunosParaPagamento.length} disponíveis)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={modalPagFiltroClasse}
                    onChange={(e) => setModalPagFiltroClasse(e.target.value)}
                    className="p-1.5 border border-gray-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  >
                    <option value="TODAS">Todas as Classes</option>
                    {todasClasses.map(c => (
                      <option key={`modal-pag-c-${c}`} value={c}>{c} {c !== 'Iniciação' ? 'Classe' : ''}</option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={modalPagBuscaAluno}
                    onChange={(e) => setModalPagBuscaAluno(sanitizeSearchInput(e.target.value, 60))}
                    maxLength={60}
                    placeholder="Filtrar por nome ou proc..."
                    className="p-1.5 border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>

                <select
                  required
                  value={pagAlunoId}
                  onChange={(e) => {
                    const idAluno = e.target.value;
                    setPagAlunoId(idAluno);
                    setPagValoresPorLinha({});
                    const al = alunos.find(a => a.id === idAluno);
                    const tr = al ? turmas.find(tm => tm.id === al.turmaId) : undefined;
                    const cls = al?.classeId || tr?.classe || '';
                    const virt = obterEmolumentoVirtualFaltas(idAluno);
                    const baseValidos = emolumentosAtivosRegistrados.filter(em => emolumentoAplicaAoAluno(em, cls));
                    const validos = virt ? [...baseValidos, virt] : baseValidos;
                    const idsValidos = new Set(validos.map(v => v.id));
                    const mantidos = pagEmolumentoIds.filter(id => idsValidos.has(id));
                    const selecionados = mantidos.length > 0 ? mantidos : (validos[0] ? [validos[0].id] : []);
                    setPagEmolumentoIds(selecionados);
                    const alvo = validos.find(em => em.id === selecionados[0]) || validos[0] || null;
                    if (alvo) {
                      setPagEmolumentoId(alvo.id);
                      setPagTipo(alvo.nome.trim() as TipoPagamentoEscolar);
                      const ctx = calcularSaldoEmolumentoAluno(idAluno, alvo, pagMes);
                      const totalAlvo = ctx.saldoRestante > 0 ? ctx.saldoRestante : ctx.valorPrevisto;
                      setPagValor(pagModalidade === 'Parcial' ? Math.max(1, Math.round((totalAlvo / 2) * 100) / 100) : totalAlvo);
                    }
                  }}
                  className="w-full p-2.5 border border-gray-300 rounded-lg font-bold text-gray-800 focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">-- Selecione o Aluno ({alunosParaPagamento.length} disponíveis) --</option>
                  {alunosParaPagamento.map(a => {
                    const t = turmas.find(tm => tm.id === a.turmaId);
                    return (
                      <option key={a.id} value={a.id}>
                        {a.nomeCompleto} ({a.codigoMatricula} - {a.classeId || t?.classe || '—'} • {t?.nome || 'Turma'} • {t?.sala || 'Sala'})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Seleção Múltipla de Emolumentos Cadastrados */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block font-bold text-gray-700">
                    Emolumentos a Pagar ({emolumentosSelecionadosModal.length} selecionado{emolumentosSelecionadosModal.length === 1 ? '' : 's'}) *
                    {isUsuarioDelegado && (
                      <span className="text-[10px] text-amber-700 font-normal ml-1">
                        (Restrito à delegação)
                      </span>
                    )}
                  </label>
                  {emolumentosAplicaveisAoAluno.length > 1 && (
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          const all = emolumentosAplicaveisAoAluno.map(em => em.id);
                          setPagEmolumentoIds(all);
                          setPagEmolumentoId(all[0] || '');
                          setPagValoresPorLinha({});
                        }}
                        className="font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        Selecionar Todos
                      </button>
                      <span className="text-gray-300">|</span>
                      <button
                        type="button"
                        onClick={() => {
                          const prim = emolumentosAplicaveisAoAluno[0];
                          setPagEmolumentoIds(prim ? [prim.id] : []);
                          setPagEmolumentoId(prim?.id || '');
                          setPagTipo((prim?.nome.trim() as TipoPagamentoEscolar) || ('' as any));
                          setPagValoresPorLinha({});
                          if (prim) {
                            const ctx = calcularSaldoEmolumentoAluno(pagAlunoId, prim, pagMesesSelecionados[0] || pagMes);
                            setPagValor(ctx.saldoRestante > 0 ? ctx.saldoRestante : ctx.valorPrevisto);
                          }
                        }}
                        className="font-semibold text-gray-600 hover:underline cursor-pointer"
                      >
                        Apenas 1º
                      </button>
                    </div>
                  )}
                </div>

                {emolumentosAplicaveisAoAluno.length === 0 ? (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-800 font-bold">
                    Cadastre um emolumento para {classeAlunoPagamento ? `${classeAlunoPagamento} (${formatarLabelNivel(getNivelAcademicoClasse(classeAlunoPagamento))})` : 'a escola'} na aba Emolumentos.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-xl">
                    {emolumentosAplicaveisAoAluno.map(em => {
                      const selecionado = pagEmolumentoIds.includes(em.id);
                      const ehMensal = em.periodicidade === 'Mensal' || em.nome.toLowerCase().includes('propina');
                      const valorBase = em.id === 'emol-falta-injustificada'
                        ? Number(em.valorPadraoKz || 0)
                        : valorBaseEmolumentoParaClasse(em, classeAlunoPagamento);
                      const saldoEmol = !ehMensal && pagAlunoId ? calcularSaldoEmolumentoAluno(pagAlunoId, em, undefined) : null;
                      return (
                        <label
                          key={`multi-emol-${em.id}`}
                          className={`flex items-start justify-between gap-2 p-2.5 rounded-lg border cursor-pointer transition-all ${
                            selecionado
                              ? 'bg-blue-50 border-blue-400 text-blue-950 shadow-2xs'
                              : 'bg-white border-gray-200 text-gray-700 hover:border-blue-300'
                          }`}
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={selecionado}
                              onChange={(e) => {
                                let proxIds: string[];
                                if (e.target.checked) {
                                  proxIds = [...pagEmolumentoIds, em.id];
                                } else {
                                  proxIds = pagEmolumentoIds.filter(x => x !== em.id);
                                }
                                setPagEmolumentoIds(proxIds);
                                const primId = proxIds[0] || '';
                                const primObj = emolumentosAplicaveisAoAluno.find(x => x.id === primId) || null;
                                setPagEmolumentoId(primId);
                                setPagTipo((primObj?.nome.trim() as TipoPagamentoEscolar) || ('' as any));
                                if (proxIds.length === 1 && primObj) {
                                  const ehM = primObj.periodicidade === 'Mensal' || primObj.nome.toLowerCase().includes('propina');
                                  const ctx = calcularSaldoEmolumentoAluno(pagAlunoId, primObj, ehM ? (pagMesesSelecionados[0] || pagMes) : undefined);
                                  const totalAlvo = ctx.saldoRestante > 0 ? ctx.saldoRestante : ctx.valorPrevisto;
                                  if (primObj.permitirPagamentoParcial === false) setPagModalidade('Total');
                                  setPagValor(pagModalidade === 'Parcial' && primObj.permitirPagamentoParcial !== false ? Math.max(1, Math.round((totalAlvo / 2) * 100) / 100) : totalAlvo);
                                }
                              }}
                              className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="font-bold block truncate">{em.nome}</span>
                              <span className="text-[10px] text-gray-500 block">
                                {ehMensal ? 'Mensal (Por Mês)' : em.periodicidade.replace('_', ' ')}
                                {saldoEmol && pagAlunoId ? (
                                  saldoEmol.saldoRestante <= 0 ? ' · ✓ Liquidado' : ` · Falta: ${saldoEmol.saldoRestante.toLocaleString('pt-AO')} Kz`
                                ) : ''}
                              </span>
                            </div>
                          </div>
                          <span className="text-[11px] font-black text-emerald-700 whitespace-nowrap tabular-nums shrink-0">
                            {valorBase.toLocaleString('pt-AO')} Kz
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {isUsuarioDelegado && minhaDelegacao?.valorMaximoPorCobrancaKz && (
                  <span className="text-[10px] text-amber-700 font-semibold block">
                    Limite máx. autorizado: {minhaDelegacao.valorMaximoPorCobrancaKz.toLocaleString('pt-AO')} Kz
                  </span>
                )}
              </div>

              {/* Seleção Múltipla de Meses (Sempre que incluir Propina ou Emolumento Mensal) */}
              {pagTipoEhMensal && (
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-bold text-blue-950 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-blue-700" />
                      <span>Meses a Liquidar ({pagMesesSelecionados.length} selecionado{pagMesesSelecionados.length === 1 ? '' : 's'})</span>
                    </label>
                    <div className="flex items-center gap-2 text-[10px]">
                      {pagAlunoId && (
                        <button
                          type="button"
                          onClick={() => {
                            const emolMensalRef = emolumentosSelecionadosModal.find(
                              e => e.periodicidade === 'Mensal' || e.nome.toLowerCase().includes('propina')
                            );
                            if (!emolMensalRef) return;
                            const pendentes = mesesPropinasConfigurados.filter(m => calcularSaldoEmolumentoAluno(pagAlunoId, emolMensalRef, m).saldoRestante > 0.01);
                            const alvoMeses = pendentes.length > 0 ? pendentes : [mesesPropinasConfigurados[0]];
                            setPagMesesSelecionados(alvoMeses);
                            setPagMes(alvoMeses[0]);
                            setPagValoresPorLinha({});
                          }}
                          className="font-bold text-blue-700 hover:underline cursor-pointer"
                        >
                          Todos Pendentes
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const emolMensalRef = emolumentosSelecionadosModal.find(
                            e => e.periodicidade === 'Mensal' || e.nome.toLowerCase().includes('propina')
                          );
                          const base = pagAlunoId && emolMensalRef
                            ? mesesPropinasConfigurados.filter(m => calcularSaldoEmolumentoAluno(pagAlunoId, emolMensalRef, m).saldoRestante > 0.01)
                            : mesesPropinasConfigurados;
                          const tres = (base.length > 0 ? base : mesesPropinasConfigurados).slice(0, 3);
                          setPagMesesSelecionados(tres);
                          if (tres[0]) setPagMes(tres[0]);
                          setPagValoresPorLinha({});
                        }}
                        className="font-bold text-emerald-700 hover:underline cursor-pointer"
                      >
                        Próximos 3 Meses
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const prim = mesesPropinasConfigurados[0] || 'Setembro';
                          setPagMesesSelecionados([prim]);
                          setPagMes(prim);
                          setPagValoresPorLinha({});
                        }}
                        className="font-semibold text-gray-600 hover:underline cursor-pointer"
                      >
                        Apenas 1º
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {mesesPropinasConfigurados.map(mes => {
                      const marcado = pagMesesSelecionados.includes(mes);
                      const emolMensalRef = emolumentosSelecionadosModal.find(
                        e => e.periodicidade === 'Mensal' || e.nome.toLowerCase().includes('propina')
                      );
                      const saldoMes = pagAlunoId && emolMensalRef
                        ? calcularSaldoEmolumentoAluno(pagAlunoId, emolMensalRef, mes)
                        : null;
                      const pagoTotalMes = Boolean(saldoMes && saldoMes.valorPrevisto > 0 && saldoMes.saldoRestante <= 0.01);
                      const parcialMes = Boolean(saldoMes && saldoMes.jaPago > 0 && saldoMes.saldoRestante > 0.01);

                      return (
                        <button
                          key={`multi-mes-${mes}`}
                          type="button"
                          onClick={() => {
                            let prox: string[];
                            if (marcado) {
                              prox = pagMesesSelecionados.filter(m => m !== mes);
                              if (prox.length === 0) prox = [mes];
                            } else {
                              prox = mesesPropinasConfigurados.filter(m => pagMesesSelecionados.includes(m) || m === mes);
                            }
                            setPagMesesSelecionados(prox);
                            if (prox[0]) setPagMes(prox[0]);
                            if (prox.length === 1 && emolumentoSelecionadoModal && pagEmolumentoIds.length === 1) {
                              const ctx = calcularSaldoEmolumentoAluno(pagAlunoId, emolumentoSelecionadoModal, prox[0]);
                              const totalAlvo = ctx.saldoRestante > 0 ? ctx.saldoRestante : ctx.valorPrevisto;
                              setPagValor(pagModalidade === 'Parcial' ? Math.max(1, Math.round((totalAlvo / 2) * 100) / 100) : totalAlvo);
                            }
                          }}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold text-left transition-all cursor-pointer flex items-center justify-between gap-1 ${
                            marcado
                              ? 'bg-blue-700 text-white border-blue-800 shadow-2xs'
                              : pagoTotalMes
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : parcialMes
                              ? 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                          }`}
                        >
                          <span className="truncate">{mes}</span>
                          {pagoTotalMes && !marcado && <span className="text-[9px] font-black">✓</span>}
                          {parcialMes && !marcado && <span className="text-[9px] font-black">½</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Modalidade e Discriminação de Linhas Selecionadas */}
              {linhasPagamentoModal.length > 0 && (() => {
                const permiteParcialUnico = linhasPagamentoModal.length === 1 && linhasPagamentoModal[0].emolumento.permitirPagamentoParcial !== false;
                return (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase text-slate-600">
                        Discriminação da Cobrança ({linhasPagamentoModal.length} {linhasPagamentoModal.length === 1 ? 'item' : 'itens'})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPagModalidade('Total');
                            setPagValoresPorLinha({});
                            if (linhasPagamentoModal.length === 1) {
                              const ctx = linhasPagamentoModal[0].saldoCtx;
                              setPagValor(ctx.saldoRestante > 0 ? ctx.saldoRestante : ctx.valorPrevisto);
                            }
                          }}
                          className={`py-1 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                            pagModalidade === 'Total'
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-white text-gray-700 border-gray-300 hover:bg-emerald-50'
                          }`}
                        >
                          Pagamento Total
                        </button>
                        {linhasPagamentoModal.length === 1 && (
                          <button
                            type="button"
                            disabled={!permiteParcialUnico}
                            onClick={() => {
                              setPagModalidade('Parcial');
                              setPagQuitacaoTotal(false);
                              setPagValoresPorLinha({});
                              const ctx = linhasPagamentoModal[0].saldoCtx;
                              const ref = ctx.saldoRestante > 0 ? ctx.saldoRestante : ctx.valorPrevisto;
                              setPagValor(Math.max(1, Math.round((ref / 2) * 100) / 100));
                            }}
                            className={`py-1 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                              pagModalidade === 'Parcial'
                                ? 'bg-amber-600 text-white border-amber-700'
                                : 'bg-white text-gray-700 border-gray-300 hover:bg-amber-50'
                            }`}
                          >
                            {permiteParcialUnico ? 'Pagamento Parcial' : 'Parcial Desativado'}
                          </button>
                        )}
                      </div>
                    </div>

                    {linhasPagamentoModal.length === 1 ? (() => {
                      const ctxSaldo = linhasPagamentoModal[0].saldoCtx;
                      const restanteAposEste = Math.max(0, Math.round((ctxSaldo.valorPrevisto - (ctxSaldo.jaPago + (Number(pagValor) || 0))) * 100) / 100);
                      return (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span>Valor do Item: <strong className="text-slate-900">{ctxSaldo.valorPrevisto.toLocaleString('pt-AO')} Kz</strong></span>
                            <span>Já Pago: <strong className="text-emerald-700">{ctxSaldo.jaPago.toLocaleString('pt-AO')} Kz</strong></span>
                            <span>Em Dívida: <strong className="text-rose-700">{ctxSaldo.saldoRestante.toLocaleString('pt-AO')} Kz</strong></span>
                          </div>
                          {pagAlunoId && (
                            <div className="text-[11px] font-semibold text-slate-700">
                              {restanteAposEste > 0 ? (
                                <span className="text-amber-800">
                                  Após esta cobrança ficará em dívida neste item: <strong>{restanteAposEste.toLocaleString('pt-AO')} Kz</strong>
                                </span>
                              ) : (
                                <span className="text-emerald-700">
                                  ✓ Este item ficará 100% liquidado com esta cobrança.
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })() : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {linhasPagamentoModal.map(linha => (
                          <div
                            key={`linha-disc-${linha.key}`}
                            className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px]"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-slate-900">
                                {linha.emolumento.nome}{linha.mes ? ` · ${linha.mes}` : ''}
                              </span>
                              <span className="block text-[10px] text-slate-500">
                                Previsto: {linha.saldoCtx.valorPrevisto.toLocaleString('pt-AO')} Kz · Em dívida: {linha.saldoCtx.saldoRestante.toLocaleString('pt-AO')} Kz
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={linha.valorCobrar}
                                onChange={(e) => {
                                  const v = parseValorLivre(e.target.value);
                                  setPagValoresPorLinha(prev => ({ ...prev, [linha.key]: v }));
                                }}
                                className="w-24 px-2 py-1 border border-gray-300 rounded font-bold text-right text-emerald-700 tabular-nums"
                              />
                              <span className="text-[10px] font-bold text-slate-500">Kz</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Valor e Método */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    {linhasPagamentoModal.length > 1 ? 'Total Consolidado a Cobrar (Kz) *' : 'Valor a Cobrar (Kz) *'}
                  </label>
                  {linhasPagamentoModal.length > 1 ? (
                    <div className="w-full p-2 border border-emerald-300 bg-emerald-50 rounded-lg font-black text-emerald-800 text-sm tabular-nums">
                      {totalCobrarModal.toLocaleString('pt-AO')} Kz ({linhasPagamentoModal.length} recibos)
                    </div>
                  ) : (
                    <input
                      type="number"
                      required
                      min={0.01}
                      step="any"
                      value={pagValor}
                      onChange={(e) => setPagValor(parseValorLivre(e.target.value))}
                      className="w-full p-2 border border-gray-300 rounded-lg font-black text-emerald-700 text-sm"
                    />
                  )}
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Método de Pagamento *</label>
                  <select
                    value={pagMetodo}
                    onChange={(e) => setPagMetodo(e.target.value as MetodoPagamentoEscolar)}
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold"
                  >
                    <option value="Multicaixa / TPA">Multicaixa / TPA</option>
                    <option value="Transferência Bancária">Transferência Bancária</option>
                    <option value="Dinheiro">Dinheiro Físico</option>
                    <option value="Depósito Direto">Depósito Direto</option>
                  </select>
                </div>
              </div>

              {/* Comprovativo e Observações */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">N.º do Comprovativo / Talão TPA</label>
                  <input
                    type="text"
                    value={pagComprovativo}
                    onChange={(e) => setPagComprovativo(e.target.value)}
                    placeholder="Ex: TPA-99214 ou BAI-TRF-0012"
                    className="w-full p-2 border border-gray-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Observações</label>
                  <input
                    type="text"
                    value={pagObservacao}
                    onChange={(e) => setPagObservacao(e.target.value)}
                    placeholder="Ex: Pagamento regularizado"
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Checkbox de Quitação Total da Dívida */}
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                <label className="flex items-start space-x-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pagQuitacaoTotal}
                    onChange={(e) => setPagQuitacaoTotal(e.target.checked)}
                    className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  <div>
                    <span className="font-bold text-gray-800 text-xs block">Quitação Total de Dívida</span>
                    <span className="text-[11px] text-gray-600 block">
                      Marque esta opção apenas se este pagamento liquidar totalmente todas as pendências do discente e desejar dar baixa imediata da lista de devedores. Pagamentos parcelares continuam registados na lista de devedores com o saldo remanescente.
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowNovoPagamentoModal(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!pagAlunoId || emolumentosAplicaveisAoAluno.length === 0 || totalCobrarModal <= 0}
                  className="px-5 py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-gray-300 text-white rounded-lg font-bold flex items-center space-x-1.5 shadow-md cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {linhasPagamentoModal.length > 1
                      ? `Emitir ${linhasPagamentoModal.length} Recibos (${totalCobrarModal.toLocaleString('pt-AO')} Kz)`
                      : 'Emitir Recibo Oficial'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* MODAL: LANÇAR NOVA DESPESA                 */}
      {/* ========================================== */}
      {showNovaDespesaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center space-x-2 text-rose-700">
                <TrendingDown className="h-5 w-5" />
                <h3 className="text-base font-bold text-gray-900">Registar Saída de Caixa / Despesa</h3>
              </div>
              <button onClick={() => setShowNovaDespesaModal(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRegistrarDespesa} className="space-y-4 text-xs">
              {!isOnlineNet && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-400 text-amber-950 font-semibold flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Modo Offline: esta despesa é um dado financeiro sensível e deverá ser sincronizada assim que houver internet.
                  </span>
                </div>
              )}
              {erroModalDespesa && (
                <div className="p-2.5 bg-red-50 border border-red-300 text-red-800 rounded-lg text-xs font-bold flex items-center justify-between">
                  <span>{erroModalDespesa}</span>
                  <button type="button" onClick={() => setErroModalDespesa(null)} className="text-red-600 hover:text-red-800"><X className="h-4 w-4" /></button>
                </div>
              )}
              <div>
                <label className="block font-bold text-gray-700 mb-1">Descrição Detalhada da Despesa *</label>
                <input
                  type="text"
                  required
                  value={despDescricao}
                  onChange={(e) => setDespDescricao(e.target.value)}
                  placeholder="Ex: Combustível Gasóleo para o Gerador 45kVA"
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-rose-600 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Categoria da Despesa *</label>
                  <select
                    value={despCategoria}
                    onChange={(e) => setDespCategoria(e.target.value as CategoriaDespesaEscolar)}
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold"
                  >
                    <option value="Combustível / Gerador">Combustível / Gerador</option>
                    <option value="Material de Escritório & Didáctico">Material de Escritório & Didáctico</option>
                    <option value="Manutenção de Infraestruturas">Manutenção de Infraestruturas</option>
                    <option value="Limpeza & Higiene">Limpeza & Higiene</option>
                    <option value="Água / Eletricidade">Água / Eletricidade</option>
                    <option value="Serviços Técnicos / Informática">Serviços Técnicos / Informática</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Valor Total (Kz) *</label>
                  <input
                    type="number"
                    required
                    value={despValor}
                    onChange={(e) => setDespValor(Number(e.target.value))}
                    className="w-full p-2 border border-gray-300 rounded-lg font-black text-rose-700 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Beneficiário / Fornecedor *</label>
                  <input
                    type="text"
                    required
                    value={despBeneficiario}
                    onChange={(e) => setDespBeneficiario(e.target.value)}
                    placeholder="Ex: Posto Sonangol / Papelaria"
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Forma de Pagamento</label>
                  <select
                    value={despMetodo}
                    onChange={(e) => setDespMetodo(e.target.value as MetodoPagamentoEscolar)}
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold"
                  >
                    <option value="Multicaixa / TPA">Multicaixa / TPA</option>
                    <option value="Transferência Bancária">Transferência Bancária</option>
                    <option value="Dinheiro">Dinheiro Físico</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">N.º da Factura / Recibo Fornecedor</label>
                <input
                  type="text"
                  value={despComprovativo}
                  onChange={(e) => setDespComprovativo(e.target.value)}
                  placeholder="Ex: FT-2025/089"
                  className="w-full p-2 border border-gray-300 rounded-lg font-mono"
                />
              </div>

              {/* Gate de Senha Individual de Autorização de Despesas */}
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                <div className="flex items-center justify-between gap-2 text-amber-900 font-bold text-xs">
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Autorização Obrigatória (Senha Individual de Despesas)</span>
                  </div>
                  {dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id) && (
                    <button
                      type="button"
                      onClick={() => setShowGerirSenhaDespesasModal(true)}
                      className="text-[11px] font-black text-blue-700 hover:underline cursor-pointer"
                    >
                      Gerir / Esqueci senha
                    </button>
                  )}
                </div>
                {(dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id) && dbService.usuarioTemSenhaDespesas(escola.id, currentUser.id)) ||
                (!dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id) && dbService.escolaTemSenhaDespesas(escola.id)) ? (
                  <div>
                    <input
                      type="password"
                      required
                      value={despSenhaAutorizacao}
                      onChange={(e) => setDespSenhaAutorizacao(e.target.value)}
                      placeholder="Introduza a sua senha de despesas (mín. 10 dígitos)"
                      className="w-full p-2 border border-amber-300 rounded-lg bg-white text-xs font-bold"
                    />
                  </div>
                ) : dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id) ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-amber-800">
                      Crie a sua senha individual de despesas (mín. 10 dígitos, maiúsculas, minúsculas, números, símbolos e diferente da senha de login):
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="password"
                        required
                        minLength={10}
                        value={novaSenhaDespInline}
                        onChange={(e) => setNovaSenhaDespInline(e.target.value)}
                        placeholder="Nova senha forte (mín. 10 dígitos)"
                        className="w-full p-2 border border-amber-300 rounded-lg bg-white text-xs font-bold"
                      />
                      <input
                        type="password"
                        required
                        minLength={10}
                        value={confSenhaDespInline}
                        onChange={(e) => setConfSenhaDespInline(e.target.value)}
                        placeholder="Confirmar senha"
                        className="w-full p-2 border border-amber-300 rounded-lg bg-white text-xs font-bold"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-rose-700 font-bold">
                    Nenhuma senha de autorização de despesas foi definida pela Direção em Configurações.
                  </p>
                )}
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowNovaDespesaModal(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold shadow-md cursor-pointer"
                >
                  Autorizar & Salvar Despesa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* MODAL: TOMBAR PATRIMÓNIO                   */}
      {/* ========================================== */}
      {showNovoPatrimonioModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center space-x-2 text-indigo-700">
                <Package className="h-5 w-5" />
                <h3 className="text-base font-bold text-gray-900">Tombar Novo Bem Patrimonial</h3>
              </div>
              <button onClick={() => setShowNovoPatrimonioModal(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRegistrarPatrimonio} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Nome / Descrição do Bem *</label>
                <input
                  type="text"
                  required
                  value={patNome}
                  onChange={(e) => setPatNome(e.target.value)}
                  placeholder="Ex: Carteiras Escolares Duplas com Banco (Lote de 30)"
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Categoria *</label>
                  <select
                    value={patCategoria}
                    onChange={(e) => setPatCategoria(e.target.value as CategoriaPatrimonio)}
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold"
                  >
                    <option value="Mobiliário Escolar (Carteiras/Secretárias)">Mobiliário Escolar (Carteiras/Secretárias)</option>
                    <option value="Informática & Equipamentos TIC">Informática & Equipamentos TIC</option>
                    <option value="Climatização & Energia (ACs/Geradores)">Climatização & Energia (ACs/Geradores)</option>
                    <option value="Laboratório de Ciências">Laboratório de Ciências</option>
                    <option value="Biblioteca & Acervo">Biblioteca & Acervo</option>
                    <option value="Material Desportivo">Material Desportivo</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Localização Física / Sala</label>
                  <input
                    type="text"
                    required
                    value={patSala}
                    onChange={(e) => setPatSala(e.target.value)}
                    placeholder="Ex: Sala 04 / Laboratório"
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Quantidade</label>
                  <input
                    type="number"
                    min={1}
                    value={patQuantidade}
                    onChange={(e) => setPatQuantidade(Number(e.target.value))}
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Estado de Conservação</label>
                  <select
                    value={patEstado}
                    onChange={(e) => setPatEstado(e.target.value as any)}
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold"
                  >
                    <option value="Novo">Novo</option>
                    <option value="Em Uso">Em Uso</option>
                    <option value="Bom">Bom</option>
                    <option value="Regular">Regular</option>
                    <option value="Danificado">Danificado</option>
                    <option value="Para Abate">Para Abate</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Valor Estimado (Kz)</label>
                  <input
                    type="number"
                    value={patValor}
                    onChange={(e) => setPatValor(Number(e.target.value))}
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowNovoPatrimonioModal(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg font-bold shadow-md"
                >
                  Confirmar Tombamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* MODAL: VISUALIZAÇÃO / IMPRESSÃO DE RECIBO  */}
      {/* ========================================== */}
      {reciboParaImprimir && (() => {
        const loteAtivo = recibosLoteEmitidos.length > 1 && recibosLoteEmitidos.some(r => r.id === reciboParaImprimir.id)
          ? recibosLoteEmitidos
          : [reciboParaImprimir];
        const ehLote = loteAtivo.length > 1;
        const totalLoteKz = Math.round(loteAtivo.reduce((acc, r) => acc + (r.valorTotalKz || r.valorKz || 0), 0) * 100) / 100;
        const tituloRecibo = ehLote
          ? `${loteAtivo[0].numeroRecibo} a ${loteAtivo[loteAtivo.length - 1].numeroRecibo}`
          : `N.º ${reciboParaImprimir.numeroRecibo}`;

        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <span className="text-xs font-bold text-emerald-700 flex items-center space-x-1">
                <CheckCircle2 className="h-4 w-4" />
                <span>{ehLote ? `Recibo Consolidado (${loteAtivo.length} itens)` : 'Recibo Oficial de Pagamento'}</span>
              </span>
              <button onClick={() => { setReciboParaImprimir(null); setRecibosLoteEmitidos([]); }} className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Layout do Recibo com Insígnia da República de Angola */}
            <div id="recibo-imprimir-modal" data-print-paper="true" className="p-4 bg-slate-50 border-2 border-slate-300 rounded-xl space-y-3 text-xs">
              <div className="text-center space-y-0.5">
                <div className="flex justify-center mb-1">
                  {configSistema.insigniaNacionalUrl && configSistema.insigniaNacionalUrl.trim() !== '' ? (
                    <img src={configSistema.insigniaNacionalUrl} alt="Insígnia" className="h-12 w-12 object-contain mx-auto" />
                  ) : (
                    <InsigniaAngola size={48} />
                  )}
                </div>
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-700">República de Angola</p>
                <p className="text-xs font-bold text-slate-900">{escola.nomeOficial}</p>
                <p className="text-[10px] font-mono text-blue-800 font-bold">{tituloRecibo}</p>
              </div>

              <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Estudante:</span>
                  <span className="font-bold text-slate-900">{reciboParaImprimir.alunoNome}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Nº Matrícula:</span>
                  <span className="font-mono font-bold text-slate-900">{reciboParaImprimir.codigoMatricula}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Classe / Turma:</span>
                  <span className="font-bold text-slate-900 text-right">
                    {(() => {
                      const alRec = alunos.find(a => a.id === reciboParaImprimir.alunoId);
                      const trRec = alRec ? turmas.find(t => t.id === alRec.turmaId) : undefined;
                      const classeRec = reciboParaImprimir.classe || trRec?.classe || alRec?.classeId || '';
                      const turmaRec = reciboParaImprimir.turmaNome || trRec?.nome || '';
                      return classeRec
                        ? `${classeRec}${turmaRec && turmaRec !== classeRec ? ` • ${turmaRec}` : ''}`
                        : turmaRec || '—';
                    })()}
                  </span>
                </div>
                {ehLote ? (
                  <div className="pt-1.5 pb-1 space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Itens / Meses Liquidados:</span>
                    <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {loteAtivo.map(item => (
                        <div key={item.id} className="flex items-center justify-between gap-2 px-2 py-1 text-[11px]">
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 block truncate">
                              {item.tipo}{item.mesReferencia ? ` (${item.mesReferencia})` : ''}
                            </span>
                            <span className="text-[9px] font-mono text-slate-500">{item.numeroRecibo}</span>
                          </div>
                          <span className="font-bold text-emerald-700 tabular-nums shrink-0">
                            {item.valorTotalKz.toLocaleString('pt-AO')} Kz
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Descrição:</span>
                    <span className="font-bold text-slate-900">
                      {reciboParaImprimir.tipo} {reciboParaImprimir.mesReferencia ? `(${reciboParaImprimir.mesReferencia})` : ''}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Forma de Pagamento:</span>
                  <span className="font-medium text-slate-900">{reciboParaImprimir.metodoPagamento}</span>
                </div>
                {reciboParaImprimir.numeroComprovativo && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Comprovativo TPA/TRF:</span>
                    <span className="font-mono font-bold text-slate-900">{reciboParaImprimir.numeroComprovativo}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Data de Emissão:</span>
                  <span className="font-medium text-slate-900">{formatarDataHoraAngolana(reciboParaImprimir.dataHora)}</span>
                </div>
              </div>

              <div className="flex justify-between items-center py-1">
                <span className="font-bold text-slate-700">
                  {ehLote
                    ? 'TOTAL PAGO:'
                    : `VALOR PAGO (${reciboParaImprimir.modalidadePagamento === 'Parcial' ? 'PARCIAL' : 'TOTAL'}):`}
                </span>
                <span className="text-base font-black text-emerald-700 tabular-nums">
                  {totalLoteKz.toLocaleString('pt-AO')} Kz
                </span>
              </div>
              {!ehLote && reciboParaImprimir.saldoDevedorRestanteKz !== undefined && reciboParaImprimir.saldoDevedorRestanteKz > 0 && (
                <div className="flex justify-between items-center text-[11px] text-amber-800 font-bold bg-amber-50 px-2 py-1 rounded border border-amber-200">
                  <span>SALDO RESTANTE EM DÍVIDA:</span>
                  <span>{reciboParaImprimir.saldoDevedorRestanteKz.toLocaleString('pt-AO')} Kz</span>
                </div>
              )}

              <div className="pt-2 text-[9px] text-slate-700 border-t border-slate-200 flex items-end justify-between gap-3">
                <div className="flex-1 flex flex-col items-center justify-end text-center min-w-0">
                  <span className="text-[8px] font-bold uppercase text-slate-900">A Direcção da Escola</span>
                  <div className="w-40 max-w-full border-b border-black my-4" />
                  <span className="text-[8.5px] font-bold text-slate-950 whitespace-normal break-words">
                    {reciboParaImprimir.operadorNome || currentUser.nomeCompleto}
                  </span>
                </div>
                <div className="shrink-0">
                  <OfficialQrCode
                    value={gerarPayloadQrDocumento({
                      docType: 'RECIBO_PAGAMENTO',
                      escolaId: escola.id,
                      docRef: tituloRecibo,
                      alunoId: reciboParaImprimir.alunoId,
                      alunoNome: reciboParaImprimir.alunoNome,
                      anoLectivo: escola.anoLectivoActivo
                    })}
                    size={54}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {ehLote && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRecibosA4Ids(loteAtivo.map(r => r.id));
                    setReciboParaImprimir(null);
                    setRecibosLoteEmitidos([]);
                    setShowRecibosA4Modal(true);
                  }}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Imprimir em Folha A4
                </button>
              )}
              <button
                type="button"
                onClick={() => { setReciboParaImprimir(null); setRecibosLoteEmitidos([]); }}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const oriRec = resolverOrientacaoPdfDocumento(
                    dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'recibo_pagamento'),
                    'portrait'
                  );
                  await downloadElementAsPdf('recibo-imprimir-modal', `Recibo_${reciboParaImprimir.numeroRecibo || 'Pagamento'}`, {
                    orientation: oriRec,
                    format: 'a4'
                  });
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 shadow-md cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Baixar em PDF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('recibo-imprimir-modal');
                  const oriRec = resolverOrientacaoPdfDocumento(
                    dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'recibo_pagamento'),
                    'portrait'
                  );
                  if (el) {
                    imprimirElementoDiretamente(el, `Recibo_${reciboParaImprimir.numeroRecibo || 'Pagamento'}`, {
                      orientation: oriRec,
                      format: 'a4'
                    });
                  }
                }}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 shadow-md cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir Recibo</span>
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* MODAL: EMISSÃO DE RECIBOS EM FOLHA A4 (CONFIGURÁVEL) */}
      <FeeReceiptsA4Modal
        isOpen={showRecibosA4Modal}
        onClose={() => setShowRecibosA4Modal(false)}
        escola={escola}
        todosRecibos={transacoes
          .filter(t => t.status !== 'Anulado')
          .map((t): ReciboEmolumentoA4Item => {
            const alRec = alunos.find(a => a.id === t.alunoId);
            const trRec = alRec ? turmas.find(tr => tr.id === alRec.turmaId) : undefined;
            const classeRec = t.classe || trRec?.classe || alRec?.classeId || '';
            const turmaRec = t.turmaNome || trRec?.nome || '';
            const classeTurmaFmt = classeRec
              ? `${classeRec}${turmaRec && turmaRec !== classeRec ? ` • ${turmaRec}` : ''}`
              : turmaRec;
            return {
              id: t.id,
              numeroRecibo: t.numeroRecibo,
              alunoId: t.alunoId,
              alunoNome: t.alunoNome,
              codigoMatricula: t.codigoMatricula,
              classeTurma: classeTurmaFmt,
              descricao: `${t.tipo}${t.mesReferencia ? ` (${t.mesReferencia})` : ''}`,
              valorKz: t.valorKz,
              multaKz: t.multaKz,
              valorTotalKz: t.valorTotalKz,
              metodoPagamento: t.metodoPagamento,
              numeroComprovativo: t.numeroComprovativo,
              dataHora: t.dataHora,
              operadorNome: t.operadorNome
            };
          })}
        initialSelectedIds={selectedRecibosA4Ids}
        nomeAtendentePadrao={currentUser.nomeCompleto}
        canConfigureA4={isDirecao}
        onChangeRecibosPorFolha={(qtd) => setRecibosEmolumentosPorFolha(qtd)}
      />

      {/* MODAL: NOVA DELEGAÇÃO DE COBRANÇA FINANCEIRA */}
      {showNovaDelegacaoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center space-x-2 text-indigo-700">
                <ShieldCheck className="h-5 w-5" />
                <h3 className="text-base font-bold text-gray-900">Outorgar Delegação de Cobrança</h3>
              </div>
              <button 
                type="button"
                onClick={() => setShowNovaDelegacaoModal(false)} 
                className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarNovaDelegacao} className="space-y-4 text-xs">
              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-indigo-900 text-[11px] space-y-1">
                <p>
                  <strong>Prerrogativa da Direção:</strong> O colaborador delegado receberá permissão para efetuar cobranças e emitir recibos estritamente dos emolumentos selecionados abaixo.
                </p>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Colaborador Autorizado (Subdiretor, Secretário ou Professor) *
                </label>
                <select
                  required
                  value={delFuncionarioId}
                  onChange={(e) => setDelFuncionarioId(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg font-bold text-gray-800 focus:ring-2 focus:ring-indigo-600"
                >
                  <option value="">-- Selecione o Colaborador --</option>
                  {dbService.getFuncionarios(escola.id)
                    .filter(f => f.role !== 'AdminGeral' && f.role !== 'DiretorGeral')
                    .map(f => (
                      <option key={f.id} value={f.id}>
                        {f.nomeCompleto} ({f.cargo || f.role})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-bold text-gray-700">
                    Emolumentos Autorizados para Cobrança ({todosEmolumentosDisponiveis.length} registados) *
                  </label>
                  {todosEmolumentosDisponiveis.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (delEmolumentos.length === todosEmolumentosDisponiveis.length) setDelEmolumentos([]);
                        else setDelEmolumentos([...todosEmolumentosDisponiveis]);
                      }}
                      className="text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                    >
                      {delEmolumentos.length === todosEmolumentosDisponiveis.length ? 'Desmarcar todos' : 'Selecionar todos'}
                    </button>
                  )}
                </div>
                {todosEmolumentosDisponiveis.length === 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900">
                    Nenhum emolumento ou taxa registado ainda. Configure em <strong>Emolumentos & Serviços</strong> ou <strong>Tabela de Propinas & Taxas</strong>.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-gray-50 p-3 rounded-xl border border-gray-200 max-h-48 overflow-y-auto">
                    {emolumentosCatalogoCompleto.map(emItem => {
                      const em = emItem.nome;
                      const checked = delEmolumentos.includes(em);
                      return (
                        <label 
                          key={em} 
                          className={`flex items-center justify-between space-x-2 p-2 rounded-lg cursor-pointer transition-colors ${
                            checked ? 'bg-indigo-100/70 font-bold text-indigo-950 border border-indigo-300' : 'hover:bg-white text-gray-700 border border-gray-200/70'
                          }`}
                        >
                          <div className="flex items-center space-x-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setDelEmolumentos([...delEmolumentos, em]);
                                } else {
                                  setDelEmolumentos(delEmolumentos.filter(item => item !== em));
                                }
                              }}
                              className="rounded text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="text-[11px] leading-tight truncate">{em}</span>
                          </div>
                          {emItem.valorPadraoKz > 0 && (
                            <span className="text-[10px] font-mono text-emerald-700 shrink-0">
                              {emItem.valorPadraoKz.toLocaleString('pt-AO')} Kz
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Limite Máximo por Recibo (Kz)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    placeholder="Ex: 50000 (Opcional)"
                    value={delLimiteKz || ''}
                    onChange={(e) => setDelLimiteKz(e.target.value ? parseFloat(e.target.value) : undefined)}
                    className="w-full p-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-indigo-600"
                  />
                  <span className="text-[10px] text-gray-400 mt-0.5 block">Vazio = sem limite de teto</span>
                </div>

                <div className="flex flex-col justify-center">
                  <label className="flex items-center space-x-2 p-2 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={delPermitirAnulacao}
                      onChange={(e) => setDelPermitirAnulacao(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-xs font-bold text-gray-700">Permitir Anular Recibos</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Despacho / Observações da Direção Geral
                </label>
                <textarea
                  rows={2}
                  value={delObservacoes}
                  onChange={(e) => setDelObservacoes(e.target.value)}
                  placeholder="Ex: Delegação autorizada para campanha de confirmações e matrículas no período matutino."
                  className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowNovaDelegacaoModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg shadow-sm cursor-pointer"
                >
                  Outorgar Delegação Financeira
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CRIAR / EDITAR NOVO EMOLUMENTO OFICIAL PELO DIRETOR */}
      {/* ========================================================= */}
      {showNovoEmolumentoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center space-x-2 text-emerald-700">
                <Coins className="h-5 w-5" />
                <h3 className="text-base font-bold text-gray-900">
                  {emolIdEdit ? 'Editar Emolumento Oficial' : 'Criar Novo Emolumento a Cobrar'}
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setShowNovoEmolumentoModal(false)} 
                className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarNovoEmolumento} className="space-y-4 text-xs">
              {erroModalEmolumento && (
                <div className="p-2.5 bg-red-50 border border-red-300 text-red-800 rounded-lg text-xs font-bold flex items-center justify-between">
                  <span>{erroModalEmolumento}</span>
                  <button type="button" onClick={() => setErroModalEmolumento(null)} className="text-red-600 hover:text-red-800"><X className="h-4 w-4" /></button>
                </div>
              )}
              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Designação do Emolumento / Serviço *
                </label>
                <input
                  type="text"
                  required
                  value={emolNome}
                  onChange={(e) => setEmolNome(e.target.value)}
                  placeholder="Ex: Uniforme Escolar Oficial, Transporte Rota Norte, Taxa de Laboratório"
                  className="w-full p-2.5 border border-gray-300 rounded-lg font-bold text-gray-900 focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Valor Padrão (Kwanzas - Kz) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={emolValorTexto}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9.,]/g, '');
                      setEmolValorTexto(raw);
                      setEmolValorKz(parseValorLivre(raw));
                    }}
                    placeholder="Ex: 500, 1250.50 ou 15000"
                    className="w-full p-2.5 border border-gray-300 rounded-lg font-mono font-bold text-emerald-800"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Periodicidade da Cobrança *
                  </label>
                  <select
                    value={emolPeriodicidade}
                    onChange={(e) => setEmolPeriodicidade(e.target.value as any)}
                    className="w-full p-2.5 border border-gray-300 rounded-lg font-bold"
                  >
                    <option value="Por_Solicitacao">Por Solicitação (Avulso / Pontual)</option>
                    <option value="Mensal">Mensal (Concomitante à propina)</option>
                    <option value="Anual">Anual (Uma vez por ano lectivo)</option>
                    <option value="Unico">Único (Taxa de inscrição/matrícula)</option>
                  </select>
                </div>
              </div>

              {/* Níveis Académicos Abrangidos */}
              <div className="space-y-1.5 p-3 bg-blue-50/50 border border-blue-200 rounded-xl">
                <label className="block font-bold text-blue-950">
                  Nível Académico Abrangido *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {([
                    { id: 'Todos', label: 'Todos Níveis' },
                    { id: 'Primario', label: 'Ens. Primário' },
                    { id: 'ICiclo', label: 'Iº Ciclo' },
                    { id: 'IICiclo', label: 'IIº Ciclo' }
                  ] as const).map(nv => {
                    const checked = emolNiveis.includes(nv.id);
                    return (
                      <button
                        key={`emol-nv-${nv.id}`}
                        type="button"
                        onClick={() => {
                          if (nv.id === 'Todos') {
                            setEmolNiveis(['Todos']);
                          } else {
                            const semTodos = emolNiveis.filter(x => x !== 'Todos');
                            const prox = checked ? semTodos.filter(x => x !== nv.id) : [...semTodos, nv.id];
                            setEmolNiveis(prox.length > 0 ? prox : ['Todos']);
                          }
                        }}
                        className={`p-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                          checked ? 'bg-blue-600 text-white border-blue-700' : 'bg-white text-gray-700 border-gray-300 hover:bg-blue-50'
                        }`}
                      >
                        {nv.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Classes Abrangidas com Seleção Fácil */}
              <div className="space-y-1.5 p-3 bg-gray-50 border border-gray-200 rounded-xl">
                <div className="flex items-center justify-between">
                  <label className="block font-bold text-gray-800">
                    Classes Abrangidas por esta Cobrança *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (emolClasses.includes('Todas')) setEmolClasses([]);
                      else setEmolClasses(['Todas']);
                    }}
                    className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    {emolClasses.includes('Todas') ? 'Personalizar Classes' : 'Marcar Todas'}
                  </button>
                </div>
                <p className="text-[10px] text-gray-500">
                  O sistema validará estritamente se o estudante pertence às classes e níveis marcados antes de aceitar o pagamento.
                </p>

                {emolClasses.includes('Todas') ? (
                  <div className="p-2 bg-emerald-100/70 border border-emerald-300 rounded-lg text-emerald-900 font-bold text-center">
                    ✓ Abrange todas as classes do(s) nível(is) selecionado(s)
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5 pt-1">
                    {todasClasses.map(cls => {
                      const checked = emolClasses.includes(cls);
                      return (
                        <label 
                          key={`emol-cls-${cls}`}
                          className={`p-1.5 rounded-lg border text-center font-bold text-[11px] cursor-pointer transition-all ${
                            checked ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) setEmolClasses([...emolClasses, cls]);
                              else setEmolClasses(emolClasses.filter(c => c !== cls));
                            }}
                            className="sr-only"
                          />
                          <span>{cls}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Dia de Vencimento</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={emolDiaVencimento}
                    onChange={(e) => setEmolDiaVencimento(parseInt(e.target.value) || 10)}
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Multa por Atraso (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={emolMultaPct}
                    onChange={(e) => setEmolMultaPct(parseInt(e.target.value) || 0)}
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1 border-t border-gray-100">
                <label className="flex items-center space-x-2 cursor-pointer font-semibold text-gray-800">
                  <input
                    type="checkbox"
                    checked={emolObrigatorio}
                    onChange={(e) => setEmolObrigatorio(e.target.checked)}
                    className="rounded text-emerald-600 h-4 w-4"
                  />
                  <span>Cobrança de cumprimento obrigatório para todos os estudantes abrangidos</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer font-semibold text-gray-800">
                  <input
                    type="checkbox"
                    checked={emolPermitirParcial}
                    onChange={(e) => setEmolPermitirParcial(e.target.checked)}
                    className="rounded text-emerald-600 h-4 w-4"
                  />
                  <span>Permitir Pagamento Parcial (em prestações, mantendo saldo restante em dívida)</span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Descrição / Fundamentação Administrativa</label>
                <textarea
                  rows={2}
                  value={emolDescricao}
                  onChange={(e) => setEmolDescricao(e.target.value)}
                  placeholder="Justificativa do emolumento e detalhes da taxa..."
                  className="w-full p-2 border border-gray-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowNovoEmolumentoModal(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center space-x-1.5 shadow-xs cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Guardar & Ativar Emolumento</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR PAGAMENTO COM AUDITORIA (DIREÇÃO) */}
      {showEditarPagamentoModal && transacaoParaEditar && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center space-x-2 text-amber-700">
                <ShieldCheck className="h-5 w-5" />
                <h3 className="font-bold text-base text-gray-900">
                  Retificar Pagamento N.º {transacaoParaEditar.numeroRecibo}
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowEditarPagamentoModal(false);
                  setTransacaoParaEditar(null);
                }}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1">
              <p className="font-bold">⚠️ Procedimento Sujeito a Auditoria Rigorosa</p>
              <p>
                Aluno: <strong>{transacaoParaEditar.alunoNome}</strong> ({transacaoParaEditar.codigoMatricula})
              </p>
              <p>
                Operador Original: {transacaoParaEditar.operadorNome} | Data: {transacaoParaEditar.dataHora}
              </p>
            </div>

            <form onSubmit={handleSalvarEdicaoPagamento} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Valor Arrecadado (Kz) *</label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={editValor}
                  onChange={(e) => setEditValor(parseValorLivre(e.target.value))}
                  className="w-full p-2.5 border border-gray-300 rounded-xl font-bold text-sm text-emerald-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Método de Liquidação *</label>
                  <select
                    value={editMetodo}
                    onChange={(e) => setEditMetodo(e.target.value as MetodoPagamentoEscolar)}
                    className="w-full p-2 border border-gray-300 rounded-xl"
                  >
                    <option value="Transferência Bancária">Transferência Bancária</option>
                    <option value="Depósito Bancário">Depósito Bancário</option>
                    <option value="TPA / Multicaixa">TPA / Multicaixa</option>
                    <option value="Numerário / Cash">Numerário / Cash</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">Mês / Período de Referência</label>
                  <input
                    type="text"
                    value={editMesReferencia}
                    onChange={(e) => setEditMesReferencia(e.target.value)}
                    placeholder="Ex: Outubro, Taxa de Matrícula"
                    className="w-full p-2 border border-gray-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">N.º do Comprovativo / Borderô / RUPE</label>
                <input
                  type="text"
                  value={editComprovativo}
                  onChange={(e) => setEditComprovativo(e.target.value)}
                  placeholder="Ex: REF-9834218"
                  className="w-full p-2 border border-gray-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-rose-700 mb-1">
                  Motivo da Retificação / Auditoria (Obrigatório) *
                </label>
                <textarea
                  required
                  rows={3}
                  value={editMotivoAuditoria}
                  onChange={(e) => setEditMotivoAuditoria(e.target.value)}
                  placeholder="Explique detalhadamente por que este pagamento está sendo alterado (ex: digitação incorreta do valor no borderô, acerto bancário, retificação autorizada pelo Diretor Geral)..."
                  className="w-full p-2.5 border border-rose-300 focus:border-rose-500 rounded-xl text-xs"
                />
                <p className="text-[10px] text-gray-500 mt-1">
                  Este registo será vinculado permanentemente ao recibo e constará no Livro de Auditoria Geral da Direção com a sua assinatura digital ({currentUser.nomeCompleto}).
                </p>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditarPagamentoModal(false);
                    setTransacaoParaEditar(null);
                  }}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Gravar Retificação & Auditar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para Eliminar / Anular Pagamento por Erro / Descuido com Auditoria */}
      {showEliminarPagamentoModal && transacaoParaEliminar && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border-2 border-rose-300 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center space-x-3 mb-4 text-rose-700">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-700" />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900">Anular / Eliminar Pagamento</h3>
                <p className="text-xs text-rose-700 font-semibold">Exclusão de registo financeiro efetuado por descuido</p>
              </div>
            </div>

            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 mb-4 text-xs text-rose-950 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-gray-600 font-medium">Recibo N.º:</span>
                <span className="font-mono font-bold text-gray-900">{transacaoParaEliminar.numeroRecibo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 font-medium">Aluno:</span>
                <span className="font-bold text-gray-900">{transacaoParaEliminar.alunoNome}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 font-medium">Tipo:</span>
                <span className="font-semibold text-gray-900">{transacaoParaEliminar.tipo} ({transacaoParaEliminar.mesReferencia || 'Geral'})</span>
              </div>
              <div className="flex justify-between border-t border-rose-200/60 pt-1 font-bold">
                <span className="text-gray-700">Valor a Anular:</span>
                <span className="text-rose-700 font-black">{(transacaoParaEliminar.valorTotalKz || transacaoParaEliminar.valorKz || 0).toLocaleString()} Kz</span>
              </div>
            </div>

            <form onSubmit={handleConfirmarEliminarPagamento} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-gray-800 mb-1">
                  Motivo da Anulação / Eliminação (Obrigatório) *
                </label>
                <textarea
                  required
                  rows={3}
                  value={motivoEliminarPagamento}
                  onChange={(e) => setMotivoEliminarPagamento(e.target.value)}
                  placeholder="Ex: Pagamento registado no aluno errado por descuido, duplicado, talão sem confirmação bancária..."
                  className="w-full p-2.5 border border-rose-300 focus:border-rose-600 rounded-xl text-xs focus:ring-1 focus:ring-rose-500"
                />
                <p className="text-[10px] text-gray-500 mt-1">
                  A anulação reverterá automaticamente o status do aluno para Devedor/Pendente se não tiver outras quitações, e criará um registo irrevogável no Livro de Auditoria com a identificação de {currentUser.nomeCompleto}.
                </p>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setShowEliminarPagamentoModal(false);
                    setTransacaoParaEliminar(null);
                  }}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Confirmar Anulação do Pagamento</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para Eliminar Despesa por Erro / Descuido */}
      {showEliminarDespesaModal && despesaParaEliminar && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border-2 border-rose-300 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center space-x-3 mb-4 text-rose-700">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5 text-rose-700" />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900">Eliminar Registo de Despesa</h3>
                <p className="text-xs text-rose-700 font-semibold">Exclusão de lançamento de saída feito por descuido</p>
              </div>
            </div>

            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 mb-4 text-xs text-rose-950 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-gray-600 font-medium">Descrição:</span>
                <span className="font-bold text-gray-900">{despesaParaEliminar.descricao}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 font-medium">Categoria / Beneficiário:</span>
                <span className="font-semibold text-gray-900">{despesaParaEliminar.categoria} • {despesaParaEliminar.beneficiario || 'N/A'}</span>
              </div>
              <div className="flex justify-between border-t border-rose-200/60 pt-1 font-bold">
                <span className="text-gray-700">Valor da Despesa:</span>
                <span className="text-rose-700 font-black">{despesaParaEliminar.valorKz.toLocaleString()} Kz</span>
              </div>
            </div>

            <form onSubmit={handleConfirmarEliminarDespesa} className="space-y-4 text-xs">
              {erroModalEliminarDespesa && (
                <div className="p-2.5 bg-red-50 border border-red-300 text-red-800 rounded-lg text-xs font-bold">
                  {erroModalEliminarDespesa}
                </div>
              )}
              <div>
                <label className="block font-bold text-gray-800 mb-1">
                  Motivo da Exclusão (Obrigatório) *
                </label>
                <textarea
                  required
                  rows={3}
                  value={motivoEliminarDespesa}
                  onChange={(e) => setMotivoEliminarDespesa(e.target.value)}
                  placeholder="Ex: Despesa duplicada por engano, valor digitado incorretamente, fatura cancelada pelo fornecedor..."
                  className="w-full p-2.5 border border-rose-300 focus:border-rose-600 rounded-xl text-xs focus:ring-1 focus:ring-rose-500"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-1.5">
                <label className="flex items-center gap-1.5 font-bold text-amber-900">
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Senha de Autorização de Despesas *</span>
                </label>
                <input
                  type="password"
                  required
                  value={elimDespSenhaAutorizacao}
                  onChange={(e) => setElimDespSenhaAutorizacao(e.target.value)}
                  placeholder="Senha definida pelo Diretor / Sub. Adm / Interino"
                  className="w-full p-2 border border-amber-300 rounded-lg bg-white text-xs font-bold"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setShowEliminarDespesaModal(false);
                    setDespesaParaEliminar(null);
                  }}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Eliminar Registo de Despesa</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showGerirSenhaDespesasModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-amber-300 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-amber-700">
                <KeyRound className="w-5 h-5" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Gestão da Senha Individual de Despesas
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGerirSenhaDespesasModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ExpensePasswordWidget
              escola={escolaRef}
              currentUser={currentUser}
              compact
              onUpdated={(escAtualizada) => {
                setEscolaRef(escAtualizada);
              }}
              onSuccessMessage={(msg) => {
                notificar(msg);
                setShowGerirSenhaDespesasModal(false);
              }}
            />
          </div>
        </div>
      )}

      {emolumentoParaExcluirId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center space-x-2 text-rose-600">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h3 className="text-base font-black text-gray-900 dark:text-white">Confirmar Remoção de Emolumento</h3>
            </div>
            <p className="text-xs text-gray-600 dark:text-slate-300 leading-relaxed">
              Tem a certeza que deseja remover este emolumento do sistema? Esta acção não altera recibos já emitidos, mas impede novas cobranças com este item.
            </p>
            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setEmolumentoParaExcluirId(null)}
                className="px-4 py-2 text-xs font-bold text-gray-700 dark:text-slate-200 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarExcluirEmolumento}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
              >
                Remover Emolumento
              </button>
            </div>
          </div>
        </div>
      )}

      {patrimonioParaEliminar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center space-x-2 text-rose-600">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h3 className="text-base font-black text-gray-900 dark:text-white">Confirmar Abate / Remoção de Património</h3>
            </div>
            <p className="text-xs text-gray-600 dark:text-slate-300 leading-relaxed">
              Tem a certeza que deseja abater e remover <strong>"{patrimonioParaEliminar.nome}"</strong> do inventário patrimonial da escola?
            </p>
            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setPatrimonioParaEliminar(null)}
                className="px-4 py-2 text-xs font-bold text-gray-700 dark:text-slate-200 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEliminarPatrimonio}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
              >
                Confirmar Remoção
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
