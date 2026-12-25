import React, { useState, useMemo, useEffect } from 'react';
import {
  Gavel,
  Scale,
  Users,
  FileText,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Printer,
  Search,
  Plus,
  Award,
  Sliders,
  Lock,
  Calendar,
  Clock,
  Check,
  HelpCircle,
  FileCheck2,
  Trash2,
  Edit2,
  Sparkles,
  Building2,
  BookOpen,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  FileSpreadsheet,
  Layers,
  TrendingDown,
  UserCheck,
  ListChecks,
  Save,
  Download
} from 'lucide-react';
import {
  Escola,
  Turma,
  Disciplina,
  Aluno,
  Funcionario,
  NotaTrimestralConsolidada,
  ComissaoJuri,
  CriterioJuri,
  CondicaoCriterio,
  MembroComissaoJuri,
  DeliberacaoAlunoJuri,
  DecisaoDeliberacaoJuri,
  NotaAlteradaJuri,
  EstadoSessaoJuri,
  AtribuicaoDocente,
  AcaoNotaCriterioJuri,
  AcaoJuriLog,
  ItemAlteracaoNotaJuriLog,
  RegraJuriPersonalizada
} from '../types';
import { dbService } from '../services/storage';
import {
  JuryEngine,
  AnaliseAlunoJuri,
  AnaliseDisciplinaAlunoJuri,
  obterRegimeEnsinoJuri,
  PropostaAjusteNotaCriterio,
  gerarBibliotecaRegrasPadraoJuri
} from '../services/juryEngine';
import { exportarRelatorioJuriPdf, exportarPautaExamesDisciplinaPdf } from '../utils/juryReportExporter';
import { exportarPautaJuriExcel, PautaJuriExcelItem } from '../utils/pautaExcelExporter';
import { InsigniaAngola } from '../constants/insignia';
import {
  obterInformacaoEscala,
  normalizarNomeDisc,
  isClasseFinal,
  extrairNumeroPeriodo,
  mesclarRegistrosPeriodo,
  toNotaNumber,
  calcularMediaFinal3Trimestre
} from '../services/macEngine';
import { downloadElementAsPdf, imprimirElementoDiretamente } from '../utils/pdfGenerator';
import { OfficialQrCode, gerarPayloadQrDocumento } from '../utils/qrCodeUtils';
import { isSegundoCiclo, filtrarDisciplinasDaClasse } from '../services/academicHierarchyService';
import { hojeAngolano, formatarDataHoraAngolana } from '../utils/dateFormat';
import {
  obterTituloPresidenteJuri,
  obterTituloPrimeiroVogalJuri,
  obterTituloSegundoVogalJuri,
  obterTituloDiretorSimples,
  obterNomeDiretorGeral,
  obterSituacaoTextoPorGenero
} from '../utils/directorHelper';

interface JuryCommissionViewProps {
  escola: Escola;
  currentUser: Funcionario;
  comissoes: ComissaoJuri[];
  turmas: Turma[];
  disciplinas: Disciplina[];
  alunos: Aluno[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  atribuicoes: AtribuicaoDocente[];
  funcionarios: Funcionario[];
  onSalvarComissao: (comissao: ComissaoJuri) => void;
  onEliminarComissao?: (comissaoId: string) => void;
  onVoltarParaPainel?: () => void;
}

export type JurySubTab =
  | 'painel'
  | 'criterios'
  | 'disciplinas'
  | 'turmas'
  | 'analise'
  | 'deliberacao'
  | 'pauta_geral'
  | 'validacao'
  | 'ata'
  | 'gestao_comissao'
  | 'auditoria';

export const TODAS_CLASSES_ANGOLA = [
  'Iniciação',
  '1ª', '2ª', '3ª', '4ª', '5ª', '6ª',
  '7ª', '8ª', '9ª',
  '10ª', '11ª', '12ª', '13ª'
];

const formatarRotuloDecisao = (decisao?: DecisaoDeliberacaoJuri | string): string => {
  if (decisao === 'Aprovar') return 'Aprovado';
  if (decisao === 'Nao_Aprovar') return 'Não Aprovado';
  if (decisao === 'Recurso') return 'Exame de Recurso';
  if (decisao === 'Reavaliar') return 'Reavaliação';
  if (decisao === 'Aguardar_Informacao') return 'Aguardar Info.';
  return decisao || 'Pendente';
};

export const JuryCommissionView: React.FC<JuryCommissionViewProps> = ({
  escola,
  currentUser,
  comissoes,
  turmas,
  disciplinas,
  alunos,
  notasConsolidadas,
  atribuicoes,
  funcionarios,
  onSalvarComissao,
  onEliminarComissao,
  onVoltarParaPainel
}) => {
  const classesDisponiveis = useMemo(() => {
    const setCls = new Set<string>(TODAS_CLASSES_ANGOLA);
    turmas.forEach((t) => {
      if (t.classe) setCls.add(t.classe);
    });
    return Array.from(setCls);
  }, [turmas]);

  const [filtroAnoJuri, setFiltroAnoJuri] = useState<string>(escola.anoLectivoActivo || '');
  useEffect(() => {
    setFiltroAnoJuri(escola.anoLectivoActivo || '');
  }, [escola.id, escola.anoLectivoActivo]);

  const comissoesVisiveis = useMemo(() => {
    const daEscola = comissoes.filter(
      (c) =>
        (c.escolaId === escola.id || escola.id === 'todas') &&
        (!filtroAnoJuri || c.anoLectivo === filtroAnoJuri)
    );
    const ehDirecao = [
      'AdminGeral',
      'DiretorGeral',
      'SubdiretorPedagogico',
      'SubdiretorAdministrativo',
      'SubdirectorAdministrativo'
    ].includes(currentUser.role);
    if (ehDirecao) return daEscola;
    return daEscola.filter(
      (c) =>
        c.presidenteId === currentUser.id ||
        c.secretarioId === currentUser.id ||
        c.membros?.some(
          (m) =>
            m.usuarioId === currentUser.id ||
            (currentUser.nomeCompleto &&
              m.nome?.toLowerCase().trim() === currentUser.nomeCompleto.toLowerCase().trim())
        )
    );
  }, [comissoes, escola.id, filtroAnoJuri, currentUser]);

  const [comissaoIdAtiva, setComissaoIdAtiva] = useState<string>(() => {
    const ondeSouMembro = comissoesVisiveis.find((c) =>
      c.membros?.some((m) => m.usuarioId === currentUser.id)
    );
    return ondeSouMembro?.id || comissoesVisiveis[0]?.id || '';
  });

  const comissaoAtiva = useMemo(() => {
    return comissoesVisiveis.find((c) => c.id === comissaoIdAtiva) || comissoesVisiveis[0];
  }, [comissoesVisiveis, comissaoIdAtiva]);

  const [configSistema, setConfigSistema] = useState(() => dbService.getConfiguracaoSistema());
  const anoFiltroPresencas = filtroAnoJuri || escola.anoLectivoActivo || '';
  const [presencasAlunos, setPresencasAlunos] = useState(() =>
    dbService.obterPresencasAlunos(undefined, undefined, escola.id, anoFiltroPresencas)
  );
  const [regrasMAC, setRegrasMAC] = useState(() => dbService.getRegrasMAC());

  useEffect(() => {
    const syncDadosAuxiliares = () => {
      setConfigSistema(dbService.getConfiguracaoSistema());
      setPresencasAlunos(dbService.obterPresencasAlunos(undefined, undefined, escola.id, anoFiltroPresencas));
      setRegrasMAC(dbService.getRegrasMAC());
    };
    syncDadosAuxiliares();
    window.addEventListener('sge_dados_atualizados_remoto', syncDadosAuxiliares);
    window.addEventListener('sge_ano_lectivo_alterado', syncDadosAuxiliares);
    return () => {
      window.removeEventListener('sge_dados_atualizados_remoto', syncDadosAuxiliares);
      window.removeEventListener('sge_ano_lectivo_alterado', syncDadosAuxiliares);
    };
  }, [escola.id, anoFiltroPresencas]);

  const anoContextoJuri = comissaoAtiva?.anoLectivo || filtroAnoJuri || escola.anoLectivoActivo || '';
  const periodosConfig = useMemo(
    () => dbService.getPeriodosLetivos(escola.id, anoContextoJuri),
    [escola.id, anoContextoJuri]
  );
  const regimePeriodos = useMemo(
    () => dbService.getRegimePeriodosAtivo(escola.id, anoContextoJuri),
    [escola.id, anoContextoJuri]
  );

  const [subAba, setSubAba] = useState<JurySubTab>('painel');

  const membroAtualInfo = useMemo(() => {
    if (!comissaoAtiva) return null;
    const m = comissaoAtiva.membros?.find((mem) => mem.usuarioId === currentUser.id);
    if (m) return m;
    if (currentUser.role === 'AdminGeral' || currentUser.role === 'DiretorGeral') {
      return {
        usuarioId: currentUser.id,
        nome: currentUser.nomeCompleto,
        email: currentUser.email,
        funcao: 'Presidente' as const,
        cargoOriginal: currentUser.cargo
      };
    }
    return null;
  }, [comissaoAtiva, currentUser]);

  const funcaoNaComissao = membroAtualInfo?.funcao || 'Membro';
  const ehPresidente = funcaoNaComissao === 'Presidente';
  const ehSecretario = funcaoNaComissao === 'Secretario';

  // Filtros
  const [filtroTurma, setFiltroTurma] = useState<string>('todas');
  const [filtroCriterio, setFiltroCriterio] = useState<string>('todos');
  const [filtroDecisao, setFiltroDecisao] = useState<string>('todas');
  const [buscaAluno, setBuscaAluno] = useState<string>('');
  const [filtroPautaStatus, setFiltroPautaStatus] = useState<'todos' | 'aprovados' | 'deliberados' | 'recurso' | 'reprovados'>('todos');
  const [modoPautaGeral, setModoPautaGeral] = useState<'completa' | 'resumo'>('completa');
  const [disciplinaSelecionadaChave, setDisciplinaSelecionadaChave] = useState<string>('');
  const [modoAbaDisciplina, setModoAbaDisciplina] = useState<'casos' | 'pauta_exames'>('pauta_exames');
  const [filtroTurmaPautaExame, setFiltroTurmaPautaExame] = useState<string>('todas');
  const [rascunhoExames, setRascunhoExames] = useState<Record<string, { notaExame?: string; notaRecurso?: string; notaExameEspecial?: string }>>({});
  const [feedbackPautaExame, setFeedbackPautaExame] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [versaoNotasExames, setVersaoNotasExames] = useState<number>(0);

  // Aluno selecionado no Dossiê Unificado ("Por Aluno")
  const [alunoSelecionadoId, setAlunoSelecionadoId] = useState<string | null>(null);

  // Modal Criar/Editar Critério + Ação Executável em Notas
  const [modalCriterioAberto, setModalCriterioAberto] = useState(false);
  const [criterioEditandoId, setCriterioEditandoId] = useState<string | null>(null);
  const [critCodigo, setCritCodigo] = useState('Critério 01');
  const [critNome, setCritNome] = useState('');
  const [critDescricao, setCritDescricao] = useState('');
  const [critFinalidade, setCritFinalidade] = useState<CriterioJuri['finalidade']>('Recurso');
  const [critNivelEscopo, setCritNivelEscopo] = useState<'Todos' | 'Primario' | 'ICiclo' | 'IICiclo'>('Todos');
  const [critRegimeEscopo, setCritRegimeEscopo] = useState<'Todas' | 'Final' | 'NaoFinal'>('Todas');
  const [critCondCampo, setCritCondCampo] = useState<CondicaoCriterio['campo']>('percentagem');
  const [critCondOperador, setCritCondOperador] = useState<CondicaoCriterio['operador']>('between');
  const [critCondMin, setCritCondMin] = useState<number>(40);
  const [critCondMax, setCritCondMax] = useState<number>(49);
  const [critCondDisc, setCritCondDisc] = useState<string>('Matemática');
  const [critCondLogico, setCritCondLogico] = useState<'E' | 'OU' | 'NAO'>('E');
  const [critUsarAcaoNota, setCritUsarAcaoNota] = useState<boolean>(false);
  const [critAcaoTipo, setCritAcaoTipo] = useState<AcaoNotaCriterioJuri['tipo']>('ARREDONDAR_PARA_MINIMA');
  const [critAcaoAplicarEm, setCritAcaoAplicarEm] = useState<NonNullable<AcaoNotaCriterioJuri['aplicarEm']>>('TODAS_NEGATIVAS');
  const [critAcaoNotaAlvo, setCritAcaoNotaAlvo] = useState<number>(10);
  const [critAcaoTolerancia, setCritAcaoTolerancia] = useState<number>(2);
  const [critAcaoIncremento, setCritAcaoIncremento] = useState<number>(1);
  const [critAcaoMaxDiscs, setCritAcaoMaxDiscs] = useState<number>(2);
  const [critAcaoFreqMin, setCritAcaoFreqMin] = useState<number>(75);
  const [critDisciplinasObrigPositivas, setCritDisciplinasObrigPositivas] = useState<string[]>([]);
  const [critMaxNegativasAdmissiveis, setCritMaxNegativasAdmissiveis] = useState<number>(2);
  const [critBonusAcimaMinima, setCritBonusAcimaMinima] = useState<number>(0);
  const [critAjusteProporcionalAprovados, setCritAjusteProporcionalAprovados] = useState<boolean>(false);
  const [critMaxBonusProporcional, setCritMaxBonusProporcional] = useState<number>(1);
  const [critSalvarNaBiblioteca, setCritSalvarNaBiblioteca] = useState<boolean>(false);
  const [regrasBibliotecaTick, setRegrasBibliotecaTick] = useState<number>(0);
  const [abaSimulacao, setAbaSimulacao] = useState<'todas' | 'regra' | 'proporcional'>('todas');

  // Modal Simulação & Aplicação Automática de Critérios sobre Notas
  const [modalSimulacaoNotas, setModalSimulacaoNotas] = useState(false);
  const [propostasSimulacao, setPropostasSimulacao] = useState<PropostaAjusteNotaCriterio[]>([]);
  const [chavesSelecionadasSimulacao, setChavesSelecionadasSimulacao] = useState<Record<string, boolean>>({});

  // Modal Criar Nova Comissão
  const [modalNovaComissao, setModalNovaComissao] = useState(false);
  const [novaComNome, setNovaComNome] = useState('');
  const [novaComSessao, setNovaComSessao] = useState('Sessão nº 001/2026');
  const [novaComClasse, setNovaComClasse] = useState('9ª');
  const [novaComCurso, setNovaComCurso] = useState('Ensino Secundário Geral');
  const [novaComPeriodo, setNovaComPeriodo] = useState('IIIº Trimestre / Exames');
  const [novaComDataInicio, setNovaComDataInicio] = useState(new Date().toISOString().split('T')[0]);
  const [novaComDataFim, setNovaComDataFim] = useState('');
  const [novaComPresidenteId, setNovaComPresidenteId] = useState('');
  const [novaComVogal1Id, setNovaComVogal1Id] = useState('');
  const [novaComVogal2Id, setNovaComVogal2Id] = useState('');
  const [novaComSecretarioId, setNovaComSecretarioId] = useState('');
  const [novaComMembrosIds, setNovaComMembrosIds] = useState<string[]>([]);
  const [novaComTurmasIds, setNovaComTurmasIds] = useState<string[]>([]);
  const [novaComFinalidade, setNovaComFinalidade] = useState('Homologação de notas finais, recurso e exame');

  // Modal Editar Comissão
  const [modalEditarComissao, setModalEditarComissao] = useState(false);
  const [comissaoSendoEditada, setComissaoSendoEditada] = useState<ComissaoJuri | null>(null);
  const [editComNome, setEditComNome] = useState('');
  const [editComSessao, setEditComSessao] = useState('');
  const [editComClasse, setEditComClasse] = useState('9ª');
  const [editComCurso, setEditComCurso] = useState('Ensino Secundário Geral');
  const [editComPeriodo, setEditComPeriodo] = useState('IIIº Trimestre / Exames');
  const [editComDataInicio, setEditComDataInicio] = useState('');
  const [editComDataFim, setEditComDataFim] = useState('');
  const [editComPresidenteId, setEditComPresidenteId] = useState('');
  const [editComVogal1Id, setEditComVogal1Id] = useState('');
  const [editComVogal2Id, setEditComVogal2Id] = useState('');
  const [editComSecretarioId, setEditComSecretarioId] = useState('');
  const [editComMembrosIds, setEditComMembrosIds] = useState<string[]>([]);
  const [editComTurmasIds, setEditComTurmasIds] = useState<string[]>([]);
  const [editComFinalidade, setEditComFinalidade] = useState('');

  // Modal Alteração de Nota pelo Júri
  const [modalAlterarNotaJuri, setModalAlterarNotaJuri] = useState(false);
  const [alunoParaAlterarNota, setAlunoParaAlterarNota] = useState<Aluno | null>(null);
  const [discParaAlterarNotaId, setDiscParaAlterarNotaId] = useState<string>('');
  const [novaNotaJuri, setNovaNotaJuri] = useState<number>(10);
  const [justificativaAlteracaoNota, setJustificativaAlteracaoNota] = useState<string>('');
  const [decisaoAcompanhante, setDecisaoAcompanhante] = useState<'Aprovar' | 'Recurso' | 'Nao_Aprovar' | 'Manter'>('Aprovar');

  // Formulário de Deliberação do Aluno
  const [delibDecisao, setDelibDecisao] = useState<DecisaoDeliberacaoJuri>('Aprovar');
  const [delibJustificativa, setDelibJustificativa] = useState('');
  const [delibObservacoes, setDelibObservacoes] = useState('');
  const [meuParecerTexto, setMeuParecerTexto] = useState('');

  // Feedback UI
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);
  const [mensagemErro, setMensagemErro] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    titulo: string;
    descricao: string;
    acaoTexto: string;
    perigoso?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const notificar = (msg: string) => {
    setMensagemSucesso(msg);
    setTimeout(() => setMensagemSucesso(null), 4500);
  };
  const notificarErro = (msg: string) => {
    setMensagemErro(msg);
    setTimeout(() => setMensagemErro(null), 5000);
  };

  // Motor Automático Exato (missing = 0 + frequência real)
  const analisesAlunos = useMemo(() => {
    if (!comissaoAtiva) return [];
    return JuryEngine.analisarAlunosComissao(
      comissaoAtiva,
      alunos,
      turmas,
      disciplinas,
      notasConsolidadas,
      atribuicoes,
      {
        presencasAlunos,
        regrasMAC,
        nppAtivo: escola.nppAtivo !== false,
        periodosConfig,
        regimePeriodos
      }
    );
  }, [
    comissaoAtiva,
    alunos,
    turmas,
    disciplinas,
    notasConsolidadas,
    atribuicoes,
    presencasAlunos,
    regrasMAC,
    escola.nppAtivo,
    periodosConfig,
    regimePeriodos
  ]);

  const regimePedagogicoAtivo = useMemo(() => {
    const turmaRef =
      turmas.find((t) => comissaoAtiva?.turmasIds?.includes(t.id) || t.classe === comissaoAtiva?.classe) ||
      analisesAlunos[0]?.turma;
    return obterRegimeEnsinoJuri(comissaoAtiva?.classe || turmaRef?.classe, turmaRef?.nivelEnsino);
  }, [comissaoAtiva, turmas, analisesAlunos]);

  const resumosTurmas = useMemo(
    () => JuryEngine.agruparAnalisePorTurma(comissaoAtiva, analisesAlunos, turmas),
    [comissaoAtiva, analisesAlunos, turmas]
  );

  const resumosDisciplinas = useMemo(
    () => JuryEngine.agruparAnalisePorDisciplina(analisesAlunos, disciplinas),
    [analisesAlunos, disciplinas]
  );

  const disciplinasPautaColunas = useMemo(() => {
    const mapa = new Map<string, { id: string; nome: string; sigla: string }>();
    analisesAlunos.forEach((a) => {
      a.disciplinasDetalhadas.forEach((det) => {
        const key = normalizarNomeDisc(det.disciplinaNome) || det.disciplinaId;
        if (key && !mapa.has(key)) {
          const dCat = disciplinas.find((d) => d.id === det.disciplinaId || normalizarNomeDisc(d.nome) === key);
          const sigla =
            dCat?.sigla ||
            det.disciplinaNome
              .split(/\s+/)
              .filter(Boolean)
              .map((p) => p[0])
              .join('')
              .slice(0, 4)
              .toUpperCase();
          mapa.set(key, {
            id: det.disciplinaId,
            nome: det.disciplinaNome,
            sigla
          });
        }
      });
    });
    return Array.from(mapa.values());
  }, [analisesAlunos, disciplinas]);

  useEffect(() => {
    if (resumosDisciplinas.length > 0) {
      const existe = resumosDisciplinas.some((d) => d.disciplinaId === disciplinaSelecionadaChave);
      if (!existe) {
        setDisciplinaSelecionadaChave(resumosDisciplinas[0].disciplinaId);
      }
    } else if (disciplinaSelecionadaChave) {
      setDisciplinaSelecionadaChave('');
    }
  }, [resumosDisciplinas, disciplinaSelecionadaChave]);

  const analisesFiltradas = useMemo(() => {
    return analisesAlunos.filter((item) => {
      if (filtroTurma !== 'todas' && item.aluno.turmaId !== filtroTurma) return false;
      if (filtroCriterio !== 'todos') {
        const atendeCriterio = item.criteriosCumpridos.some((c) => c.criterio.id === filtroCriterio);
        if (!atendeCriterio) return false;
      }
      if (filtroDecisao !== 'todas') {
        const delib = comissaoAtiva?.deliberacoes?.[item.aluno.id]?.decisao;
        if (filtroDecisao === 'sem_deliberacao' && delib) return false;
        if (filtroDecisao !== 'sem_deliberacao' && delib !== filtroDecisao) return false;
      }
      if (buscaAluno.trim()) {
        const q = buscaAluno.toLowerCase();
        const nome = item.aluno.nomeCompleto.toLowerCase();
        const num = (item.aluno.numeroProcesso || item.aluno.codigoMatricula || '').toLowerCase();
        if (!nome.includes(q) && !num.includes(q)) return false;
      }
      return true;
    });
  }, [analisesAlunos, filtroTurma, filtroCriterio, filtroDecisao, buscaAluno, comissaoAtiva]);

  const checklistValidacao = useMemo(() => {
    if (!comissaoAtiva) return { podeValidar: false, totalPendencias: 0, checklist: [], pendencias: [] };
    return JuryEngine.validarChecklistSessao(comissaoAtiva, analisesAlunos);
  }, [comissaoAtiva, analisesAlunos]);

  const estatisticas = useMemo(() => {
    const total = analisesAlunos.length;
    let analisados = 0;
    let aprovados = 0;
    let reprovados = 0;
    let recurso = 0;
    let comConflito = 0;
    let pendenciasTotal = 0;
    let somaMedias = 0;

    analisesAlunos.forEach((a) => {
      somaMedias += a.dados.mediaGeral;
      const delib = comissaoAtiva?.deliberacoes?.[a.aluno.id];
      if (delib) {
        analisados++;
        if (delib.decisao === 'Aprovar') aprovados++;
        else if (delib.decisao === 'Nao_Aprovar') reprovados++;
        else if (delib.decisao === 'Recurso' || delib.decisao === 'Reavaliar') recurso++;
      }
      if (a.temConflitoInteresse) comConflito++;
      if (a.pendencias.length > 0) pendenciasTotal += a.pendencias.length;
    });

    return {
      total,
      analisados,
      aprovados,
      reprovados,
      recurso,
      pendentes: total - analisados,
      comConflito,
      pendenciasTotal,
      mediaGlobal: total > 0 ? Math.round((somaMedias / total) * 10) / 10 : 0
    };
  }, [analisesAlunos, comissaoAtiva]);

  const alunosAprovadosAntesDeliberacao = useMemo(() => {
    return analisesAlunos.filter((item) => item.situacaoPrevia === 'Aprovado Directo');
  }, [analisesAlunos]);

  const turmasCorrespondentesNomes = useMemo(() => {
    if (!comissaoAtiva) return 'Todas as turmas';
    const ids = comissaoAtiva.turmasIds || (comissaoAtiva.turmaId ? [comissaoAtiva.turmaId] : []);
    if (ids.length === 0) return `Todas as turmas da ${comissaoAtiva.classe || 'instituição'}`;
    const encontradas = turmas.filter((t) => ids.includes(t.id)).map((t) => t.nome);
    return encontradas.length > 0 ? encontradas.join(', ') : 'Turmas da Comissão';
  }, [comissaoAtiva, turmas]);

  const analiseSelecionada = useMemo(() => {
    if (analisesAlunos.length === 0) return null;
    if (!alunoSelecionadoId) return analisesFiltradas[0] || analisesAlunos[0];
    return analisesAlunos.find((a) => a.aluno.id === alunoSelecionadoId) || analisesFiltradas[0] || analisesAlunos[0];
  }, [alunoSelecionadoId, analisesAlunos, analisesFiltradas]);

  // Sincroniza o formulário de deliberação ao trocar de estudante
  useEffect(() => {
    if (!analiseSelecionada) return;
    const delibExistente = comissaoAtiva?.deliberacoes?.[analiseSelecionada.aluno.id];
    if (delibExistente) {
      setDelibDecisao(delibExistente.decisao);
      setDelibJustificativa(delibExistente.justificativa || '');
      setDelibObservacoes(delibExistente.observacoes || '');
    } else {
      setDelibDecisao(analiseSelecionada.sugestaoAutomatica);
      setDelibJustificativa(
        analiseSelecionada.criteriosCumpridos.length > 0
          ? `Cumpre o critério ${analiseSelecionada.criteriosCumpridos.map((c) => c.criterio.codigo).join(', ')}.`
          : analiseSelecionada.situacaoPrevia === 'Aprovado Directo'
            ? 'Aproveitamento positivo em todas as disciplinas curriculares.'
            : ''
      );
      setDelibObservacoes('');
    }
    setMeuParecerTexto('');
  }, [analiseSelecionada?.aluno.id, comissaoAtiva?.id]);

  // Lista de disciplinas da comissão para selects de critérios
  const disciplinasEscopoComissao = useMemo(() => {
    const setNomes = new Set<string>();
    analisesAlunos.forEach((a) => a.disciplinasDetalhadas.forEach((d) => setNomes.add(d.disciplinaNome)));
    if (setNomes.size > 0) return Array.from(setNomes).sort((a, b) => a.localeCompare(b, 'pt'));
    return filtrarDisciplinasDaClasse(disciplinas, comissaoAtiva?.classe, comissaoAtiva?.curso)
      .map((d) => d.nome)
      .sort((a, b) => a.localeCompare(b, 'pt'));
  }, [analisesAlunos, disciplinas, comissaoAtiva?.classe, comissaoAtiva?.curso]);

  // Navegação < Anterior / Próximo Pendente > no Dossiê do Aluno
  const listaNavegacaoAlunos = analisesFiltradas.length > 0 ? analisesFiltradas : analisesAlunos;
  const indiceAlunoAtual = analiseSelecionada
    ? listaNavegacaoAlunos.findIndex((a) => a.aluno.id === analiseSelecionada.aluno.id)
    : -1;

  const irParaAlunoAnterior = () => {
    if (listaNavegacaoAlunos.length === 0) return;
    const prevIdx = indiceAlunoAtual > 0 ? indiceAlunoAtual - 1 : listaNavegacaoAlunos.length - 1;
    setAlunoSelecionadoId(listaNavegacaoAlunos[prevIdx].aluno.id);
  };

  const irParaProximoAluno = () => {
    if (listaNavegacaoAlunos.length === 0) return;
    const nextIdx = indiceAlunoAtual >= 0 && indiceAlunoAtual < listaNavegacaoAlunos.length - 1 ? indiceAlunoAtual + 1 : 0;
    setAlunoSelecionadoId(listaNavegacaoAlunos[nextIdx].aluno.id);
  };

  const irParaProximoPendente = () => {
    const pendentes = listaNavegacaoAlunos.filter((a) => !comissaoAtiva?.deliberacoes?.[a.aluno.id]);
    if (pendentes.length === 0) {
      notificar('Todos os estudantes filtrados já possuem deliberação registada!');
      return;
    }
    const proximoDepois = pendentes.find((p) => {
      const idxP = listaNavegacaoAlunos.findIndex((x) => x.aluno.id === p.aluno.id);
      return idxP > indiceAlunoAtual;
    });
    setAlunoSelecionadoId((proximoDepois || pendentes[0]).aluno.id);
  };

  // Exportar Pauta Geral Excel
  const handleExportarPautaGeralExcel = () => {
    const itens: PautaJuriExcelItem[] = analisesAlunos.map((item) => {
      const escala = obterInformacaoEscala(item.turma?.classe, item.turma?.nivelEnsino);
      const delib = comissaoAtiva?.deliberacoes?.[item.aluno.id];
      const ehAprovadoAntes =
        item.dados.disciplinasNegativas === 0 &&
        item.dados.mediaGeral >= escala.notaAprovacao &&
        item.dados.temNotasLancadas;
      return {
        aluno: item.aluno,
        turma: item.turma,
        mediaGeral: item.dados.mediaGeral,
        disciplinasPositivas: item.dados.disciplinasPositivas,
        disciplinasNegativas: item.dados.disciplinasNegativas,
        totalDisciplinas: item.dados.totalDisciplinas,
        decisaoFinal: delib?.decisao || (ehAprovadoAntes ? 'Aprovado (Homologado)' : 'Pendente')
      };
    });
    exportarPautaJuriExcel({
      escola,
      classe: comissaoAtiva?.classe || 'Geral',
      anoLectivo: comissaoAtiva?.anoLectivo || escola.anoLectivoActivo || '',
      itens
    });
    notificar('Pauta geral em Excel (.xlsx) descarregada com médias exatas!');
  };

  // Salvar Deliberação Individual
  const handleSalvarDeliberacao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comissaoAtiva || !analiseSelecionada) return;

    const conf = JuryEngine.verificarConflitoInteresse(
      membroAtualInfo || {
        usuarioId: currentUser.id,
        nome: currentUser.nomeCompleto,
        email: currentUser.email,
        funcao: 'Membro'
      },
      analiseSelecionada.aluno,
      atribuicoes
    );

    const pareceresExistentes = comissaoAtiva.deliberacoes?.[analiseSelecionada.aluno.id]?.pareceres || [];
    const parecerTextoFinal =
      meuParecerTexto.trim() ||
      `Deliberação registada (${formatarRotuloDecisao(delibDecisao)}) conforme análise colegial.`;

    const novoParecer = {
      membroId: currentUser.id,
      membroNome: currentUser.nomeCompleto,
      funcao: funcaoNaComissao,
      parecer: parecerTextoFinal,
      dataHora: new Date().toISOString()
    };

    const pareceresAtualizados = [
      ...pareceresExistentes.filter((p) => p.membroId !== currentUser.id),
      novoParecer
    ];

    const novaDeliberacao: DeliberacaoAlunoJuri = {
      alunoId: analiseSelecionada.aluno.id,
      alunoNome: analiseSelecionada.aluno.nomeCompleto,
      decisao: delibDecisao,
      justificativa:
        delibJustificativa.trim() ||
        'Deliberado pelo Júri em conformidade com os critérios homologados.',
      observacoes: delibObservacoes.trim(),
      pareceres: pareceresAtualizados,
      deliberadoPor: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
      dataHora: new Date().toISOString(),
      conflitoInteresseDetectado: conf.temConflito,
      professoresResponsaveisConflito: analiseSelecionada.professoresConflito,
      criteriosCumpridosIds: analiseSelecionada.criteriosCumpridos.map((c) => c.criterio.id),
      explicacaoResultado: analiseSelecionada.criteriosCumpridos.flatMap((c) => c.explicacao),
      notasAlteradas: comissaoAtiva.deliberacoes?.[analiseSelecionada.aluno.id]?.notasAlteradas,
      consensoPercentual: pareceresAtualizados.length >= 2 ? 100 : conf.temConflito ? 50 : 100
    };

    const comissaoAtualizada: ComissaoJuri = {
      ...comissaoAtiva,
      deliberacoes: {
        ...(comissaoAtiva.deliberacoes || {}),
        [analiseSelecionada.aluno.id]: novaDeliberacao
      }
    };

    onSalvarComissao(comissaoAtualizada);
    dbService.salvarDeliberacaoJuri(comissaoAtiva.id, novaDeliberacao);
    setMeuParecerTexto('');
    notificar(`Deliberação gravada com sucesso para ${analiseSelecionada.aluno.nomeCompleto}!`);
  };

  // Ação rápida de deliberação individual (usada em Por Disciplina / Por Turma)
  const aplicarDeliberacaoRapida = (
    item: AnaliseAlunoJuri,
    decisao: DecisaoDeliberacaoJuri,
    justificativa: string
  ) => {
    if (!comissaoAtiva) return;
    const conf = JuryEngine.verificarConflitoInteresse(
      membroAtualInfo || {
        usuarioId: currentUser.id,
        nome: currentUser.nomeCompleto,
        email: currentUser.email,
        funcao: 'Membro'
      },
      item.aluno,
      atribuicoes
    );
    if (conf.temConflito && (comissaoAtiva.deliberacoes?.[item.aluno.id]?.pareceres?.length || 0) === 0) {
      notificarErro(
        `${item.aluno.nomeCompleto} possui conflito de interesse consigo (${conf.aviso}). Abra a ficha para deliberação colegial.`
      );
      setAlunoSelecionadoId(item.aluno.id);
      setSubAba('analise');
      return;
    }

    const delibAnterior = comissaoAtiva.deliberacoes?.[item.aluno.id];
    const pareceresAtualizados = [
      ...(delibAnterior?.pareceres || []).filter((p) => p.membroId !== currentUser.id),
      {
        membroId: currentUser.id,
        membroNome: currentUser.nomeCompleto,
        funcao: funcaoNaComissao,
        parecer: justificativa,
        dataHora: new Date().toISOString()
      }
    ];

    const novaDelib: DeliberacaoAlunoJuri = {
      alunoId: item.aluno.id,
      alunoNome: item.aluno.nomeCompleto,
      decisao,
      justificativa,
      observacoes: delibAnterior?.observacoes || '',
      pareceres: pareceresAtualizados,
      deliberadoPor: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
      dataHora: new Date().toISOString(),
      conflitoInteresseDetectado: conf.temConflito,
      professoresResponsaveisConflito: item.professoresConflito,
      criteriosCumpridosIds: item.criteriosCumpridos.map((c) => c.criterio.id),
      explicacaoResultado: item.criteriosCumpridos.flatMap((c) => c.explicacao),
      notasAlteradas: delibAnterior?.notasAlteradas,
      consensoPercentual: 100
    };

    const comissaoAtualizada: ComissaoJuri = {
      ...comissaoAtiva,
      deliberacoes: {
        ...(comissaoAtiva.deliberacoes || {}),
        [item.aluno.id]: novaDelib
      }
    };
    onSalvarComissao(comissaoAtualizada);
    dbService.salvarDeliberacaoJuri(comissaoAtiva.id, novaDelib);
    notificar(`${item.aluno.nomeCompleto}: ${formatarRotuloDecisao(decisao)} registado.`);
  };

  // Deliberação em Lote (por Critério ou por Turma) respeitando conflito de interesses
  const executarDeliberacaoEmLote = (
    itensAlvo: AnaliseAlunoJuri[],
    decisao: DecisaoDeliberacaoJuri,
    justificativa: string,
    apenasPendentes = true
  ) => {
    if (!comissaoAtiva) return;
    const candidatos = itensAlvo.filter((a) => !apenasPendentes || !comissaoAtiva.deliberacoes?.[a.aluno.id]);
    if (candidatos.length === 0) {
      notificarErro('Não existem alunos pendentes neste grupo para deliberação em lote.');
      return;
    }

    const novasDeliberacoes: Record<string, DeliberacaoAlunoJuri> = {
      ...(comissaoAtiva.deliberacoes || {})
    };
    let aplicados = 0;
    let ignoradosConflito = 0;

    candidatos.forEach((item) => {
      const conf = JuryEngine.verificarConflitoInteresse(
        membroAtualInfo || {
          usuarioId: currentUser.id,
          nome: currentUser.nomeCompleto,
          email: currentUser.email,
          funcao: 'Membro'
        },
        item.aluno,
        atribuicoes
      );

      const delibAnt = novasDeliberacoes[item.aluno.id];
      const pareceresUnicos = (delibAnt?.pareceres || []).filter((p) => p.membroId !== currentUser.id);
      if (conf.temConflito && pareceresUnicos.length === 0) {
        ignoradosConflito++;
        return;
      }

      const pareceres = [
        ...pareceresUnicos,
        {
          membroId: currentUser.id,
          membroNome: currentUser.nomeCompleto,
          funcao: funcaoNaComissao,
          parecer: `${justificativa} (Deliberação em Lote)`,
          dataHora: new Date().toISOString()
        }
      ];

      const novaDelib: DeliberacaoAlunoJuri = {
        alunoId: item.aluno.id,
        alunoNome: item.aluno.nomeCompleto,
        decisao,
        justificativa,
        observacoes: delibAnt?.observacoes || '',
        pareceres,
        deliberadoPor: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
        dataHora: new Date().toISOString(),
        conflitoInteresseDetectado: conf.temConflito,
        professoresResponsaveisConflito: item.professoresConflito,
        criteriosCumpridosIds: item.criteriosCumpridos.map((c) => c.criterio.id),
        explicacaoResultado: item.criteriosCumpridos.flatMap((c) => c.explicacao),
        notasAlteradas: delibAnt?.notasAlteradas,
        consensoPercentual: 100
      };
      novasDeliberacoes[item.aluno.id] = novaDelib;
      dbService.salvarDeliberacaoJuri(comissaoAtiva.id, novaDelib);
      aplicados++;
    });

    if (aplicados > 0) {
      onSalvarComissao({ ...comissaoAtiva, deliberacoes: novasDeliberacoes });
    }
    if (ignoradosConflito > 0) {
      notificar(
        `${aplicados} aluno(s) deliberados como ${formatarRotuloDecisao(decisao)}. ${ignoradosConflito} aluno(s) ignorados por conflito de interesse individual (exigem parecer conjunto).`
      );
    } else {
      notificar(`${aplicados} aluno(s) deliberados em lote como ${formatarRotuloDecisao(decisao)}!`);
    }
  };

  // Abrir Modal Critério (Novo ou Edição)
  const handleAbrirModalCriterio = (criterioExistente?: CriterioJuri) => {
    if (criterioExistente) {
      const cond0 = criterioExistente.condicoes?.[0];
      setCriterioEditandoId(criterioExistente.id);
      setCritCodigo(criterioExistente.codigo);
      setCritNome(criterioExistente.nome);
      setCritDescricao(criterioExistente.descricao || '');
      setCritFinalidade(criterioExistente.finalidade);
      setCritNivelEscopo(criterioExistente.nivelEscopo || 'Todos');
      setCritRegimeEscopo(criterioExistente.regimeClasseEscopo || 'Todas');
      setCritCondCampo(cond0?.campo || 'percentagem');
      setCritCondOperador(cond0?.operador || '>=');
      setCritCondMin(cond0?.valorMin ?? regimePedagogicoAtivo.notaMinimaAprovacao);
      setCritCondMax(cond0?.valorMax ?? regimePedagogicoAtivo.escalaMax);
      setCritCondDisc(cond0?.disciplinaNome || disciplinasEscopoComissao[0] || 'Matemática');
      setCritCondLogico(cond0?.operadorLogico || 'E');
      if (criterioExistente.acaoNota) {
        setCritUsarAcaoNota(true);
        setCritAcaoTipo(criterioExistente.acaoNota.tipo);
        setCritAcaoAplicarEm(criterioExistente.acaoNota.aplicarEm || 'TODAS_NEGATIVAS');
        setCritAcaoNotaAlvo(criterioExistente.acaoNota.notaMinimaAlvo);
        setCritAcaoTolerancia(criterioExistente.acaoNota.toleranciaAbaixo);
        setCritAcaoIncremento(criterioExistente.acaoNota.incrementoPontos ?? 1);
        setCritAcaoMaxDiscs(criterioExistente.acaoNota.maxDisciplinasBeneficiadas ?? 2);
        setCritAcaoFreqMin(criterioExistente.acaoNota.exigirFrequenciaMinima ?? 75);
        setCritDisciplinasObrigPositivas(criterioExistente.acaoNota.disciplinasObrigatoriasPositivas || []);
        setCritMaxNegativasAdmissiveis(criterioExistente.acaoNota.maxNegativasAdmissiveis ?? 2);
        setCritBonusAcimaMinima(criterioExistente.acaoNota.bonusAcimaMinima ?? 0);
        setCritAjusteProporcionalAprovados(Boolean(criterioExistente.acaoNota.ajusteProporcionalAprovados));
        setCritMaxBonusProporcional(criterioExistente.acaoNota.maxBonusProporcional ?? 1);
      } else {
        setCritUsarAcaoNota(false);
        setCritAcaoNotaAlvo(regimePedagogicoAtivo.notaMinimaAprovacao);
        setCritAcaoTolerancia(regimePedagogicoAtivo.nivel === 'Primario' ? 1.5 : 2);
        setCritAcaoIncremento(1);
        setCritAcaoMaxDiscs(2);
        setCritAcaoFreqMin(75);
        setCritDisciplinasObrigPositivas([]);
        setCritMaxNegativasAdmissiveis(regimePedagogicoAtivo.maxNegativasAdmissiveis);
        setCritBonusAcimaMinima(0);
        setCritAjusteProporcionalAprovados(false);
        setCritMaxBonusProporcional(regimePedagogicoAtivo.nivel === 'Primario' ? 0.5 : 1);
      }
      setCritSalvarNaBiblioteca(false);
    } else {
      setCriterioEditandoId(null);
      setCritCodigo(`Critério 0${(comissaoAtiva?.criterios?.length || 0) + 1}`);
      setCritNome('');
      setCritDescricao('');
      setCritFinalidade('Recurso');
      setCritNivelEscopo(regimePedagogicoAtivo.nivel);
      setCritRegimeEscopo(regimePedagogicoAtivo.ehClasseFinal ? 'Final' : 'NaoFinal');
      setCritCondCampo('disciplinas_negativas');
      setCritCondOperador('<=');
      setCritCondMin(0);
      setCritCondMax(regimePedagogicoAtivo.maxNegativasAdmissiveis);
      setCritCondDisc(disciplinasEscopoComissao[0] || 'Matemática');
      setCritCondLogico('E');
      setCritUsarAcaoNota(false);
      setCritAcaoTipo('ARREDONDAR_PARA_MINIMA');
      setCritAcaoAplicarEm('TODAS_NEGATIVAS');
      setCritAcaoNotaAlvo(regimePedagogicoAtivo.notaMinimaAprovacao);
      setCritAcaoTolerancia(regimePedagogicoAtivo.nivel === 'Primario' ? 1.5 : 2);
      setCritAcaoIncremento(1);
      setCritAcaoMaxDiscs(2);
      setCritAcaoFreqMin(75);
      setCritDisciplinasObrigPositivas([]);
      setCritMaxNegativasAdmissiveis(regimePedagogicoAtivo.maxNegativasAdmissiveis);
      setCritBonusAcimaMinima(0);
      setCritAjusteProporcionalAprovados(true);
      setCritMaxBonusProporcional(regimePedagogicoAtivo.nivel === 'Primario' ? 0.5 : 1);
      setCritSalvarNaBiblioteca(false);
    }
    setModalCriterioAberto(true);
  };

  // Salvar Novo Critério ou Edição
  const handleCriarOuEditarCriterio = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comissaoAtiva || !critNome.trim()) return;

    const condicao: CondicaoCriterio = {
      id: `cnd-${Date.now()}`,
      campo: critCondCampo,
      operador: critCondOperador,
      valorMin: critCondOperador === '<=' ? undefined : Number(critCondMin),
      valorMax: critCondOperador === '>=' ? undefined : Number(critCondMax),
      disciplinaNome: critCondCampo === 'disciplina_especifica' ? critCondDisc : undefined,
      operadorLogico: critCondLogico
    };
    if (critCondOperador === '==') {
      condicao.valorMin = Number(critCondMin);
      condicao.valorMax = undefined;
    }

    const acaoNotaCfg: AcaoNotaCriterioJuri | undefined = critUsarAcaoNota
      ? {
          tipo: critAcaoTipo,
          aplicarEm: critAcaoAplicarEm,
          notaMinimaAlvo: Number(critAcaoNotaAlvo),
          toleranciaAbaixo: Number(critAcaoTolerancia),
          incrementoPontos: critAcaoTipo === 'SOMAR_PONTOS' ? Number(critAcaoIncremento) : undefined,
          maxDisciplinasBeneficiadas: Number(critAcaoMaxDiscs) > 0 ? Number(critAcaoMaxDiscs) : undefined,
          exigirFrequenciaMinima: Number(critAcaoFreqMin) > 0 ? Number(critAcaoFreqMin) : undefined,
          disciplinasObrigatoriasPositivas: critDisciplinasObrigPositivas.length > 0 ? critDisciplinasObrigPositivas : undefined,
          maxNegativasAdmissiveis: Number(critMaxNegativasAdmissiveis) > 0 ? Number(critMaxNegativasAdmissiveis) : undefined,
          bonusAcimaMinima: Math.max(0, Math.min(2, Number(critBonusAcimaMinima || 0))),
          ajusteProporcionalAprovados: Boolean(critAjusteProporcionalAprovados),
          maxBonusProporcional: Number(critMaxBonusProporcional) > 0 ? Number(critMaxBonusProporcional) : 1
        }
      : undefined;

    const criteriosAtuais = comissaoAtiva.criterios || [];
    let novosCriterios: CriterioJuri[];
    let criterioSalvoObj: CriterioJuri;

    if (criterioEditandoId) {
      criterioSalvoObj = {
        ...(criteriosAtuais.find((c) => c.id === criterioEditandoId) as CriterioJuri),
        codigo: critCodigo.trim(),
        nome: critNome.trim(),
        descricao: critDescricao.trim(),
        finalidade: critFinalidade,
        nivelEscopo: critNivelEscopo,
        regimeClasseEscopo: critRegimeEscopo,
        condicoes: [condicao, ...(criteriosAtuais.find((c) => c.id === criterioEditandoId)?.condicoes.slice(1) || [])],
        acaoNota: acaoNotaCfg
      };
      novosCriterios = criteriosAtuais.map((c) => (c.id === criterioEditandoId ? criterioSalvoObj : c));
    } else {
      criterioSalvoObj = {
        id: `crit-${Date.now()}`,
        codigo: critCodigo.trim(),
        nome: critNome.trim(),
        descricao: critDescricao.trim(),
        finalidade: critFinalidade,
        nivelEscopo: critNivelEscopo,
        regimeClasseEscopo: critRegimeEscopo,
        condicoes: [condicao],
        acaoNota: acaoNotaCfg,
        ativo: true,
        origemPersonalizada: true
      };
      novosCriterios = [...criteriosAtuais, criterioSalvoObj];
    }

    if (critSalvarNaBiblioteca) {
      const regraLib: RegraJuriPersonalizada = {
        id: `reg-lib-${Date.now()}`,
        escolaId: escola.id,
        criadaPor: currentUser.nomeCompleto,
        criadaEm: new Date().toISOString(),
        criterio: { ...criterioSalvoObj, origemPersonalizada: true }
      };
      dbService.salvarRegraJuriPersonalizada(regraLib);
      setRegrasBibliotecaTick((v) => v + 1);
    }

    const comissaoAtualizada: ComissaoJuri = {
      ...comissaoAtiva,
      criterios: novosCriterios
    };

    onSalvarComissao(comissaoAtualizada);
    dbService.salvarJuri(comissaoAtualizada);
    setModalCriterioAberto(false);
    setCriterioEditandoId(null);
    setCritNome('');
    setCritDescricao('');
    notificar(
      criterioEditandoId
        ? `Critério "${critNome.trim()}" atualizado com sucesso!`
        : `Critério "${critNome.trim()}" homologado com sucesso!`
    );
  };

  const handleAbrirSimulacaoCriterios = (criterioIdEspecifico?: string) => {
    if (!comissaoAtiva) return;
    const props = JuryEngine.simularAplicacaoCriterioNotas(comissaoAtiva, analisesAlunos, criterioIdEspecifico);
    if (props.length === 0) {
      notificarErro(
        'Nenhum estudante elegível para melhoria ou arredondamento automático de notas segundo os critérios configurados com Ação em Notas.'
      );
      return;
    }
    const sel: Record<string, boolean> = {};
    props.forEach((p) => {
      sel[`${p.alunoId}::${p.disciplinaId}`] = true;
    });
    setPropostasSimulacao(props);
    setChavesSelecionadasSimulacao(sel);
    setAbaSimulacao('todas');
    setModalSimulacaoNotas(true);
  };

  const handleAdicionarRegraDaBiblioteca = (criterioTemplate: CriterioJuri) => {
    if (!comissaoAtiva || !ehPresidente) return;
    const count = (comissaoAtiva.criterios || []).length + 1;
    const clone: CriterioJuri = {
      ...criterioTemplate,
      id: `crit-lib-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      codigo: criterioTemplate.codigo?.startsWith('R')
        ? `${criterioTemplate.codigo}`
        : `Critério ${String(count).padStart(2, '0')}`,
      ativo: true,
      condicoes: (criterioTemplate.condicoes || []).map((c, idx) => ({ ...c, id: `c-${Date.now()}-${idx}` })),
      acaoNota: criterioTemplate.acaoNota ? { ...criterioTemplate.acaoNota } : undefined
    };
    const comissaoAtualizada: ComissaoJuri = {
      ...comissaoAtiva,
      criterios: [...(comissaoAtiva.criterios || []), clone]
    };
    onSalvarComissao(comissaoAtualizada);
    dbService.salvarJuri(comissaoAtualizada);
    notificar(`Regra "${clone.nome}" adicionada à comissão!`);
  };

  const handleRemoverRegraBibliotecaEscola = (id: string) => {
    dbService.excluirRegraJuriPersonalizada(id);
    setRegrasBibliotecaTick((v) => v + 1);
    notificar('Regra removida da biblioteca da escola.');
  };

  const handleAplicarPropostasSelecionadas = () => {
    if (!comissaoAtiva) return;
    const selecionadas = propostasSimulacao.filter((p) => chavesSelecionadasSimulacao[`${p.alunoId}::${p.disciplinaId}`]);
    if (selecionadas.length === 0) {
      notificarErro('Selecione pelo menos um ajuste de nota para aplicar.');
      return;
    }

    const novasDelibMap: Record<string, DeliberacaoAlunoJuri> = { ...(comissaoAtiva.deliberacoes || {}) };
    const agoraIso = new Date().toISOString();
    const alteracoesLog: ItemAlteracaoNotaJuriLog[] = [];
    const alunosBenefSet = new Set<string>();
    const alunosPropSet = new Set<string>();

    selecionadas.forEach((prop) => {
      const tipoAj = prop.tipoAjuste || 'REGRA_APROVACAO';
      if (tipoAj === 'AJUSTE_PROPORCIONAL_JUSTICA') alunosPropSet.add(prop.alunoId);
      else alunosBenefSet.add(prop.alunoId);

      const alteracao: NotaAlteradaJuri = {
        disciplinaId: prop.disciplinaId,
        disciplinaNome: prop.disciplinaNome,
        notaAnterior: prop.notaAntes,
        novaNota: prop.notaDepois,
        motivo: prop.motivo,
        alteradoPor: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
        dataHora: agoraIso,
        tipoAjuste: tipoAj,
        criterioCodigo: prop.criterioCodigo
      };
      dbService.salvarNotaAlteradaJuri(comissaoAtiva.id, prop.alunoId, alteracao);

      alteracoesLog.push({
        alunoId: prop.alunoId,
        alunoNome: prop.alunoNome,
        disciplinaId: prop.disciplinaId,
        disciplinaNome: prop.disciplinaNome,
        notaAnterior: prop.notaAntes,
        novaNota: prop.notaDepois,
        tipoAjuste: tipoAj,
        criterioCodigo: prop.criterioCodigo,
        motivo: prop.motivo
      });

      const delibAnt = novasDelibMap[prop.alunoId];
      const notasAlts = [
        ...(delibAnt?.notasAlteradas?.filter((n) => n.disciplinaId !== prop.disciplinaId) || []),
        alteracao
      ];
      const pareceres = [
        ...(delibAnt?.pareceres || []).filter((par) => par.membroId !== currentUser.id),
        {
          membroId: currentUser.id,
          membroNome: currentUser.nomeCompleto,
          funcao: funcaoNaComissao,
          parecer: prop.motivo,
          dataHora: agoraIso
        }
      ];
      novasDelibMap[prop.alunoId] = {
        alunoId: prop.alunoId,
        alunoNome: prop.alunoNome,
        decisao: delibAnt?.decisao || prop.novaDecisaoSugerida,
        justificativa: delibAnt?.justificativa || prop.motivo,
        observacoes: delibAnt?.observacoes || '',
        pareceres,
        deliberadoPor: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
        dataHora: agoraIso,
        conflitoInteresseDetectado: delibAnt?.conflitoInteresseDetectado,
        professoresResponsaveisConflito: delibAnt?.professoresResponsaveisConflito,
        criteriosCumpridosIds: Array.from(new Set([...(delibAnt?.criteriosCumpridosIds || []), prop.criterioId])),
        explicacaoResultado: delibAnt?.explicacaoResultado || [],
        notasAlteradas: notasAlts,
        consensoPercentual: 100
      };
    });

    const primeiroCrit = selecionadas[0];
    const critObj = (comissaoAtiva.criterios || []).find((c) => c.id === primeiroCrit?.criterioId);
    const novoLog: AcaoJuriLog = {
      id: `log-juri-${Date.now()}`,
      dataHora: agoraIso,
      usuarioId: currentUser.id,
      usuarioNome: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
      tipoAcao: 'APLICACAO_REGRA',
      criterioId: primeiroCrit?.criterioId,
      criterioCodigo: primeiroCrit?.criterioCodigo,
      criterioNome: critObj?.nome || primeiroCrit?.criterioNome || 'Execução de Regras',
      resumo: `${alunosBenefSet.size} beneficiado(s) pela regra, ${alunosPropSet.size} com ajuste proporcional de justiça`,
      bonusAcimaMinima: critObj?.acaoNota?.bonusAcimaMinima,
      ajusteProporcionalAplicado: alunosPropSet.size > 0,
      totalAlunosBeneficiadosRegra: alunosBenefSet.size,
      totalAlunosAjusteProporcional: alunosPropSet.size,
      totalNotasAlteradas: selecionadas.length,
      alteracoes: alteracoesLog
    };

    const historicoAtual = Array.isArray(comissaoAtiva.historicoAcoes) ? comissaoAtiva.historicoAcoes : [];
    const juriAtualizado: ComissaoJuri = {
      ...comissaoAtiva,
      deliberacoes: novasDelibMap,
      historicoAcoes: [novoLog, ...historicoAtual].slice(0, 300)
    };
    onSalvarComissao(juriAtualizado);
    dbService.salvarJuri(juriAtualizado);
    setModalSimulacaoNotas(false);
    notificar(
      `${selecionadas.length} ajuste(s) aplicado(s) na Pauta Geral (${alunosBenefSet.size} por regra, ${alunosPropSet.size} proporcional de justiça)!`
    );
  };

  const handleRemoverCriterio = (criterioId: string) => {
    if (!comissaoAtiva || !ehPresidente) return;
    setConfirmDialog({
      titulo: 'Remover Critério Deliberativo',
      descricao: 'Tem a certeza de que deseja remover este critério da Comissão de Júri?',
      acaoTexto: 'Remover Critério',
      perigoso: true,
      onConfirm: () => {
        const comissaoAtualizada: ComissaoJuri = {
          ...comissaoAtiva,
          criterios: (comissaoAtiva.criterios || []).filter((c) => c.id !== criterioId)
        };
        onSalvarComissao(comissaoAtualizada);
        dbService.salvarJuri(comissaoAtualizada);
        setConfirmDialog(null);
        notificar('Critério removido com sucesso.');
      }
    });
  };

  const handleAdicionarCriterioPreset = (
    tipo:
      | 'menos_3_negativas'
      | 'lingua_portuguesa_positiva'
      | 'matematica_positiva'
      | 'media_geral_9_5'
      | 'frequencia_75'
      | 'arredondar_negativas_proximas'
      | 'bonificacao_nota_baixa'
  ) => {
    if (!comissaoAtiva || !ehPresidente) return;

    let novo: CriterioJuri;
    const count = (comissaoAtiva.criterios || []).length + 1;
    const codigoStr = `Critério ${String(count).padStart(2, '0')}`;
    const ehPrim = regimePedagogicoAtivo.nivel === 'Primario';
    const minApr = regimePedagogicoAtivo.notaMinimaAprovacao; // 5 ou 10
    const mediaCompensacao = ehPrim ? 4.5 : 9.5;
    const tolNeg = ehPrim ? 1.5 : 2;
    const maxNegs = regimePedagogicoAtivo.maxNegativasAdmissiveis;

    if (tipo === 'menos_3_negativas') {
      novo = {
        id: `crit-preset-${Date.now()}`,
        codigo: codigoStr,
        nome: `Até ${maxNegs} Disciplina(s) Negativa(s) (${regimePedagogicoAtivo.ehClasseFinal ? 'Exame / Recurso' : 'Transição'})`,
        descricao: `Alunos do ${regimePedagogicoAtivo.rotuloNivel} com até ${maxNegs} negativa(s) admitem deliberação de recurso ou recuperação.`,
        finalidade: 'Recurso',
        nivelEscopo: regimePedagogicoAtivo.nivel,
        regimeClasseEscopo: regimePedagogicoAtivo.ehClasseFinal ? 'Final' : 'NaoFinal',
        condicoes: [
          { id: `c-${Date.now()}-1`, campo: 'disciplinas_negativas', operador: '<=', valorMax: maxNegs, operadorLogico: 'E' }
        ],
        ativo: true
      };
    } else if (tipo === 'lingua_portuguesa_positiva') {
      novo = {
        id: `crit-preset-${Date.now()}`,
        codigo: codigoStr,
        nome: `Positiva em Língua Portuguesa (>= ${minApr}v)`,
        descricao: `Condição nuclear: nota efetiva em Língua Portuguesa igual ou superior a ${minApr} valores.`,
        finalidade: 'Aprovacao',
        nivelEscopo: regimePedagogicoAtivo.nivel,
        condicoes: [
          {
            id: `c-${Date.now()}-2`,
            campo: 'disciplina_especifica',
            operador: '>=',
            valorMin: minApr,
            disciplinaNome: 'Língua Portuguesa',
            operadorLogico: 'E'
          }
        ],
        ativo: true
      };
    } else if (tipo === 'matematica_positiva') {
      novo = {
        id: `crit-preset-${Date.now()}`,
        codigo: codigoStr,
        nome: `Positiva em Matemática (>= ${minApr}v)`,
        descricao: `Condição técnica: nota efetiva em Matemática igual ou superior a ${minApr} valores.`,
        finalidade: 'Aprovacao',
        nivelEscopo: regimePedagogicoAtivo.nivel,
        condicoes: [
          {
            id: `c-${Date.now()}-3`,
            campo: 'disciplina_especifica',
            operador: '>=',
            valorMin: minApr,
            disciplinaNome: 'Matemática',
            operadorLogico: 'E'
          }
        ],
        ativo: true
      };
    } else if (tipo === 'frequencia_75') {
      novo = {
        id: `crit-preset-${Date.now()}`,
        codigo: codigoStr,
        nome: 'Assiduidade Regular (>= 75%)',
        descricao: 'Estudantes com frequência mínima regulamentar de 75% nas chamadas registadas.',
        finalidade: 'Recurso',
        condicoes: [
          { id: `c-${Date.now()}-5`, campo: 'frequencia', operador: '>=', valorMin: 75, operadorLogico: 'E' }
        ],
        ativo: true
      };
    } else if (tipo === 'arredondar_negativas_proximas') {
      novo = {
        id: `crit-preset-${Date.now()}`,
        codigo: codigoStr,
        nome: `Compensação MED: Arredondar até ${maxNegs} Negativa(s) Próxima(s) para ${minApr}v`,
        descricao: `Eleva para ${minApr}v as negativas entre ${(minApr - tolNeg).toFixed(1)}v e ${(minApr - 0.1).toFixed(1)}v (máx. ${maxNegs} disciplina(s)) em alunos com média >= ${mediaCompensacao}v e assiduidade >= 75%.`,
        finalidade: 'Aprovacao',
        nivelEscopo: regimePedagogicoAtivo.nivel,
        regimeClasseEscopo: regimePedagogicoAtivo.ehClasseFinal ? 'Final' : 'NaoFinal',
        condicoes: [
          { id: `c-${Date.now()}-6a`, campo: 'disciplinas_negativas', operador: 'between', valorMin: 1, valorMax: maxNegs, operadorLogico: 'E' },
          { id: `c-${Date.now()}-6b`, campo: 'media', operador: '>=', valorMin: mediaCompensacao, operadorLogico: 'E' }
        ],
        acaoNota: {
          tipo: 'ARREDONDAR_PARA_MINIMA',
          aplicarEm: 'TODAS_NEGATIVAS',
          notaMinimaAlvo: minApr,
          toleranciaAbaixo: tolNeg,
          maxDisciplinasBeneficiadas: maxNegs,
          exigirFrequenciaMinima: 75
        },
        ativo: true
      };
    } else if (tipo === 'bonificacao_nota_baixa') {
      const bonif = ehPrim ? 0.5 : 1;
      const teto = ehPrim ? 6 : 12;
      novo = {
        id: `crit-preset-${Date.now()}`,
        codigo: codigoStr,
        nome: `Melhoria Colegial de Notas Baixas (+${bonif}v até ${teto}v)`,
        descricao: `Adiciona +${bonif}v em negativas ou positivas baixas para estudantes com assiduidade >= 75%.`,
        finalidade: 'Aprovacao',
        nivelEscopo: regimePedagogicoAtivo.nivel,
        condicoes: [
          { id: `c-${Date.now()}-7a`, campo: 'frequencia', operador: '>=', valorMin: 75, operadorLogico: 'E' }
        ],
        acaoNota: {
          tipo: 'SOMAR_PONTOS',
          aplicarEm: 'AMBAS',
          notaMinimaAlvo: teto,
          toleranciaAbaixo: ehPrim ? 3 : 5,
          incrementoPontos: bonif,
          maxDisciplinasBeneficiadas: 2,
          exigirFrequenciaMinima: 75
        },
        ativo: true
      };
    } else {
      novo = {
        id: `crit-preset-${Date.now()}`,
        codigo: codigoStr,
        nome: `Média Geral Superior ou Igual a ${mediaCompensacao} Valores`,
        descricao: 'Aproveitamento geral elegível para deliberação colegial de aprovação por compensação.',
        finalidade: 'Aprovacao',
        nivelEscopo: regimePedagogicoAtivo.nivel,
        condicoes: [
          { id: `c-${Date.now()}-4`, campo: 'media', operador: '>=', valorMin: mediaCompensacao, operadorLogico: 'E' }
        ],
        ativo: true
      };
    }

    const comissaoAtualizada: ComissaoJuri = {
      ...comissaoAtiva,
      criterios: [...(comissaoAtiva.criterios || []), novo]
    };
    onSalvarComissao(comissaoAtualizada);
    dbService.salvarJuri(comissaoAtualizada);
    notificar(`Regra deliberativa "${novo.nome}" adicionada com sucesso!`);
  };

  // Edição de Comissão
  const handleAbrirEditarComissao = (c: ComissaoJuri) => {
    setComissaoSendoEditada(c);
    setEditComNome(c.nomeJuri);
    setEditComSessao(c.numeroSessao || '');
    setEditComClasse(c.classe);
    setEditComCurso(c.curso || 'Geral');
    setEditComPeriodo(c.periodo || 'IIIº Trimestre / Exames');
    setEditComDataInicio(c.dataInicio || new Date().toISOString().split('T')[0]);
    setEditComDataFim(c.dataEncerramento || c.dataFim || '');
    setEditComPresidenteId(c.presidenteId || c.membros?.find((m) => m.funcao === 'Presidente')?.usuarioId || '');
    setEditComVogal1Id(
      c.vogal1Id ||
        c.membros?.find((m) => (m.funcao as string) === '1º Vogal' || (m.funcao as string) === '1° Vogal')?.usuarioId ||
        c.membros?.filter((m) => (m.funcao as string) === 'Membro' || (m.funcao as string) === 'Vogal')[0]?.usuarioId ||
        ''
    );
    setEditComVogal2Id(
      c.vogal2Id ||
        c.membros?.find((m) => (m.funcao as string) === '2º Vogal' || (m.funcao as string) === '2° Vogal')?.usuarioId ||
        c.membros?.filter((m) => (m.funcao as string) === 'Membro' || (m.funcao as string) === 'Vogal')[1]?.usuarioId ||
        ''
    );
    setEditComSecretarioId(c.secretarioId || c.membros?.find((m) => m.funcao === 'Secretario')?.usuarioId || '');
    setEditComMembrosIds(c.membros?.filter((m) => m.funcao === 'Membro').map((m) => m.usuarioId) || []);
    setEditComTurmasIds(c.turmasIds || []);
    setEditComFinalidade(c.finalidade || 'Homologação de notas finais, recurso e exame');
    setModalEditarComissao(true);
  };

  const handleSalvarEdicaoComissao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comissaoSendoEditada || !editComNome.trim()) return;

    const membros: MembroComissaoJuri[] = [];
    const pres = funcionarios.find((f) => f.id === editComPresidenteId);
    if (pres) {
      membros.push({
        usuarioId: pres.id,
        nome: pres.nomeCompleto,
        email: pres.email,
        funcao: 'Presidente',
        cargoOriginal: pres.cargo
      });
    }

    const vog1 = funcionarios.find((f) => f.id === editComVogal1Id);
    if (vog1) {
      membros.push({
        usuarioId: vog1.id,
        nome: vog1.nomeCompleto,
        email: vog1.email,
        funcao: '1º Vogal',
        cargoOriginal: vog1.cargo,
        ehProfessor: vog1.ehProfessor
      });
    }

    const vog2 = funcionarios.find((f) => f.id === editComVogal2Id);
    if (vog2) {
      membros.push({
        usuarioId: vog2.id,
        nome: vog2.nomeCompleto,
        email: vog2.email,
        funcao: '2º Vogal',
        cargoOriginal: vog2.cargo,
        ehProfessor: vog2.ehProfessor
      });
    }

    const sec = funcionarios.find((f) => f.id === editComSecretarioId);
    if (sec) {
      membros.push({
        usuarioId: sec.id,
        nome: sec.nomeCompleto,
        email: sec.email,
        funcao: 'Secretario',
        cargoOriginal: sec.cargo
      });
    }

    editComMembrosIds.forEach((mId) => {
      const f = funcionarios.find((func) => func.id === mId);
      if (f && f.id !== editComPresidenteId && f.id !== editComVogal1Id && f.id !== editComVogal2Id && f.id !== editComSecretarioId) {
        membros.push({
          usuarioId: f.id,
          nome: f.nomeCompleto,
          email: f.email,
          funcao: 'Membro',
          cargoOriginal: f.cargo,
          ehProfessor: f.ehProfessor
        });
      }
    });

    const atualizada: ComissaoJuri = {
      ...comissaoSendoEditada,
      nomeJuri: editComNome.trim(),
      numeroSessao: editComSessao.trim(),
      classe: editComClasse,
      curso: editComCurso,
      turmasIds: editComTurmasIds.length > 0 ? editComTurmasIds : turmas.map((t) => t.id),
      periodo: editComPeriodo,
      dataInicio: editComDataInicio,
      dataEncerramento: editComDataFim,
      finalidade: editComFinalidade,
      presidenteId: editComPresidenteId,
      vogal1Id: editComVogal1Id,
      vogal2Id: editComVogal2Id,
      secretarioId: editComSecretarioId,
      membros
    };

    onSalvarComissao(atualizada);
    dbService.salvarJuri(atualizada);
    setModalEditarComissao(false);
    notificar(`Comissão de Júri "${atualizada.nomeJuri}" atualizada com sucesso!`);
  };

  const handleEliminarComissaoLocal = (comissaoId: string, nome: string) => {
    setConfirmDialog({
      titulo: 'Eliminar Comissão de Júri',
      descricao: `ATENÇÃO: Deseja realmente eliminar a comissão de júri "${nome}"? Esta operação excluirá permanentemente a comissão do sistema.`,
      acaoTexto: 'Eliminar Comissão',
      perigoso: true,
      onConfirm: () => {
        if (onEliminarComissao) {
          onEliminarComissao(comissaoId);
        } else {
          dbService.excluirJuri(comissaoId);
        }
        if (comissaoIdAtiva === comissaoId) {
          const restantes = comissoes.filter((c) => c.id !== comissaoId);
          setComissaoIdAtiva(restantes[0]?.id || '');
        }
        setConfirmDialog(null);
        notificar(`Comissão "${nome}" eliminada com sucesso.`);
      }
    });
  };

  // Abrir Modal de Alteração de Nota na Pauta (usando exatamente o motor do Júri, preservando 0!)
  const handleAbrirAlterarNota = (aluno: Aluno, discId?: string) => {
    setAlunoParaAlterarNota(aluno);
    const analiseAl = analisesAlunos.find((a) => a.aluno.id === aluno.id);
    const discDetalhada = discId
      ? analiseAl?.disciplinasDetalhadas.find(
          (d) => d.disciplinaId === discId || normalizarNomeDisc(d.disciplinaNome) === normalizarNomeDisc(disciplinas.find((x) => x.id === discId)?.nome)
        )
      : analiseAl?.disciplinasDetalhadas[0];

    const idResolvido = discId || discDetalhada?.disciplinaId || disciplinas[0]?.id || '';
    setDiscParaAlterarNotaId(idResolvido);
    const notaAtualVal = discDetalhada ? discDetalhada.notaEfetiva : 0;
    setNovaNotaJuri(notaAtualVal);
    setJustificativaAlteracaoNota('');
    setDecisaoAcompanhante('Aprovar');
    setModalAlterarNotaJuri(true);
  };

  const handleSalvarAlteracaoNota = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comissaoAtiva || !alunoParaAlterarNota) return;

    const analiseAl = analisesAlunos.find((a) => a.aluno.id === alunoParaAlterarNota.id);
    const discCatalogo = disciplinas.find((d) => d.id === discParaAlterarNotaId);
    const discDetalhada = analiseAl?.disciplinasDetalhadas.find(
      (d) => d.disciplinaId === discParaAlterarNotaId || (discCatalogo && normalizarNomeDisc(d.disciplinaNome) === normalizarNomeDisc(discCatalogo.nome))
    );
    const discNome = discCatalogo?.nome || discDetalhada?.disciplinaNome;
    if (!discNome) return;

    const notaAnterior = discDetalhada ? discDetalhada.notaEfetiva : 0;

    const alteracao: NotaAlteradaJuri = {
      disciplinaId: discParaAlterarNotaId || discDetalhada?.disciplinaId || discNome,
      disciplinaNome: discNome,
      notaAnterior,
      novaNota: Number(novaNotaJuri),
      motivo: justificativaAlteracaoNota.trim() || 'Ajuste deliberativo pelo Júri de Exames (MED Angola)',
      alteradoPor: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
      dataHora: new Date().toISOString()
    };

    dbService.salvarNotaAlteradaJuri(comissaoAtiva.id, alunoParaAlterarNota.id, alteracao);

    if (decisaoAcompanhante) {
      const delibAtual = comissaoAtiva.deliberacoes?.[alunoParaAlterarNota.id];
      const pareceres = [
        ...(delibAtual?.pareceres || []).filter((p) => p.membroId !== currentUser.id),
        {
          membroId: currentUser.id,
          membroNome: currentUser.nomeCompleto,
          funcao: funcaoNaComissao,
          parecer: alteracao.motivo,
          dataHora: new Date().toISOString()
        }
      ];
      const novaDelib: DeliberacaoAlunoJuri = {
        alunoId: alunoParaAlterarNota.id,
        alunoNome: alunoParaAlterarNota.nomeCompleto,
        decisao: decisaoAcompanhante === 'Manter' ? delibAtual?.decisao || 'Aprovar' : decisaoAcompanhante,
        justificativa:
          justificativaAlteracaoNota.trim() ||
          `Nota na disciplina ${discNome} alterada de ${notaAnterior} para ${novaNotaJuri} valores pelo Júri.`,
        observacoes: delibAtual?.observacoes || '',
        pareceres,
        deliberadoPor: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
        dataHora: new Date().toISOString(),
        conflitoInteresseDetectado: analiseAl?.temConflitoInteresse || false,
        professoresResponsaveisConflito: analiseAl?.professoresConflito || [],
        criteriosCumpridosIds: delibAtual?.criteriosCumpridosIds || [],
        explicacaoResultado: delibAtual?.explicacaoResultado || [],
        notasAlteradas: [
          ...(delibAtual?.notasAlteradas?.filter((n) => n.disciplinaId !== alteracao.disciplinaId) || []),
          alteracao
        ],
        consensoPercentual: 100
      };
      dbService.salvarDeliberacaoJuri(comissaoAtiva.id, novaDelib);
    }

    const jurisAtualizados = dbService.getJuris(escola.id, comissaoAtiva.anoLectivo || escola.anoLectivoActivo);
    const juriAtual = jurisAtualizados.find((j) => j.id === comissaoAtiva.id);
    if (juriAtual) {
      onSalvarComissao(juriAtual);
    }

    setModalAlterarNotaJuri(false);
    notificar(`Nota na disciplina ${discNome} ajustada de ${notaAnterior} para ${novaNotaJuri} valores.`);
  };

  // Validar e Encerrar Sessão
  const handleValidarResultados = () => {
    if (!comissaoAtiva) return;
    if (!ehPresidente) {
      notificarErro('Apenas o Presidente da Comissão de Júri possui autorização para validar os resultados finais.');
      return;
    }

    if (!checklistValidacao.podeValidar) {
      notificarErro(
        `Não é possível validar: Existem ${checklistValidacao.totalPendencias} pendências não resolvidas que impedem o encerramento.`
      );
      return;
    }

    setConfirmDialog({
      titulo: 'Homologar e Encerrar Sessão de Júri',
      descricao:
        'ATENÇÃO: A validação dos resultados homologa a Pauta Final de cada classe e turma, gera a Ata Oficial definitiva e bloqueia alterações comuns de notas nos registos escolares. Deseja prosseguir?',
      acaoTexto: 'Homologar e Encerrar',
      perigoso: false,
      onConfirm: () => {
        const ata = JuryEngine.gerarAtaOficial(comissaoAtiva, escola, analisesAlunos);

        const comissaoValidada: ComissaoJuri = {
          ...comissaoAtiva,
          estado: 'Validada' as EstadoSessaoJuri,
          validadaPor: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
          validadaEm: new Date().toISOString(),
          encerradaEm: new Date().toISOString(),
          bloqueada: true,
          pautaHomologada: true,
          pautaHomologadaEm: new Date().toISOString(),
          pautaHomologadaPor: `${currentUser.nomeCompleto} (${funcaoNaComissao})`,
          ata
        };

        onSalvarComissao(comissaoValidada);
        dbService.validarEEncerrarSessaoJuri(comissaoAtiva.id, currentUser.nomeCompleto, ata);
        setConfirmDialog(null);
        setSubAba('ata');
        notificar('Pauta Final Homologada com sucesso! A Ata Oficial foi lavrada.');
      }
    });
  };

  // Criar Nova Comissão
  const handleCriarNovaComissao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaComNome.trim()) return;

    const membros: MembroComissaoJuri[] = [];
    const pres = funcionarios.find((f) => f.id === novaComPresidenteId);
    if (pres) {
      membros.push({
        usuarioId: pres.id,
        nome: pres.nomeCompleto,
        email: pres.email,
        funcao: 'Presidente',
        cargoOriginal: pres.cargo
      });
    }

    const vog1 = funcionarios.find((f) => f.id === novaComVogal1Id);
    if (vog1) {
      membros.push({
        usuarioId: vog1.id,
        nome: vog1.nomeCompleto,
        email: vog1.email,
        funcao: '1º Vogal',
        cargoOriginal: vog1.cargo,
        ehProfessor: vog1.ehProfessor
      });
    }

    const vog2 = funcionarios.find((f) => f.id === novaComVogal2Id);
    if (vog2) {
      membros.push({
        usuarioId: vog2.id,
        nome: vog2.nomeCompleto,
        email: vog2.email,
        funcao: '2º Vogal',
        cargoOriginal: vog2.cargo,
        ehProfessor: vog2.ehProfessor
      });
    }

    const sec = funcionarios.find((f) => f.id === novaComSecretarioId);
    if (sec) {
      membros.push({
        usuarioId: sec.id,
        nome: sec.nomeCompleto,
        email: sec.email,
        funcao: 'Secretario',
        cargoOriginal: sec.cargo
      });
    }

    novaComMembrosIds.forEach((mId) => {
      const f = funcionarios.find((func) => func.id === mId);
      if (f && f.id !== novaComPresidenteId && f.id !== novaComVogal1Id && f.id !== novaComVogal2Id && f.id !== novaComSecretarioId) {
        membros.push({
          usuarioId: f.id,
          nome: f.nomeCompleto,
          email: f.email,
          funcao: 'Membro',
          cargoOriginal: f.cargo,
          ehProfessor: f.ehProfessor
        });
      }
    });

    const turmasClasse = turmas.filter((t) => t.classe === novaComClasse).map((t) => t.id);

    const nova: ComissaoJuri = {
      id: `juri-${Date.now()}`,
      escolaId: escola.id,
      nomeJuri: novaComNome.trim(),
      numeroSessao: novaComSessao.trim(),
      classe: novaComClasse,
      curso: novaComCurso,
      turmasIds: novaComTurmasIds.length > 0 ? novaComTurmasIds : turmasClasse.length > 0 ? turmasClasse : turmas.map((t) => t.id),
      anoLectivo: escola.anoLectivoActivo,
      periodo: novaComPeriodo,
      dataInicio: novaComDataInicio,
      dataEncerramento: novaComDataFim || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      finalidade: novaComFinalidade,
      estado: 'Aberta',
      presidenteId: novaComPresidenteId,
      vogal1Id: novaComVogal1Id,
      vogal2Id: novaComVogal2Id,
      secretarioId: novaComSecretarioId,
      membros,
      criterios: [
        {
          id: 'crit-padrao-01',
          codigo: 'Critério 01',
          nome: 'Admissão a Recurso (40% a 49% ou Até 2 Negativas)',
          descricao: 'Aproveitamento geral entre 40% e 49% ou até 2 negativas para exame de recurso',
          finalidade: 'Recurso',
          condicoes: [
            { id: 'c1', campo: 'percentagem', operador: 'between', valorMin: 40, valorMax: 49, operadorLogico: 'E' },
            { id: 'c2', campo: 'disciplinas_negativas', operador: '<=', valorMax: 2, operadorLogico: 'OU' }
          ],
          ativo: true
        }
      ],
      deliberacoes: {},
      ativa: true,
      criadaEm: new Date().toISOString(),
      criadaPor: currentUser.nomeCompleto
    };

    onSalvarComissao(nova);
    dbService.salvarJuri(nova);
    setComissaoIdAtiva(nova.id);
    setModalNovaComissao(false);
    notificar(`Comissão de Júri "${nova.nomeJuri}" criada com êxito!`);
  };

  const instrucaoPapel = useMemo(() => {
    if (ehPresidente) {
      return {
        titulo: 'Guia do Presidente da Comissão',
        resumo:
          'Parametrize os critérios oficiais, coordene a revisão por disciplina e por turma, garanta parecer conjunto nos conflitos de interesse e homologue a Ata Oficial.'
      };
    }
    if (ehSecretario) {
      return {
        titulo: 'Guia do Secretário da Comissão',
        resumo:
          'Audite a completude das notas e assiduidade por turma, registe deliberações e pareceres técnicos nos casos de fronteira e valide o texto da Ata Oficial.'
      };
    }
    return {
      titulo: 'Guia do Vogal / Membro do Júri',
      resumo:
        'Analise as disciplinas críticas e os dossiês individuais dos estudantes, emita parecer técnico independente e assegure quórum colegial em casos de conflito.'
    };
  }, [ehPresidente, ehSecretario]);

  const disciplinaSelecionadaResumo = useMemo(
    () => resumosDisciplinas.find((d) => d.disciplinaId === disciplinaSelecionadaChave) || resumosDisciplinas[0] || null,
    [resumosDisciplinas, disciplinaSelecionadaChave]
  );

  // Linhas da Pauta por Disciplina para preenchimento de Exames, Recurso e Exame Especial
  const pautaDisciplinaExames = useMemo(() => {
    if (!disciplinaSelecionadaResumo || !comissaoAtiva) {
      return { linhas: [] as Array<any>, ehClasseFinal: false, escalaMax: 20 as 10 | 20, notaMinima: 10 };
    }
    const discId = disciplinaSelecionadaResumo.disciplinaId;
    const discNorm = normalizarNomeDisc(disciplinaSelecionadaResumo.disciplinaNome);
    const ehFinal = isClasseFinal(comissaoAtiva.classe);
    const escalaInfo = obterInformacaoEscala(comissaoAtiva.classe);
    const regras = dbService.obterRegrasMAC();
    const regra =
      regras.find((r) => r.escolaId === escola.id && (r.classe || '').toLowerCase() === (comissaoAtiva.classe || '').toLowerCase()) ||
      regras.find((r) => r.escolaId === escola.id) ||
      regras[0];
    const notaMin = regra?.notaMinimaAprovacao ?? escalaInfo.notaAprovacao;
    const notasArmazenadas = dbService.getNotasConsolidadas(escola.id, comissaoAtiva.anoLectivo);
    const mapaNotas = new Map<string, NotaTrimestralConsolidada>();
    [...notasConsolidadas, ...notasArmazenadas].forEach((n) => {
      if (n && n.id) mapaNotas.set(n.id, n);
    });
    const todasNotas = Array.from(mapaNotas.values());

    const alunosFiltradosEx = analisesAlunos
      .filter((a) => filtroTurmaPautaExame === 'todas' || a.aluno.turmaId === filtroTurmaPautaExame)
      .sort((a, b) => a.aluno.nomeCompleto.localeCompare(b.aluno.nomeCompleto, 'pt-AO'));

    const linhas = alunosFiltradosEx.map((analise, idx) => {
      const det = analise.disciplinasDetalhadas.find(
        (d) => d.disciplinaId === discId || normalizarNomeDisc(d.disciplinaNome) === discNorm
      );
      const recsAluno = todasNotas.filter(
        (n) =>
          n.alunoId === analise.aluno.id &&
          (n.disciplinaId === discId || (discNorm && normalizarNomeDisc(n.disciplinaNome) === discNorm))
      );
      const rec1List = recsAluno.filter((r) => extrairNumeroPeriodo(r.trimestre) === 1);
      const rec2List = recsAluno.filter((r) => extrairNumeroPeriodo(r.trimestre) === 2);
      const rec3List = recsAluno.filter((r) => extrairNumeroPeriodo(r.trimestre) === 3);
      const rec1 = rec1List.length > 0 ? mesclarRegistrosPeriodo(rec1List) : null;
      const rec2 = rec2List.length > 0 ? mesclarRegistrosPeriodo(rec2List) : null;
      const rec3 = rec3List.length > 0 ? mesclarRegistrosPeriodo(rec3List) : (recsAluno[recsAluno.length - 1] || null);
      const chave = `${analise.aluno.id}::${discId}`;
      const rasc = rascunhoExames[chave];

      const parseOpt = (raw: string | undefined, fallback?: number): number | undefined => {
        if (raw !== undefined) {
          const limpo = raw.trim().replace(',', '.');
          if (limpo === '') return undefined;
          const num = Number(limpo);
          if (Number.isFinite(num)) return Math.min(escalaInfo.escalaMaxima, Math.max(0, num));
          return undefined;
        }
        return toNotaNumber(fallback);
      };

      const exVal = parseOpt(rasc?.notaExame, rec3?.notaExame ?? recsAluno.map(r => toNotaNumber(r.notaExame)).find(v => v !== undefined));
      const recVal = parseOpt(rasc?.notaRecurso, rec3?.notaRecurso ?? recsAluno.map(r => toNotaNumber(r.notaRecurso)).find(v => v !== undefined));
      const espVal = parseOpt(rasc?.notaExameEspecial, rec3?.notaExameEspecial ?? recsAluno.map(r => toNotaNumber(r.notaExameEspecial)).find(v => v !== undefined));

      const mt1 = toNotaNumber(det?.mt1) ?? toNotaNumber(rec1?.mediaTrimestral) ?? null;
      const mt2 = toNotaNumber(det?.mt2) ?? toNotaNumber(rec2?.mediaTrimestral) ?? null;
      const mt3 = toNotaNumber(det?.mt3) ?? toNotaNumber(rec3?.mediaTrimestral) ?? null;
      const mfCalc = calcularMediaFinal3Trimestre(
        mt1,
        mt2,
        mt3,
        ehFinal ? exVal : undefined,
        regra,
        comissaoAtiva.classe,
        recVal,
        { notaExameEspecial: espVal }
      );
      const mfSemExame = calcularMediaFinal3Trimestre(mt1, mt2, mt3, undefined, regra, comissaoAtiva.classe).mediaFinal;
      const cfFinal = (() => {
        const base = mfCalc.mediaFinal;
        if (typeof espVal === 'number' && !isNaN(espVal) && espVal > base) return Math.round(espVal * 10) / 10;
        if (typeof recVal === 'number' && !isNaN(recVal) && recVal > base) return Math.round(recVal * 10) / 10;
        return Math.round(base * 10) / 10;
      })();

      const situacao =
        cfFinal >= notaMin
          ? 'Aprovado'
          : typeof recVal === 'number' && typeof espVal !== 'number'
            ? 'Especial'
            : typeof exVal === 'number' && !ehFinal
              ? 'Recurso'
              : cfFinal >= Math.max(notaMin - 2, escalaInfo.escalaMaxima === 10 ? 4 : 8)
                ? 'Recurso'
                : 'Não Aprovado';

      return {
        numero: idx + 1,
        chave,
        aluno: analise.aluno,
        turma: analise.turma,
        recBase: rec3,
        mac: rec3?.mac,
        npp: rec3?.npp,
        npt: rec3?.npt ?? rec3?.provaTrimestral,
        mt1,
        mt2,
        mt3,
        mf: mfSemExame,
        exameInput: rasc?.notaExame !== undefined ? rasc.notaExame : (typeof rec3?.notaExame === 'number' ? String(rec3.notaExame) : ''),
        recursoInput: rasc?.notaRecurso !== undefined ? rasc.notaRecurso : (typeof rec3?.notaRecurso === 'number' ? String(rec3.notaRecurso) : ''),
        especialInput: rasc?.notaExameEspecial !== undefined ? rasc.notaExameEspecial : (typeof rec3?.notaExameEspecial === 'number' ? String(rec3.notaExameEspecial) : ''),
        exVal,
        recVal,
        espVal,
        cfFinal,
        situacao,
        alterado: rasc !== undefined
      };
    });

    return { linhas, ehClasseFinal: ehFinal, escalaMax: escalaInfo.escalaMaxima, notaMinima: notaMin };
  }, [disciplinaSelecionadaResumo, comissaoAtiva, escola.id, notasConsolidadas, analisesAlunos, filtroTurmaPautaExame, rascunhoExames, versaoNotasExames]);

  const handleAlterarCampoExame = (chave: string, campo: 'notaExame' | 'notaRecurso' | 'notaExameEspecial', valor: string) => {
    setRascunhoExames((prev) => ({
      ...prev,
      [chave]: {
        ...(prev[chave] || {}),
        [campo]: valor
      }
    }));
  };

  const handleGuardarPautaExamesDisciplina = () => {
    if (!comissaoAtiva || !disciplinaSelecionadaResumo) return;
    const alteradas = pautaDisciplinaExames.linhas.filter((l) => l.alterado);
    if (alteradas.length === 0) {
      setFeedbackPautaExame({ tipo: 'erro', texto: 'Nenhuma nota de exame, recurso ou exame especial foi modificada.' });
      setTimeout(() => setFeedbackPautaExame(null), 3500);
      return;
    }

    const itensLog: ItemAlteracaoNotaJuriLog[] = [];
    alteradas.forEach((linha) => {
      const recExistente = linha.recBase;
      const novaNotaCons: NotaTrimestralConsolidada = {
        id: recExistente?.id || `nc_juri_${comissaoAtiva.id}_${linha.aluno.id}_${disciplinaSelecionadaResumo.disciplinaId}_3`,
        escolaId: escola.id,
        alunoId: linha.aluno.id,
        turmaId: linha.turma?.id || linha.aluno.turmaId || '',
        disciplinaId: disciplinaSelecionadaResumo.disciplinaId,
        disciplinaNome: disciplinaSelecionadaResumo.disciplinaNome,
        trimestre: recExistente?.trimestre || '3',
        anoLectivo: comissaoAtiva.anoLectivo,
        mac: recExistente?.mac ?? 0,
        npp: recExistente?.npp,
        npt: recExistente?.npt ?? recExistente?.provaTrimestral,
        provaTrimestral: recExistente?.provaTrimestral ?? recExistente?.npt,
        mediaTrimestral: recExistente?.mediaTrimestral ?? linha.mf,
        notaFinal: linha.cfFinal,
        notaExame: linha.exVal,
        notaRecurso: linha.recVal,
        notaExameEspecial: linha.espVal,
        faltas: recExistente?.faltas ?? 0,
        validadaPelaDirecao: true,
        origemNota: 'Direcao',
        atualizadoEm: new Date().toISOString()
      };
      dbService.salvarNotaConsolidada(novaNotaCons);

      itensLog.push({
        alunoId: linha.aluno.id,
        alunoNome: linha.aluno.nomeCompleto,
        disciplinaId: disciplinaSelecionadaResumo.disciplinaId,
        disciplinaNome: disciplinaSelecionadaResumo.disciplinaNome,
        notaAnterior: recExistente?.notaFinal ?? linha.mf,
        novaNota: linha.cfFinal,
        tipoAjuste: 'MANUAL',
        criterioCodigo: 'EXAME',
        motivo: `Lançamento em Pauta de Exames (${[
          linha.exVal !== undefined ? `Exame: ${linha.exVal}` : null,
          linha.recVal !== undefined ? `Recurso: ${linha.recVal}` : null,
          linha.espVal !== undefined ? `Especial: ${linha.espVal}` : null
        ].filter(Boolean).join(' • ') || 'Limpeza'})`
      });
    });

    const novoLog: AcaoJuriLog = {
      id: `log_exame_${Date.now()}`,
      dataHora: new Date().toISOString(),
      usuarioId: currentUser.id,
      usuarioNome: currentUser.nomeCompleto,
      tipoAcao: 'AJUSTE_MANUAL',
      criterioCodigo: 'EXAME',
      criterioNome: `Pauta de Exames — ${disciplinaSelecionadaResumo.disciplinaNome}`,
      resumo: `Lançamento de notas de Exame, Recurso e/ou Exame Especial em ${disciplinaSelecionadaResumo.disciplinaNome} para ${alteradas.length} estudante(s).`,
      totalAlunosBeneficiadosRegra: alteradas.length,
      totalAlunosAjusteProporcional: 0,
      totalNotasAlteradas: alteradas.length,
      alteracoes: itensLog
    };
    dbService.registrarAcaoJuriLog(comissaoAtiva.id, novoLog);
    const historicoAtual = Array.isArray(comissaoAtiva.historicoAcoes) ? comissaoAtiva.historicoAcoes : [];
    onSalvarComissao({
      ...comissaoAtiva,
      historicoAcoes: [novoLog, ...historicoAtual].slice(0, 300)
    });

    setRascunhoExames({});
    setVersaoNotasExames((v) => v + 1);
    setFeedbackPautaExame({
      tipo: 'sucesso',
      texto: `${alteradas.length} registo(s) da pauta de ${disciplinaSelecionadaResumo.disciplinaNome} guardado(s) e atualizado(s) com sucesso.`
    });
    setTimeout(() => setFeedbackPautaExame(null), 4500);
  };

  const handleExportarPautaExamesPdf = () => {
    if (!comissaoAtiva || !disciplinaSelecionadaResumo) return;
    exportarPautaExamesDisciplinaPdf({
      comissao: comissaoAtiva,
      escola,
      disciplinaNome: disciplinaSelecionadaResumo.disciplinaNome,
      ehClasseFinal: pautaDisciplinaExames.ehClasseFinal,
      notaMinima: pautaDisciplinaExames.notaMinima,
      insigniaUrl: configSistema.insigniaNacionalUrl,
      linhas: pautaDisciplinaExames.linhas.map((l) => ({
        numero: l.numero,
        nomeCompleto: l.aluno.nomeCompleto,
        turmaNome: l.turma?.nome || '—',
        mac: typeof l.mac === 'number' ? l.mac.toFixed(1) : '—',
        npp: typeof l.npp === 'number' ? l.npp.toFixed(1) : '—',
        npt: typeof l.npt === 'number' ? l.npt.toFixed(1) : '—',
        mt1: typeof l.mt1 === 'number' ? l.mt1.toFixed(1) : '—',
        mt2: typeof l.mt2 === 'number' ? l.mt2.toFixed(1) : '—',
        mt3: typeof l.mt3 === 'number' ? l.mt3.toFixed(1) : '—',
        mf: l.mf.toFixed(1),
        exame: l.exameInput || '—',
        recurso: l.recursoInput || '—',
        exameEspecial: l.especialInput || '—',
        cf: l.cfFinal.toFixed(1),
        situacao: l.situacao
      }))
    });
  };

  // Renderização unificada do Dossiê Completo + Deliberação Colegial ("Por Aluno" e alias "deliberacao")
  const renderDossieAlunoUnificado = (focarDeliberacao = false) => {
    if (!analiseSelecionada) {
      return (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-8 text-center text-xs text-gray-500 dark:text-slate-400">
          Nenhum estudante encontrado nesta comissão ou filtro atual.
        </div>
      );
    }

    const delibAtual = comissaoAtiva?.deliberacoes?.[analiseSelecionada.aluno.id];
    const escalaAl = obterInformacaoEscala(analiseSelecionada.turma?.classe, analiseSelecionada.turma?.nivelEnsino);

    return (
      <div className="space-y-5">
        {/* Barra Superior de Navegação Rápida entre Alunos */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={irParaAlunoAnterior}
              className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>

            <select
              value={analiseSelecionada.aluno.id}
              onChange={(e) => setAlunoSelecionadoId(e.target.value)}
              className="text-xs px-3 py-1.5 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 font-bold text-gray-900 dark:text-white max-w-xs"
            >
              {listaNavegacaoAlunos.map((a, idx) => {
                const temDelib = Boolean(comissaoAtiva?.deliberacoes?.[a.aluno.id]);
                return (
                  <option key={a.aluno.id} value={a.aluno.id}>
                    {idx + 1}. {a.aluno.nomeCompleto} ({a.turma?.nome || 'Turma'}) {temDelib ? '[Deliberado]' : '[Pendente]'}
                  </option>
                );
              })}
            </select>

            <button
              type="button"
              onClick={irParaProximoAluno}
              className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <span>Próximo</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-gray-500 dark:text-slate-400">
              {indiceAlunoAtual >= 0 ? indiceAlunoAtual + 1 : 1} / {listaNavegacaoAlunos.length}
            </span>
            <button
              type="button"
              onClick={irParaProximoPendente}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Próximo Pendente ({estatisticas.pendentes})</span>
            </button>
          </div>
        </div>

        {/* Cartão Principal do Aluno */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-6 shadow-xs space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-4 gap-4">
            <div className="flex items-center space-x-4">
              {analiseSelecionada.aluno.fotoUrl && analiseSelecionada.aluno.fotoUrl.trim() !== '' ? (
                <img
                  src={analiseSelecionada.aluno.fotoUrl}
                  alt={analiseSelecionada.aluno.nomeCompleto}
                  className="w-16 h-16 rounded-xl object-cover border-2 border-indigo-600 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 flex items-center justify-center font-black text-xl shrink-0">
                  {analiseSelecionada.aluno.nomeCompleto.substring(0, 2).toUpperCase()}
                </div>
              )}
              <div className="space-y-1">
                <h3 className="text-lg font-black text-gray-900 dark:text-white">
                  {analiseSelecionada.aluno.nomeCompleto}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
                  <span>
                    Proc. <strong>{analiseSelecionada.aluno.numeroProcesso || analiseSelecionada.aluno.codigoMatricula}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Turma: <strong>{analiseSelecionada.turma?.nome}</strong> ({analiseSelecionada.turma?.classe})
                  </span>
                  <span>•</span>
                  <span>
                    Curso: <strong>{analiseSelecionada.turma?.curso || 'Geral'}</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Indicadores Rápidos do Aluno */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-gray-500 dark:text-slate-400 block">Média Geral</span>
                <span className={`text-base font-black tabular-nums ${
                  analiseSelecionada.dados.mediaGeral >= escalaAl.notaAprovacao ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                }`}>
                  {analiseSelecionada.dados.mediaGeral.toFixed(1)} / {escalaAl.escalaMaxima}
                </span>
              </div>
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-gray-500 dark:text-slate-400 block">Pos. / Neg.</span>
                <span className="text-base font-black tabular-nums text-gray-900 dark:text-white">
                  <span className="text-emerald-700 dark:text-emerald-400">{analiseSelecionada.dados.disciplinasPositivas}</span>
                  {' / '}
                  <span className="text-red-700 dark:text-red-400">{analiseSelecionada.dados.disciplinasNegativas}</span>
                </span>
              </div>
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-gray-500 dark:text-slate-400 block">Assiduidade</span>
                <span className={`text-base font-black tabular-nums ${
                  analiseSelecionada.dados.frequenciaPercentual >= 75 ? 'text-indigo-700 dark:text-indigo-300' : 'text-red-700 dark:text-red-400'
                }`}>
                  {analiseSelecionada.dados.frequenciaPercentual}%
                </span>
                <span className="text-[9px] text-gray-500 dark:text-slate-400 block">
                  {analiseSelecionada.dados.totalChamadas > 0
                    ? `${analiseSelecionada.dados.faltasInjustificadas} F. Inj.`
                    : 'Sem chamadas'}
                </span>
              </div>
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-gray-500 dark:text-slate-400 block">Estado Júri</span>
                <span className="text-xs font-black text-indigo-800 dark:text-indigo-300 block mt-0.5">
                  {delibAtual ? formatarRotuloDecisao(delibAtual.decisao) : 'Pendente'}
                </span>
              </div>
            </div>
          </div>

          {/* Alerta de Conflito de Interesse */}
          {analiseSelecionada.temConflitoInteresse && (
            <div className="p-4 bg-purple-50 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-700 rounded-xl text-xs text-purple-900 dark:text-purple-100 flex items-start space-x-3">
              <ShieldAlert className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-black">Situação de Conflito de Interesse Identificada:</h4>
                <p>
                  O estudante é lecionado por membro(s) deste Júri:{' '}
                  <strong>{analiseSelecionada.professoresConflito.join(', ')}</strong>.
                </p>
                <p className="text-[11px] opacity-85">
                  Conforme normas do MED, decisões sobre este estudante exigem pelo menos 2 pareceres colegiais de membros distintos antes da homologação.
                </p>
              </div>
            </div>
          )}

          {/* Explicação Automática dos Critérios */}
          <div className="p-4 bg-blue-50/70 dark:bg-slate-800/70 border border-blue-200 dark:border-slate-700 rounded-xl space-y-3">
            <h4 className="text-xs font-black text-blue-950 dark:text-blue-200 uppercase tracking-wider flex items-center space-x-1.5">
              <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Enquadramento nos Critérios da Comissão ({analiseSelecionada.situacaoPrevia})</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <span className="font-bold text-emerald-800 dark:text-emerald-400 block text-[11px] uppercase">
                  Critérios Cumpridos:
                </span>
                {analiseSelecionada.criteriosCumpridos.length === 0 ? (
                  <p className="text-gray-500 dark:text-slate-400 italic text-[11px]">
                    Nenhum critério específico satisfeito.
                  </p>
                ) : (
                  analiseSelecionada.criteriosCumpridos.map((c, i) => (
                    <div key={i} className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-emerald-900 dark:text-emerald-100 space-y-1">
                      <span className="font-bold block">{c.criterio.codigo}: {c.criterio.nome}</span>
                      {c.explicacao.map((exp, eIdx) => (
                        <div key={eIdx} className="text-[11px] flex items-center gap-1">
                          <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>{exp}</span>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-1.5">
                <span className="font-bold text-red-800 dark:text-red-400 block text-[11px] uppercase">
                  Condições Não Cumpridas:
                </span>
                {analiseSelecionada.criteriosNaoCumpridos.length === 0 ? (
                  <p className="text-emerald-700 dark:text-emerald-400 font-semibold text-[11px]">
                    Todas as condições parametrizadas foram satisfeitas.
                  </p>
                ) : (
                  analiseSelecionada.criteriosNaoCumpridos.map((c, i) => (
                    <div key={i} className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg text-red-900 dark:text-red-100 space-y-1">
                      <span className="font-bold block">{c.criterio.codigo}: {c.criterio.nome}</span>
                      {c.condicoesNaoCumpridas.map((nExp, nIdx) => (
                        <div key={nIdx} className="text-[11px] flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 text-red-600 shrink-0" />
                          <span>{nExp}</span>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Quadro Detalhado por Disciplina (Exato com Missing = 0) */}
          {!focarDeliberacao && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wider">
                  Quadro Disciplinar Completo (Notas Ausentes = 0 Valores)
                </h4>
                {analiseSelecionada.dados.disciplinasEmFalta > 0 && (
                  <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    {analiseSelecionada.dados.disciplinasEmFalta} disciplina(s) sem lançamento contabilizadas como 0
                  </span>
                )}
              </div>
              <div className="border border-gray-200 dark:border-slate-700 rounded-xl overflow-x-auto shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 dark:bg-slate-800 text-gray-700 dark:text-slate-300 text-[10px] font-black uppercase border-b dark:border-slate-700">
                    <tr>
                      <th className="p-2.5">Disciplina</th>
                      <th className="p-2.5 text-center">MT1</th>
                      <th className="p-2.5 text-center">MT2</th>
                      <th className="p-2.5 text-center">MT3</th>
                      <th className="p-2.5 text-center">Exame</th>
                      <th className="p-2.5 text-center">Nota Efetiva</th>
                      <th className="p-2.5 text-center">Situação</th>
                      <th className="p-2.5 text-right">Ajuste de Pauta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                    {analiseSelecionada.disciplinasDetalhadas.map((dDet: AnaliseDisciplinaAlunoJuri) => {
                      const altJuri = delibAtual?.notasAlteradas?.find(
                        (na) => na.disciplinaId === dDet.disciplinaId || normalizarNomeDisc(na.disciplinaNome) === normalizarNomeDisc(dDet.disciplinaNome)
                      );
                      return (
                        <tr key={dDet.disciplinaId} className="hover:bg-gray-50 dark:hover:bg-slate-800/60">
                          <td className="p-2.5 font-bold text-gray-900 dark:text-white">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{dDet.disciplinaNome}</span>
                              {dDet.emFalta && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-700">
                                  Ausente (0)
                                </span>
                              )}
                              {altJuri && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[9px] font-black bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-700"
                                  title={`Ajustada de ${altJuri.notaAnterior} para ${altJuri.novaNota} por ${altJuri.alteradoPor}. Motivo: ${altJuri.motivo}`}
                                >
                                  Ajustada pelo Júri ({altJuri.notaAnterior} → {altJuri.novaNota})
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-2.5 text-center font-mono tabular-nums">{dDet.mt1 !== null ? dDet.mt1 : '—'}</td>
                          <td className="p-2.5 text-center font-mono tabular-nums">{dDet.mt2 !== null ? dDet.mt2 : '—'}</td>
                          <td className="p-2.5 text-center font-mono tabular-nums">{dDet.mt3 !== null ? dDet.mt3 : '—'}</td>
                          <td className="p-2.5 text-center font-mono tabular-nums">{dDet.exame !== null ? dDet.exame : '—'}</td>
                          <td className="p-2.5 text-center font-mono tabular-nums font-black text-sm">
                            <span className={dDet.positiva ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                              {dDet.notaEfetiva}
                            </span>
                          </td>
                          <td className="p-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              dDet.positiva
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                            }`}>
                              {dDet.positiva ? 'Positiva' : 'Negativa'}
                            </span>
                          </td>
                          <td className="p-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleAbrirAlterarNota(analiseSelecionada.aluno, dDet.disciplinaId)}
                              className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-700 rounded-lg cursor-pointer transition-colors"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Alterar Nota</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Pareceres Registados + Formulário de Deliberação Colegial */}
          <div className="pt-4 border-t border-gray-200 dark:border-slate-700 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <Gavel className="w-4 h-4 text-indigo-600" />
                <span>Pareceres dos Membros & Registo de Deliberação</span>
              </h4>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-lg">
                A deliberar como: <strong>{funcaoNaComissao}</strong>
              </span>
            </div>

            {delibAtual?.pareceres?.length ? (
              <div className="space-y-2">
                {delibAtual.pareceres.map((p, idx) => (
                  <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200">
                      <span>{p.membroNome} ({p.funcao})</span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(p.dataHora).toLocaleString('pt-AO')}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{p.parecer}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400 italic">Nenhum parecer formal registado ainda para este aluno.</p>
            )}

            <form onSubmit={handleSalvarDeliberacao} className="space-y-4 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Decisão Deliberada *</label>
                  <select
                    value={delibDecisao}
                    onChange={(e) => setDelibDecisao(e.target.value as DecisaoDeliberacaoJuri)}
                    className="w-full p-2.5 text-xs border border-gray-300 dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-indigo-950 dark:text-white focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="Aprovar">Aprovar (Transição / Conclusão Plena)</option>
                    <option value="Recurso">Admitir a Exame de Recurso</option>
                    <option value="Reavaliar">Reavaliar / Exame Extraordinário</option>
                    <option value="Nao_Aprovar">Não Aprovar (Retenção Escolar)</option>
                    <option value="Aguardar_Informacao">Aguardar Documentação / Correção</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">O Seu Parecer Técnico</label>
                  <input
                    type="text"
                    value={meuParecerTexto}
                    onChange={(e) => setMeuParecerTexto(e.target.value)}
                    placeholder="Ex: Favorável à transição face ao cumprimento do Critério 01."
                    className="w-full p-2.5 text-xs border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">Justificativa Oficial da Deliberação *</label>
                <textarea
                  rows={2}
                  required
                  value={delibJustificativa}
                  onChange={(e) => setDelibJustificativa(e.target.value)}
                  placeholder="Fundamentação regulamentar e pedagógica da decisão adotada..."
                  className="w-full p-2.5 text-xs border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap justify-between items-center gap-2 pt-2">
                <span className="text-[11px] text-gray-500 dark:text-slate-400">
                  Sugestão do Motor MED: <strong className="text-indigo-700 dark:text-indigo-300">{formatarRotuloDecisao(analiseSelecionada.sugestaoAutomatica)}</strong>
                </span>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer transition-all flex items-center space-x-2"
                >
                  <Check className="w-4 h-4" />
                  <span>Gravar Deliberação e Parecer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* ========================================================================= */}
      {/* 1. CABEÇALHO DA COMISSÃO DE JÚRI & IDENTIFICAÇÃO DE SESSÃO TEMPORÁRIA     */}
      {/* ========================================================================= */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 rounded-2xl p-6 text-white shadow-xl border-2 border-indigo-500/40 relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 opacity-10 pointer-events-none">
          <Gavel className="w-80 h-80 text-white" />
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 bg-amber-500/20 border border-amber-400/40 text-amber-300 rounded-md text-xs font-black tracking-wide uppercase flex items-center space-x-1.5">
                <Scale className="w-3.5 h-3.5" />
                <span>Comissão de Júri • MED Angola</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${
                  comissaoAtiva?.estado === 'Validada' || comissaoAtiva?.estado === 'Encerrada'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : 'bg-blue-500/20 text-blue-300 border-blue-400/40'
                }`}
              >
                {comissaoAtiva?.estado || 'Aberta'}
              </span>
              {comissaoAtiva?.numeroSessao && (
                <span className="text-xs font-mono font-bold text-slate-300 bg-white/10 px-2 py-0.5 rounded">
                  {comissaoAtiva.numeroSessao}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                {comissaoAtiva?.nomeJuri || 'Comissão de Júri de Exame'}
              </h1>
              {comissoesVisiveis.length > 1 && (
                <select
                  value={comissaoAtiva?.id || ''}
                  onChange={(e) => setComissaoIdAtiva(e.target.value)}
                  className="bg-white/10 border border-white/25 rounded-lg px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                >
                  {comissoesVisiveis.map((c) => (
                    <option key={c.id} value={c.id} className="text-slate-900 bg-white">
                      {c.nomeJuri} ({c.classe})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <span className="flex items-center space-x-1.5">
                <Building2 className="w-4 h-4 text-amber-400" />
                <span>{escola.nomeOficial}</span>
              </span>
              <span>•</span>
              <span className="flex items-center space-x-1.5 bg-white/10 px-2.5 py-1 rounded-lg border border-white/20">
                <Calendar className="w-3.5 h-3.5 text-blue-400" />
                <span className="font-bold">Ano Letivo:</span>
                <select
                  value={filtroAnoJuri}
                  onChange={(e) => setFiltroAnoJuri(e.target.value)}
                  className="bg-transparent text-white font-black text-xs focus:outline-none cursor-pointer"
                >
                  {(() => {
                    const anosEscola = dbService.getAnosLectivos(escola.id);
                    if (anosEscola.length === 0) {
                      return (
                        <option value="" className="text-slate-900 bg-white">
                          Sem ano registado
                        </option>
                      );
                    }
                    return anosEscola.map((ano) => (
                      <option key={ano} value={ano} className="text-slate-900 bg-white">
                        {ano} {ano === escola.anoLectivoActivo ? '(Vigente)' : ''}
                      </option>
                    ));
                  })()}
                </select>
              </span>
              <span>•</span>
              <span className="flex items-center space-x-1.5">
                <Clock className="w-4 h-4 text-emerald-400" />
                <span>Período: {comissaoAtiva?.periodo || 'III Trimestre'} ({regimePeriodos})</span>
              </span>
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-xl p-3.5 flex items-center justify-between gap-4 text-xs">
            <div className="space-y-0.5">
              <span className="text-[10px] text-slate-300 uppercase font-bold tracking-wider block">
                Sessão Ativa na Comissão:
              </span>
              <div className="font-extrabold text-white text-sm">{currentUser.nomeCompleto}</div>
              <div className="flex items-center space-x-2">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                    ehPresidente
                      ? 'bg-amber-400 text-slate-950'
                      : ehSecretario
                        ? 'bg-blue-400 text-slate-950'
                        : 'bg-slate-300 text-slate-900'
                  }`}
                >
                  Função: {funcaoNaComissao}
                </span>
                <span className="text-[11px] text-slate-300">{currentUser.cargo || currentUser.role}</span>
              </div>
            </div>

            {onVoltarParaPainel && (
              <button
                type="button"
                onClick={onVoltarParaPainel}
                className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg text-xs font-bold transition-all flex items-center space-x-1 cursor-pointer shrink-0"
              >
                <ArrowRight className="w-3.5 h-3.5 rotate-180" />
                <span>Voltar</span>
              </button>
            )}
          </div>
        </div>

        {mensagemSucesso && (
          <div className="mt-4 p-3 bg-emerald-500/95 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-lg">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{mensagemSucesso}</span>
          </div>
        )}
        {mensagemErro && (
          <div className="mt-4 p-3 bg-rose-600 text-white rounded-xl text-xs font-bold flex items-center justify-between shadow-lg">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{mensagemErro}</span>
            </div>
            <button type="button" onClick={() => setMensagemErro(null)} className="text-white/80 hover:text-white font-black">
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Faixa de Enquadramento Pedagógico MED por Nível e Regime de Classe */}
      <div className="bg-indigo-50/90 dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-indigo-700 text-white">
              {regimePedagogicoAtivo.rotuloNivel}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                regimePedagogicoAtivo.ehClasseFinal
                  ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700'
                  : 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700'
              }`}
            >
              {regimePedagogicoAtivo.ehClasseFinal ? 'Classe Final (Exame)' : 'Classe Não Final (Transição)'}
            </span>
            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
              Escala 0–{regimePedagogicoAtivo.escalaMax}v • Mínima {regimePedagogicoAtivo.notaMinimaAprovacao}v
            </span>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300">{regimePedagogicoAtivo.regrasResumo}</p>
        </div>
        {ehPresidente && (
          <button
            type="button"
            onClick={() => handleAbrirSimulacaoCriterios()}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Simular Melhoria de Notas</span>
          </button>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 2. SUBABAS DOS 4 EIXOS DE TRABALHO + DOCUMENTAÇÃO OFICIAL                 */}
      {/* ========================================================================= */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-2 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'painel' as JurySubTab, label: 'Painel & Fluxo', icon: Scale, badge: `${analisesAlunos.length}` },
            { id: 'criterios' as JurySubTab, label: 'Por Critérios', icon: Sliders, badge: `${comissaoAtiva?.criterios?.length || 0}` },
            { id: 'disciplinas' as JurySubTab, label: 'Por Disciplina', icon: BookOpen, badge: `${resumosDisciplinas.length}` },
            { id: 'turmas' as JurySubTab, label: 'Por Turma', icon: Layers, badge: `${resumosTurmas.length}` },
            { id: 'analise' as JurySubTab, label: 'Por Aluno', icon: UserCheck, badge: `${estatisticas.analisados}/${estatisticas.total}` },
            { id: 'pauta_geral' as JurySubTab, label: 'Pauta Geral', icon: Award, badge: `${alunosAprovadosAntesDeliberacao.length} Apr.` },
            { id: 'validacao' as JurySubTab, label: 'Checklist & Validação', icon: ShieldCheck, badge: checklistValidacao.podeValidar ? 'Pronto' : `${checklistValidacao.totalPendencias}` },
            { id: 'ata' as JurySubTab, label: 'Ata Oficial', icon: FileCheck2 },
            { id: 'gestao_comissao' as JurySubTab, label: 'Comissões', icon: Users, badge: `${comissoesVisiveis.length}` },
            { id: 'auditoria' as JurySubTab, label: 'Auditoria', icon: Lock }
          ].map((tab) => {
            const Icon = tab.icon;
            const ativa = subAba === tab.id || (subAba === 'deliberacao' && tab.id === 'analise');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubAba(tab.id)}
                className={`flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  ativa
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-xs'
                    : 'text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className={`w-4 h-4 ${ativa ? 'text-amber-400' : 'text-gray-500 dark:text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md font-extrabold ${
                      ativa ? 'bg-amber-400 text-slate-950' : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ABA 1: PAINEL & ROTEIRO GUIADO DA COMISSÃO (4 ETAPAS)                     */}
      {/* ========================================================================= */}
      {subAba === 'painel' && (
        <div className="space-y-6">
          {/* Roteiro Operacional em 4 Etapas por Função */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200 dark:border-indigo-900/60 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-indigo-600" />
                  <span>{instrucaoPapel.titulo} — Fluxo de Trabalho em 4 Etapas</span>
                </h3>
                <p className="text-xs text-gray-600 dark:text-slate-400 mt-0.5">{instrucaoPapel.resumo}</p>
              </div>
              <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 shrink-0">
                Média Geral do Júri: {estatisticas.mediaGlobal.toFixed(1)} valores
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setSubAba('criterios')}
                className="text-left p-3.5 rounded-xl border border-gray-200 dark:border-slate-700 hover:border-indigo-500 bg-slate-50/70 dark:bg-slate-800/50 transition-all cursor-pointer space-y-1"
              >
                <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">Etapa 1 • Critérios</span>
                <p className="text-xs font-extrabold text-gray-900 dark:text-white">Definir & Aplicar Regras</p>
                <p className="text-[11px] text-gray-500 dark:text-slate-400">
                  {(comissaoAtiva?.criterios || []).length} critérios ativos • Deliberação em lote
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSubAba('disciplinas')}
                className="text-left p-3.5 rounded-xl border border-gray-200 dark:border-slate-700 hover:border-indigo-500 bg-slate-50/70 dark:bg-slate-800/50 transition-all cursor-pointer space-y-1"
              >
                <span className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400">Etapa 2 • Disciplina / Turma</span>
                <p className="text-xs font-extrabold text-gray-900 dark:text-white">Rever Áreas Críticas</p>
                <p className="text-[11px] text-gray-500 dark:text-slate-400">
                  {resumosDisciplinas.length} disciplinas • {resumosTurmas.length} turmas analisadas
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSubAba('analise')}
                className="text-left p-3.5 rounded-xl border border-gray-200 dark:border-slate-700 hover:border-indigo-500 bg-slate-50/70 dark:bg-slate-800/50 transition-all cursor-pointer space-y-1"
              >
                <span className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400">Etapa 3 • Por Aluno</span>
                <p className="text-xs font-extrabold text-gray-900 dark:text-white">Deliberar & Pareceres</p>
                <p className="text-[11px] text-gray-500 dark:text-slate-400">
                  {estatisticas.analisados}/{estatisticas.total} deliberados • {estatisticas.pendentes} pendentes
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSubAba(checklistValidacao.podeValidar ? 'ata' : 'validacao')}
                className="text-left p-3.5 rounded-xl border border-gray-200 dark:border-slate-700 hover:border-emerald-500 bg-slate-50/70 dark:bg-slate-800/50 transition-all cursor-pointer space-y-1"
              >
                <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400">Etapa 4 • Homologação</span>
                <p className="text-xs font-extrabold text-gray-900 dark:text-white">Checklist & Ata Oficial</p>
                <p className="text-[11px] text-gray-500 dark:text-slate-400">
                  {checklistValidacao.podeValidar ? 'Sessão apta a homologar' : `${checklistValidacao.totalPendencias} pendência(s) a sanar`}
                </p>
              </button>
            </div>
          </div>

          {/* Métricas do Painel */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-700 shadow-2xs">
              <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase block">Total Alunos</span>
              <span className="text-2xl font-black text-gray-900 dark:text-white tabular-nums">{estatisticas.total}</span>
              <span className="text-[10px] text-gray-500 dark:text-slate-400 block mt-0.5">Abrangidos no escopo</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-700 shadow-2xs">
              <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase block">Deliberados</span>
              <span className="text-2xl font-black text-blue-700 dark:text-blue-300 tabular-nums">{estatisticas.analisados}</span>
              <span className="text-[10px] text-blue-600 dark:text-blue-400 block mt-0.5">
                {Math.round((estatisticas.analisados / (estatisticas.total || 1)) * 100)}% concluídos
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-700 shadow-2xs">
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase block">Aprovados</span>
              <span className="text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">{estatisticas.aprovados}</span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block mt-0.5">
                {alunosAprovadosAntesDeliberacao.length} diretos na pauta
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-700 shadow-2xs">
              <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase block">Recurso</span>
              <span className="text-2xl font-black text-amber-700 dark:text-amber-300 tabular-nums">{estatisticas.recurso}</span>
              <span className="text-[10px] text-amber-600 dark:text-amber-400 block mt-0.5">Exame de recurso</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-700 shadow-2xs">
              <span className="text-[11px] font-bold text-red-600 dark:text-red-400 uppercase block">Não Aprovados</span>
              <span className="text-2xl font-black text-red-700 dark:text-red-300 tabular-nums">{estatisticas.reprovados}</span>
              <span className="text-[10px] text-red-600 dark:text-red-400 block mt-0.5">Sem transição</span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-700 shadow-2xs">
              <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 uppercase block">Conflitos</span>
              <span className="text-2xl font-black text-purple-700 dark:text-purple-300 tabular-nums">{estatisticas.comConflito}</span>
              <span className="text-[10px] text-purple-600 dark:text-purple-400 block mt-0.5">Exigem parecer conjunto</span>
            </div>
          </div>

          {/* Cruzamento Rápido por Critério */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Sliders className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">Motor Automático de Cruzamento por Critérios</h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Clique num critério para filtrar imediatamente a lista de estudantes abaixo
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {filtroCriterio !== 'todos' && (
                  <button
                    type="button"
                    onClick={() => setFiltroCriterio('todos')}
                    className="text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    Limpar Filtro
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubAba('criterios')}
                  className="text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 cursor-pointer"
                >
                  Gerir Critérios →
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(comissaoAtiva?.criterios || []).map((crit) => {
                const alunosQueCumprem = analisesAlunos.filter((a) =>
                  a.criteriosCumpridos.some((c) => c.criterio.id === crit.id)
                );

                return (
                  <div
                    key={crit.id}
                    onClick={() => setFiltroCriterio(filtroCriterio === crit.id ? 'todos' : crit.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                      filtroCriterio === crit.id
                        ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-600/20'
                        : 'border-gray-200 dark:border-slate-700 bg-gray-50/40 dark:bg-slate-800/40 hover:bg-gray-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-extrabold text-xs text-gray-900 dark:text-white">
                        {crit.codigo}: {crit.nome}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 shrink-0">
                        {crit.finalidade}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="text-gray-500 dark:text-slate-400">Alunos elegíveis:</span>
                      <span className="font-black text-indigo-700 dark:text-indigo-300 text-sm tabular-nums">
                        {alunosQueCumprem.length} alunos
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Barra de Filtros */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-700 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[200px]">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2" />
                <input
                  type="text"
                  placeholder="Pesquisar aluno por nome ou processo..."
                  value={buscaAluno}
                  onChange={(e) => setBuscaAluno(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-600 focus:outline-none"
                />
              </div>

              <select
                value={filtroTurma}
                onChange={(e) => setFiltroTurma(e.target.value)}
                className="text-xs p-1.5 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white font-medium"
              >
                <option value="todas">Todas as Turmas do Júri</option>
                {resumosTurmas.map((t) => (
                  <option key={t.turmaId} value={t.turmaId}>
                    {t.turmaNome} ({t.classe})
                  </option>
                ))}
              </select>

              <select
                value={filtroCriterio}
                onChange={(e) => setFiltroCriterio(e.target.value)}
                className="text-xs p-1.5 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white font-medium"
              >
                <option value="todos">Todos os Critérios</option>
                {comissaoAtiva?.criterios?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.codigo} ({c.finalidade})
                  </option>
                ))}
              </select>

              <select
                value={filtroDecisao}
                onChange={(e) => setFiltroDecisao(e.target.value)}
                className="text-xs p-1.5 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white font-medium"
              >
                <option value="todas">Todas as Situações</option>
                <option value="sem_deliberacao">Aguardando Deliberação</option>
                <option value="Aprovar">Aprovados</option>
                <option value="Recurso">Recurso / Recuperação</option>
                <option value="Nao_Aprovar">Não Aprovados</option>
              </select>
            </div>

            <div className="text-xs text-gray-500 dark:text-slate-400 font-bold tabular-nums">
              Exibindo <strong>{analisesFiltradas.length}</strong> de {analisesAlunos.length} estudantes
            </div>
          </div>

          {/* Tabela Oficial de Casos */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 uppercase text-[10px] font-black tracking-wider">
                  <tr>
                    <th className="p-3">N.º / Aluno</th>
                    <th className="p-3">Turma & Classe</th>
                    <th className="p-3 text-center">Média Exata</th>
                    <th className="p-3 text-center">Aprov. (%)</th>
                    <th className="p-3 text-center">Assiduidade</th>
                    <th className="p-3">Critérios Satisfeitos</th>
                    <th className="p-3 text-center">Conflito</th>
                    <th className="p-3 text-center">Deliberação</th>
                    <th className="p-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                  {analisesFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-gray-500 dark:text-slate-400">
                        Nenhum aluno encontrado para os filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    analisesFiltradas.map((item, idx) => {
                      const delib = comissaoAtiva?.deliberacoes?.[item.aluno.id];
                      const escala = obterInformacaoEscala(item.turma?.classe, item.turma?.nivelEnsino);
                      const aprovado = item.dadosCalculados.mediaGeral >= escala.notaAprovacao && item.dadosCalculados.disciplinasNegativas === 0;

                      return (
                        <tr key={item.aluno.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="p-3">
                            <div className="flex items-center space-x-2.5">
                              <span className="font-mono text-gray-400 font-bold text-[11px]">
                                {(idx + 1).toString().padStart(2, '0')}
                              </span>
                              <div>
                                <span className="font-bold text-gray-900 dark:text-white block">{item.aluno.nomeCompleto}</span>
                                <span className="text-[10px] font-mono text-gray-500 dark:text-slate-400">
                                  Proc. {item.aluno.numeroProcesso || item.aluno.codigoMatricula}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="p-3">
                            <span className="font-semibold text-gray-800 dark:text-slate-200 block">{item.turma?.nome || 'N/A'}</span>
                            <span className="text-[10px] text-gray-500 dark:text-slate-400">{item.turma?.classe} Classe</span>
                          </td>
                          <td className="p-3 text-center tabular-nums">
                            <span
                              className={`font-black text-xs px-2 py-0.5 rounded ${
                                aprovado ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300' : 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                              }`}
                            >
                              {item.dadosCalculados.mediaGeral.toFixed(1)} / {escala.escalaMaxima}
                            </span>
                          </td>
                          <td className="p-3 text-center font-bold text-gray-700 dark:text-slate-300 tabular-nums">
                            {item.dadosCalculados.percentagemAproveitamento}%
                          </td>
                          <td className="p-3 text-center font-bold text-gray-700 dark:text-slate-300 tabular-nums">
                            {item.dadosCalculados.frequenciaPercentual}%
                          </td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-1">
                              {item.criteriosCumpridos.length === 0 ? (
                                <span className="text-[10px] text-gray-400 italic">Nenhum</span>
                              ) : (
                                item.criteriosCumpridos.map((c) => (
                                  <span
                                    key={c.criterio.id}
                                    className="px-1.5 py-0.5 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-200 rounded text-[10px] font-bold"
                                    title={c.explicacao.join('\n')}
                                  >
                                    {c.criterio.codigo}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            {item.temConflitoInteresse ? (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-700"
                                title={item.professoresConflito.join(', ')}
                              >
                                <ShieldAlert className="w-3 h-3" />
                                <span>Conflito</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-gray-400 font-medium">Neutro</span>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            {delib ? (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  delib.decisao === 'Aprovar'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : delib.decisao === 'Recurso'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                      : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                                }`}
                              >
                                {formatarRotuloDecisao(delib.decisao)}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                Por Deliberar
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setAlunoSelecionadoId(item.aluno.id);
                                setSubAba('analise');
                              }}
                              className="px-2.5 py-1 text-xs font-bold text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-700 rounded-lg transition-colors cursor-pointer"
                            >
                              Analisar →
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 2: POR CRITÉRIOS (PARAMETRIZAÇÃO, PRÉ-VISUALIZAÇÃO & DELIB. EM LOTE)  */}
      {/* ========================================================================= */}
      {subAba === 'criterios' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
                <Sliders className="w-5 h-5 text-indigo-600" />
                <span>Trabalho por Critérios de Avaliação e Execução em Notas</span>
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Configure regras adaptadas ao nível ({regimePedagogicoAtivo.rotuloNivel}) e execute arredondamentos ou bonificações em negativas e notas baixas com auditoria Antes → Depois.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  comissaoAtiva &&
                  exportarRelatorioJuriPdf({
                    comissao: comissaoAtiva,
                    escola,
                    analises: analisesAlunos,
                    modo: 'sintese',
                    insigniaUrl: configSistema.insigniaNacionalUrl
                  })
                }
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Relatório Síntese</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  comissaoAtiva &&
                  exportarRelatorioJuriPdf({
                    comissao: comissaoAtiva,
                    escola,
                    analises: analisesAlunos,
                    modo: 'detalhado',
                    insigniaUrl: configSistema.insigniaNacionalUrl
                  })
                }
                className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Relatório Detalhado</span>
              </button>
              {ehPresidente && (
                <>
                  <button
                    type="button"
                    onClick={() => handleAbrirSimulacaoCriterios()}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Simular &amp; Aplicar às Notas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAbrirModalCriterio()}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Novo Critério Personalizado</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Presets Rápidos Adaptados ao Nível & Classe */}
          <div className="bg-indigo-50/70 dark:bg-slate-900 p-4 rounded-2xl border border-indigo-200/80 dark:border-slate-700 space-y-2.5">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <h4 className="text-xs font-black text-indigo-950 dark:text-white uppercase tracking-wider">
                Regras Rápidas MED ({regimePedagogicoAtivo.rotuloNivel} • Escala 0–{regimePedagogicoAtivo.escalaMax}v)
              </h4>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleAdicionarCriterioPreset('arredondar_negativas_proximas')}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Elevar Negativas Próximas para {regimePedagogicoAtivo.notaMinimaAprovacao}v</span>
              </button>
              <button
                type="button"
                onClick={() => handleAdicionarCriterioPreset('bonificacao_nota_baixa')}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 shadow-2xs"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Melhorar Notas Baixas (+{regimePedagogicoAtivo.nivel === 'Primario' ? '0.5' : '1'}v)</span>
              </button>
              <button
                type="button"
                onClick={() => handleAdicionarCriterioPreset('menos_3_negativas')}
                className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-indigo-900 dark:text-slate-200 border border-indigo-300 dark:border-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <TrendingDown className="w-3.5 h-3.5" />
                <span>Até {regimePedagogicoAtivo.maxNegativasAdmissiveis} Negativa(s) (Recurso)</span>
              </button>
              <button
                type="button"
                onClick={() => handleAdicionarCriterioPreset('lingua_portuguesa_positiva')}
                className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-emerald-900 dark:text-slate-200 border border-emerald-300 dark:border-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Positiva Língua Portuguesa (&gt;= {regimePedagogicoAtivo.notaMinimaAprovacao}v)</span>
              </button>
              <button
                type="button"
                onClick={() => handleAdicionarCriterioPreset('matematica_positiva')}
                className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-blue-600 hover:text-white text-blue-900 dark:text-slate-200 border border-blue-300 dark:border-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Positiva Matemática (&gt;= {regimePedagogicoAtivo.notaMinimaAprovacao}v)</span>
              </button>
              <button
                type="button"
                onClick={() => handleAdicionarCriterioPreset('media_geral_9_5')}
                className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-purple-600 hover:text-white text-purple-900 dark:text-slate-200 border border-purple-300 dark:border-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Média &gt;= {regimePedagogicoAtivo.nivel === 'Primario' ? '4.5' : '9.5'}v (Compensação)</span>
              </button>
              <button
                type="button"
                onClick={() => handleAdicionarCriterioPreset('frequencia_75')}
                className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-700 hover:text-white text-slate-900 dark:text-slate-200 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Assiduidade &gt;= 75%</span>
              </button>
            </div>
          </div>

          {/* Biblioteca Oficial de Regras Prontas (8 presets MED) + Regras Guardadas da Escola */}
          {ehPresidente && (() => {
            const bibliotecaPadrao = gerarBibliotecaRegrasPadraoJuri(regimePedagogicoAtivo);
            const regrasEscola = (() => {
              void regrasBibliotecaTick;
              return dbService.getRegrasJuriPersonalizadas(escola.id);
            })();
            return (
              <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Scale className="w-4 h-4 text-emerald-600" />
                      <span>Biblioteca de Regras de Júri Prontas ({bibliotecaPadrao.length} oficiais + {regrasEscola.length} da escola)</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Inclui aprovação por disciplinas obrigatórias positivas (X, Y...), bónus até +2v e ajuste proporcional de justiça aos já aprovados.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {bibliotecaPadrao.map((regra) => (
                    <div
                      key={regra.id}
                      className="border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-slate-50/70 dark:bg-slate-800/50 flex flex-col justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-black text-indigo-700 dark:text-indigo-400">{regra.codigo}</span>
                          <span className="text-[9px] font-bold uppercase text-slate-500 dark:text-slate-400">{regra.categoriaRegra}</span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">{regra.nome}</p>
                        <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-snug">{regra.descricao}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdicionarRegraDaBiblioteca(regra)}
                        className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        + Adicionar à Comissão
                      </button>
                    </div>
                  ))}
                  {regrasEscola.map((saved) => (
                    <div
                      key={saved.id}
                      className="border border-emerald-300 dark:border-emerald-700 rounded-xl p-3 bg-emerald-50/40 dark:bg-emerald-950/20 flex flex-col justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-400">ESCOLA</span>
                          <button
                            type="button"
                            onClick={() => handleRemoverRegraBibliotecaEscola(saved.id)}
                            className="text-red-500 hover:text-red-700 text-[10px] font-bold cursor-pointer"
                            title="Remover da biblioteca"
                          >
                            Remover
                          </button>
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">{saved.criterio.nome}</p>
                        <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-snug">
                          {saved.criterio.descricao || 'Regra personalizada reutilizável da escola.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdicionarRegraDaBiblioteca(saved.criterio)}
                        className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        + Aplicar na Comissão
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(comissaoAtiva?.criterios || []).map((crit) => {
              const alunosQueCumprem = analisesAlunos.filter((a) =>
                a.criteriosCumpridos.some((c) => c.criterio.id === crit.id)
              );
              const pendentesNesteCriterio = alunosQueCumprem.filter(
                (a) => !comissaoAtiva?.deliberacoes?.[a.aluno.id]
              );
              const decisaoSugeridaLote: DecisaoDeliberacaoJuri =
                crit.finalidade === 'Aprovacao'
                  ? 'Aprovar'
                  : crit.finalidade === 'Reprovacao'
                    ? 'Nao_Aprovar'
                    : crit.finalidade === 'Aguardar_Documentacao'
                      ? 'Aguardar_Informacao'
                      : 'Recurso';

              return (
                <div
                  key={crit.id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-700 p-5 shadow-2xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          {crit.codigo}
                          {crit.nivelEscopo && crit.nivelEscopo !== 'Todos' ? ` • ${crit.nivelEscopo}` : ''}
                          {crit.regimeClasseEscopo && crit.regimeClasseEscopo !== 'Todas'
                            ? ` (${crit.regimeClasseEscopo === 'Final' ? 'Classe Final' : 'Não Final'})`
                            : ''}
                        </span>
                        <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{crit.nome}</h4>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border dark:border-slate-700 shrink-0">
                        {crit.finalidade}
                      </span>
                    </div>

                    <p className="text-xs text-gray-600 dark:text-slate-400">
                      {crit.descricao || 'Critério deliberativo homologado pelo Júri.'}
                    </p>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg space-y-1 text-xs">
                      <span className="font-bold text-[10px] uppercase text-gray-500 dark:text-slate-400 block">
                        Condições de Disparo:
                      </span>
                      {crit.condicoes.map((cond, cIdx) => (
                        <div key={cIdx} className="font-mono text-[11px] text-slate-800 dark:text-slate-200">
                          • {cond.campo} {cond.operador} {cond.valorMin !== undefined ? cond.valorMin : ''}{' '}
                          {cond.valorMax !== undefined ? `a ${cond.valorMax}` : ''}
                          {cond.disciplinaNome ? ` (${cond.disciplinaNome})` : ''}
                        </div>
                      ))}
                      {crit.acaoNota && (
                        <div className="pt-1.5 mt-1.5 border-t border-slate-200 dark:border-slate-700 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          Ação em Notas:{' '}
                          {crit.acaoNota.tipo === 'SOMAR_PONTOS'
                            ? `+${crit.acaoNota.incrementoPontos ?? 1}v (teto ${crit.acaoNota.notaMinimaAlvo}v)`
                            : `Elevar p/ ${crit.acaoNota.notaMinimaAlvo}v (tolerância -${crit.acaoNota.toleranciaAbaixo}v)`}
                          {crit.acaoNota.maxDisciplinasBeneficiadas
                            ? ` • Máx. ${crit.acaoNota.maxDisciplinasBeneficiadas} disc.`
                            : ''}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-100 dark:border-slate-800 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                        {alunosQueCumprem.length} aluno(s) atendem ({pendentesNesteCriterio.length} pendentes)
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setFiltroCriterio(crit.id);
                            setSubAba('painel');
                          }}
                          className="px-2 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 rounded cursor-pointer"
                        >
                          Filtrar
                        </button>
                        {ehPresidente && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAbrirModalCriterio(crit)}
                              className="p-1 text-slate-600 dark:text-slate-300 hover:text-indigo-700 cursor-pointer"
                              title="Editar critério"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoverCriterio(crit.id)}
                              className="p-1 text-red-600 hover:text-red-800 cursor-pointer"
                              title="Eliminar este critério"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {ehPresidente && crit.acaoNota && (
                      <button
                        type="button"
                        onClick={() => handleAbrirSimulacaoCriterios(crit.id)}
                        className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Simular &amp; Corrigir Notas Por Este Critério</span>
                      </button>
                    )}

                    {pendentesNesteCriterio.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          executarDeliberacaoEmLote(
                            pendentesNesteCriterio,
                            decisaoSugeridaLote,
                            `Aplicação em lote do ${crit.codigo}: ${crit.nome}.`,
                            true
                          )
                        }
                        className="w-full py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Gavel className="w-3.5 h-3.5" />
                        <span>
                          Deliberar {pendentesNesteCriterio.length} Pendente(s) como {formatarRotuloDecisao(decisaoSugeridaLote)}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 3: POR DISCIPLINA (RENDIMENTO POR DISCIPLINA E CASOS ABAIXO DO CORTE)  */}
      {/* ========================================================================= */}
      {subAba === 'disciplinas' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-5 shadow-xs space-y-4">
            <div className="border-b border-gray-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-600" />
                <span>Análise por Disciplina (Transversal a Todas as Turmas)</span>
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Identifique rapidamente as disciplinas com maior índice de retenção ou notas ausentes (0) e ajuste ou encaminhe estudantes para recurso diretamente.
              </p>
            </div>

            <div className="overflow-x-auto border border-gray-200 dark:border-slate-700 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 dark:bg-slate-800 text-gray-700 dark:text-slate-300 uppercase text-[10px] font-black border-b dark:border-slate-700">
                  <tr>
                    <th className="p-2.5">Disciplina</th>
                    <th className="p-2.5 text-center">Alunos</th>
                    <th className="p-2.5 text-center">Média Exata</th>
                    <th className="p-2.5 text-center">Positivas</th>
                    <th className="p-2.5 text-center">Negativas</th>
                    <th className="p-2.5 text-center">Em Falta (0)</th>
                    <th className="p-2.5 text-center">Ajustes Júri</th>
                    <th className="p-2.5 text-center">% Aprovação</th>
                    <th className="p-2.5 text-right">Foco</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                  {resumosDisciplinas.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-gray-500 dark:text-slate-400">
                        Nenhuma disciplina avaliada neste escopo.
                      </td>
                    </tr>
                  ) : (
                    resumosDisciplinas.map((d) => {
                      const selecionada = disciplinaSelecionadaResumo?.disciplinaId === d.disciplinaId;
                      return (
                        <tr
                          key={d.disciplinaId}
                          onClick={() => setDisciplinaSelecionadaChave(d.disciplinaId)}
                          className={`cursor-pointer transition-colors ${
                            selecionada
                              ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                              : 'hover:bg-gray-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className="p-2.5 font-bold text-gray-900 dark:text-white">{d.disciplinaNome}</td>
                          <td className="p-2.5 text-center font-mono tabular-nums">{d.totalAlunos}</td>
                          <td className="p-2.5 text-center font-mono font-bold tabular-nums">{d.mediaDisciplina.toFixed(1)}</td>
                          <td className="p-2.5 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{d.positivas}</td>
                          <td className="p-2.5 text-center font-mono font-bold text-red-700 dark:text-red-400 tabular-nums">{d.negativas}</td>
                          <td className="p-2.5 text-center font-mono text-amber-700 dark:text-amber-300 tabular-nums">{d.emFaltaZero}</td>
                          <td className="p-2.5 text-center font-mono text-purple-700 dark:text-purple-300 tabular-nums">{d.alteradasJuri}</td>
                          <td className="p-2.5 text-center font-bold tabular-nums">{d.taxaAprovacao}%</td>
                          <td className="p-2.5 text-right">
                            <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                              {selecionada ? 'Selecionada' : 'Ver Casos →'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Drill-down da disciplina selecionada: Pauta de Exames/Recurso/Especial OU Casos Abaixo do Corte */}
          {disciplinaSelecionadaResumo && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 dark:border-slate-800 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-black text-gray-900 dark:text-white">
                      {modoAbaDisciplina === 'pauta_exames'
                        ? `Pauta da Disciplina — ${disciplinaSelecionadaResumo.disciplinaNome}`
                        : `Casos Abaixo da Média Mínima em ${disciplinaSelecionadaResumo.disciplinaNome}`}
                    </h4>
                    {pautaDisciplinaExames.ehClasseFinal && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-black uppercase">
                        Classe Final • Exames
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                    {modoAbaDisciplina === 'pauta_exames'
                      ? `Preencha directamente as notas de Exame, Recurso e Exame Especial (escala 0–${pautaDisciplinaExames.escalaMax}). Os resultados actualizam automaticamente a classificação final e as estatísticas.`
                      : `${disciplinaSelecionadaResumo.alunosAbaixoCorte.length} estudante(s) com nota negativa ou em falta (0) nesta disciplina.`}
                  </p>
                </div>

                <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setModoAbaDisciplina('pauta_exames')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      modoAbaDisciplina === 'pauta_exames'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/60'
                    }`}
                  >
                    Pauta (Exame / Recurso / Especial)
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoAbaDisciplina('casos')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      modoAbaDisciplina === 'casos'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/60'
                    }`}
                  >
                    Casos Abaixo da Média ({disciplinaSelecionadaResumo.alunosAbaixoCorte.length})
                  </button>
                </div>
              </div>

              {modoAbaDisciplina === 'pauta_exames' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Filtrar Turma:</label>
                      <select
                        value={filtroTurmaPautaExame}
                        onChange={(e) => setFiltroTurmaPautaExame(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-semibold"
                      >
                        <option value="todas">Todas as Turmas da Comissão</option>
                        {turmas
                          .filter((t) => comissaoAtiva?.turmasIds?.includes(t.id))
                          .map((t) => (
                            <option key={t.id} value={t.id}>{t.classe} {t.nome}</option>
                          ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportarPautaExamesPdf}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar Pauta (.pdf)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleGuardarPautaExamesDisciplina}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>
                          Guardar Pauta{pautaDisciplinaExames.linhas.filter((l) => l.alterado).length > 0 ? ` (${pautaDisciplinaExames.linhas.filter((l) => l.alterado).length})` : ''}
                        </span>
                      </button>
                    </div>
                  </div>

                  {feedbackPautaExame && (
                    <div
                      className={`p-2.5 rounded-lg text-xs font-bold border ${
                        feedbackPautaExame.tipo === 'sucesso'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      {feedbackPautaExame.texto}
                    </div>
                  )}

                  <div className="overflow-x-auto border border-gray-200 dark:border-slate-700 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900 text-white uppercase text-[10px] font-black">
                        <tr>
                          <th className="p-2 text-center w-9">Nº</th>
                          <th className="p-2 min-w-[180px]">Estudante</th>
                          <th className="p-2 text-center">Turma</th>
                          <th className="p-2 text-center">MAC</th>
                          <th className="p-2 text-center">NPP</th>
                          <th className="p-2 text-center">NPT</th>
                          <th className="p-2 text-center">MT1</th>
                          <th className="p-2 text-center">MT2</th>
                          <th className="p-2 text-center">MT3</th>
                          <th className="p-2 text-center">MF</th>
                          <th className="p-2 text-center bg-indigo-900/90">Exame</th>
                          <th className="p-2 text-center bg-amber-900/90">Recurso</th>
                          <th className="p-2 text-center bg-purple-900/90">Ex. Especial</th>
                          <th className="p-2 text-center">CF Final</th>
                          <th className="p-2 text-center">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                        {pautaDisciplinaExames.linhas.length === 0 ? (
                          <tr>
                            <td colSpan={15} className="p-6 text-center text-gray-500 dark:text-slate-400">
                              Nenhum estudante encontrado nesta disciplina e filtro.
                            </td>
                          </tr>
                        ) : (
                          pautaDisciplinaExames.linhas.map((l) => (
                            <tr
                              key={l.chave}
                              className={`${
                                l.alterado
                                  ? 'bg-emerald-50/60 dark:bg-emerald-950/20'
                                  : 'hover:bg-gray-50 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              <td className="p-2 text-center font-mono text-gray-500 tabular-nums">{l.numero}</td>
                              <td className="p-2 font-bold text-gray-900 dark:text-white">{l.aluno.nomeCompleto}</td>
                              <td className="p-2 text-center text-gray-600 dark:text-slate-300">{l.turma?.nome || '—'}</td>
                              <td className="p-2 text-center font-mono tabular-nums">{typeof l.mac === 'number' ? l.mac.toFixed(1) : '—'}</td>
                              <td className="p-2 text-center font-mono tabular-nums">{typeof l.npp === 'number' ? l.npp.toFixed(1) : '—'}</td>
                              <td className="p-2 text-center font-mono tabular-nums">{typeof l.npt === 'number' ? l.npt.toFixed(1) : '—'}</td>
                              <td className="p-2 text-center font-mono tabular-nums">{typeof l.mt1 === 'number' ? l.mt1.toFixed(1) : '—'}</td>
                              <td className="p-2 text-center font-mono tabular-nums">{typeof l.mt2 === 'number' ? l.mt2.toFixed(1) : '—'}</td>
                              <td className="p-2 text-center font-mono tabular-nums">{typeof l.mt3 === 'number' ? l.mt3.toFixed(1) : '—'}</td>
                              <td className="p-2 text-center font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">{l.mf.toFixed(1)}</td>
                              <td className="p-1.5 text-center bg-indigo-50/40 dark:bg-indigo-950/20">
                                <input
                                  type="number"
                                  min={0}
                                  max={pautaDisciplinaExames.escalaMax}
                                  step={0.5}
                                  value={l.exameInput}
                                  onChange={(e) => handleAlterarCampoExame(l.chave, 'notaExame', e.target.value)}
                                  placeholder="—"
                                  className="w-14 px-1.5 py-1 text-center font-mono font-bold text-xs border border-indigo-200 dark:border-indigo-700 rounded bg-white dark:bg-slate-800 text-indigo-900 dark:text-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                              </td>
                              <td className="p-1.5 text-center bg-amber-50/40 dark:bg-amber-950/20">
                                <input
                                  type="number"
                                  min={0}
                                  max={pautaDisciplinaExames.escalaMax}
                                  step={0.5}
                                  value={l.recursoInput}
                                  onChange={(e) => handleAlterarCampoExame(l.chave, 'notaRecurso', e.target.value)}
                                  placeholder="—"
                                  className="w-14 px-1.5 py-1 text-center font-mono font-bold text-xs border border-amber-200 dark:border-amber-700 rounded bg-white dark:bg-slate-800 text-amber-900 dark:text-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                />
                              </td>
                              <td className="p-1.5 text-center bg-purple-50/40 dark:bg-purple-950/20">
                                <input
                                  type="number"
                                  min={0}
                                  max={pautaDisciplinaExames.escalaMax}
                                  step={0.5}
                                  value={l.especialInput}
                                  onChange={(e) => handleAlterarCampoExame(l.chave, 'notaExameEspecial', e.target.value)}
                                  placeholder="—"
                                  className="w-14 px-1.5 py-1 text-center font-mono font-bold text-xs border border-purple-200 dark:border-purple-700 rounded bg-white dark:bg-slate-800 text-purple-900 dark:text-purple-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />
                              </td>
                              <td className="p-2 text-center font-mono font-black tabular-nums text-slate-900 dark:text-white">
                                {l.cfFinal.toFixed(1)}
                              </td>
                              <td className="p-2 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                    l.situacao === 'Aprovado'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                      : l.situacao === 'Recurso' || l.situacao === 'Especial'
                                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                        : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                                  }`}
                                >
                                  {l.situacao}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : disciplinaSelecionadaResumo.alunosAbaixoCorte.length === 0 ? (
                <div className="p-6 text-center text-xs text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl">
                  100% dos estudantes obtiveram positiva em {disciplinaSelecionadaResumo.disciplinaNome}.
                </div>
              ) : (
                <div className="overflow-x-auto border border-gray-200 dark:border-slate-700 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 uppercase text-[10px] font-black border-b dark:border-slate-700">
                      <tr>
                        <th className="p-2.5">Estudante</th>
                        <th className="p-2.5">Turma</th>
                        <th className="p-2.5 text-center">MT1 / MT2 / MT3</th>
                        <th className="p-2.5 text-center">Nota Efetiva</th>
                        <th className="p-2.5 text-center">Negativas Totais</th>
                        <th className="p-2.5 text-center">Deliberação Atual</th>
                        <th className="p-2.5 text-right">Ações Diretas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                      {disciplinaSelecionadaResumo.alunosAbaixoCorte.map(({ analise, detalhe }) => {
                        const delib = comissaoAtiva?.deliberacoes?.[analise.aluno.id];
                        return (
                          <tr key={analise.aluno.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/50">
                            <td className="p-2.5 font-bold text-gray-900 dark:text-white">
                              {analise.aluno.nomeCompleto}
                              {detalhe.emFalta && (
                                <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded">
                                  Sem nota (0)
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-gray-700 dark:text-slate-300">{analise.turma?.nome}</td>
                            <td className="p-2.5 text-center font-mono text-[11px] tabular-nums">
                              {detalhe.mt1 ?? '—'} / {detalhe.mt2 ?? '—'} / {detalhe.mt3 ?? '—'}
                            </td>
                            <td className="p-2.5 text-center font-mono font-black text-red-700 dark:text-red-400 tabular-nums">
                              {detalhe.notaEfetiva}
                            </td>
                            <td className="p-2.5 text-center font-mono tabular-nums">
                              {analise.dados.disciplinasNegativas} de {analise.dados.totalDisciplinas}
                            </td>
                            <td className="p-2.5 text-center">
                              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                {delib ? formatarRotuloDecisao(delib.decisao) : 'Pendente'}
                              </span>
                            </td>
                            <td className="p-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleAbrirAlterarNota(analise.aluno, detalhe.disciplinaId)}
                                  className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-700 rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  Alterar Nota
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    aplicarDeliberacaoRapida(
                                      analise,
                                      'Recurso',
                                      `Encaminhado a recurso na disciplina de ${detalhe.disciplinaNome}.`
                                    )
                                  }
                                  className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-700 rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  Recurso
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAlunoSelecionadoId(analise.aluno.id);
                                    setSubAba('analise');
                                  }}
                                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  Ficha
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 4: POR TURMA (PANORAMA POR TURMA & HOMOLOGAÇÃO EM LOTE)               */}
      {/* ========================================================================= */}
      {subAba === 'turmas' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-5 shadow-xs space-y-4">
            <div className="border-b border-gray-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-indigo-600" />
                <span>Trabalho por Turma — Panorama & Deliberação em Lote</span>
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Compare o aproveitamento médio e a assiduidade de cada turma, homologue os aprovados diretos em 1 clique ou abra a lista de estudantes da turma.
              </p>
            </div>

            {resumosTurmas.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500 dark:text-slate-400">
                Nenhuma turma encontrada no escopo desta comissão.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {resumosTurmas.map((t) => {
                  const aprovadosPendentesTurma = t.alunos.filter(
                    (a) => a.situacaoPrevia === 'Aprovado Directo' && !comissaoAtiva?.deliberacoes?.[a.aluno.id]
                  );

                  return (
                    <div
                      key={t.turmaId}
                      className="p-5 rounded-2xl border border-gray-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-800/40 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-black text-gray-900 dark:text-white">
                            {t.turmaNome} • {t.classe} Classe
                          </h4>
                          <p className="text-xs text-gray-500 dark:text-slate-400">{t.curso}</p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 tabular-nums">
                          Média: {t.mediaTurma.toFixed(1)}v
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-center text-xs">
                        <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-gray-200 dark:border-slate-700">
                          <span className="text-[10px] text-gray-500 dark:text-slate-400 block">Alunos</span>
                          <strong className="text-sm font-black tabular-nums">{t.totalAlunos}</strong>
                        </div>
                        <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-emerald-200 dark:border-emerald-800">
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block">Apr. Directos</span>
                          <strong className="text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums">{t.aprovadosDirectos}</strong>
                        </div>
                        <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-amber-200 dark:border-amber-800">
                          <span className="text-[10px] text-amber-700 dark:text-amber-400 block">Recurso</span>
                          <strong className="text-sm font-black text-amber-700 dark:text-amber-300 tabular-nums">{t.emDeliberacaoOuRecurso}</strong>
                        </div>
                        <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-red-200 dark:border-red-800">
                          <span className="text-[10px] text-red-700 dark:text-red-400 block">Retenção</span>
                          <strong className="text-sm font-black text-red-700 dark:text-red-300 tabular-nums">{t.naoAprovados}</strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600 dark:text-slate-400">
                        <span>Assiduidade média: <strong>{t.frequenciaMedia}%</strong></span>
                        <span>Deliberados: <strong>{t.deliberados}/{t.totalAlunos}</strong></span>
                        {t.conflitos > 0 && (
                          <span className="text-purple-700 dark:text-purple-300 font-bold">{t.conflitos} conflito(s)</span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-200 dark:border-slate-700">
                        {aprovadosPendentesTurma.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              executarDeliberacaoEmLote(
                                aprovadosPendentesTurma,
                                'Aprovar',
                                `Homologação direta dos estudantes aprovados da turma ${t.turmaNome}.`,
                                true
                              )
                            }
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                          >
                            Homologar {aprovadosPendentesTurma.length} Aprovado(s)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setFiltroTurma(t.turmaId);
                            if (t.alunos[0]) setAlunoSelecionadoId(t.alunos[0].aluno.id);
                            setSubAba('analise');
                          }}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Revisar Alunos da Turma →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 5: POR ALUNO (DOSSIÊ COMPLETO + DELIBERAÇÃO COLEGIAL UNIFICADA)       */}
      {/* ========================================================================= */}
      {subAba === 'analise' && renderDossieAlunoUnificado(false)}
      {subAba === 'deliberacao' && renderDossieAlunoUnificado(true)}

      {/* ========================================================================= */}
      {/* ABA 6: PAUTA GERAL & APROVADOS                                            */}
      {/* ========================================================================= */}
      {subAba === 'pauta_geral' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-indigo-600 p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center space-x-2">
                  <Award className="w-6 h-6 text-indigo-600" />
                  <h3 className="text-base font-black text-gray-900 dark:text-white">
                    Pauta Geral Oficial da Comissão de Júri
                  </h3>
                </div>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
                  Classe: <strong>{comissaoAtiva?.classe || 'Geral'}</strong> • Turmas: <strong>{turmasCorrespondentesNomes}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportarPautaGeralExcel}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Baixar Pauta Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('pauta-geral-juri-tabela');
                    if (el) {
                      imprimirElementoDiretamente(el, `Pauta Geral Júri - ${comissaoAtiva?.classe || ''}`, {
                        orientation: 'landscape',
                        format: 'a4'
                      });
                    }
                  }}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir Pauta</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">Total de Alunos</span>
                <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums">{analisesAlunos.length}</span>
              </div>
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block">Aprovados Directos</span>
                <span className="text-xl font-black text-emerald-800 dark:text-emerald-300 tabular-nums">{alunosAprovadosAntesDeliberacao.length}</span>
              </div>
              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-blue-700 dark:text-blue-400 block">Deliberados</span>
                <span className="text-xl font-black text-blue-800 dark:text-blue-300 tabular-nums">{estatisticas.analisados}</span>
              </div>
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl">
                <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400 block">Exame de Recurso</span>
                <span className="text-xl font-black text-amber-800 dark:text-amber-300 tabular-nums">{estatisticas.recurso}</span>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'todos', label: `Todos (${analisesAlunos.length})` },
                  { id: 'aprovados', label: `Aprovados Directos (${alunosAprovadosAntesDeliberacao.length})` },
                  { id: 'deliberados', label: `Deliberados (${estatisticas.analisados})` },
                  { id: 'recurso', label: `Recurso (${estatisticas.recurso})` },
                  { id: 'reprovados', label: `Não Aprovados (${estatisticas.reprovados})` }
                ].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setFiltroPautaStatus(b.id as typeof filtroPautaStatus)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filtroPautaStatus === b.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 border border-gray-200 dark:border-slate-700'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-gray-300 dark:border-slate-600 overflow-hidden bg-white dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setModoPautaGeral('completa')}
                    className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      modoPautaGeral === 'completa' ? 'bg-indigo-600 text-white' : 'text-gray-700 dark:text-slate-300'
                    }`}
                  >
                    Por Disciplinas
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoPautaGeral('resumo')}
                    className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      modoPautaGeral === 'resumo' ? 'bg-indigo-600 text-white' : 'text-gray-700 dark:text-slate-300'
                    }`}
                  >
                    Resumo
                  </button>
                </div>
                <select
                  value={filtroTurma}
                  onChange={(e) => setFiltroTurma(e.target.value)}
                  className="text-xs p-1.5 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 font-bold text-gray-900 dark:text-white"
                >
                  <option value="todas">Todas as Turmas</option>
                  {resumosTurmas.map((t) => (
                    <option key={t.turmaId} value={t.turmaId}>{t.turmaNome}</option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={buscaAluno}
                    onChange={(e) => setBuscaAluno(e.target.value)}
                    placeholder="Pesquisar aluno..."
                    className="pl-8 pr-2.5 py-1 text-xs border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {modoPautaGeral === 'completa' && (
              <div className="text-[11px] text-indigo-800 dark:text-indigo-200 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 no-print">
                <span>
                  <strong>Pauta Matricial do Júri:</strong> Clique sobre qualquer nota de disciplina para ajustar na pauta. Notas com asterisco (<strong className="text-purple-700 dark:text-purple-300">*</strong>) foram retificadas pelo Júri.
                </span>
                <span className="font-mono text-[10px]">{disciplinasPautaColunas.length} disciplinas curriculares</span>
              </div>
            )}

            <div id="pauta-geral-juri-tabela" className="overflow-x-auto border border-gray-200 dark:border-slate-700 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 uppercase font-black text-[10px] tracking-wider border-b border-gray-200 dark:border-slate-700">
                  <tr>
                    <th className="p-2 w-9 text-center">Nº</th>
                    <th className="p-2 min-w-[170px]">Nome Completo</th>
                    <th className="p-2">Turma</th>
                    {modoPautaGeral === 'completa' ? (
                      disciplinasPautaColunas.map((col) => (
                        <th key={`pauta-col-${col.id}`} className="p-1.5 text-center border-l border-gray-200 dark:border-slate-700" title={col.nome}>
                          <span className="block">{col.sigla}</span>
                        </th>
                      ))
                    ) : (
                      <th className="p-2 text-center">Disciplinas</th>
                    )}
                    <th className="p-2 text-center border-l border-gray-200 dark:border-slate-700">Pos.</th>
                    <th className="p-2 text-center">Neg.</th>
                    <th className="p-2 text-center">Média</th>
                    <th className="p-2 text-center">Situação Prévia</th>
                    <th className="p-2 text-center">Deliberação Júri</th>
                    <th className="p-2 text-right w-20 no-print">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {analisesAlunos
                    .filter((item) => {
                      if (filtroTurma !== 'todas' && item.aluno.turmaId !== filtroTurma) return false;
                      if (buscaAluno.trim()) {
                        const q = buscaAluno.toLowerCase();
                        if (!item.aluno.nomeCompleto.toLowerCase().includes(q) && !(item.aluno.codigoMatricula || '').toLowerCase().includes(q)) return false;
                      }
                      const ehAprovadoAntes = item.situacaoPrevia === 'Aprovado Directo';
                      const delib = comissaoAtiva?.deliberacoes?.[item.aluno.id];
                      if (filtroPautaStatus === 'aprovados' && !ehAprovadoAntes) return false;
                      if (filtroPautaStatus === 'deliberados' && !delib) return false;
                      if (filtroPautaStatus === 'recurso' && delib?.decisao !== 'Recurso' && delib?.decisao !== 'Reavaliar') return false;
                      if (filtroPautaStatus === 'reprovados' && delib?.decisao !== 'Nao_Aprovar' && (ehAprovadoAntes || item.dados.disciplinasNegativas <= 2)) return false;
                      return true;
                    })
                    .map((item, idx) => {
                      const escala = obterInformacaoEscala(item.turma?.classe, item.turma?.nivelEnsino);
                      const delib = comissaoAtiva?.deliberacoes?.[item.aluno.id];

                      return (
                        <tr key={item.aluno.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="p-2 text-center text-gray-400 font-mono font-bold">{idx + 1}</td>
                          <td className="p-2">
                            <span className="font-bold text-gray-900 dark:text-white block text-xs">{item.aluno.nomeCompleto}</span>
                            <span className="text-[10px] text-gray-500 dark:text-slate-400 font-mono">{item.aluno.numeroProcesso || item.aluno.codigoMatricula}</span>
                          </td>
                          <td className="p-2 font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">{item.turma?.nome || 'Turma'}</td>
                          {modoPautaGeral === 'completa' ? (
                            disciplinasPautaColunas.map((col) => {
                              const det = item.disciplinasDetalhadas.find(
                                (d) =>
                                  d.disciplinaId === col.id ||
                                  normalizarNomeDisc(d.disciplinaNome) === normalizarNomeDisc(col.nome)
                              );
                              if (!det) {
                                return (
                                  <td key={`cell-${item.aluno.id}-${col.id}`} className="p-1.5 text-center text-gray-300 dark:text-slate-600 border-l border-gray-100 dark:border-slate-800">
                                    —
                                  </td>
                                );
                              }
                              const altJuri = delib?.notasAlteradas?.find(
                                (na) =>
                                  na.disciplinaId === det.disciplinaId ||
                                  normalizarNomeDisc(na.disciplinaNome) === normalizarNomeDisc(det.disciplinaNome)
                              );
                              return (
                                <td
                                  key={`cell-${item.aluno.id}-${col.id}`}
                                  className="p-1 text-center border-l border-gray-100 dark:border-slate-800 tabular-nums"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleAbrirAlterarNota(item.aluno, det.disciplinaId)}
                                    title={
                                      altJuri
                                        ? `${det.disciplinaNome}: Ajustada pelo Júri (${altJuri.notaAnterior} → ${altJuri.novaNota}v). Motivo: ${altJuri.motivo}`
                                        : `${det.disciplinaNome}: ${det.notaEfetiva}v${det.emFalta ? ' (Sem lançamento = 0)' : ''}. Clique para ajustar.`
                                    }
                                    className={`px-1.5 py-0.5 rounded font-mono font-bold text-[11px] cursor-pointer hover:ring-1 hover:ring-indigo-500 transition-all ${
                                      altJuri
                                        ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-200 ring-1 ring-purple-300'
                                        : det.positiva
                                          ? 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                          : 'text-red-700 dark:text-red-400 bg-red-50/70 dark:bg-red-950/40'
                                    }`}
                                  >
                                    {det.notaEfetiva}
                                    {altJuri ? '*' : ''}
                                  </button>
                                </td>
                              );
                            })
                          ) : (
                            <td className="p-2 text-center font-mono font-bold text-slate-600 dark:text-slate-300">{item.dados.totalDisciplinas}</td>
                          )}
                          <td className="p-2 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 border-l border-gray-100 dark:border-slate-800">{item.dados.disciplinasPositivas}</td>
                          <td className="p-2 text-center font-mono font-bold text-red-700 dark:text-red-400">{item.dados.disciplinasNegativas}</td>
                          <td className="p-2 text-center tabular-nums">
                            <span
                              className={`px-2 py-0.5 rounded font-black text-xs ${
                                item.dados.mediaGeral >= escala.notaAprovacao ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {item.dados.mediaGeral.toFixed(1)}
                            </span>
                          </td>
                          <td className="p-2 text-center">
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">{item.situacaoPrevia}</span>
                          </td>
                          <td className="p-2 text-center">
                            {delib ? (
                              <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                                {formatarRotuloDecisao(delib.decisao)}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">Pendente</span>
                            )}
                          </td>
                          <td className="p-2 text-right no-print">
                            <button
                              type="button"
                              onClick={() => {
                                setAlunoSelecionadoId(item.aluno.id);
                                setSubAba('analise');
                              }}
                              className="px-2 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-700 rounded-lg cursor-pointer"
                            >
                              Ficha
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 7: CHECKLIST & VALIDAÇÃO RIGOROSA                                     */}
      {/* ========================================================================= */}
      {subAba === 'validacao' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
                <span>Protocolo de Validação Rigorosa da Sessão</span>
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                A homologação definitiva é liberada pelo Presidente quando 100% das pendências estiverem resolvidas.
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-lg text-xs font-black ${
                checklistValidacao.podeValidar
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-red-100 text-red-800 border border-red-300'
              }`}
            >
              {checklistValidacao.podeValidar ? 'Apto para Validação' : `${checklistValidacao.totalPendencias} Pendência(s)`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {checklistValidacao.checklist.map((item, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl border flex items-start space-x-3 ${
                  item.ok
                    ? 'border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800'
                    : 'border-red-200 bg-red-50/50 dark:bg-red-950/20 dark:border-red-800'
                }`}
              >
                {item.ok ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <h4 className="font-extrabold text-xs text-gray-900 dark:text-white">{item.item}</h4>
                  <p className={`text-[11px] mt-0.5 ${item.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400 font-semibold'}`}>
                    {item.detalhe}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {checklistValidacao.pendencias.length > 0 && (
            <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl space-y-2 text-xs text-amber-900 dark:text-amber-200">
              <span className="font-bold uppercase text-[11px] block">
                Pendências Obrigatórias antes da Homologação Definitiva:
              </span>
              <ul className="list-disc list-inside space-y-1">
                {checklistValidacao.pendencias.map((pend, pIdx) => (
                  <li key={pIdx} className="font-medium">{pend}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="p-5 bg-slate-900 rounded-2xl text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h4 className="text-sm font-black flex items-center space-x-2">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>Encerramento Definitivo & Bloqueio Imutável</span>
              </h4>
              <p className="text-xs text-slate-400">
                Ao validar, a ata é lavrada automaticamente e qualquer alteração posterior exige autorização do Diretor.
              </p>
            </div>

            <button
              type="button"
              disabled={!checklistValidacao.podeValidar || !ehPresidente}
              onClick={handleValidarResultados}
              className={`px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center space-x-2 shrink-0 ${
                checklistValidacao.podeValidar && ehPresidente
                  ? 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 cursor-pointer shadow-lg'
                  : 'bg-gray-700 text-gray-400 cursor-not-allowed opacity-60'
              }`}
            >
              <FileCheck2 className="w-4 h-4" />
              <span>Validar Resultados & Lavrar Ata</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 8: ATA AUTOMÁTICA OFICIAL MED ANGOLA                                  */}
      {/* ========================================================================= */}
      {subAba === 'ata' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3 no-print">
            <div>
              <h3 className="text-base font-black text-gray-900 flex items-center space-x-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <span>Ata Oficial da Comissão de Júri</span>
              </h3>
              <p className="text-xs text-gray-500">
                Ata oficial com rigor protocolar e campos de assinatura institucional
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('ata-juri-documento-oficial');
                  if (el) {
                    const numAta = comissaoAtiva?.ata?.numeroAta || comissaoAtiva?.numeroSessao || 'Oficial';
                    imprimirElementoDiretamente(el, `Ata Comissão de Júri - ${numAta}`, {
                      orientation: 'portrait',
                      format: 'a4'
                    });
                  }
                }}
                className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-sm"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir (A4)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  comissaoAtiva &&
                  exportarRelatorioJuriPdf({
                    comissao: comissaoAtiva,
                    escola,
                    analises: analisesAlunos,
                    modo: 'sintese',
                    insigniaUrl: configSistema.insigniaNacionalUrl
                  })
                }
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-sm"
              >
                <FileText className="w-4 h-4" />
                <span>Relatório Síntese (.pdf)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  comissaoAtiva &&
                  exportarRelatorioJuriPdf({
                    comissao: comissaoAtiva,
                    escola,
                    analises: analisesAlunos,
                    modo: 'detalhado',
                    insigniaUrl: configSistema.insigniaNacionalUrl
                  })
                }
                className="px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-sm"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Relatório Detalhado (.pdf)</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const el = document.getElementById('ata-juri-documento-oficial');
                  if (el) {
                    const numAta = comissaoAtiva?.ata?.numeroAta || comissaoAtiva?.numeroSessao || 'Oficial';
                    await downloadElementAsPdf(el, `Ata_Deliberacao_Juri_${numAta.replace(/[\/\s]/g, '_')}`, {
                      orientation: 'portrait'
                    });
                  }
                }}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-sm"
              >
                <FileText className="w-4 h-4" />
                <span>Baixar Ata em PDF</span>
              </button>
            </div>
          </div>

          {/* Histórico Auditável de Execuções de Regras */}
          {(comissaoAtiva?.historicoAcoes?.length || 0) > 0 && (
            <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-2.5 no-print">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Histórico de Ações e Regras Executadas ({comissaoAtiva?.historicoAcoes?.length || 0})
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-white text-[10px] uppercase font-bold">
                    <tr>
                      <th className="p-2">Data/Hora</th>
                      <th className="p-2">Regra / Critério</th>
                      <th className="p-2 text-center">Bónus</th>
                      <th className="p-2 text-center">Benef. Regra</th>
                      <th className="p-2 text-center">Ajuste Justo</th>
                      <th className="p-2 text-center">Notas Alteradas</th>
                      <th className="p-2">Responsável</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-slate-900">
                    {(comissaoAtiva?.historicoAcoes || []).map((log) => (
                      <tr key={log.id}>
                        <td className="p-2 font-mono text-[11px]">{formatarDataHoraAngolana(log.dataHora)}</td>
                        <td className="p-2 font-semibold">{log.criterioCodigo ? `${log.criterioCodigo}: ` : ''}{log.criterioNome}</td>
                        <td className="p-2 text-center font-bold">{log.bonusAcimaMinima ? `+${log.bonusAcimaMinima}v` : '0v'}</td>
                        <td className="p-2 text-center font-bold text-emerald-700">{log.totalAlunosBeneficiadosRegra}</td>
                        <td className="p-2 text-center font-bold text-amber-700">{log.totalAlunosAjusteProporcional}</td>
                        <td className="p-2 text-center font-black">{log.totalNotasAlteradas}</td>
                        <td className="p-2 text-[11px] text-slate-600 dark:text-slate-300">{log.usuarioNome}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div id="ata-juri-documento-oficial" className="p-8 border-2 border-slate-900 rounded-xl space-y-6 bg-white font-serif text-slate-900 leading-relaxed text-justify text-xs">
            <div className="text-center space-y-1">
              <div className="flex justify-center mb-2">
                {configSistema.insigniaNacionalUrl && configSistema.insigniaNacionalUrl.trim() !== '' ? (
                  <img src={configSistema.insigniaNacionalUrl} alt="Insígnia" className="h-14 w-14 object-contain mx-auto" />
                ) : (
                  <InsigniaAngola size={56} />
                )}
              </div>
              <p className="font-extrabold uppercase tracking-widest text-[11px]">República de Angola</p>
              <p className="font-bold uppercase text-[10px]">
                {escola.governoProvincial || `Governo Provincial de ${escola.provincia || 'Luanda'}`}
              </p>
              <h2 className="text-base font-black uppercase text-slate-950 mt-1">{escola.nomeOficial}</h2>
              <p className="text-[11px] font-bold text-slate-700">
                Gabinete da Comissão de Júri de Homologação de Resultados Escolares
              </p>
            </div>

            <div className="text-center pt-2 border-t border-b border-black py-2">
              <h3 className="text-sm font-black uppercase tracking-wider">
                {comissaoAtiva?.ata?.numeroAta || `ATA DA COMISSÃO DE JÚRI • ${comissaoAtiva?.numeroSessao || 'SESSÃO ORDINÁRIA'}`}
              </h3>
              <div className="text-[11px] font-bold text-slate-800 flex flex-wrap justify-center items-center gap-x-3 gap-y-1 mt-1">
                <span>Ano Lectivo: <strong>{comissaoAtiva?.anoLectivo || escola.anoLectivoActivo}</strong></span>
                <span>•</span>
                <span>Período: <strong>{comissaoAtiva?.periodo || 'III Trimestre'}</strong></span>
                <span>•</span>
                <span>Classe: <strong className="text-indigo-900">{comissaoAtiva?.classe || 'Geral'}</strong></span>
                <span>•</span>
                <span>Turma(s): <strong className="text-indigo-900">{turmasCorrespondentesNomes}</strong></span>
                {isSegundoCiclo(comissaoAtiva?.classe) && comissaoAtiva?.curso && (
                  <>
                    <span>•</span>
                    <span>Curso: <strong className="text-indigo-900">{comissaoAtiva.curso}</strong></span>
                  </>
                )}
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <p>
                Aos {hojeAngolano('extenso')}, reuniu-se nas instalações do <strong>{escola.nomeOficial}</strong>, a Comissão de Júri de Exame e Homologação de Resultados Escolares, sob a jurisdição da <strong>{comissaoAtiva?.classe || 'Geral'} Classe</strong>, Turma(s) <strong>{turmasCorrespondentesNomes}</strong>{isSegundoCiclo(comissaoAtiva?.classe) && comissaoAtiva?.curso ? <> do curso de <strong>{comissaoAtiva.curso}</strong></> : ''}, constituída ao abrigo do despacho oficial da Direcção da Escola e em conformidade com as normas regulamentares vigentes.
              </p>

              <p>
                <strong>1. COMPOSIÇÃO FORMAL DO JÚRI:</strong>
                <br />
                • <strong>Presidente:</strong> {comissaoAtiva?.membros?.find((m) => m.funcao === 'Presidente')?.nome || comissaoAtiva?.presidenteId || 'Não Atribuído'}
                <br />
                • <strong>Secretário:</strong> {comissaoAtiva?.membros?.find((m) => m.funcao === 'Secretario')?.nome || 'Não Atribuído'}
                <br />
                • <strong>Membros / Vogais:</strong>{' '}
                {comissaoAtiva?.membros
                  ?.filter((m) => m.funcao !== 'Presidente' && m.funcao !== 'Secretario')
                  .map((m) => `${m.nome} (${m.funcao})`)
                  .join(', ') || 'Corpo Docente'}
              </p>

              <p>
                <strong>2. OBJECTIVOS E CRITÉRIOS APLICADOS:</strong>
                <br />
                A Comissão procedeu à análise dos registos de aproveitamento na pauta geral de todos os estudantes, aplicando os critérios homologados:
                {(comissaoAtiva?.criterios || []).map((c, i) => (
                  <span key={i} className="block pl-4">• <strong>{c.codigo}:</strong> {c.nome} ({c.finalidade})</span>
                ))}
              </p>

              <p>
                <strong>3. RESULTADOS ESTATÍSTICOS CONSOLIDADOS DA PAUTA GERAL:</strong>
                <br />
                Total de Estudantes Avaliados na Pauta Geral: <strong>{analisesAlunos.length}</strong>
                <br />
                • <strong>Alunos Aprovados Directos (Antes da Deliberação):</strong> {alunosAprovadosAntesDeliberacao.length}
                <br />
                • Casos Analisados e Deliberados pelo Júri: {estatisticas.analisados}
                <br />
                • Estudantes Encaminhados para Exame de Recurso: {estatisticas.recurso}
                <br />
                • Estudantes Retidos / Não Aprovados: {estatisticas.reprovados}
                <br />
                • Conflitos de Interesse Auditados: {estatisticas.comConflito}
              </p>

              <div className="pt-2">
                <p className="font-bold uppercase tracking-wide text-slate-950 mb-1">
                  4. ALUNOS APROVADOS ANTES DA DELIBERAÇÃO DA COMISSÃO (TRANSIÇÃO DIRECTA):
                </p>
                {alunosAprovadosAntesDeliberacao.length === 0 ? (
                  <p className="italic text-slate-500 pl-4 py-1">Nenhum aluno com aprovação preliminar automática registado.</p>
                ) : (
                  <div className="border border-slate-400 rounded-sm overflow-x-auto my-2">
                    <table className="w-full text-[10px] text-left border-collapse">
                      <thead className="bg-slate-100 border-b border-slate-400 font-bold uppercase text-slate-800">
                        <tr>
                          <th className="p-1.5 w-8 text-center border-r border-slate-300">Nº</th>
                          <th className="p-1.5 w-24 border-r border-slate-300">Nº Processo</th>
                          <th className="p-1.5 border-r border-slate-300">Nome Completo do Aluno</th>
                          <th className="p-1.5 w-24 border-r border-slate-300 text-center">Turma</th>
                          <th className="p-1.5 w-20 border-r border-slate-300 text-center">Média Final</th>
                          <th className="p-1.5 w-32 text-center">Situação Prévia</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-300">
                        {alunosAprovadosAntesDeliberacao.map((item, idx) => {
                          const escala = obterInformacaoEscala(item.turma?.classe, item.turma?.nivelEnsino);
                          return (
                            <tr key={item.aluno.id}>
                              <td className="p-1 text-center font-mono border-r border-slate-300">{idx + 1}</td>
                              <td className="p-1 font-mono font-bold border-r border-slate-300">{item.aluno.numeroProcesso || item.aluno.codigoMatricula}</td>
                              <td className="p-1 font-medium border-r border-slate-300">{item.aluno.nomeCompleto}</td>
                              <td className="p-1 text-center border-r border-slate-300">{item.turma?.nome || 'Turma'}</td>
                              <td className="p-1 text-center font-bold border-r border-slate-300">{item.dados.mediaGeral.toFixed(1)} / {escala.escalaMaxima}</td>
                              <td className="p-1 text-center font-bold text-emerald-800">{obterSituacaoTextoPorGenero('Aprovado Directo', item.aluno.genero)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="pt-2">
                <p className="font-bold uppercase tracking-wide text-slate-950 mb-1">
                  5. DELIBERAÇÕES COLEGIAIS E CASOS ANALISADOS EM SESSÃO:
                </p>
                {Object.keys(comissaoAtiva?.deliberacoes || {}).length === 0 ? (
                  <p className="italic text-slate-500 pl-4 py-1">Nenhuma deliberação extraordinária registada nesta sessão.</p>
                ) : (
                  <div className="border border-slate-400 rounded-sm overflow-x-auto my-2">
                    <table className="w-full text-[10px] text-left border-collapse">
                      <thead className="bg-slate-100 border-b border-slate-400 font-bold uppercase text-slate-800">
                        <tr>
                          <th className="p-1.5 w-8 text-center border-r border-slate-300">Nº</th>
                          <th className="p-1.5 border-r border-slate-300">Estudante</th>
                          <th className="p-1.5 w-32 border-r border-slate-300 text-center">Decisão Homologada</th>
                          <th className="p-1.5 border-r border-slate-300">Fundamentação / Critério</th>
                          <th className="p-1.5 w-24 text-center">Consenso</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-300">
                        {Object.entries(comissaoAtiva?.deliberacoes || {}).map(([alunoId, delib], dIdx) => {
                          const aluno = analisesAlunos.find((a) => a.aluno.id === alunoId)?.aluno;
                          return (
                            <tr key={alunoId}>
                              <td className="p-1 text-center font-mono border-r border-slate-300">{dIdx + 1}</td>
                              <td className="p-1 font-bold border-r border-slate-300">{aluno?.nomeCompleto || delib.alunoNome || alunoId}</td>
                              <td className="p-1 text-center font-bold border-r border-slate-300">{obterSituacaoTextoPorGenero(delib.decisao, aluno?.genero)}</td>
                              <td className="p-1 text-slate-700 border-r border-slate-300">{delib.justificativa || 'Critério regulamentar colegial'}</td>
                              <td className="p-1 text-center font-mono">{delib.consensoPercentual ?? 100}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="pt-2">
                <p className="font-bold uppercase tracking-wide text-slate-950 mb-1">
                  6. RECTIFICAÇÕES E MELHORIAS DE NOTAS APLICADAS PELO JÚRI (ANTES → DEPOIS):
                </p>
                {(() => {
                  const alteracoesLista = Object.entries(comissaoAtiva?.deliberacoes || {}).flatMap(([alId, del]) =>
                    (del.notasAlteradas || []).map((na) => ({
                      alunoId: alId,
                      alunoNome: analisesAlunos.find((a) => a.aluno.id === alId)?.aluno.nomeCompleto || del.alunoNome || alId,
                      ...na
                    }))
                  );
                  if (alteracoesLista.length === 0) {
                    return <p className="italic text-slate-500 pl-4 py-1">Sem retificações de notas individuais registadas nesta sessão.</p>;
                  }
                  return (
                    <div className="border border-slate-400 rounded-sm overflow-x-auto my-2">
                      <table className="w-full text-[10px] text-left border-collapse">
                        <thead className="bg-slate-100 border-b border-slate-400 font-bold uppercase text-slate-800">
                          <tr>
                            <th className="p-1.5 border-r border-slate-300">Estudante</th>
                            <th className="p-1.5 border-r border-slate-300">Disciplina</th>
                            <th className="p-1.5 w-20 text-center border-r border-slate-300">Antes</th>
                            <th className="p-1.5 w-20 text-center border-r border-slate-300">Depois</th>
                            <th className="p-1.5">Critério / Fundamentação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-300">
                          {alteracoesLista.map((alt, aIdx) => (
                            <tr key={`${alt.alunoId}-${alt.disciplinaId}-${aIdx}`}>
                              <td className="p-1 font-bold border-r border-slate-300">{alt.alunoNome}</td>
                              <td className="p-1 border-r border-slate-300">{alt.disciplinaNome}</td>
                              <td className="p-1 text-center font-mono text-red-700 border-r border-slate-300">{alt.notaAnterior}v</td>
                              <td className="p-1 text-center font-mono font-bold text-emerald-800 border-r border-slate-300">{alt.novaNota}v</td>
                              <td className="p-1 text-slate-700">{alt.motivo}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>

              <p className="text-center font-bold pt-2">
                {escola.municipio || 'Luanda'}, aos {hojeAngolano('extenso')}.
              </p>
            </div>

            <div className="pt-8 border-t border-black space-y-8">
              <div className="text-center font-bold text-[11px] uppercase tracking-wider mb-4">
                Termos de Homologação e Assinaturas da Comissão
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center text-xs">
                <div className="space-y-1">
                  <p className="font-black text-slate-900 uppercase">{obterTituloPresidenteJuri(comissaoAtiva, funcionarios)}</p>
                  <div className="w-40 border-b-2 border-black mx-auto my-2" />
                  <p className="font-bold text-slate-800">
                    {comissaoAtiva?.membros?.find((m) => m.funcao === 'Presidente')?.nome || 'Presidente do Júri'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-black text-slate-900 uppercase">{obterTituloPrimeiroVogalJuri(comissaoAtiva, funcionarios)}</p>
                  <div className="w-40 border-b-2 border-black mx-auto my-2" />
                  <p className="font-bold text-slate-800">
                    {comissaoAtiva?.membros?.find((m) => (m.funcao as string) === '1º Vogal' || (m.funcao as string) === '1° Vogal')?.nome ||
                      comissaoAtiva?.membros?.filter((m) => (m.funcao as string) === 'Membro' || (m.funcao as string) === 'Vogal')[0]?.nome ||
                      '1º Vogal do Júri'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-black text-slate-900 uppercase">{obterTituloSegundoVogalJuri(comissaoAtiva, funcionarios)}</p>
                  <div className="w-40 border-b-2 border-black mx-auto my-2" />
                  <p className="font-bold text-slate-800">
                    {comissaoAtiva?.membros?.find((m) => (m.funcao as string) === '2º Vogal' || (m.funcao as string) === '2° Vogal')?.nome ||
                      comissaoAtiva?.membros?.filter((m) => (m.funcao as string) === 'Membro' || (m.funcao as string) === 'Vogal')[1]?.nome ||
                      '2º Vogal do Júri'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-black text-slate-900 uppercase">{obterTituloDiretorSimples(escola, funcionarios)}</p>
                  <div className="w-40 border-b-2 border-black mx-auto my-2" />
                  <p className="font-bold text-slate-800">{obterNomeDiretorGeral(escola, funcionarios)}</p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-300 flex items-center justify-end">
                <OfficialQrCode
                  value={gerarPayloadQrDocumento({
                    docType: 'ATA_JURI',
                    escolaId: escola.id,
                    docRef: comissaoAtiva?.ata?.numeroAta || comissaoAtiva?.id || 'ata-juri',
                    anoLectivo: comissaoAtiva?.anoLectivo || escola.anoLectivoActivo
                  })}
                  size={56}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 9: GESTÃO DE COMISSÕES                                                */}
      {/* ========================================================================= */}
      {subAba === 'gestao_comissao' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
                <Users className="w-5 h-5 text-indigo-600" />
                <span>Comissões de Júri Registadas na Instituição</span>
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Criação, constituição e delegação de funções sem duplicação de contas de utilizador.
              </p>
            </div>
            {['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo'].includes(
              currentUser.role
            ) && (
              <button
                type="button"
                onClick={() => setModalNovaComissao(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Criar Nova Comissão</span>
              </button>
            )}
          </div>

          {comissoesVisiveis.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-gray-200 dark:border-slate-700">
              <Gavel className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <h4 className="text-sm font-bold text-gray-800 dark:text-white">Nenhuma comissão de júri atribuída</h4>
              <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                {currentUser.role === 'Professor'
                  ? 'Apenas a Direção Geral ou Subdireções podem nomear docentes para as comissões de júri.'
                  : 'Nenhuma comissão de júri ativa neste ano letivo. Utilize o botão acima para criar a comissão oficial.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {comissoesVisiveis.map((c) => {
                const ehAtiva = c.id === comissaoAtiva?.id;
                const podeEditar =
                  ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo'].includes(
                    currentUser.role
                  ) || c.presidenteId === currentUser.id;
                return (
                  <div
                    key={c.id}
                    className={`p-5 rounded-2xl border-2 transition-all space-y-4 ${
                      ehAtiva
                        ? 'border-indigo-600 bg-indigo-50/20 dark:bg-indigo-950/20 shadow-md'
                        : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-black text-sm text-gray-900 dark:text-white">{c.nomeJuri}</span>
                          {ehAtiva && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-black bg-indigo-600 text-white">
                              Em Operação
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-gray-500 dark:text-slate-400 block mt-0.5">
                          {c.numeroSessao || 'Sessão n.º 01'} • Classe: <strong>{c.classe}</strong> • Ano: {c.anoLectivo}
                        </span>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          c.estado === 'Validada' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {c.estado || 'Aberta'}
                      </span>
                    </div>

                    <div className="text-xs text-gray-600 dark:text-slate-400 space-y-1">
                      <p>Membros Designados: <strong>{c.membros?.length || 3} colaboradores</strong></p>
                      <p>Presidente: <strong>{c.membros?.find((m) => m.funcao === 'Presidente')?.nome || 'N/A'}</strong></p>
                      <p>Secretário: <strong>{c.membros?.find((m) => m.funcao === 'Secretario')?.nome || 'N/A'}</strong></p>
                    </div>

                    <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setComissaoIdAtiva(c.id);
                          setSubAba('painel');
                          notificar(`Sessão da comissão "${c.nomeJuri}" ativada no painel!`);
                        }}
                        className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                      >
                        Entrar Nesta Comissão →
                      </button>
                      {podeEditar && (
                        <div className="flex items-center space-x-1">
                          <button
                            type="button"
                            onClick={() => handleAbrirEditarComissao(c)}
                            className="p-1.5 bg-gray-100 dark:bg-slate-800 hover:bg-blue-100 text-gray-700 dark:text-slate-200 hover:text-blue-800 rounded-lg text-xs font-bold cursor-pointer"
                            title="Editar Comissão de Júri"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {(currentUser.role === 'AdminGeral' || currentUser.role === 'DiretorGeral') && (
                            <button
                              type="button"
                              onClick={() => handleEliminarComissaoLocal(c.id, c.nomeJuri)}
                              className="p-1.5 bg-gray-100 dark:bg-slate-800 hover:bg-red-100 text-gray-700 dark:text-slate-200 hover:text-red-700 rounded-lg text-xs font-bold cursor-pointer"
                              title="Eliminar Comissão de Júri"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 10: AUDITORIA FORENSE                                                 */}
      {/* ========================================================================= */}
      {subAba === 'auditoria' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-6 shadow-xs space-y-4">
          <div className="border-b border-gray-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
              <Lock className="w-5 h-5 text-indigo-600" />
              <span>Trilha de Auditoria Forense da Comissão de Júri</span>
            </h3>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Registo imutável de todas as ações de abertura, deliberação, ajuste de pauta e homologação.
            </p>
          </div>

          <div className="space-y-2">
            {dbService
              .getAuditoria(escola.id)
              .filter((l) => {
                if (l.escolaId !== escola.id) return false;
                if (currentUser.role !== 'AdminGeral') {
                  if (
                    l.origemAdminGeral ||
                    l.usuarioRole === 'AdminGeral' ||
                    l.papel === 'AdminGeral' ||
                    (l.papel || '').includes('AdminGeral') ||
                    (l.detalhe || '').includes('[APOIO TÉCNICO AUTORIZADO') ||
                    (l.detalhes || '').includes('[APOIO TÉCNICO AUTORIZADO')
                  ) {
                    return false;
                  }
                }
                return l.acao.includes('Júri') || l.acao.includes('Deliberação') || l.acao.includes('Validação');
              })
              .slice(0, 20)
              .map((log, idx) => (
                <div key={idx} className="p-3 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-xs space-y-1">
                  <div className="flex items-center justify-between font-bold text-gray-800 dark:text-slate-200">
                    <span className="text-indigo-700 dark:text-indigo-300">{log.acao}</span>
                    <span className="text-gray-400 font-mono text-[10px]">{formatarDataHoraAngolana(log.dataHora)}</span>
                  </div>
                  <p className="text-gray-600 dark:text-slate-300">{log.detalhes}</p>
                  <span className="text-[10px] text-gray-500 dark:text-slate-400 block">Operador: {log.utilizadorNome || log.usuarioNome}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: NOVO / EDITAR CRITÉRIO CONFIGURÁVEL                                */}
      {/* ========================================================================= */}
      {modalCriterioAberto && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-slate-700">
            <div className="flex items-center justify-between border-b dark:border-slate-700 pb-3">
              <h3 className="text-base font-black text-gray-900 dark:text-white">
                {criterioEditandoId ? 'Editar Critério do Júri' : 'Configurar Novo Critério pelo Júri'}
              </h3>
              <button onClick={() => setModalCriterioAberto(false)} className="text-gray-400 hover:text-gray-600 font-bold">✕</button>
            </div>

            <form onSubmit={handleCriarOuEditarCriterio} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Código do Critério</label>
                  <input
                    type="text"
                    required
                    value={critCodigo}
                    onChange={(e) => setCritCodigo(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Finalidade da Análise</label>
                  <select
                    value={critFinalidade}
                    onChange={(e) => setCritFinalidade(e.target.value as CriterioJuri['finalidade'])}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 dark:text-white"
                  >
                    <option value="Recurso">Admissão a Recurso</option>
                    <option value="Aprovacao">Aprovação Direta</option>
                    <option value="Reprovacao">Não Aprovação / Retenção</option>
                    <option value="Recuperacao">Recuperação Pedagógica</option>
                    <option value="Situacao_Especial">Situação Especial</option>
                    <option value="Aguardar_Documentacao">Aguardar Documentação</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Nível de Ensino</label>
                  <select
                    value={critNivelEscopo}
                    onChange={(e) => setCritNivelEscopo(e.target.value as any)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 dark:text-white"
                  >
                    <option value="Todos">Todos os Níveis</option>
                    <option value="Primario">Ensino Primário (Inic.–6ª, 0–10)</option>
                    <option value="ICiclo">Iº Ciclo (7ª–9ª, 0–20)</option>
                    <option value="IICiclo">IIº Ciclo / Técnico (10ª–13ª, 0–20)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Regime de Classe</label>
                  <select
                    value={critRegimeEscopo}
                    onChange={(e) => setCritRegimeEscopo(e.target.value as any)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 dark:text-white"
                  >
                    <option value="Todas">Todas as Classes</option>
                    <option value="Final">Apenas Classes Finais (6ª, 9ª, 12ª, 13ª)</option>
                    <option value="NaoFinal">Apenas Classes Não Finais</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Nome do Critério *</label>
                <input
                  type="text"
                  required
                  value={critNome}
                  onChange={(e) => setCritNome(e.target.value)}
                  placeholder="Ex: Admissão a Recurso com 40% a 49% e Matemática Positiva"
                  className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Descrição</label>
                <textarea
                  rows={2}
                  value={critDescricao}
                  onChange={(e) => setCritDescricao(e.target.value)}
                  placeholder="Explicação do propósito pedagógico do critério..."
                  className="w-full p-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="p-3 bg-indigo-50/60 dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 rounded-xl space-y-2.5">
                <span className="font-bold text-indigo-950 dark:text-indigo-200 uppercase text-[10px] block">Condição de Disparo:</span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Parâmetro de Análise</label>
                    <select
                      value={critCondCampo}
                      onChange={(e) => setCritCondCampo(e.target.value as CondicaoCriterio['campo'])}
                      className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-semibold dark:text-white"
                    >
                      <option value="percentagem">Percentagem de Aproveitamento (%)</option>
                      <option value="media">Média Geral (Valores)</option>
                      <option value="disciplinas_positivas">N.º de Disciplinas Positivas</option>
                      <option value="disciplinas_negativas">N.º de Disciplinas Negativas</option>
                      <option value="nota_minima">Nota Mínima Global</option>
                      <option value="disciplina_especifica">Disciplina Específica</option>
                      <option value="frequencia">Assiduidade (%)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Operador</label>
                    <select
                      value={critCondOperador}
                      onChange={(e) => setCritCondOperador(e.target.value as CondicaoCriterio['operador'])}
                      className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-semibold dark:text-white"
                    >
                      <option value="between">Entre (Min e Max)</option>
                      <option value=">=">Maior ou Igual (&gt;=)</option>
                      <option value="<=">Menor ou Igual (&lt;=)</option>
                      <option value="==">Igual a (=)</option>
                    </select>
                  </div>
                </div>

                {critCondCampo === 'disciplina_especifica' && (
                  <div>
                    <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Disciplina Específica</label>
                    <select
                      value={critCondDisc}
                      onChange={(e) => setCritCondDisc(e.target.value)}
                      className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                    >
                      {disciplinasEscopoComissao.map((nomeD) => (
                        <option key={nomeD} value={nomeD}>{nomeD}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Valor Mínimo</label>
                    <input
                      type="number"
                      step="0.1"
                      disabled={critCondOperador === '<='}
                      value={critCondMin}
                      onChange={(e) => setCritCondMin(Number(e.target.value))}
                      className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white disabled:opacity-40"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Valor Máximo</label>
                    <input
                      type="number"
                      step="0.1"
                      disabled={critCondOperador === '>=' || critCondOperador === '=='}
                      value={critCondMax}
                      onChange={(e) => setCritCondMax(Number(e.target.value))}
                      className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white disabled:opacity-40"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Lógica</label>
                    <select
                      value={critCondLogico}
                      onChange={(e) => setCritCondLogico(e.target.value as 'E' | 'OU' | 'NAO')}
                      className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                    >
                      <option value="E">E (Obrigatório)</option>
                      <option value="OU">OU (Alternativo)</option>
                      <option value="NAO">NÃO (Inverso)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 rounded-xl space-y-2.5">
                <label className="flex items-center gap-2 font-bold text-emerald-900 dark:text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={critUsarAcaoNota}
                    onChange={(e) => setCritUsarAcaoNota(e.target.checked)}
                    className="rounded"
                  />
                  <span>Ativar Ação Executável em Notas (Elevar Negativas / Melhorar Notas Baixas)</span>
                </label>

                {critUsarAcaoNota && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Tipo de Ajuste</label>
                        <select
                          value={critAcaoTipo}
                          onChange={(e) => setCritAcaoTipo(e.target.value as any)}
                          className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                        >
                          <option value="ARREDONDAR_PARA_MINIMA">Elevar para Nota Mínima Alvo</option>
                          <option value="SOMAR_PONTOS">Somar Pontos de Compensação</option>
                          <option value="DEFINIR_MINIMA_CONDICIONAL">Definir Nota Mínima Condicional</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Aplicar Em</label>
                        <select
                          value={critAcaoAplicarEm}
                          onChange={(e) => setCritAcaoAplicarEm(e.target.value as any)}
                          className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                        >
                          <option value="TODAS_NEGATIVAS">Apenas Disciplinas Negativas</option>
                          <option value="NOTAS_BAIXAS_POSITIVAS">Positivas Baixas</option>
                          <option value="AMBAS">Negativas e Notas Baixas</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Nota Alvo / Teto</label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={regimePedagogicoAtivo.escalaMax}
                          value={critAcaoNotaAlvo}
                          onChange={(e) => setCritAcaoNotaAlvo(Number(e.target.value))}
                          className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Tolerância (-v)</label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={10}
                          value={critAcaoTolerancia}
                          onChange={(e) => setCritAcaoTolerancia(Number(e.target.value))}
                          className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                        />
                      </div>
                      {critAcaoTipo === 'SOMAR_PONTOS' ? (
                        <div>
                          <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Bónus (+v)</label>
                          <input
                            type="number"
                            step="0.5"
                            min={0.5}
                            max={5}
                            value={critAcaoIncremento}
                            onChange={(e) => setCritAcaoIncremento(Number(e.target.value))}
                            className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Máx. Discip.</label>
                          <input
                            type="number"
                            min={1}
                            max={15}
                            value={critAcaoMaxDiscs}
                            onChange={(e) => setCritAcaoMaxDiscs(Number(e.target.value))}
                            className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Assid. Mín (%)</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={critAcaoFreqMin}
                          onChange={(e) => setCritAcaoFreqMin(Number(e.target.value))}
                          className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                        />
                      </div>
                    </div>

                    {/* Disciplinas obrigatórias positivas (X, Y...) + Bónus até +2v + Ajuste Proporcional de Justiça */}
                    <div className="pt-2 border-t border-emerald-200 dark:border-emerald-800 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Bónus Acima da Mínima</label>
                          <select
                            value={critBonusAcimaMinima}
                            onChange={(e) => setCritBonusAcimaMinima(Number(e.target.value))}
                            className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                          >
                            <option value={0}>Nota Mínima Exata (+0v)</option>
                            <option value={1}>Mínima + 1 valor (+1v)</option>
                            <option value={2}>Mínima + 2 valores (+2v)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Máx. Negativas Elegíveis</label>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={critMaxNegativasAdmissiveis}
                            onChange={(e) => setCritMaxNegativasAdmissiveis(Number(e.target.value))}
                            className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-gray-600 dark:text-slate-400 mb-0.5">Tecto Ajuste Proporcional</label>
                          <input
                            type="number"
                            step="0.5"
                            min={0.5}
                            max={2}
                            disabled={!critAjusteProporcionalAprovados}
                            value={critMaxBonusProporcional}
                            onChange={(e) => setCritMaxBonusProporcional(Number(e.target.value))}
                            className="w-full p-1.5 border dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-xs font-bold dark:text-white disabled:opacity-40"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-emerald-900 dark:text-emerald-300 mb-1">
                          Exigir Positiva nas Disciplinas (opcional — ex: Língua Portuguesa, Matemática):
                        </label>
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1.5 bg-white dark:bg-slate-900 rounded-lg border border-emerald-200 dark:border-slate-700">
                          {disciplinasEscopoComissao.map((discNome) => {
                            const selected = critDisciplinasObrigPositivas.includes(discNome);
                            return (
                              <label
                                key={discNome}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                                  selected
                                    ? 'bg-emerald-600 text-white border-emerald-700'
                                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  className="sr-only"
                                  checked={selected}
                                  onChange={(e) =>
                                    setCritDisciplinasObrigPositivas((prev) =>
                                      e.target.checked ? [...prev, discNome] : prev.filter((x) => x !== discNome)
                                    )
                                  }
                                />
                                {discNome}
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <label className="flex items-start gap-2 text-[11px] font-bold text-amber-900 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={critAjusteProporcionalAprovados}
                          onChange={(e) => setCritAjusteProporcionalAprovados(e.target.checked)}
                          className="mt-0.5 rounded"
                        />
                        <span>
                          Ajustar proporcionalmente as notas dos alunos já aprovados sem nenhuma regra (garante justiça pedagógica sem nunca diminuir notas).
                        </span>
                      </label>
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 text-[11px] font-semibold text-indigo-800 dark:text-indigo-300 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={critSalvarNaBiblioteca}
                    onChange={(e) => setCritSalvarNaBiblioteca(e.target.checked)}
                    className="rounded"
                  />
                  <span>Guardar também na Biblioteca de Regras da Escola (para reutilizar noutros júris)</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalCriterioAberto(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-lg font-bold text-gray-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold cursor-pointer"
                >
                  {criterioEditandoId ? 'Guardar Alterações' : 'Homologar Critério'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: PRÉ-VISUALIZAÇÃO DE AJUSTES DE NOTAS POR CRITÉRIOS                 */}
      {/* ========================================================================= */}
      {modalSimulacaoNotas && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-slate-700">
            <div className="flex items-center justify-between border-b dark:border-slate-700 pb-3">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-600" />
                  <span>Simulação Antes → Depois (Execução de Critérios nas Pautas)</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Revise os estudantes elegíveis e confirme quais ajustes deseja homologar na pauta e na Ata Oficial.
                </p>
              </div>
              <button onClick={() => setModalSimulacaoNotas(false)} className="text-gray-400 hover:text-gray-600 font-bold">✕</button>
            </div>

            {/* Abas: Todas | Beneficiados pela Regra | Ajuste Proporcional de Justiça */}
            {(() => {
              const qtdRegra = propostasSimulacao.filter((p) => p.tipoAjuste !== 'AJUSTE_PROPORCIONAL_JUSTICA').length;
              const qtdProp = propostasSimulacao.filter((p) => p.tipoAjuste === 'AJUSTE_PROPORCIONAL_JUSTICA').length;
              const filtradasSim = propostasSimulacao.filter((p) => {
                if (abaSimulacao === 'regra') return p.tipoAjuste !== 'AJUSTE_PROPORCIONAL_JUSTICA';
                if (abaSimulacao === 'proporcional') return p.tipoAjuste === 'AJUSTE_PROPORCIONAL_JUSTICA';
                return true;
              });
              return (
                <>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAbaSimulacao('todas')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        abaSimulacao === 'todas' ? 'bg-slate-900 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Todas ({propostasSimulacao.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAbaSimulacao('regra')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        abaSimulacao === 'regra' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                      }`}
                    >
                      Beneficiados pela Regra ({qtdRegra})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAbaSimulacao('proporcional')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        abaSimulacao === 'proporcional' ? 'bg-amber-600 text-white' : 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      Já Aprovados — Ajuste Proporcional ({qtdProp})
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-gray-200 dark:border-slate-700 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900 text-[10px] font-black uppercase text-white border-b dark:border-slate-700">
                        <tr>
                          <th className="p-2.5 w-10 text-center">Sel.</th>
                          <th className="p-2.5">Estudante</th>
                          <th className="p-2.5">Turma</th>
                          <th className="p-2.5">Disciplina</th>
                          <th className="p-2.5 text-center">Antes</th>
                          <th className="p-2.5 text-center">Depois</th>
                          <th className="p-2.5">Tipo &amp; Critério</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                        {filtradasSim.map((p) => {
                          const key = `${p.alunoId}::${p.disciplinaId}`;
                          const checked = Boolean(chavesSelecionadasSimulacao[key]);
                          const ehProp = p.tipoAjuste === 'AJUSTE_PROPORCIONAL_JUSTICA';
                          return (
                            <tr key={key} className="hover:bg-gray-50 dark:hover:bg-slate-800/50">
                              <td className="p-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setChavesSelecionadasSimulacao((prev) => ({
                                      ...prev,
                                      [key]: e.target.checked
                                    }))
                                  }
                                />
                              </td>
                              <td className="p-2.5 font-bold text-gray-900 dark:text-white">{p.alunoNome}</td>
                              <td className="p-2.5 text-gray-600 dark:text-slate-300">{p.turmaNome}</td>
                              <td className="p-2.5 font-semibold">{p.disciplinaNome}</td>
                              <td className="p-2.5 text-center font-mono font-bold text-red-700 dark:text-red-400">{p.notaAntes}v</td>
                              <td className="p-2.5 text-center font-mono font-black text-emerald-700 dark:text-emerald-400">{p.notaDepois}v</td>
                              <td className="p-2.5 text-[11px] text-gray-600 dark:text-slate-300">
                                <span
                                  className={`inline-block mr-1.5 px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                    ehProp ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {ehProp ? 'Justiça Prop.' : 'Regra'}
                                </span>
                                <strong>{p.criterioCodigo}:</strong> {p.criterioNome}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}

            <div className="flex justify-between items-center pt-3 border-t dark:border-slate-700">
              <span className="text-xs font-bold text-gray-600 dark:text-slate-300">
                {Object.values(chavesSelecionadasSimulacao).filter(Boolean).length} de {propostasSimulacao.length} selecionado(s)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalSimulacaoNotas(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-lg font-bold text-xs text-gray-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleAplicarPropostasSelecionadas}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs cursor-pointer"
                >
                  Homologar Ajustes na Pauta
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CRIAR NOVA COMISSÃO                                                */}
      {/* ========================================================================= */}
      {modalNovaComissao && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-slate-700">
            <div className="flex items-center justify-between border-b dark:border-slate-700 pb-3">
              <h3 className="text-base font-black text-gray-900 dark:text-white">Constituir Nova Comissão de Júri</h3>
              <button onClick={() => setModalNovaComissao(false)} className="text-gray-400 hover:text-gray-600 font-bold">✕</button>
            </div>

            <form onSubmit={handleCriarNovaComissao} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Nome da Comissão *</label>
                <input
                  type="text"
                  required
                  value={novaComNome}
                  onChange={(e) => setNovaComNome(e.target.value)}
                  placeholder="Ex: Comissão de Júri de Exames Finais - 9ª Classe"
                  className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Número da Sessão</label>
                  <input
                    type="text"
                    value={novaComSessao}
                    onChange={(e) => setNovaComSessao(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-mono font-bold bg-white dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Classe Abrangida *</label>
                  <select
                    value={novaComClasse}
                    onChange={(e) => setNovaComClasse(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                  >
                    {classesDisponiveis.map((cls) => (
                      <option key={`nova-cls-${cls}`} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Presidente *</label>
                  <select
                    required
                    value={novaComPresidenteId}
                    onChange={(e) => setNovaComPresidenteId(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                  >
                    <option value="">Selecione...</option>
                    {funcionarios.map((f) => (
                      <option key={f.id} value={f.id}>{f.nomeCompleto} ({f.cargo})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">1º Vogal *</label>
                  <select
                    required
                    value={novaComVogal1Id}
                    onChange={(e) => setNovaComVogal1Id(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                  >
                    <option value="">Selecione...</option>
                    {funcionarios.map((f) => (
                      <option key={`v1-${f.id}`} value={f.id}>{f.nomeCompleto}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">2º Vogal *</label>
                  <select
                    required
                    value={novaComVogal2Id}
                    onChange={(e) => setNovaComVogal2Id(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                  >
                    <option value="">Selecione...</option>
                    {funcionarios.map((f) => (
                      <option key={`v2-${f.id}`} value={f.id}>{f.nomeCompleto}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Secretário do Júri (Opcional)</label>
                <select
                  value={novaComSecretarioId}
                  onChange={(e) => setNovaComSecretarioId(e.target.value)}
                  className="w-full p-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                >
                  <option value="">Nenhum / Não Atribuído</option>
                  {funcionarios.map((f) => (
                    <option key={`sec-${f.id}`} value={f.id}>{f.nomeCompleto} ({f.cargo})</option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalNovaComissao(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-lg font-bold text-gray-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold cursor-pointer"
                >
                  Constituir Comissão
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EDITAR COMISSÃO                                                    */}
      {/* ========================================================================= */}
      {modalEditarComissao && comissaoSendoEditada && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-slate-700">
            <div className="flex items-center justify-between border-b dark:border-slate-700 pb-3">
              <div className="flex items-center space-x-2 text-indigo-700 dark:text-indigo-400">
                <Edit2 className="w-5 h-5" />
                <h3 className="text-base font-black text-gray-900 dark:text-white">Editar Comissão de Júri</h3>
              </div>
              <button onClick={() => setModalEditarComissao(false)} className="text-gray-400 hover:text-gray-600 font-bold">✕</button>
            </div>

            <form onSubmit={handleSalvarEdicaoComissao} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Nome da Comissão *</label>
                <input
                  type="text"
                  required
                  value={editComNome}
                  onChange={(e) => setEditComNome(e.target.value)}
                  className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Número da Sessão</label>
                  <input
                    type="text"
                    value={editComSessao}
                    onChange={(e) => setEditComSessao(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-mono font-bold bg-white dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Classe Abrangida *</label>
                  <select
                    value={editComClasse}
                    onChange={(e) => setEditComClasse(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                  >
                    {classesDisponiveis.map((cls) => (
                      <option key={`edit-cls-${cls}`} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Presidente *</label>
                  <select
                    required
                    value={editComPresidenteId}
                    onChange={(e) => setEditComPresidenteId(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                  >
                    <option value="">Selecione...</option>
                    {funcionarios.map((f) => (
                      <option key={`edit-pres-${f.id}`} value={f.id}>{f.nomeCompleto}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">1º Vogal *</label>
                  <select
                    required
                    value={editComVogal1Id}
                    onChange={(e) => setEditComVogal1Id(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                  >
                    <option value="">Selecione...</option>
                    {funcionarios.map((f) => (
                      <option key={`edit-v1-${f.id}`} value={f.id}>{f.nomeCompleto}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">2º Vogal *</label>
                  <select
                    required
                    value={editComVogal2Id}
                    onChange={(e) => setEditComVogal2Id(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                  >
                    <option value="">Selecione...</option>
                    {funcionarios.map((f) => (
                      <option key={`edit-v2-${f.id}`} value={f.id}>{f.nomeCompleto}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Secretário</label>
                <select
                  value={editComSecretarioId}
                  onChange={(e) => setEditComSecretarioId(e.target.value)}
                  className="w-full p-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                >
                  <option value="">Nenhum / Não Atribuído</option>
                  {funcionarios.map((f) => (
                    <option key={`edit-sec-${f.id}`} value={f.id}>{f.nomeCompleto}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Período Letivo</label>
                  <input
                    type="text"
                    value={editComPeriodo}
                    onChange={(e) => setEditComPeriodo(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Curso Curricular</label>
                  <input
                    type="text"
                    value={editComCurso}
                    onChange={(e) => setEditComCurso(e.target.value)}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Finalidade Oficial</label>
                <textarea
                  rows={2}
                  value={editComFinalidade}
                  onChange={(e) => setEditComFinalidade(e.target.value)}
                  className="w-full p-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalEditarComissao(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-lg font-bold text-gray-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold cursor-pointer"
                >
                  Gravar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ALTERAR NOTA NA PAUTA PELO JÚRI                                    */}
      {/* ========================================================================= */}
      {modalAlterarNotaJuri && alunoParaAlterarNota && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-gray-200 dark:border-slate-700">
            <div className="flex items-center justify-between border-b dark:border-slate-700 pb-3">
              <div className="flex items-center space-x-2 text-indigo-700 dark:text-indigo-400">
                <Gavel className="w-5 h-5" />
                <h3 className="text-base font-black text-gray-900 dark:text-white">Alterar Nota na Pauta pelo Júri</h3>
              </div>
              <button onClick={() => setModalAlterarNotaJuri(false)} className="text-gray-400 hover:text-gray-600 font-bold">✕</button>
            </div>

            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-xl p-3 text-xs text-amber-900 dark:text-amber-100 space-y-1">
              <p className="font-bold flex items-center space-x-1">
                <Scale className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>Poder Deliberativo Colegial do Júri (MED Angola)</span>
              </p>
              <p>
                A alteração fica registada na auditoria e refletida imediatamente nas pautas, médias gerais e relatórios oficiais.
              </p>
            </div>

            <form onSubmit={handleSalvarAlteracaoNota} className="space-y-3 text-xs">
              <div className="p-3 bg-gray-50 dark:bg-slate-800 rounded-xl space-y-1 border border-gray-200 dark:border-slate-700">
                <div className="font-bold text-gray-900 dark:text-white">{alunoParaAlterarNota.nomeCompleto}</div>
                <div className="text-gray-500 dark:text-slate-400 text-[11px]">
                  Proc. {alunoParaAlterarNota.numeroProcesso || alunoParaAlterarNota.codigoMatricula} • Turma:{' '}
                  {turmas.find((t) => t.id === alunoParaAlterarNota.turmaId)?.nome}
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Disciplina *</label>
                <select
                  value={discParaAlterarNotaId}
                  onChange={(e) => {
                    const novoId = e.target.value;
                    setDiscParaAlterarNotaId(novoId);
                    const alAnalise = analisesAlunos.find((a) => a.aluno.id === alunoParaAlterarNota.id);
                    const det = alAnalise?.disciplinasDetalhadas.find((d) => d.disciplinaId === novoId);
                    setNovaNotaJuri(det ? det.notaEfetiva : 0);
                  }}
                  className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white"
                >
                  {(analisesAlunos.find((a) => a.aluno.id === alunoParaAlterarNota.id)?.disciplinasDetalhadas || []).map((d) => (
                    <option key={`opt-alter-disc-${d.disciplinaId}`} value={d.disciplinaId}>
                      {d.disciplinaNome} (Atual: {d.notaEfetiva}v)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Nova Nota Deliberada *</label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={regimePedagogicoAtivo.escalaMax}
                      step={0.1}
                      value={novaNotaJuri}
                      onChange={(e) => setNovaNotaJuri(Number(e.target.value))}
                      className="w-full p-2 border dark:border-slate-600 rounded-lg font-black text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-800 text-sm"
                    />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Decisão Colegial do Aluno</label>
                  <select
                    value={decisaoAcompanhante}
                    onChange={(e) => setDecisaoAcompanhante(e.target.value as 'Aprovar' | 'Recurso' | 'Nao_Aprovar' | 'Manter')}
                    className="w-full p-2 border dark:border-slate-600 rounded-lg font-bold bg-white dark:bg-slate-800 dark:text-white"
                  >
                    <option value="Aprovar">Aprovar (Transição)</option>
                    <option value="Recurso">Admitir a Recurso</option>
                    <option value="Nao_Aprovar">Não Aprovar (Retenção)</option>
                    <option value="Manter">Manter Deliberação Existente</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">Justificativa da Alteração na Pauta *</label>
                <textarea
                  required
                  rows={2}
                  value={justificativaAlteracaoNota}
                  onChange={(e) => setJustificativaAlteracaoNota(e.target.value)}
                  placeholder="Ex: Aluno contemplado por aprovação por compensação..."
                  className="w-full p-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalAlterarNotaJuri(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-lg font-bold text-gray-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg font-bold cursor-pointer"
                >
                  Homologar Nota na Pauta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 dark:border-slate-700 space-y-4">
            <div className={`flex items-center space-x-2 ${confirmDialog.perigoso ? 'text-rose-600' : 'text-indigo-700 dark:text-indigo-400'}`}>
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-black text-gray-900 dark:text-white">{confirmDialog.titulo}</h3>
            </div>
            <p className="text-xs text-gray-600 dark:text-slate-300 leading-relaxed">{confirmDialog.descricao}</p>
            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 text-xs font-bold text-gray-700 dark:text-slate-200 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className={`px-4 py-2 text-xs font-bold text-white rounded-xl cursor-pointer ${
                  confirmDialog.perigoso ? 'bg-rose-600 hover:bg-rose-700' : 'bg-indigo-700 hover:bg-indigo-800'
                }`}
              >
                {confirmDialog.acaoTexto}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
