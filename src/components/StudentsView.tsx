import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  Search, 
  Plus, 
  Upload, 
  CheckCircle, 
  AlertCircle, 
  GraduationCap, 
  FileText, 
  BookOpen,
  Calendar,
  Phone,
  UserCheck,
  ShieldCheck,
  ArrowRight,
  Camera,
  Image as ImageIcon,
  Trash2,
  Check,
  Award,
  FileCheck2,
  FileSpreadsheet,
  Printer,
  Download,
  CheckCircle2,
  QrCode,
  HeartPulse,
  AlertTriangle,
  Clock,
  CreditCard,
  MessageSquare,
  DollarSign,
  Edit2,
  Trophy,
  Receipt,
  UserPlus,
  Archive,
  ArchiveRestore,
  Eye,
  LayoutGrid,
  List,
  X
} from 'lucide-react';
import { StudentRankingSection } from './StudentRankingSection';
import { StudentProfile360View } from './StudentProfile360View';
import { 
  Aluno, 
  Turma, 
  EstadoAluno, 
  Genero, 
  HistoricoAnoAnterior, 
  HistoricoEscolarCompleto, 
  HistoricoClasseDisciplinas, 
  NotaFinalDisciplinaHistorico,
  OcorrenciaHistoricoAluno,
  FaltasAnoHistorico,
  DividasAnoHistorico,
  Escola,
  NotaMultiAno,
  Funcionario,
  ConsultaAdmissao
} from '../types';
import * as XLSX from 'xlsx';
import { dbService } from '../services/storage';
import { notificationService } from '../services/notificationService';
import { validarElegibilidadeCertificado, formatarTextoPorGenero, obterInformacaoEscala } from '../services/macEngine';
import { converterNotaParaCertificadoExtenso, converterNotaParaExtenso } from '../utils/numberToWords';
import { downloadHtmlDocument, downloadExcelFile, downloadElementAsPdf } from '../utils/curriculoAngola';
import { processarFotoUpload } from '../utils/imageCompressor';
import {
  obterTituloChefeSecretaria,
  obterNomeChefeSecretaria,
  obterTituloDiretorSimples,
  obterNomeDiretorGeral
} from '../utils/directorHelper';
import { AngolaDateInput } from './AngolaDateInput';
import { formatarDataAngolana, formatarDataHoraAngolana } from '../utils/dateFormat';
import { filtrarDisciplinasDaClasse, ordenarNotasHistoricoPorDisciplinas } from '../services/academicHierarchyService';
import { LocationPicker, NaturalidadeInput, NacionalidadeInput } from './LocationPicker';
import { locationService } from '../services/locationService';
import { InsigniaAngola } from '../constants/insignia';
import { OfficialQrCode, gerarPayloadQrDocumento, gerarPayloadQrEstudante } from '../utils/qrCodeUtils';
import { downloadElementAsPdf as downloadExactPdf } from '../utils/pdfGenerator';
import { StudentClassListPdfDocument } from './StudentClassListPdfDocument';
import {
  avaliarEstadoDocumento,
  filtrarDocumentosEmAlertaAlunos,
  getDataValidadeAluno
} from '../utils/documentExpiryHelper';
import { ExcelSchoolDataImportModal } from './ExcelSchoolDataImportModal';
import {
  EnrollmentReceiptSheetModal,
  ReciboMatriculaSlot,
  converterAlunoParaSlot
} from './EnrollmentReceiptSheetModal';
import { StudentEnrollmentFormPdfModal } from './StudentEnrollmentFormPdfModal';
import {
  avaliarProgressaoAluno,
  AvaliacaoProgressaoAluno,
  ordenarClassesMED,
  CLASSES_ORDEM_MED
} from '../utils/enrollmentProgression';
import { 
  sanitizeSearchInput, 
  safeSearchMatch, 
  useDebouncedSearch 
} from '../utils/securitySanitizer';
import {
  resolverPermissoesDelegacaoEComissao
} from '../utils/delegationAndCommissionHelper';
import { 
  CLASSES_ENSINO_PRIMARIO,
  CLASSES_PRIMEIRO_CICLO,
  CLASSES_SEGUNDO_CICLO,
  CURSOS_SEGUNDO_CICLO,
  TODAS_CLASSES_OFICIAIS_MED,
  normalizarClasse,
  isSegundoCiclo,
  isProfessorCoordenadorTurma,
  getTurmasPorClasse,
  getSalaDaTurma,
  getCursoDaTurma,
  getDisciplinasMatrizOficial,
  resolverNomesDisciplinasPorClasseECurso
} from '../services/academicHierarchyService';
import { PeriodLockedBanner } from './PeriodUnlockComponents';

interface StudentsViewProps {
  escola?: Escola;
  alunos: Aluno[];
  turmas: Turma[];
  initialSubTab?: 'lista' | 'ranking' | 'historico' | 'consultas' | 'arquivo';
  currentUser?: Funcionario;
  atribuicoes?: any[];
  onSalvarAluno: (aluno: Aluno) => void;
  onExcluirAluno: (id: string) => void;
  onIrParaFinanceiro?: (subTab: 'pagamentos' | 'cobranca_rapida', alunoId?: string) => void;
  onIrParaNotas?: () => void;
  onIrParaDocumentos?: (docTab: 'boletins' | 'declaracoes' | 'passes_escolares') => void;
}

// Matriz oficial do currículo do Ministério da Educação de Angola por ciclo e classe
export const CURRICULO_POR_CLASSE: Record<string, string[]> = {
  'Iniciação': ['Língua Portuguesa', 'Matemática', 'Estudo do Meio', 'Expressão Motora', 'Expressão Plástica e Musical'],
  '1ª': ['Língua Portuguesa', 'Matemática', 'Estudo do Meio', 'Educação Moral e Cívica', 'Educação Visual e Plástica', 'Educação Musical', 'Educação Física'],
  '2ª': ['Língua Portuguesa', 'Matemática', 'Estudo do Meio', 'Educação Moral e Cívica', 'Educação Visual e Plástica', 'Educação Musical', 'Educação Física'],
  '3ª': ['Língua Portuguesa', 'Matemática', 'Estudo do Meio', 'Educação Moral e Cívica', 'Educação Visual e Plástica', 'Educação Musical', 'Educação Física'],
  '4ª': ['Língua Portuguesa', 'Matemática', 'Estudo do Meio', 'Educação Moral e Cívica', 'Educação Visual e Plástica', 'Educação Musical', 'Educação Física'],
  '5ª': ['Língua Portuguesa', 'Matemática', 'Ciências da Natureza', 'História', 'Geografia', 'Educação Moral e Cívica', 'Educação Visual e Plástica', 'Educação Musical', 'Educação Física'],
  '6ª': ['Língua Portuguesa', 'Matemática', 'Ciências da Natureza', 'História', 'Geografia', 'Educação Moral e Cívica', 'Educação Visual e Plástica', 'Educação Musical', 'Educação Física'],
  '7ª': ['Língua Portuguesa', 'Matemática', 'Física', 'Química', 'Biologia', 'Geografia', 'História', 'Língua Francesa', 'Língua Inglesa', 'Educação Visual e Plástica', 'Educação Física', 'Educação Moral e Cívica'],
  '8ª': ['Língua Portuguesa', 'Matemática', 'Física', 'Química', 'Biologia', 'Geografia', 'História', 'Língua Francesa', 'Língua Inglesa', 'Educação Visual e Plástica', 'Educação Física', 'Educação Moral e Cívica'],
  '9ª': ['Língua Portuguesa', 'Matemática', 'Física', 'Química', 'Biologia', 'Geografia', 'História', 'Língua Francesa', 'Língua Inglesa', 'Educação Visual e Plástica', 'Educação Física', 'Educação Moral e Cívica'],
  '10ª': ['Língua Portuguesa', 'Literatura', 'Matemática', 'Física', 'Química', 'Biologia', 'Geografia', 'História', 'Filosofia', 'Língua Inglesa', 'Língua Francesa', 'Informática / TIC', 'Educação Física'],
  '11ª': ['Língua Portuguesa', 'Literatura', 'Matemática', 'Física', 'Química', 'Biologia', 'Geografia', 'História', 'Filosofia', 'Língua Inglesa', 'Língua Francesa', 'Informática / TIC', 'Educação Física'],
  '12ª': ['Língua Portuguesa', 'Literatura', 'Matemática', 'Física', 'Química', 'Biologia', 'Geografia', 'História', 'Filosofia', 'Língua Inglesa', 'Língua Francesa', 'Informática / TIC', 'Educação Física'],
  '13ª': ['Língua Portuguesa', 'Matemática', 'Física Aplicada', 'Química Aplicada', 'Tecnologias Específicas', 'Desenho Técnico', 'Empreendedorismo', 'Estágio Profissional / PAP']
};

// Disciplinas padrão do currículo de Angola para seleção rápida
const DISCIPLINAS_ANGOLA_PADRAO = [
  'Língua Portuguesa',
  'Matemática',
  'Estudo do Meio',
  'Ciências da Natureza',
  'Física',
  'Química',
  'Biologia',
  'História',
  'Geografia',
  'Língua Inglesa',
  'Língua Francesa',
  'Educação Física',
  'Educação Moral e Cívica',
  'Educação Visual e Plástica',
  'Educação Musical',
  'Informática / TIC',
  'Geologia',
  'Filosofia',
  'Desenho Técnico'
];

const TODAS_CLASSES_HISTORICO = [
  'Iniciação',
  '1ª', '2ª', '3ª', '4ª', '5ª', '6ª',
  '7ª', '8ª', '9ª',
  '10ª', '11ª', '12ª', '13ª'
];

function ordenarClassesHistorico(classes: HistoricoClasseDisciplinas[]): HistoricoClasseDisciplinas[] {
  return [...classes].sort((a, b) => {
    const nA = normalizarClasse(a.classe);
    const nB = normalizarClasse(b.classe);
    const iA = TODAS_CLASSES_HISTORICO.indexOf(nA);
    const iB = TODAS_CLASSES_HISTORICO.indexOf(nB);
    if (iA === -1 && iB === -1) return a.classe.localeCompare(b.classe);
    if (iA === -1) return 1;
    if (iB === -1) return -1;
    return iA - iB;
  });
}

// Determina as classes obrigatórias do ciclo para o histórico do estudante conforme MED Angola
export const obterClassesDoCiclo = (classeReferencia?: string, curso?: string): string[] => {
  const norm = (classeReferencia || '').trim();
  
  // Ensino Primário: da 1ª até à 6ª Classe
  if (['1ª', '2ª', '3ª', '4ª', '5ª', '6ª', 'Iniciação'].some(c => norm.includes(c)) || norm.toLowerCase().includes('primário')) {
    const primarias = ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª'];
    const idx = primarias.findIndex(c => norm.includes(c));
    // Para a 6ª classe (conclusão do nível) aparecem todas as classes da 1ª à 6ª.
    // Para classes em curso, aparecem as classes cursadas até à atual.
    if (idx >= 0 && !norm.includes('6ª')) {
      return primarias.slice(0, idx + 1);
    }
    return primarias;
  }

  // Iº Ciclo do Ensino Secundário Geral: 7ª, 8ª e 9ª Classe
  if (['7ª', '8ª', '9ª'].some(c => norm.includes(c)) || norm.toLowerCase().includes('i ciclo') || norm.toLowerCase().includes('1º ciclo')) {
    const primeiroCiclo = ['7ª', '8ª', '9ª'];
    const idx = primeiroCiclo.findIndex(c => norm.includes(c));
    if (idx >= 0 && !norm.includes('9ª')) {
      return primeiroCiclo.slice(0, idx + 1);
    }
    return primeiroCiclo;
  }

  // Ensino Técnico Profissional: 10ª à 13ª Classe
  const isTecnico = norm.includes('13ª') || (curso && (curso.toLowerCase().includes('técnico') || curso.toLowerCase().includes('informática') || curso.toLowerCase().includes('construção') || curso.toLowerCase().includes('eletricidade') || curso.toLowerCase().includes('enfermagem') || curso.toLowerCase().includes('contabilidade')));
  if (isTecnico) {
    const tecnico = ['10ª', '11ª', '12ª', '13ª'];
    const idx = tecnico.findIndex(c => norm.includes(c));
    if (idx >= 0 && !norm.includes('13ª') && !norm.includes('12ª')) {
      return tecnico.slice(0, idx + 1);
    }
    return tecnico;
  }

  // IIº Ciclo do Ensino Secundário Geral (PUNIV / Geral): 10ª à 12ª Classe
  const segundoCiclo = ['10ª', '11ª', '12ª'];
  const idx = segundoCiclo.findIndex(c => norm.includes(c));
  if (idx >= 0 && !norm.includes('12ª')) {
    return segundoCiclo.slice(0, idx + 1);
  }
  return segundoCiclo;
};

export const StudentsView: React.FC<StudentsViewProps> = ({
  escola: escolaProp,
  alunos: alunosOriginais,
  turmas: turmasOriginais,
  initialSubTab,
  currentUser,
  atribuicoes,
  onSalvarAluno,
  onExcluirAluno,
  onIrParaFinanceiro,
  onIrParaNotas,
  onIrParaDocumentos
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [configSistema, setConfigSistema] = useState(() => dbService.getConfiguracaoSistema());
  useEffect(() => {
    const syncConfig = () => setConfigSistema(dbService.getConfiguracaoSistema());
    window.addEventListener('sge_dados_atualizados_remoto', syncConfig);
    return () => window.removeEventListener('sge_dados_atualizados_remoto', syncConfig);
  }, []);
  const escola = escolaProp || dbService.getEscolaAtiva();
  const visibilidadeUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola),
    [currentUser, escola]
  );
  const podeVerDocIdentAluno = visibilidadeUsuario.dadosSensiveis.verDocumentosIdentificacaoAlunos;
  const podeVerContactoAluno = visibilidadeUsuario.dadosSensiveis.verContactosAlunosEncarregados;
  const podeVerPropinaAluno = visibilidadeUsuario.dadosSensiveis.verSituacaoFinanceiraPropinasAlunos;

  const [alunoParaEliminar, setAlunoParaEliminar] = useState<Aluno | null>(null);
  const [feedbackAlunoGeral, setFeedbackAlunoGeral] = useState<string | null>(null);
  const [unlockRefreshTick, setUnlockRefreshTick] = useState(0);

  const effectiveUser = currentUser || dbService.getCurrentUser();
  const permissoesDC = useMemo(
    () => resolverPermissoesDelegacaoEComissao(effectiveUser, escola.id, escola.anoLectivoActivo),
    [effectiveUser, escola.id, escola.anoLectivoActivo, unlockRefreshTick]
  );
  const temDelegacaoMatriculas = permissoesDC.temDelegacaoMatriculas;
  const ehComissaoDisciplina = permissoesDC.ehMembroDisciplinaEtica;

  const isProfessor = effectiveUser?.role === 'Professor';
  const ehProfessorRestrito = isProfessor && !temDelegacaoMatriculas && !ehComissaoDisciplina;

  const podeEditarHistoricoNotas = [
    'AdminGeral',
    'DiretorGeral',
    'SubdiretorPedagogico',
    'SubdiretorAdministrativo',
    'SubdirectorAdministrativo',
    'Secretaria',
    'ChefeSecretaria',
    'Secretario',
    'SecretarioEscolar'
  ].includes(effectiveUser?.role || '') || temDelegacaoMatriculas;

  const podeHomologarSubPed = ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico'].includes(effectiveUser?.role || '');
  const podeConfirmarPreCadastro = dbService.isRoleConfirmarPreCadastro(effectiveUser?.role);
  const isCoordenadorPerfilGeral = effectiveUser?.role === 'CoordenadorPedagogico' || effectiveUser?.role === 'CoordenadorTurno';

  const podeAprovarComoCoordenador = (al?: Aluno | null): boolean => {
    if (podeHomologarSubPed || isCoordenadorPerfilGeral || ehComissaoDisciplina) return true;
    if (!al || !effectiveUser?.id) return false;
    const t = turmasOriginais.find(tm => tm.id === al.turmaId);
    if (t && isProfessorCoordenadorTurma(t, effectiveUser.id)) return true;

    const coords = dbService.getCoordenacoes(escola.id, escola.anoLectivoActivo || 'todos').filter(
      c => c.ativo !== false && (c.funcionarioId === effectiveUser.id || c.professorId === effectiveUser.id)
    );
    const normStr = (v?: string) =>
      String(v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
    const classeAlunoNorm = normStr(normalizarClasse(t?.classe || al.classeId || ''));
    const turnoAlunoNorm = normStr(t?.turno);
    const turmaNomeNorm = normStr(t?.nome);

    return coords.some(c => {
      const tipo = normStr(c.tipoCoordenacao);
      if (tipo.includes('pedagogic')) return true;
      if (tipo.includes('classe') && normStr(normalizarClasse(c.classe || '')) === classeAlunoNorm) return true;
      if (tipo.includes('iniciacao') && classeAlunoNorm.includes('iniciacao')) return true;
      if (tipo.includes('turno') && (!c.turno || normStr(c.turno) === turnoAlunoNorm)) return true;
      if (
        tipo.includes('turma') &&
        (c.turmaId === al.turmaId || (turmaNomeNorm && normStr(c.turmaNome) === turmaNomeNorm))
      ) {
        return true;
      }
      return false;
    });
  };

  const atribuicoesTodas = useMemo(() => {
    return atribuicoes || (dbService.getAtribuicoes ? dbService.getAtribuicoes(escola.id, escola.anoLectivoActivo) : []);
  }, [atribuicoes, escola.id, escola.anoLectivoActivo]);

  const horariosTodos = useMemo(() => {
    return dbService.obterHorarios(escola.id, escola.anoLectivoActivo);
  }, [escola.id, escola.anoLectivoActivo]);

  const atribuicoesDoProfessor = useMemo(() => {
    if (!ehProfessorRestrito) return [];
    return atribuicoesTodas.filter((a: any) => a.professorId === effectiveUser?.id);
  }, [ehProfessorRestrito, effectiveUser?.id, atribuicoesTodas]);

  const turmas = useMemo(() => {
    if (!ehProfessorRestrito) return turmasOriginais;
    const ids = new Set<string>(atribuicoesDoProfessor.map((a: any) => a.turmaId));
    horariosTodos.forEach((h: any) => {
      if (h.professorId === effectiveUser?.id && h.turmaId) ids.add(h.turmaId);
    });
    turmasOriginais.forEach((t) => {
      if (isProfessorCoordenadorTurma(t, effectiveUser?.id)) {
        ids.add(t.id);
      }
    });
    return turmasOriginais.filter(t => ids.has(t.id));
  }, [turmasOriginais, ehProfessorRestrito, atribuicoesDoProfessor, horariosTodos, effectiveUser?.id]);

  const alunos = useMemo(() => {
    const base = !ehProfessorRestrito
      ? alunosOriginais
      : alunosOriginais.filter(a => {
          const ids = new Set(turmas.map(t => t.id));
          return ids.has(a.turmaId);
        });
    return [...base].sort((a, b) =>
      (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
    );
  }, [alunosOriginais, ehProfessorRestrito, turmas]);

  const podeEliminarAluno = [
    'AdminGeral',
    'DiretorGeral',
    'SubdiretorPedagogico',
    'SubdiretorAdministrativo',
    'SubdirectorAdministrativo',
    'ChefeSecretaria',
    'Secretario',
    'Secretaria',
    'SecretarioEscolar'
  ].includes(effectiveUser?.role || '');

  const anosLectivosConfigs = useMemo(() => dbService.getAnosLectivosConfigs(escola.id), [escola.id]);
  const anosLectivosDisponiveis = useMemo(() => {
    const fromConfigs = anosLectivosConfigs.map((c: any) => c.rotulo || c.ano).filter(Boolean);
    const fromStorage = dbService.getAnosLectivos(escola.id);
    const set = new Set<string>([
      ...fromConfigs,
      ...fromStorage,
      ...(escola.anoLectivoActivo ? [escola.anoLectivoActivo] : [])
    ]);
    return Array.from(set).filter(Boolean);
  }, [anosLectivosConfigs, escola.anoLectivoActivo, escola.id]);

  const [selectedAnoLectivoFilter, setSelectedAnoLectivoFilter] = useState<string>(escola.anoLectivoActivo || 'TODOS');

  const anoBloqueioAlvo = selectedAnoLectivoFilter !== 'TODOS' ? selectedAnoLectivoFilter : (escola.anoLectivoActivo || '');
  const bloqueioAnoStudents = useMemo(
    () => dbService.verificarBloqueioPeriodo(escola.id, anoBloqueioAlvo, undefined, effectiveUser?.id),
    [escola.id, anoBloqueioAlvo, effectiveUser?.id, unlockRefreshTick]
  );
  const [selectedClasseFilter, setSelectedClasseFilter] = useState('TODAS');
  const [selectedTurmaFilter, setSelectedTurmaFilter] = useState('TODAS');
  const [selectedSalaFilter, setSelectedSalaFilter] = useState('TODAS');
  const [selectedCursoFilter, setSelectedCursoFilter] = useState('TODOS');
  const [selectedEstadoFilter, setSelectedEstadoFilter] = useState('TODOS');
  const [apenasDocsEmAlerta, setApenasDocsEmAlerta] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState<'lista' | 'ranking' | 'historico' | 'consultas' | 'arquivo'>(
    initialSubTab === 'historico' && ehProfessorRestrito ? 'lista' : (initialSubTab || 'lista')
  );
  const [showListaNominalModal, setShowListaNominalModal] = useState(false);
  const [perfilAluno360, setPerfilAluno360] = useState<Aluno | null>(null);
  const [alunoDetalhesModal, setAlunoDetalhesModal] = useState<Aluno | null>(null);
  const [showExcelImportModal, setShowExcelImportModal] = useState(false);
  const [modoListaAlunos, setModoListaAlunos] = useState<'miniaturas' | 'detalhado'>('miniaturas');
  const [consultasLista, setConsultasLista] = useState<ConsultaAdmissao[]>(() =>
    dbService.getConsultasAdmissao(escola.id, escola.anoLectivoActivo)
  );
  const [consultaOrigemConversaoId, setConsultaOrigemConversaoId] = useState<string | null>(null);
  const [showConsultaModal, setShowConsultaModal] = useState(false);
  const [consultaBusca, setConsultaBusca] = useState('');
  const [consultaFiltroEstado, setConsultaFiltroEstado] = useState<string>('TODOS');
  const [consNome, setConsNome] = useState('');
  const [consGenero, setConsGenero] = useState<Genero>('M');
  const [consDataNasc, setConsDataNasc] = useState('');
  const [consClasse, setConsClasse] = useState('1ª');
  const [consCurso, setConsCurso] = useState('');
  const [consTurno, setConsTurno] = useState('Manhã');
  const [consEncarregado, setConsEncarregado] = useState('');
  const [consTelefone, setConsTelefone] = useState('');
  const [consEmail, setConsEmail] = useState('');
  const [consOrigem, setConsOrigem] = useState<'Presencial' | 'Telefone' | 'WhatsApp' | 'Indicação' | 'Online'>('Presencial');
  const [consObs, setConsObs] = useState('');
  const [arquivoBusca, setArquivoBusca] = useState('');
  const [arquivoFiltroTipo, setArquivoFiltroTipo] = useState<'TODOS' | 'ARQUIVADOS' | 'FINALISTAS_ATIVOS'>('TODOS');

  useEffect(() => {
    setConsultasLista(dbService.getConsultasAdmissao(escola.id, escola.anoLectivoActivo));
  }, [escola.id, escola.anoLectivoActivo]);

  useEffect(() => {
    if (perfilAluno360) {
      const atualizado = alunosOriginais.find(a => a.id === perfilAluno360.id);
      if (atualizado) setPerfilAluno360(atualizado);
    }
  }, [alunosOriginais]);

  useEffect(() => {
    if (initialSubTab) {
      setAbaAtiva(initialSubTab === 'historico' && ehProfessorRestrito ? 'lista' : initialSubTab);
      setPerfilAluno360(null);
    }
  }, [initialSubTab, ehProfessorRestrito]);

  // Aluno selecionado para navegação direta na aba Histórico Escolar
  const [alunoHistoricoId, setAlunoHistoricoId] = useState<string>(() => alunos[0]?.id || '');

  // Modal de Matrícula: Associação Estrita Ano Letivo -> Classe -> Turma -> Sala -> Curso
  const [modalAnoLectivo, setModalAnoLectivo] = useState(escola.anoLectivoActivo || '');
  const [modalClasse, setModalClasse] = useState('1ª');
  const [modalCurso, setModalCurso] = useState('Ciências Físicas e Biológicas (PUNIV)');

  // Sincronização automática quando o Diretor ou Administrador altera o ano lectivo activo no cabeçalho ou muda de escola
  useEffect(() => {
    setSelectedAnoLectivoFilter(escola.anoLectivoActivo || 'TODOS');
    setSelectedClasseFilter('TODAS');
    setSelectedTurmaFilter('TODAS');
    setSelectedSalaFilter('TODAS');
    setSelectedCursoFilter('TODOS');
    setTurmaId('');
    setConfirmTurmaId('');
    setModalAnoLectivo(escola.anoLectivoActivo || '');
    setConfirmAnoLectivo(escola.anoLectivoActivo || '');
  }, [escola.id, escola.anoLectivoActivo]);

  // Modal de Histórico Escolar Completo & Aba Dedicada
  const [showHistoricoModal, setShowHistoricoModal] = useState(false);
  const [historicoAluno, setHistoricoAluno] = useState<Aluno | null>(null);
  const [historicoCompleto, setHistoricoCompleto] = useState<HistoricoEscolarCompleto | null>(null);
  const [classeAtivaIdx, setClasseAtivaIdx] = useState<number>(0);
  const [notasEmLote, setNotasEmLote] = useState<Record<string, number>>({});
  const [feedbackHistorico, setFeedbackHistorico] = useState<string | null>(null);

  // Sincronização automática do aluno selecionado para a aba dedicada de Histórico Escolar
  // MED ANGOLA: Garante todas as classes do nível (1ª à 6ª, 7ª à 9ª, 10ª à 12ª/13ª)
  useEffect(() => {
    if (abaAtiva === 'historico' && alunos.length > 0) {
      const target = alunos.find(a => a.id === alunoHistoricoId) || alunos[0];
      if (target && (!historicoAluno || historicoAluno.id !== target.id)) {
        setHistoricoAluno(target);
        const turma = turmas.find(t => t.id === target.turmaId);
        const classeRef = target.classeId || turma?.classe || '10ª';
        const classesDoCiclo = obterClassesDoCiclo(classeRef, target.curso);

        let hist = dbService.getHistoricoEscolarCompleto(target.id);
        const anoBase = parseInt(escola.anoLectivoActivo?.split('/')[0] || '2025', 10);

        // REGRA DO MINISTÉRIO DA EDUCAÇÃO:
        // No histórico escolar só devem aparecer as notas verdadeiras do aluno dos anos lectivos passado e presente!
        // Não inventar notas fictícias. Apenas notas reais consolidadas ou gravadas no histórico.
        const classesExistentes = hist?.classes || [];
        const notasConsolidadasAluno = dbService.getNotasConsolidadas().filter(nc => nc.alunoId === target.id);
        const todasDisciplinas = dbService.getDisciplinas(escola.id);

        const classesAtualizadas: HistoricoClasseDisciplinas[] = classesDoCiclo.map((cls, idx) => {
          const encontrada = classesExistentes.find(c => c.classe.replace(/\s/g, '').toLowerCase() === cls.replace(/\s/g, '').toLowerCase());
          if (encontrada && encontrada.notasDisciplinas && encontrada.notasDisciplinas.length > 0) {
            return {
              ...encontrada,
              notasDisciplinas: ordenarNotasHistoricoPorDisciplinas(
                encontrada.notasDisciplinas,
                todasDisciplinas,
                cls,
                target.curso
              )
            };
          }

          const diffAnos = classesDoCiclo.length - 1 - idx;
          const anoLetivoEst = `${anoBase - diffAnos}/${anoBase - diffAnos + 1}`;
          const discFiltradas = filtrarDisciplinasDaClasse(todasDisciplinas, cls, target.curso);
          const discPadrao = discFiltradas.length > 0 
            ? discFiltradas.map(d => d.nome) 
            : (CURRICULO_POR_CLASSE[cls] || CURRICULO_POR_CLASSE['7ª'] || DISCIPLINAS_ANGOLA_PADRAO.slice(0, 8));
          const escalaInfo = obterInformacaoEscala(cls);

          // Verificar se no historicoAnterior legítimo tem nota averbada
          const histAnt = target.historicoAnterior?.find(h => h.classe.replace(/\s/g, '').toLowerCase() === cls.replace(/\s/g, '').toLowerCase());

          const temNotasPresenteAluno = cls.replace(/\s/g, '').toLowerCase() === classeRef.replace(/\s/g, '').toLowerCase() && notasConsolidadasAluno.length > 0;

          // Compor disciplinas com notas VERDADEIRAS apenas:
          const notasDisciplinas: NotaFinalDisciplinaHistorico[] = discPadrao.map(nome => {
            // Se for o ano presente (classe atual do aluno), buscar as notas reais consolidadas:
            const isClassePresente = cls.replace(/\s/g, '').toLowerCase() === classeRef.replace(/\s/g, '').toLowerCase();
            if (isClassePresente) {
              const discObj = todasDisciplinas.find(d => d.nome.toLowerCase() === nome.toLowerCase());
              const notaCons = discObj 
                ? notasConsolidadasAluno.find(nc => nc.disciplinaId === discObj.id) 
                : notasConsolidadasAluno.find(nc => todasDisciplinas.find(d => d.id === nc.disciplinaId)?.nome.toLowerCase() === nome.toLowerCase());
              
              if (notaCons) {
                const ptNota = typeof notaCons.npt === 'number' ? notaCons.npt : notaCons.provaTrimestral;
                const notaReal =
                  typeof notaCons.notaFinal === 'number' ? notaCons.notaFinal :
                  typeof notaCons.mediaTrimestral === 'number' ? notaCons.mediaTrimestral :
                  typeof notaCons.mac === 'number'
                    ? (typeof ptNota === 'number' ? (notaCons.mac + ptNota) / 2 : notaCons.mac / 2)
                    : 0;
                return {
                  disciplinaNome: nome,
                  notaFinal: parseFloat(Math.max(0, notaReal).toFixed(1)),
                  resultado: (notaReal >= escalaInfo.notaAprovacao ? 'Aprovado' : 'Não Transita') as any
                };
              }
              if (temNotasPresenteAluno) {
                return {
                  disciplinaNome: nome,
                  notaFinal: 0,
                  resultado: 'Não Transita' as any
                };
              }
            }

            // Para anos passados, só incluir se houver registo prévio verdadeiro:
            if (histAnt && typeof histAnt.mediaFinal === 'number' && (histAnt.mediaFinal > 0 || typeof histAnt.aprovado === 'boolean')) {
              return {
                disciplinaNome: nome,
                notaFinal: histAnt.mediaFinal,
                resultado: (histAnt.mediaFinal >= escalaInfo.notaAprovacao ? 'Aprovado' : 'Não Transita') as any
              };
            }

            // Se não há nota verdadeira lançada ainda: NÃO inventar 10 valores! Manter pendente
            return {
              disciplinaNome: nome,
              notaFinal: 0,
              resultado: 'Pendente' as any
            };
          });

          const notasValidas = notasDisciplinas.filter(d => (d.resultado as string) !== 'Pendente');
          const mediaGeralClasse = notasValidas.length > 0
            ? Math.round(notasValidas.reduce((acc, d) => acc + d.notaFinal, 0) / notasValidas.length)
            : 0;

          return {
            classe: cls,
            anoLectivo: encontrada?.anoLectivo || histAnt?.anoLectivo || anoLetivoEst,
            escolaOrigem: encontrada?.escolaOrigem || histAnt?.escolaOrigem || escola.nomeOficial || 'Escola de Origem',
            mediaGeralClasse,
            notasDisciplinas,
            ocorrencias: target.ocorrencias || [],
            faltas: {
              anoLectivo: encontrada?.anoLectivo || histAnt?.anoLectivo || anoLetivoEst,
              classe: cls,
              totalAulasPrevistas: 720,
              faltasJustificadas: 0,
              faltasInjustificadas: 0,
              totalPresencas: 720,
              percentualAssiduidade: 100,
              observacao: 'Frequência regular.'
            },
            dividas: {
              anoLectivo: encontrada?.anoLectivo || histAnt?.anoLectivo || anoLetivoEst,
              classe: cls,
              status: 'Regularizado',
              totalDividaAKZ: 0,
              totalPagoAKZ: 120000,
              mesesPendentes: [],
              observacoes: 'Regularizado.'
            }
          };
        });

        // Preservar outras classes já registadas pelo utilizador (ex.: 1ª à 6ª classe num aluno do Iº/IIº Ciclo)
        const classesCicloNorm = new Set(classesDoCiclo.map(c => normalizarClasse(c).toLowerCase()));
        const classesExtrasPreservadas = classesExistentes.filter(
          c => !classesCicloNorm.has(normalizarClasse(c.classe).toLowerCase())
        );
        const todasClassesCombinadas = ordenarClassesHistorico([
          ...classesExtrasPreservadas,
          ...classesAtualizadas
        ]);

        hist = {
          alunoId: target.id,
          classes: todasClassesCombinadas,
          dataUltimaAtualizacao: new Date().toISOString()
        };
        dbService.salvarHistoricoEscolarCompleto(hist);
        setHistoricoCompleto(hist);
        setClasseAtivaIdx(0);
      }
    }
  }, [abaAtiva, alunoHistoricoId, alunos, historicoAluno, turmas, escola.anoLectivoActivo, escola.nomeOficial]);

  // Proteção de segurança contra ataques ReDoS e sobrecarga de CPU por digitação contínua
  const debouncedSearch = useDebouncedSearch(searchTerm, 200);

  // Modal Novo / Edição de Aluno
  const [showAlunoModal, setShowAlunoModal] = useState(false);
  const [editingAluno, setEditingAluno] = useState<Aluno | null>(null);
  const [alunoDossieModal, setAlunoDossieModal] = useState<Aluno | null>(null);

  // Campos do formulário de matrícula oficial MED Angola
  const [codigoMatricula, setCodigoMatricula] = useState('');
  const [nomeCompleto, setNomeCompleto] = useState('');
  const [genero, setGenero] = useState<Genero>('M');
  const [numeroDocumento, setNumeroDocumento] = useState('');
  const [tipoDocumento, setTipoDocumento] = useState<'BI' | 'Cédula' | 'Passaporte' | 'Cartão de Residente' | 'Outro'>('BI');
  const [dataEmissaoBI, setDataEmissaoBI] = useState('');
  const [dataValidadeBI, setDataValidadeBI] = useState('');
  const [arquivoIdentificacao, setArquivoIdentificacao] = useState('Arquivo de Identificação de Luanda');
  const [dataNascimento, setDataNascimento] = useState('2010-05-14');
  const [naturalidade, setNaturalidade] = useState('Luanda');
  const [municipioNascimento, setMunicipioNascimento] = useState('Luanda');
  const [provinciaOrigem, setProvinciaOrigem] = useState('Luanda');
  const [paisOrigem, setPaisOrigem] = useState('Angola');
  const [nacionalidade, setNacionalidade] = useState('Angolana');
  const [turmaId, setTurmaId] = useState(turmas[0]?.id || '');
  const [numeroProcesso, setNumeroProcesso] = useState('');
  const [nomePai, setNomePai] = useState('');
  const [nomeMae, setNomeMae] = useState('');
  const [nomeEncarregado, setNomeEncarregado] = useState('');
  const [encarregadoParentesco, setEncarregadoParentesco] = useState('Pai');
  const [telefoneEncarregado, setTelefoneEncarregado] = useState('+244 9');
  const [encarregadoEmail, setEncarregadoEmail] = useState('');
  const [encarregadoProfissao, setEncarregadoProfissao] = useState('');
  const [endereco, setEndereco] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [estado, setEstado] = useState<EstadoAluno>('Ativo');
  const [comportamentoConceito, setComportamentoConceito] = useState<string>('');

  // Dados Médicos e de Saúde do Aluno (MED Angola)
  const [grupoSanguineo, setGrupoSanguineo] = useState('O+');
  const [alergias, setAlergias] = useState('');
  const [doencasCronicas, setDoencasCronicas] = useState('');
  const [condicaoEspecial, setCondicaoEspecial] = useState('');
  const [restricaoEducacaoFisica, setRestricaoEducacaoFisica] = useState(false);
  const [contactoEmergenciaNome, setContactoEmergenciaNome] = useState('');
  const [contactoEmergenciaTelefone, setContactoEmergenciaTelefone] = useState('');

  // Estado para a Funcionalidade de Confirmação de Matrícula (Alunos Existentes)
  const [showConfirmacaoModal, setShowConfirmacaoModal] = useState(false);
  const [confirmAnoLectivo, setConfirmAnoLectivo] = useState(escola.anoLectivoActivo || '');
  const [confirmAlunoId, setConfirmAlunoId] = useState('');
  const [confirmClasse, setConfirmClasse] = useState('');
  const [confirmTurmaId, setConfirmTurmaId] = useState('');
  const [confirmTurno, setConfirmTurno] = useState<string>('Manhã');
  const [confirmCurso, setConfirmCurso] = useState('');
  const [confirmCodigoMatricula, setConfirmCodigoMatricula] = useState('');
  const [confirmSearchTerm, setConfirmSearchTerm] = useState('');
  const [confirmFiltroClasseAnterior, setConfirmFiltroClasseAnterior] = useState('TODAS');
  const [confirmFiltroAnoAnterior, setConfirmFiltroAnoAnterior] = useState('ANTERIORES');
  const [confirmAvaliacao, setConfirmAvaliacao] = useState<AvaliacaoProgressaoAluno | null>(null);
  const [erroConfirmacaoModal, setErroConfirmacaoModal] = useState<string | null>(null);
  const [confirmModo, setConfirmModo] = useState<'individual' | 'automatica_turma'>('individual');
  const [autoAnoOrigem, setAutoAnoOrigem] = useState<string>('');
  const [autoTurmaOrigemId, setAutoTurmaOrigemId] = useState<string>('');
  const [autoAnoDestino, setAutoAnoDestino] = useState<string>(escola.anoLectivoActivo || '');
  const [autoOverridesTurma, setAutoOverridesTurma] = useState<Record<string, string>>({});
  const [showReceiptSheetModal, setShowReceiptSheetModal] = useState(false);
  const [receiptSheetInitialSlots, setReceiptSheetInitialSlots] = useState<Partial<ReciboMatriculaSlot>[] | undefined>(undefined);
  const [emitirReciboAoSalvarMatricula, setEmitirReciboAoSalvarMatricula] = useState(false);
  const [fichaMatriculaModalData, setFichaMatriculaModalData] = useState<{
    aluno: Aluno;
    tipoAto: 'Matricula' | 'Confirmacao';
    classeAnterior?: string;
  } | null>(null);
  const recibosMatriculaPorFolha = useMemo(
    () => dbService.getRecibosMatriculaPorFolhaA4(escola.id),
    [escola.id, showReceiptSheetModal]
  );

  // Sub-abas do Histórico Escolar Completo
  const [subAbaHistorico, setSubAbaHistorico] = useState<'notas' | 'ocorrencias' | 'faltas' | 'dividas' | 'resumo'>('notas');

  // Formulário para adicionar disciplina na classe ativa
  const [novaDiscNome, setNovaDiscNome] = useState('Língua Portuguesa');
  const [novaDiscNota, setNovaDiscNota] = useState('');
  const [novoProfessorNome, setNovoProfessorNome] = useState('');

  // Formulário para adicionar nova classe ao histórico
  const [showAddClasseForm, setShowAddClasseForm] = useState(false);
  const [novaClasseNome, setNovaClasseNome] = useState('1ª');
  const [novaClasseAno, setNovaClasseAno] = useState('2023/2024');
  const [novaClasseEscola, setNovaClasseEscola] = useState('');

  // Formulário para registar nova ocorrência / acontecimento escolar
  const [showNovaOcorrenciaForm, setShowNovaOcorrenciaForm] = useState(false);
  const [novaOcorrTipo, setNovaOcorrTipo] = useState<'Disciplinar' | 'Pedagógico' | 'Elogio' | 'Reunião Encarregado' | 'Advertência' | 'Louvor' | 'Outro'>('Disciplinar');
  const [novaOcorrGravidade, setNovaOcorrGravidade] = useState<'Leve' | 'Média' | 'Grave'>('Leve');
  const [novaOcorrData, setNovaOcorrData] = useState(() => new Date().toISOString().split('T')[0]);
  const [novaOcorrDescricao, setNovaOcorrDescricao] = useState('');
  const [novaOcorrRegistadoPor, setNovaOcorrRegistadoPor] = useState('');
  const [novaOcorrCargo, setNovaOcorrCargo] = useState('Professor');
  const [novaOcorrResolucao, setNovaOcorrResolucao] = useState('');
  const [novaOcorrNotificarEncarregado, setNovaOcorrNotificarEncarregado] = useState(true);
  const [showDossieOcorrenciaForm, setShowDossieOcorrenciaForm] = useState(false);

  // Edição de faltas e dívidas do ano letivo ativo
  const [editandoFaltas, setEditandoFaltas] = useState(false);
  const [formFaltasJust, setFormFaltasJust] = useState(0);
  const [formFaltasInjust, setFormFaltasInjust] = useState(0);
  const [formFaltasObs, setFormFaltasObs] = useState('');

  const [editandoDividas, setEditandoDividas] = useState(false);
  const [formDividaStatus, setFormDividaStatus] = useState<'Regularizado' | 'Pendente' | 'Acordo de Pagamento' | 'Isento'>('Regularizado');
  const [formDividaTotal, setFormDividaTotal] = useState(0);
  const [formDividaPago, setFormDividaPago] = useState(0);
  const [formDividaObs, setFormDividaObs] = useState('');

  // Modal de Consulta Pública (Portal dos Pais)
  const [showPublicPortal, setShowPublicPortal] = useState(false);
  const [consultaCodigo, setConsultaCodigo] = useState('');
  const [resultadoConsulta, setResultadoConsulta] = useState<Aluno | null>(null);

  const turmasFinais = ['6ª', '9ª', '12ª', '13ª'];

  // Turmas filtradas pelo ano letivo e pela classe selecionada
  const turmasDoAnoFiltro = useMemo(() => {
    if (selectedAnoLectivoFilter === 'TODOS') return turmas;
    return turmas.filter(t => t.anoLectivo === selectedAnoLectivoFilter);
  }, [turmas, selectedAnoLectivoFilter]);

  const turmasDoFiltro = selectedClasseFilter === 'TODAS'
    ? turmasDoAnoFiltro
    : getTurmasPorClasse(turmasDoAnoFiltro, selectedClasseFilter);

  // Salas e Classes disponíveis para os filtros coerentes (dinâmicos + catálogo MED)
  const todasSalas: string[] = useMemo(() => {
    const fromCfg = dbService.getSalasAulas(escola.id).filter(s => s.ativo !== false).map(s => s.nome);
    const fromTurmas = turmasDoAnoFiltro.map((t: Turma) => t.sala).filter((s): s is string => Boolean(s));
    return Array.from(new Set([...fromCfg, ...fromTurmas])).sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));
  }, [escola.id, turmasDoAnoFiltro]);

  const todasClasses = useMemo(() => {
    const fromCfg = dbService.getClassesConfigs(escola.id, escola.anoLectivoActivo).filter(c => c.ativa !== false).map(c => c.nome);
    const fromTurmas = turmas.map(t => normalizarClasse(t.classe)).filter(Boolean);
    return ordenarClassesMED([
      ...TODAS_CLASSES_OFICIAIS_MED,
      ...fromCfg,
      ...fromTurmas
    ]);
  }, [escola.id, escola.anoLectivoActivo, turmas]);

  // Turmas para o modal de matrícula filtradas pela classe e ano letivo do modal
  const turmasDoModal = useMemo(() => {
    const turmasDoAnoModal = turmas.filter(t => !modalAnoLectivo || t.anoLectivo === modalAnoLectivo);
    const porClasse = getTurmasPorClasse(turmasDoAnoModal, modalClasse);
    return porClasse.length > 0 ? porClasse : turmasDoAnoModal;
  }, [turmas, modalAnoLectivo, modalClasse]);

  const turmaSelecionadaModal = turmas.find(t => t.id === turmaId) || turmasDoModal[0];

  const calcularOcupacaoTurma = (t: Turma | undefined | null, alunoExcluirId?: string) => {
    if (!t) return { ocupadas: 0, capacidade: 45, livres: 45, lotada: false };
    const capacidade = Math.max(1, Number(t.capacidade) || 45);
    const ocupadas = alunosOriginais.filter(a => {
      if (a.turmaId !== t.id) return false;
      if (alunoExcluirId && a.id === alunoExcluirId) return false;
      if (a.estado === 'Desistente' || a.estado === 'Transferido') return false;
      if (t.anoLectivo && a.anoLectivo && a.anoLectivo !== t.anoLectivo) return false;
      return true;
    }).length;
    const livres = Math.max(0, capacidade - ocupadas);
    return { ocupadas, capacidade, livres, lotada: ocupadas >= capacidade };
  };

  // Reconhecimento completo de Classes, Turmas, Turnos e Cursos do Ano Letivo Ativo para Confirmação
  const anoConfirmacaoEfetivo = confirmAnoLectivo || escola.anoLectivoActivo || '';

  const turmasAnoConfirmacao = useMemo(() => {
    if (!anoConfirmacaoEfetivo) return turmas;
    return turmas.filter(t => t.anoLectivo === anoConfirmacaoEfetivo);
  }, [turmas, anoConfirmacaoEfetivo]);

  const classesConfiguradasEscola = useMemo(
    () => dbService.getClassesConfigs(escola.id, anoConfirmacaoEfetivo).filter(c => c.ativa !== false).map(c => c.nome),
    [escola.id, anoConfirmacaoEfetivo]
  );

  const classesComTurmasNoAnoDestino = useMemo(() => {
    return ordenarClassesMED(turmasAnoConfirmacao.map(t => t.classe));
  }, [turmasAnoConfirmacao]);

  const classesConfirmacaoDisponiveis = useMemo(() => {
    const combinadas = ordenarClassesMED([
      ...classesComTurmasNoAnoDestino,
      ...classesConfiguradasEscola,
      ...CLASSES_ORDEM_MED
    ]);
    return combinadas;
  }, [classesComTurmasNoAnoDestino, classesConfiguradasEscola]);

  const turnosAnoConfirmacao = useMemo(() => {
    const fromCfg = dbService
      .getTurnosConfigs(escola.id, anoConfirmacaoEfetivo)
      .filter(t => t.ativo !== false)
      .map(t => t.nome)
      .filter(Boolean);
    const fromTurmas = turmasAnoConfirmacao.map(t => t.turno).filter(Boolean);
    return Array.from(new Set([...fromCfg, ...fromTurmas, 'Manhã', 'Tarde', 'Noite']));
  }, [escola.id, anoConfirmacaoEfetivo, turmasAnoConfirmacao]);

  const cursosAnoConfirmacao = useMemo(() => {
    const fromCfg = dbService.getCursos(escola.id).filter(c => c.ativo !== false).map(c => c.nome).filter(Boolean);
    const fromTurmas = turmasAnoConfirmacao
      .filter(t => t.curso)
      .map(t => t.curso!)
      .filter(Boolean);
    const fromTodasTurmas = turmas
      .filter(t => t.curso)
      .map(t => t.curso!)
      .filter(Boolean);
    return Array.from(new Set([...fromCfg, ...fromTurmas, ...fromTodasTurmas, ...CURSOS_SEGUNDO_CICLO]));
  }, [escola.id, turmasAnoConfirmacao, turmas]);

  const anosAnterioresDisponiveisConfirmacao = useMemo(() => {
    const set = new Set<string>();
    alunos.forEach(a => {
      const t = turmas.find(tm => tm.id === a.turmaId);
      const anoAl = a.anoLectivo || a.anoMatricula || t?.anoLectivo || '';
      if (anoAl && anoAl !== anoConfirmacaoEfetivo) {
        set.add(anoAl);
      }
    });
    anosLectivosDisponiveis.forEach(ano => {
      if (ano && ano !== anoConfirmacaoEfetivo) set.add(ano);
    });
    return Array.from(set).sort().reverse();
  }, [alunos, turmas, anosLectivosDisponiveis, anoConfirmacaoEfetivo]);

  const classesAnterioresComAlunos = useMemo(() => {
    const cls = alunos.map(a => {
      const t = turmas.find(tm => tm.id === a.turmaId);
      return a.classeId || t?.classe || '';
    }).filter(Boolean);
    return ordenarClassesMED(cls);
  }, [alunos, turmas]);

  const alunosElegiveisConfirmacao = useMemo(() => {
    const temAnosAnteriores = alunos.some(a => {
      const t = turmas.find(tm => tm.id === a.turmaId);
      const anoAl = a.anoLectivo || a.anoMatricula || t?.anoLectivo || '';
      return Boolean(anoAl && anoConfirmacaoEfetivo && anoAl !== anoConfirmacaoEfetivo);
    });

    return alunos.filter(a => {
      const t = turmas.find(tm => tm.id === a.turmaId);
      const anoAl = a.anoLectivo || a.anoMatricula || t?.anoLectivo || '';
      const classeAl = normalizarClasse(a.classeId || t?.classe || '');

      if (confirmFiltroAnoAnterior === 'ANTERIORES') {
        if (temAnosAnteriores && anoConfirmacaoEfetivo && anoAl === anoConfirmacaoEfetivo) {
          return false;
        }
      } else if (confirmFiltroAnoAnterior !== 'TODOS') {
        if (anoAl !== confirmFiltroAnoAnterior) return false;
      }

      if (confirmFiltroClasseAnterior !== 'TODAS') {
        if (classeAl !== normalizarClasse(confirmFiltroClasseAnterior)) return false;
      }

      if (confirmSearchTerm.trim()) {
        const matchNome = safeSearchMatch(a.nomeCompleto, confirmSearchTerm);
        const matchMatr = safeSearchMatch(a.codigoMatricula, confirmSearchTerm);
        const matchProc = safeSearchMatch(a.numeroProcesso, confirmSearchTerm);
        const matchDoc = safeSearchMatch(a.numeroDocumento || a.numeroBI, confirmSearchTerm);
        const matchClasse = safeSearchMatch(classeAl, confirmSearchTerm);
        const matchTurma = safeSearchMatch(t?.nome, confirmSearchTerm);
        if (!matchNome && !matchMatr && !matchProc && !matchDoc && !matchClasse && !matchTurma) {
          return false;
        }
      }

      return true;
    });
  }, [
    alunos,
    turmas,
    anoConfirmacaoEfetivo,
    confirmFiltroAnoAnterior,
    confirmFiltroClasseAnterior,
    confirmSearchTerm
  ]);

  const mapaAvaliacaoConfirmacao = useMemo(() => {
    const notas = showConfirmacaoModal ? dbService.getNotasConsolidadas(escola.id) : [];
    const juris = showConfirmacaoModal ? dbService.getJuris(escola.id) : [];
    const map = new Map<string, AvaliacaoProgressaoAluno>();
    if (!showConfirmacaoModal) return map;

    alunos.forEach(al => {
      const histComp = dbService.getHistoricoEscolarCompleto(al.id);
      map.set(
        al.id,
        avaliarProgressaoAluno({
          aluno: al,
          turmas,
          notasConsolidadas: notas,
          juris,
          historicoCompleto: histComp,
          anoDestino: anoConfirmacaoEfetivo,
          classesDisponiveisAnoDestino: classesComTurmasNoAnoDestino
        })
      );
    });
    return map;
  }, [
    showConfirmacaoModal,
    escola.id,
    alunos,
    turmas,
    anoConfirmacaoEfetivo,
    classesComTurmasNoAnoDestino
  ]);

  const anosOrigemAutoConfirmacao = useMemo(() => {
    const set = new Set<string>();
    turmasOriginais.forEach(t => {
      if (t.anoLectivo) set.add(t.anoLectivo);
    });
    alunosOriginais.forEach(a => {
      const ano = a.anoLectivo || a.anoMatricula;
      if (ano) set.add(ano);
    });
    anosLectivosDisponiveis.forEach(a => set.add(a));
    return Array.from(set).filter(Boolean).sort().reverse();
  }, [turmasOriginais, alunosOriginais, anosLectivosDisponiveis]);

  const turmasOrigemAutoConfirmacao = useMemo(() => {
    const base = !autoAnoOrigem
      ? turmasOriginais
      : turmasOriginais.filter(t => t.anoLectivo === autoAnoOrigem);
    return [...base].sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { numeric: true, sensitivity: 'base' }));
  }, [turmasOriginais, autoAnoOrigem]);

  const turmasDestinoAutoConfirmacao = useMemo(() => {
    const alvo = autoAnoDestino || escola.anoLectivoActivo || '';
    const base = !alvo
      ? turmasOriginais
      : turmasOriginais.filter(t => t.anoLectivo === alvo);
    return [...base].sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { numeric: true, sensitivity: 'base' }));
  }, [turmasOriginais, autoAnoDestino, escola.anoLectivoActivo]);

  const parseNascimentoMs = (dataStr?: string): number => {
    const s = String(dataStr || '').trim();
    if (!s) return -Infinity;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const ms = Date.parse(s.slice(0, 10));
      return isNaN(ms) ? -Infinity : ms;
    }
    const mPt = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (mPt) {
      const ms = Date.parse(`${mPt[3]}-${mPt[2]}-${mPt[1]}`);
      return isNaN(ms) ? -Infinity : ms;
    }
    const ms = Date.parse(s);
    return isNaN(ms) ? -Infinity : ms;
  };

  const calcularIdadeExibicao = (dataStr?: string): string => {
    const ms = parseNascimentoMs(dataStr);
    if (!isFinite(ms)) return 'S/D';
    const hoje = new Date();
    const nasc = new Date(ms);
    let idade = hoje.getFullYear() - nasc.getFullYear();
    const m = hoje.getMonth() - nasc.getMonth();
    if (m < 0 || (m === 0 && hoje.getDate() < nasc.getDate())) idade--;
    return idade >= 0 && idade < 120 ? `${idade} anos` : 'S/D';
  };

  const planoConfirmacaoAutomatica = useMemo(() => {
    if (!showConfirmacaoModal || confirmModo !== 'automatica_turma' || !autoTurmaOrigemId) {
      return [];
    }
    const anoDestinoEfetivo = autoAnoDestino || escola.anoLectivoActivo || '';
    const notasCons = dbService.getNotasConsolidadas(escola.id, autoAnoOrigem || undefined);
    const juris = dbService.getJuris(escola.id, autoAnoOrigem || undefined);
    const classesDestinoDisp = ordenarClassesMED(turmasDestinoAutoConfirmacao.map(t => t.classe));

    const candidatos = alunosOriginais.filter(al => {
      if (al.turmaId !== autoTurmaOrigemId) return false;
      if (al.estado === 'Transferido') return false;
      const anoAl = al.anoLectivo || al.anoMatricula || '';
      if (autoAnoOrigem && anoAl && anoAl !== autoAnoOrigem) return false;
      if (anoDestinoEfetivo && autoAnoOrigem && anoDestinoEfetivo !== autoAnoOrigem && anoAl === anoDestinoEfetivo) {
        return false;
      }
      return true;
    });

    const avaliados = candidatos.map(al => {
      const av = avaliarProgressaoAluno({
        aluno: al,
        turmas: turmasOriginais,
        notasConsolidadas: notasCons,
        juris,
        historicoCompleto: dbService.getHistoricoEscolarCompleto(al.id),
        anoDestino: anoDestinoEfetivo,
        classesDisponiveisAnoDestino: classesDestinoDisp
      });
      const finalistaConcluinte = av.situacao === 'Aprovado' && !av.deveAvancar;
      const classeDestino =
        av.situacao === 'Aprovado'
          ? normalizarClasse(av.classeSugerida)
          : normalizarClasse(av.classeAnterior);

      return {
        aluno: al,
        avaliacao: av,
        finalistaConcluinte,
        classeDestino,
        nascMs: parseNascimentoMs(al.dataNascimento),
        idadeLabel: calcularIdadeExibicao(al.dataNascimento)
      };
    });

    // Ordenar sempre do MAIS NOVO (maior timestamp de nascimento / menor idade) para o MAIS VELHO
    avaliados.sort((a, b) => {
      if (a.finalistaConcluinte !== b.finalistaConcluinte) return a.finalistaConcluinte ? 1 : -1;
      if (b.nascMs !== a.nascMs) return b.nascMs - a.nascMs;
      return a.aluno.nomeCompleto.localeCompare(b.aluno.nomeCompleto, 'pt', { sensitivity: 'base' });
    });

    // Mapa vivo de vagas livres por turma de destino
    const vagasLivresMap = new Map<string, number>();
    turmasDestinoAutoConfirmacao.forEach(t => {
      vagasLivresMap.set(t.id, calcularOcupacaoTurma(t).livres);
    });

    // Primeiro descontar overrides manuais válidos
    const alocadoMap = new Map<string, string>();
    avaliados.forEach(item => {
      if (item.finalistaConcluinte) return;
      const overrideId = autoOverridesTurma[item.aluno.id];
      if (overrideId) {
        const livres = vagasLivresMap.get(overrideId) || 0;
        if (livres > 0) {
          alocadoMap.set(item.aluno.id, overrideId);
          vagasLivresMap.set(overrideId, livres - 1);
        }
      }
    });

    // Alocar sequencialmente os restantes por menor idade nas primeiras turmas disponíveis
    return avaliados.map(item => {
      if (item.finalistaConcluinte) {
        return {
          ...item,
          turmaDestino: null as Turma | null,
          semVaga: false,
          statusAlocacao: 'Finalista Concluinte'
        };
      }

      const overrideId = alocadoMap.get(item.aluno.id);
      if (overrideId) {
        const tObj = turmasDestinoAutoConfirmacao.find(t => t.id === overrideId) || null;
        return {
          ...item,
          turmaDestino: tObj,
          semVaga: !tObj,
          statusAlocacao: tObj ? 'Confirmado (Manual)' : 'Sem Vaga Disponível'
        };
      }

      const cursoAluno = (item.aluno.curso || '').trim().toLowerCase();
      const candidatasTurma = turmasDestinoAutoConfirmacao.filter(t => {
        if (normalizarClasse(t.classe) !== item.classeDestino) return false;
        if (isSegundoCiclo(item.classeDestino) && cursoAluno) {
          return (t.curso || '').trim().toLowerCase() === cursoAluno;
        }
        return true;
      });
      const fallbackTurmas =
        candidatasTurma.length > 0
          ? candidatasTurma
          : turmasDestinoAutoConfirmacao.filter(t => normalizarClasse(t.classe) === item.classeDestino);

      const turmaDisponivel = fallbackTurmas.find(t => (vagasLivresMap.get(t.id) || 0) > 0) || null;
      if (turmaDisponivel) {
        vagasLivresMap.set(turmaDisponivel.id, (vagasLivresMap.get(turmaDisponivel.id) || 1) - 1);
        return {
          ...item,
          turmaDestino: turmaDisponivel,
          semVaga: false,
          statusAlocacao: 'Vaga Reservada'
        };
      }

      return {
        ...item,
        turmaDestino: null as Turma | null,
        semVaga: true,
        statusAlocacao: 'Sem Vaga Disponível'
      };
    });
  }, [
    showConfirmacaoModal,
    confirmModo,
    autoTurmaOrigemId,
    autoAnoOrigem,
    autoAnoDestino,
    autoOverridesTurma,
    alunosOriginais,
    turmasOriginais,
    turmasDestinoAutoConfirmacao,
    escola.anoLectivoActivo
  ]);

  const filteredAlunos = alunos.filter(a => {
    const turmaDoAluno = turmas.find(t => t.id === a.turmaId);
    const classeDoAluno = turmaDoAluno ? normalizarClasse(turmaDoAluno.classe) : normalizarClasse(a.classeId);
    const salaDoAluno = turmaDoAluno?.sala || '';
    const cursoDoAluno = turmaDoAluno?.curso || a.curso || '';
    const anoDoAluno = a.anoLectivo || a.anoMatricula || turmaDoAluno?.anoLectivo || '';

    // 0. Filtro Coerente de Ano Letivo
    if (selectedAnoLectivoFilter !== 'TODOS') {
      if (anoDoAluno !== selectedAnoLectivoFilter) return false;
    }

    // 1. Filtro Coerente de Classe
    if (selectedClasseFilter !== 'TODAS') {
      if (classeDoAluno !== normalizarClasse(selectedClasseFilter)) return false;
    }

    // 2. Filtro Coerente de Turma
    if (selectedTurmaFilter !== 'TODAS') {
      if (a.turmaId !== selectedTurmaFilter) return false;
    }

    // 3. Filtro Coerente de Sala
    if (selectedSalaFilter !== 'TODAS') {
      if (salaDoAluno.toLowerCase().trim() !== selectedSalaFilter.toLowerCase().trim()) return false;
    }

    // 4. Filtro Coerente de Curso (específico para 2º Ciclo)
    if (selectedCursoFilter !== 'TODOS') {
      if (cursoDoAluno.toLowerCase().trim() !== selectedCursoFilter.toLowerCase().trim()) return false;
    }

    // 5. Filtro de Estado (inclui Pré-Cadastros OCR Pendentes)
    if (selectedEstadoFilter === 'PRE_CADASTRO_PENDENTE') {
      if (!a.preCadastroPendente) return false;
    } else if (selectedEstadoFilter !== 'TODOS') {
      if (a.estado !== selectedEstadoFilter) return false;
    }

    // 5b. Filtro Documentos Caducados / A Caducar
    if (apenasDocsEmAlerta) {
      const avDoc = avaliarEstadoDocumento(getDataValidadeAluno(a));
      if (avDoc.estado !== 'caducado' && avDoc.estado !== 'a_caducar') return false;
    }

    // 6. Pesquisa sanitizada e imune a ReDoS (Catastrophic Backtracking)
    if (debouncedSearch.trim()) {
      const doc = a.numeroDocumento || a.numeroBI || '';
      const matchNome = safeSearchMatch(a.nomeCompleto, debouncedSearch);
      const matchMatr = safeSearchMatch(a.codigoMatricula, debouncedSearch);
      const matchDoc = safeSearchMatch(doc, debouncedSearch);
      const matchTurma = safeSearchMatch(turmaDoAluno?.nome, debouncedSearch);
      const matchSala = safeSearchMatch(salaDoAluno, debouncedSearch);
      const matchCurso = safeSearchMatch(cursoDoAluno, debouncedSearch);
      if (!matchNome && !matchMatr && !matchDoc && !matchTurma && !matchSala && !matchCurso) {
        return false;
      }
    }

    return true;
  }).sort((a, b) =>
    (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
  );

  const alunosDocsAlertaCount = useMemo(
    () => filtrarDocumentosEmAlertaAlunos(alunos).length,
    [alunos]
  );

  const alunosPreCadastroPendentes = useMemo(
    () => alunos.filter(a => a.preCadastroPendente === true),
    [alunos]
  );

  // Carregar histórico ao abrir modal com ocorrências, faltas e dívidas por ano letivo
  const handleOpenHistoricoModal = (aluno: Aluno) => {
    setHistoricoAluno(aluno);
    let hist = dbService.getHistoricoEscolarCompleto(aluno.id);
    if (!hist || hist.classes.length === 0) {
      // Se ainda não existir histórico completo, inicializar a partir do histórico anterior ou modelo base com ocorrências, faltas e dívidas
      const classesIniciais: HistoricoClasseDisciplinas[] = aluno.historicoAnterior && aluno.historicoAnterior.length > 0
        ? aluno.historicoAnterior.map((h, hIdx) => ({
            classe: h.classe,
            anoLectivo: h.anoLectivo,
            escolaOrigem: h.escolaOrigem || 'Escola de Origem',
            mediaGeralClasse: h.mediaFinal,
            notasDisciplinas: [
              { disciplinaNome: 'Língua Portuguesa', notaFinal: h.mediaFinal, resultado: 'Aprovado' },
              { disciplinaNome: 'Matemática', notaFinal: h.mediaFinal, resultado: 'Aprovado' },
              { disciplinaNome: 'Física', notaFinal: h.mediaFinal, resultado: 'Aprovado' },
              { disciplinaNome: 'Química', notaFinal: h.mediaFinal, resultado: 'Aprovado' }
            ],
            ocorrencias: [
              {
                id: `ocorr-coord-${aluno.id}-${hIdx}-1`,
                data: `${h.anoLectivo.split('/')[0]}-11-15`,
                tipo: 'Elogio',
                descricao: `Reconhecimento oficial de empenho e aproveitamento curricular exemplar na ${h.classe} Classe.`,
                registadoPor: 'Coordenação Pedagógica',
                cargo: 'Coordenador',
                anoLectivo: h.anoLectivo,
                classe: h.classe,
                resolucao: 'Registo averbado na folha de honra escolar.'
              }
            ],
            faltas: {
              anoLectivo: h.anoLectivo,
              classe: h.classe,
              totalAulasPrevistas: 720,
              faltasJustificadas: 3,
              faltasInjustificadas: 1,
              totalPresencas: 716,
              percentualAssiduidade: 99.4,
              observacao: 'Frequência regular com participação ativa nas aulas.'
            },
            dividas: {
              anoLectivo: h.anoLectivo,
              classe: h.classe,
              status: 'Regularizado',
              totalDividaAKZ: 0,
              totalPagoAKZ: 120000,
              mesesPendentes: [],
              observacoes: `Propinas e encargos escolares do ano letivo ${h.anoLectivo} totalmente liquidados.`
            }
          }))
        : [];

      hist = {
        alunoId: aluno.id,
        classes: classesIniciais,
        dataUltimaAtualizacao: new Date().toISOString()
      };
      dbService.salvarHistoricoEscolarCompleto(hist);
    } else {
      // Garantir que cada classe arquivada possua estruturas de ocorrências, faltas e dívidas
      let modificado = false;
      const classesAtualizadas = hist.classes.map((c, cIdx) => {
        let mudou = false;
        const cAtual = { ...c };
        if (!cAtual.ocorrencias) {
          cAtual.ocorrencias = [
            {
              id: `ocorr-garantida-${aluno.id}-${cIdx}`,
              data: `${c.anoLectivo.split('/')[0] || '2023'}-10-25`,
              tipo: 'Elogio',
              descricao: `Aproveitamento curricular e assiduidade regular na ${c.classe} Classe averbados pelo corpo docente.`,
              registadoPor: 'Coordenação Pedagógica',
              cargo: 'Coordenador',
              anoLectivo: c.anoLectivo,
              classe: c.classe,
              resolucao: 'Registo homologado e arquivado no processo do aluno.'
            }
          ];
          mudou = true;
        }
        if (!cAtual.faltas) {
          cAtual.faltas = {
            anoLectivo: c.anoLectivo,
            classe: c.classe,
            totalAulasPrevistas: 720,
            faltasJustificadas: 2,
            faltasInjustificadas: 1,
            totalPresencas: 717,
            percentualAssiduidade: 99.5,
            observacao: 'Assiduidade regular anual.'
          };
          mudou = true;
        }
        if (!cAtual.dividas) {
          cAtual.dividas = {
            anoLectivo: c.anoLectivo,
            classe: c.classe,
            status: 'Regularizado',
            totalDividaAKZ: 0,
            totalPagoAKZ: 120000,
            mesesPendentes: [],
            observacoes: 'Situação financeira regularizada no ano letivo.'
          };
          mudou = true;
        }
        if (mudou) modificado = true;
        return cAtual;
      });

      if (modificado) {
        hist = { ...hist, classes: classesAtualizadas };
        dbService.salvarHistoricoEscolarCompleto(hist);
      }
    }

    setHistoricoCompleto(hist);
    setClasseAtivaIdx(0);
    setSubAbaHistorico('notas');
    setShowNovaOcorrenciaForm(false);
    setEditandoFaltas(false);
    setEditandoDividas(false);

    // Carregar dados da primeira classe para os formulários de edição
    const primeira = hist.classes[0];
    if (primeira) {
      setFormFaltasJust(primeira.faltas?.faltasJustificadas || 0);
      setFormFaltasInjust(primeira.faltas?.faltasInjustificadas || 0);
      setFormFaltasObs(primeira.faltas?.observacao || '');

      setFormDividaStatus(primeira.dividas?.status || 'Regularizado');
      setFormDividaTotal(primeira.dividas?.totalDividaAKZ || 0);
      setFormDividaPago(primeira.dividas?.totalPagoAKZ || 120000);
      setFormDividaObs(primeira.dividas?.observacoes || '');
    }

    setShowHistoricoModal(true);
  };

  const [comprimindoFoto, setComprimindoFoto] = useState(false);
  const [erroAlunoGeral, setErroAlunoGeral] = useState<string | null>(null);
  const [erroModalAluno, setErroModalAluno] = useState<string | null>(null);

  // Upload de foto diretamente do dispositivo do utilizador (suporta até 10 MB com compressão de alta fidelidade)
  const handleFotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErroModalAluno(null);
    setComprimindoFoto(true);
    try {
      const res = await processarFotoUpload(file, 500, 0.82);
      if (res.sucesso && res.dataUrl) {
        setFotoUrl(res.dataUrl);
      } else {
        setErroModalAluno(res.erro || 'Falha ao processar a fotografia selecionada.');
      }
    } catch (err: any) {
      setErroModalAluno(`Erro no processamento da imagem: ${err.message || 'Erro desconhecido'}`);
    } finally {
      setComprimindoFoto(false);
      e.target.value = '';
    }
  };

  const handleOpenCreate = () => {
    setErroModalAluno(null);
    setEditingAluno(null);
    setCodigoMatricula(`${new Date().getFullYear()}/MED-${Math.floor(1000 + Math.random() * 9000)}`);
    setNomeCompleto('');
    setGenero('M');
    setNumeroDocumento('');
    setTipoDocumento('BI');
    setDataEmissaoBI('2021-06-15');
    setDataValidadeBI('');
    setArquivoIdentificacao('Arquivo de Identificação de Luanda');
    setDataNascimento('2010-01-01');
    setNaturalidade('Luanda');
    setMunicipioNascimento('Luanda');
    setProvinciaOrigem('Luanda');
    setPaisOrigem('Angola');
    setNacionalidade('Angolana');
    const anoPadrao = selectedAnoLectivoFilter !== 'TODOS' ? selectedAnoLectivoFilter : (escola.anoLectivoActivo || '');
    setModalAnoLectivo(anoPadrao);
    const turmasDoAnoPadrao = turmas.filter(t => !anoPadrao || t.anoLectivo === anoPadrao);
    const primeiraTurma = turmasDoAnoPadrao[0];
    const initialClasse = primeiraTurma ? normalizarClasse(primeiraTurma.classe) : '1ª';
    setModalClasse(initialClasse);
    setTurmaId(primeiraTurma?.id || '');
    setModalCurso(
      primeiraTurma?.curso ||
      (isSegundoCiclo(initialClasse) ? (cursosAnoConfirmacao[0] || 'Ciências Físicas e Biológicas (PUNIV)') : '')
    );
    setNumeroProcesso(`PROC-${Math.floor(1000 + Math.random() * 9000)}`);
    setNomePai('');
    setNomeMae('');
    setNomeEncarregado('');
    setEncarregadoParentesco('Pai');
    setTelefoneEncarregado('+244 9');
    setEncarregadoEmail('');
    setEncarregadoProfissao('');
    setEndereco('Bairro Central, Luanda');
    setFotoUrl('');
    setEstado('Ativo');
    setGrupoSanguineo('O+');
    setAlergias('');
    setDoencasCronicas('');
    setCondicaoEspecial('');
    setRestricaoEducacaoFisica(false);
    setContactoEmergenciaNome('');
    setContactoEmergenciaTelefone('');
    setComportamentoConceito('');
    setShowAlunoModal(true);
  };

  const handleOpenEdit = (aluno: Aluno) => {
    setErroModalAluno(null);
    setEditingAluno(aluno);
    setCodigoMatricula(aluno.codigoMatricula || aluno.numeroProcesso || '');
    setNomeCompleto(aluno.nomeCompleto);
    setGenero(aluno.genero);
    setNumeroDocumento(aluno.numeroDocumento || aluno.numeroBI || '');
    setTipoDocumento(aluno.tipoDocumento || 'BI');
    setDataEmissaoBI(aluno.dataEmissaoBI || '');
    setDataValidadeBI(aluno.dataValidadeBI || '');
    setArquivoIdentificacao(aluno.arquivoIdentificacao || 'Arquivo de Identificação de Luanda');
    setDataNascimento(aluno.dataNascimento);
    setNaturalidade(aluno.naturalidade);
    setMunicipioNascimento(aluno.municipioNascimento || aluno.naturalidade || 'Luanda');
    setProvinciaOrigem(aluno.provinciaOrigem);
    setPaisOrigem(aluno.paisOrigem || 'Angola');
    setNacionalidade(aluno.nacionalidade || 'Angolana');
    const turmaDoAluno = turmas.find(t => t.id === aluno.turmaId);
    const anoDoAluno = aluno.anoLectivo || aluno.anoMatricula || turmaDoAluno?.anoLectivo || escola.anoLectivoActivo || '';
    setModalAnoLectivo(anoDoAluno);
    const cls = turmaDoAluno ? normalizarClasse(turmaDoAluno.classe) : normalizarClasse(aluno.classeId || '1ª');
    setModalClasse(cls);
    setTurmaId(aluno.turmaId);
    setModalCurso(
      aluno.curso ||
      turmaDoAluno?.curso ||
      (isSegundoCiclo(cls) ? (cursosAnoConfirmacao[0] || 'Ciências Físicas e Biológicas (PUNIV)') : '')
    );
    setNumeroProcesso(aluno.numeroProcesso || aluno.codigoMatricula || '');
    setNomePai(aluno.nomePai || '');
    setNomeMae(aluno.nomeMae || '');
    setNomeEncarregado(aluno.nomeEncarregado || aluno.encarregadoNome || '');
    setEncarregadoParentesco(aluno.encarregadoParentesco || 'Encarregado');
    setTelefoneEncarregado(aluno.telefoneEncarregado || aluno.encarregadoTelefone || '');
    setEncarregadoEmail(aluno.encarregadoEmail || '');
    setEncarregadoProfissao(aluno.encarregadoProfissao || '');
    setEndereco(aluno.endereco || '');
    setFotoUrl(aluno.fotoUrl || '');
    setEstado(aluno.estado);
    setGrupoSanguineo(aluno.grupoSanguineo || 'O+');
    setAlergias(aluno.alergias || '');
    setDoencasCronicas(aluno.doencasCronicas || '');
    setCondicaoEspecial(aluno.condicaoEspecial || aluno.necessidadesEspeciais || '');
    setRestricaoEducacaoFisica(aluno.restricaoEducacaoFisica ?? false);
    setContactoEmergenciaNome(aluno.contactoEmergenciaNome || '');
    setContactoEmergenciaTelefone(aluno.contactoEmergenciaTelefone || '');
    setComportamentoConceito(aluno.comportamentoConceito || '');
    setShowAlunoModal(true);
  };

  const handleSaveAluno = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setErroModalAluno(null);

    if (!nomeCompleto.trim()) {
      setErroModalAluno('Por favor, informe o nome completo do estudante.');
      return;
    }

    const turmaSelecionada = turmas.find(t => t.id === turmaId);
    const classeFinal = turmaSelecionada ? normalizarClasse(turmaSelecionada.classe) : normalizarClasse(modalClasse);
    const ehSegundoCicloFinal = isSegundoCiclo(classeFinal);
    const cursosEscola = dbService.getCursos(escola.id);
    const nomeCursoEscolhido = ehSegundoCicloFinal ? (turmaSelecionada?.curso || modalCurso || '').trim() : '';
    const cursoObjEncontrado = ehSegundoCicloFinal
      ? cursosEscola.find(c => c.nome.trim().toLowerCase() === nomeCursoEscolhido.toLowerCase())
      : undefined;
    const cursoFinal = ehSegundoCicloFinal
      ? (nomeCursoEscolhido || cursosAnoConfirmacao[0] || 'Ciências Físicas e Biológicas (PUNIV)')
      : '';

    const escolaAtiva = dbService.getEscolaAtiva();
    const escolaIdFinal = escola?.id || escolaAtiva?.id || editingAluno?.escolaId || '';
    const turmaIdFinal = turmaId || turmaSelecionada?.id || turmas[0]?.id || '';
    const anoAlvoLock = modalAnoLectivo || turmaSelecionada?.anoLectivo || escola.anoLectivoActivo || '';
    const bloqueioSalvar = dbService.verificarBloqueioPeriodo(escolaIdFinal, anoAlvoLock, undefined, effectiveUser?.id);
    if (bloqueioSalvar.bloqueado) {
      setErroModalAluno(`${bloqueioSalvar.motivo} Solicite o desbloqueio à Direção antes de alterar matrículas.`);
      return;
    }

    // 1. Prevenir duplicação de cadastro de estudantes (BI, Matrícula, Processo ou Nome + Data Nascimento)
    const normTxt = (v?: string) =>
      String(v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    const normDoc = (v?: string) => String(v || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

    const docNovo = normDoc(numeroDocumento);
    const matNova = normTxt(codigoMatricula);
    const procNovo = normTxt(numeroProcesso);
    const nomeNovo = normTxt(nomeCompleto);
    const nascNovo = String(dataNascimento || '').trim();

    const duplicado = alunosOriginais.find(a => {
      if (editingAluno && a.id === editingAluno.id) return false;
      if (escolaIdFinal && a.escolaId && a.escolaId !== escolaIdFinal) return false;

      const aDoc = normDoc(a.numeroDocumento || a.numeroBI);
      if (docNovo && aDoc && docNovo === aDoc) return true;
      if (matNova && normTxt(a.codigoMatricula) === matNova) return true;
      if (procNovo && normTxt(a.numeroProcesso) === procNovo) return true;
      if (normTxt(a.nomeCompleto) === nomeNovo && nascNovo && String(a.dataNascimento || '').trim() === nascNovo) {
        return true;
      }
      if (!nascNovo && normTxt(a.nomeCompleto) === nomeNovo && normTxt(a.nomeEncarregado || a.encarregadoNome) === normTxt(nomeEncarregado)) {
        return true;
      }
      return false;
    });

    if (duplicado) {
      setErroModalAluno(
        `Cadastro duplicado detectado! Já existe um estudante registado com dados coincidentes: "${duplicado.nomeCompleto}" (${duplicado.codigoMatricula || 'S/M'}${duplicado.numeroDocumento || duplicado.numeroBI ? ` • Doc: ${duplicado.numeroDocumento || duplicado.numeroBI}` : ''}). Use "Confirmar Matrícula" para renovar alunos já cadastrados.`
      );
      return;
    }

    // 2. Controlo rigoroso de vagas por turma
    if (turmaSelecionada && estado !== 'Desistente' && estado !== 'Transferido') {
      const occ = calcularOcupacaoTurma(turmaSelecionada, editingAluno?.id);
      if (occ.lotada) {
        setErroModalAluno(
          `A turma ${turmaSelecionada.nome} (${turmaSelecionada.turno}) já atingiu a capacidade máxima de ${occ.capacidade} vagas (${occ.ocupadas}/${occ.capacidade} ocupadas). Selecione outra turma com vagas disponíveis.`
        );
        return;
      }
    }

    // Persistir automaticamente novas províncias, municípios, países, nacionalidades ou naturalidades digitados
    const ehPaisAngola = !paisOrigem.trim() || paisOrigem.trim().toLowerCase() === 'angola';
    if (ehPaisAngola && provinciaOrigem.trim()) {
      locationService.adicionarProvincia(provinciaOrigem.trim());
    }
    if (ehPaisAngola && municipioNascimento.trim()) {
      locationService.adicionarMunicipio(municipioNascimento.trim(), provinciaOrigem.trim() || 'Luanda');
    }
    if (paisOrigem.trim()) {
      locationService.adicionarPais(paisOrigem.trim());
    }
    if (nacionalidade.trim()) {
      locationService.adicionarNacionalidade(nacionalidade.trim());
    }
    if (naturalidade.trim()) {
      locationService.adicionarNaturalidade(naturalidade.trim());
    }

    // Calcular numeração sequencial única na turma (sem repetir Nº 1)
    const alunosMesmaTurma = alunos.filter(a => a.turmaId === turmaIdFinal && a.id !== editingAluno?.id);
    const maiorOrdem = alunosMesmaTurma.reduce((max, a) => Math.max(max, Number(a.numeroOrdem) || 0), 0);
    const numeroOrdemCalculado =
      editingAluno?.numeroOrdem && !alunosMesmaTurma.some(a => a.numeroOrdem === editingAluno.numeroOrdem)
        ? editingAluno.numeroOrdem
        : maiorOrdem + 1;

    const novoAluno: Aluno = {
      id: editingAluno ? editingAluno.id : `aluno-${Date.now()}`,
      escolaId: escolaIdFinal,
      codigoMatricula: codigoMatricula.trim() || editingAluno?.codigoMatricula || `${new Date().getFullYear()}/MED-${Math.floor(1000 + Math.random() * 9000)}`,
      numeroProcesso: numeroProcesso || editingAluno?.numeroProcesso || `PROC-${Math.floor(1000 + Math.random() * 9000)}`,
      numeroOrdem: numeroOrdemCalculado,
      nomeCompleto: nomeCompleto.trim(),
      genero,
      numeroBI: numeroDocumento.trim() || '',
      tipoDocumento,
      numeroDocumento: numeroDocumento.trim(),
      dataEmissaoBI,
      dataValidadeBI,
      arquivoIdentificacao,
      dataNascimento,
      naturalidade,
      municipioNascimento,
      provinciaOrigem,
      paisOrigem: paisOrigem || 'Angola',
      nacionalidade: nacionalidade || 'Angolana',
      telefone: telefoneEncarregado,
      turmaId: turmaIdFinal,
      classeId: classeFinal,
      curso: cursoFinal,
      cursoId: ehSegundoCicloFinal ? (turmaSelecionada?.cursoId || cursoObjEncontrado?.id) : undefined,
      areaFormacao: ehSegundoCicloFinal ? (turmaSelecionada?.areaFormacao || cursoObjEncontrado?.area) : undefined,
      periodo: turmaSelecionada?.turno || editingAluno?.periodo,
      nomePai,
      nomeMae,
      encarregadoNome: nomeEncarregado || 'Encarregado de Educação',
      nomeEncarregado,
      encarregadoParentesco,
      encarregadoTelefone: telefoneEncarregado,
      telefoneEncarregado,
      encarregadoEmail,
      encarregadoProfissao,
      endereco,
      fotoUrl: fotoUrl || '',
      estado,
      propinaStatus: editingAluno?.propinaStatus || 'Pendente',
      cadastradoEm: editingAluno?.cadastradoEm || new Date().toISOString().split('T')[0],
      anoLectivo: modalAnoLectivo || turmaSelecionada?.anoLectivo || escola.anoLectivoActivo || '',
      anoMatricula: modalAnoLectivo || turmaSelecionada?.anoLectivo || escola.anoLectivoActivo || '',
      comportamentoConceito: comportamentoConceito ? (comportamentoConceito as any) : undefined,
      // Ficha Médica e de Saúde
      grupoSanguineo,
      alergias: alergias.trim(),
      doencasCronicas: doencasCronicas.trim(),
      condicaoEspecial: condicaoEspecial.trim(),
      necessidadesEspeciais: condicaoEspecial.trim(),
      restricaoEducacaoFisica,
      contactoEmergenciaNome: contactoEmergenciaNome.trim(),
      contactoEmergenciaTelefone: contactoEmergenciaTelefone.trim(),
      historicoAnterior: editingAluno?.historicoAnterior || [],
      matriculadoPorNome:
        (currentUser || dbService.getCurrentUser())?.nomeCompleto ||
        editingAluno?.matriculadoPorNome ||
        obterNomeDiretorGeral(escola),
      matriculadoPorCargo:
        (currentUser || dbService.getCurrentUser())?.cargo ||
        (currentUser || dbService.getCurrentUser())?.role ||
        editingAluno?.matriculadoPorCargo ||
        'Direcção / Secretaria',
      dataUltimaMatriculaConfirmacao: new Date().toISOString(),
      tipoUltimoAtoMatricula: editingAluno ? editingAluno.tipoUltimoAtoMatricula || 'Matricula' : 'Matricula',
      preCadastroOrigem: editingAluno?.preCadastroOrigem,
      preCadastroCriadoPorId: editingAluno?.preCadastroCriadoPorId,
      preCadastroCriadoPorNome: editingAluno?.preCadastroCriadoPorNome,
      preCadastroCriadoPorCargo: editingAluno?.preCadastroCriadoPorCargo,
      preCadastroCriadoEm: editingAluno?.preCadastroCriadoEm,
      preCadastroPendente:
        editingAluno?.preCadastroPendente && podeConfirmarPreCadastro
          ? false
          : editingAluno?.preCadastroPendente,
      preCadastroConfirmadoPorId:
        editingAluno?.preCadastroPendente && podeConfirmarPreCadastro
          ? (effectiveUser?.id || '')
          : editingAluno?.preCadastroConfirmadoPorId,
      preCadastroConfirmadoPorNome:
        editingAluno?.preCadastroPendente && podeConfirmarPreCadastro
          ? (effectiveUser?.nomeCompleto || '')
          : editingAluno?.preCadastroConfirmadoPorNome,
      preCadastroConfirmadoPorCargo:
        editingAluno?.preCadastroPendente && podeConfirmarPreCadastro
          ? (effectiveUser?.cargo || effectiveUser?.role || '')
          : editingAluno?.preCadastroConfirmadoPorCargo,
      preCadastroConfirmadoEm:
        editingAluno?.preCadastroPendente && podeConfirmarPreCadastro
          ? new Date().toISOString()
          : editingAluno?.preCadastroConfirmadoEm
    };

    onSalvarAluno(novoAluno);

    if (consultaOrigemConversaoId) {
      const cOrig = consultasLista.find(c => c.id === consultaOrigemConversaoId);
      if (cOrig) {
        dbService.salvarConsultaAdmissao({
          ...cOrig,
          estado: 'Convertida',
          convertidoAlunoId: novoAluno.id,
          atualizadoEm: new Date().toISOString()
        });
        setConsultasLista(dbService.getConsultasAdmissao(escola.id, escola.anoLectivoActivo));
      }
      setConsultaOrigemConversaoId(null);
    }

    // Auditoria de Ação Delegada
    try {
      const userLogado = dbService.getCurrentUser();
      if (userLogado) {
        const poderes = dbService.verificarPoderesDelegados(userLogado.id, escolaIdFinal);
        if (poderes.podeMatricular) {
          dbService.registarAcaoDelegada({
            escolaId: escolaIdFinal,
            funcionarioId: userLogado.id,
            funcionarioNome: userLogado.nomeCompleto,
            tipo: 'Matriculas',
            acao: editingAluno ? 'Confirmacao' : 'Matricula',
            alunoNome: novoAluno.nomeCompleto,
            alunoId: novoAluno.id,
            detalhes: `${editingAluno ? 'Reconfirmação' : 'Matrícula'} do discente ${novoAluno.nomeCompleto} (${novoAluno.classeId}) averbada por operador delegado.`
          });
        }
      }
    } catch {}

    setShowAlunoModal(false);
    setEditingAluno(null);

    if (emitirReciboAoSalvarMatricula) {
      setEmitirReciboAoSalvarMatricula(false);
      setReceiptSheetInitialSlots([
        converterAlunoParaSlot(
          novoAluno,
          turmas,
          escola,
          0,
          editingAluno ? 'Confirmacao' : 'Matricula',
          undefined,
          currentUser?.nomeCompleto || dbService.getCurrentUser()?.nomeCompleto
        )
      ]);
      setShowReceiptSheetModal(true);
    }
  };

  // Funções de Confirmação de Matrícula (Renovação de Alunos já Cadastrados)
  const handleSelectAlunoConfirmacao = (alunoId: string, anoDestinoOverride?: string) => {
    setConfirmAlunoId(alunoId);
    const al = alunos.find(a => a.id === alunoId);
    if (!al) return;

    const anoAlvo = anoDestinoOverride ?? (confirmAnoLectivo || escola.anoLectivoActivo || '');
    const turmasAno = turmas.filter(t => !anoAlvo || t.anoLectivo === anoAlvo);
    const classesDoAno = ordenarClassesMED(turmasAno.map(t => t.classe));

    const avaliacao = avaliarProgressaoAluno({
      aluno: al,
      turmas,
      notasConsolidadas: dbService.getNotasConsolidadas(escola.id),
      juris: dbService.getJuris(escola.id),
      historicoCompleto: dbService.getHistoricoEscolarCompleto(al.id),
      anoDestino: anoAlvo,
      classesDisponiveisAnoDestino: classesDoAno
    });
    setConfirmAvaliacao(avaliacao);

    const proxClasse = avaliacao.classeSugerida;
    setConfirmClasse(proxClasse);

    // Sugerir turma do ano letivo ativo correspondente à classe (respeitando aprovação ou repetência)
    const turmasDaClasseNoAno = getTurmasPorClasse(turmasAno, proxClasse);
    const turmaSugerida =
      turmasDaClasseNoAno.find(t => !isSegundoCiclo(proxClasse) || !al.curso || t.curso === al.curso) ||
      turmasDaClasseNoAno[0] ||
      null;

    setConfirmTurmaId(turmaSugerida?.id || '');
    const turnoPadrao =
      turmaSugerida?.turno ||
      (al.periodo === 'Matinal'
        ? 'Manhã'
        : al.periodo === 'Vespertino'
        ? 'Tarde'
        : al.periodo === 'Noturno'
        ? 'Noite'
        : al.periodo || 'Manhã');
    setConfirmTurno(turnoPadrao);

    if (isSegundoCiclo(proxClasse)) {
      setConfirmCurso(turmaSugerida?.curso || al.curso || cursosAnoConfirmacao[0] || '');
    } else {
      setConfirmCurso('');
    }

    const prefixoAno = anoAlvo ? anoAlvo.split('/')[0] : String(new Date().getFullYear());
    setConfirmCodigoMatricula(
      al.codigoMatricula || `${prefixoAno}/MED-${Math.floor(1000 + Math.random() * 9000)}`
    );
  };

  useEffect(() => {
    if (!showConfirmacaoModal) return;
    if (alunosElegiveisConfirmacao.length === 0) {
      if (confirmAlunoId !== '') {
        setConfirmAlunoId('');
        setConfirmAvaliacao(null);
      }
      return;
    }
    const jaEstaNaLista = alunosElegiveisConfirmacao.some(a => a.id === confirmAlunoId);
    if (!jaEstaNaLista) {
      handleSelectAlunoConfirmacao(alunosElegiveisConfirmacao[0].id, anoConfirmacaoEfetivo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showConfirmacaoModal, alunosElegiveisConfirmacao]);

  const handleOpenConfirmacao = () => {
    setErroAlunoGeral(null);
    setErroConfirmacaoModal(null);
    setConfirmModo('individual');
    setAutoOverridesTurma({});
    if (alunos.length === 0) {
      setErroAlunoGeral('Não há alunos cadastrados no sistema para confirmação de matrícula.');
      setTimeout(() => setErroAlunoGeral(null), 4500);
      return;
    }
    const anoDestino = escola.anoLectivoActivo || (selectedAnoLectivoFilter !== 'TODOS' ? selectedAnoLectivoFilter : '') || anosLectivosDisponiveis[0] || '';
    setConfirmAnoLectivo(anoDestino);
    setAutoAnoDestino(anoDestino);
    setConfirmSearchTerm('');
    setConfirmFiltroClasseAnterior('TODAS');

    const alunosAnosAnteriores = alunos.filter(a => {
      const t = turmas.find(tm => tm.id === a.turmaId);
      const anoAl = a.anoLectivo || a.anoMatricula || t?.anoLectivo || '';
      return Boolean(anoAl && anoDestino && anoAl !== anoDestino);
    });
    setConfirmFiltroAnoAnterior(alunosAnosAnteriores.length > 0 ? 'ANTERIORES' : 'TODOS');

    const anosOrig = Array.from(
      new Set(
        alunosOriginais
          .map(a => a.anoLectivo || a.anoMatricula || turmasOriginais.find(t => t.id === a.turmaId)?.anoLectivo || '')
          .filter(Boolean)
      )
    )
      .sort()
      .reverse();
    const anoOrigemDefault = anosOrig.find(a => a !== anoDestino) || anosOrig[0] || '';
    setAutoAnoOrigem(anoOrigemDefault);
    const turmaOrigemDefault =
      turmasOriginais.find(t => !anoOrigemDefault || t.anoLectivo === anoOrigemDefault)?.id || '';
    setAutoTurmaOrigemId(turmaOrigemDefault);

    const primeiro = alunosAnosAnteriores[0] || alunos[0];
    setConfirmAlunoId(primeiro.id);
    handleSelectAlunoConfirmacao(primeiro.id, anoDestino);
    setShowConfirmacaoModal(true);
  };

  const handleExecutarConfirmacao = (e: React.FormEvent) => {
    e.preventDefault();
    setErroConfirmacaoModal(null);
    const al = alunos.find(a => a.id === confirmAlunoId);
    if (!al) return;

    const anoAlvo = confirmAnoLectivo || escola.anoLectivoActivo || '';
    const bloqueioConfirm = dbService.verificarBloqueioPeriodo(escola.id, anoAlvo, undefined, effectiveUser?.id);
    if (bloqueioConfirm.bloqueado) {
      setErroConfirmacaoModal(`${bloqueioConfirm.motivo} Solicite o desbloqueio à Direção para confirmar matrículas neste ano.`);
      return;
    }
    const turmaNova = turmas.find(t => t.id === confirmTurmaId);

    if (turmaNova) {
      const occ = calcularOcupacaoTurma(turmaNova, al.id);
      if (occ.lotada) {
        setErroConfirmacaoModal(
          `A turma ${turmaNova.nome} já está lotada (${occ.ocupadas}/${occ.capacidade} vagas ocupadas). Escolha outra turma com vagas disponíveis.`
        );
        return;
      }
    }

    const turmaAnteriorObj = turmas.find(t => t.id === al.turmaId);
    const classeAnteriorNorm = normalizarClasse(al.classeId || turmaAnteriorObj?.classe || '');
    const anoAnteriorReal = al.anoLectivo || al.anoMatricula || turmaAnteriorObj?.anoLectivo || '';

    const historicoAtualizado = [...(al.historicoAnterior || [])];
    if (classeAnteriorNorm && anoAnteriorReal && anoAnteriorReal !== anoAlvo) {
      const jaTem = historicoAtualizado.some(
        h => normalizarClasse(h.classe) === classeAnteriorNorm && h.anoLectivo === anoAnteriorReal
      );
      if (!jaTem) {
        const aprov =
          confirmAvaliacao?.situacao === 'Aprovado' ||
          (confirmAvaliacao?.situacao === 'SemRegisto' && confirmAvaliacao.deveAvancar);
        historicoAtualizado.push({
          classe: classeAnteriorNorm,
          anoLectivo: anoAnteriorReal,
          mediaFinal: confirmAvaliacao?.mediaCalculada ?? 0,
          aprovado: Boolean(aprov),
          concluido: Boolean(aprov)
        });
      }
    }

    const turnoLower = String(confirmTurno || '').toLowerCase();
    const periodoMapeado: 'Matinal' | 'Vespertino' | 'Noturno' =
      turnoLower.includes('tarde') || turnoLower.includes('vesp')
        ? 'Vespertino'
        : turnoLower.includes('noite') || turnoLower.includes('notur')
        ? 'Noturno'
        : 'Matinal';

    const alunoAtualizado: Aluno = {
      ...al,
      classeId: normalizarClasse(confirmClasse),
      turmaId: confirmTurmaId || al.turmaId,
      periodo: periodoMapeado,
      curso: isSegundoCiclo(confirmClasse) ? confirmCurso || turmaNova?.curso || al.curso : '',
      codigoMatricula: confirmCodigoMatricula.trim() || al.codigoMatricula,
      estado: 'Ativo',
      anoLectivo: anoAlvo,
      anoMatricula: anoAlvo,
      propinaStatus: 'Regularizada',
      historicoAnterior: historicoAtualizado,
      matriculadoPorNome:
        (currentUser || dbService.getCurrentUser())?.nomeCompleto ||
        al.matriculadoPorNome ||
        obterNomeDiretorGeral(escola),
      matriculadoPorCargo:
        (currentUser || dbService.getCurrentUser())?.cargo ||
        (currentUser || dbService.getCurrentUser())?.role ||
        al.matriculadoPorCargo ||
        'Direcção / Secretaria',
      dataUltimaMatriculaConfirmacao: new Date().toISOString(),
      tipoUltimoAtoMatricula: 'Confirmacao'
    };

    onSalvarAluno(alunoAtualizado);

    // Auditoria de Ação Delegada
    try {
      const userLogado = dbService.getCurrentUser();
      const escId = alunoAtualizado.escolaId || dbService.getEscolaAtiva()?.id || '';
      if (userLogado && escId) {
        const poderes = dbService.verificarPoderesDelegados(userLogado.id, escId);
        if (poderes.podeMatricular) {
          dbService.registarAcaoDelegada({
            escolaId: escId,
            funcionarioId: userLogado.id,
            funcionarioNome: userLogado.nomeCompleto,
            tipo: 'Matriculas',
            acao: 'Confirmacao',
            alunoNome: alunoAtualizado.nomeCompleto,
            alunoId: alunoAtualizado.id,
            detalhes: `Reconfirmação de matrícula do aluno ${alunoAtualizado.nomeCompleto} para a ${alunoAtualizado.classeId} Classe (${anoAlvo}) por operador delegado.`
          });
        }
      }
    } catch {}

    setShowConfirmacaoModal(false);
    setReceiptSheetInitialSlots([
      converterAlunoParaSlot(
        alunoAtualizado,
        turmas,
        escola,
        0,
        'Confirmacao',
        classeAnteriorNorm,
        currentUser?.nomeCompleto || dbService.getCurrentUser()?.nomeCompleto
      )
    ]);
    setShowReceiptSheetModal(true);
  };

  const handleExecutarConfirmacaoAutomatica = () => {
    setErroConfirmacaoModal(null);
    const anoDestinoEfetivo = autoAnoDestino || escola.anoLectivoActivo || '';
    const bloqueioAuto = dbService.verificarBloqueioPeriodo(escola.id, anoDestinoEfetivo, undefined, effectiveUser?.id);
    if (bloqueioAuto.bloqueado) {
      setErroConfirmacaoModal(`${bloqueioAuto.motivo} Solicite o desbloqueio à Direção antes da confirmação automática.`);
      return;
    }
    const itensValidos = planoConfirmacaoAutomatica.filter(
      item => !item.finalistaConcluinte && item.turmaDestino
    );

    if (itensValidos.length === 0) {
      setErroConfirmacaoModal(
        'Nenhum estudante elegível possui turma de destino com vaga disponível para confirmação automática.'
      );
      return;
    }

    const ordemPorTurma = new Map<string, number>();
    turmasDestinoAutoConfirmacao.forEach(t => {
      const maxOrd = alunosOriginais
        .filter(a => a.turmaId === t.id)
        .reduce((mx, a) => Math.max(mx, Number(a.numeroOrdem) || 0), 0);
      ordemPorTurma.set(t.id, maxOrd);
    });

    const atendenteNome = currentUser?.nomeCompleto || dbService.getCurrentUser()?.nomeCompleto;
    const slotsConfirmados: Partial<ReciboMatriculaSlot>[] = [];
    const prefixoAno = anoDestinoEfetivo ? anoDestinoEfetivo.split('/')[0] : String(new Date().getFullYear());

    itensValidos.forEach((item, idx) => {
      const al = item.aluno;
      const tDest = item.turmaDestino!;
      const av = item.avaliacao;
      const proxOrdem = (ordemPorTurma.get(tDest.id) || 0) + 1;
      ordemPorTurma.set(tDest.id, proxOrdem);

      const historicoAtualizado = [...(al.historicoAnterior || [])];
      if (av.classeAnterior && av.anoAnterior && av.anoAnterior !== anoDestinoEfetivo) {
        const jaTem = historicoAtualizado.some(
          h => normalizarClasse(h.classe) === normalizarClasse(av.classeAnterior) && h.anoLectivo === av.anoAnterior
        );
        if (!jaTem) {
          const aprov = av.situacao === 'Aprovado' || (av.situacao === 'SemRegisto' && av.deveAvancar);
          historicoAtualizado.push({
            classe: normalizarClasse(av.classeAnterior),
            anoLectivo: av.anoAnterior,
            mediaFinal: av.mediaCalculada ?? 0,
            aprovado: Boolean(aprov),
            concluido: Boolean(aprov)
          });
        }
      }

      const turnoLower = String(tDest.turno || '').toLowerCase();
      const periodoMapeado: 'Matinal' | 'Vespertino' | 'Noturno' =
        turnoLower.includes('tarde') || turnoLower.includes('vesp')
          ? 'Vespertino'
          : turnoLower.includes('noite') || turnoLower.includes('notur')
          ? 'Noturno'
          : 'Matinal';

      const alunoAtualizado: Aluno = {
        ...al,
        classeId: item.classeDestino,
        turmaId: tDest.id,
        numeroOrdem: proxOrdem,
        periodo: periodoMapeado,
        curso: isSegundoCiclo(item.classeDestino) ? tDest.curso || al.curso : '',
        codigoMatricula: al.codigoMatricula || `${prefixoAno}/MED-${1000 + idx}`,
        estado: 'Ativo',
        anoLectivo: anoDestinoEfetivo,
        anoMatricula: anoDestinoEfetivo,
        propinaStatus: 'Regularizada',
        historicoAnterior: historicoAtualizado,
        matriculadoPorNome: atendenteNome || al.matriculadoPorNome || obterNomeDiretorGeral(escola),
        matriculadoPorCargo:
          (currentUser || dbService.getCurrentUser())?.cargo ||
          (currentUser || dbService.getCurrentUser())?.role ||
          al.matriculadoPorCargo ||
          'Direcção / Secretaria',
        dataUltimaMatriculaConfirmacao: new Date().toISOString(),
        tipoUltimoAtoMatricula: 'Confirmacao'
      };

      onSalvarAluno(alunoAtualizado);
      slotsConfirmados.push(
        converterAlunoParaSlot(
          alunoAtualizado,
          turmasOriginais,
          escola,
          idx,
          'Confirmacao',
          av.classeAnterior,
          atendenteNome
        )
      );
    });

    dbService.registarLog(
      'Confirmação Automática em Lote',
      `${slotsConfirmados.length} estudante(s) confirmado(s) automaticamente para o ano ${anoDestinoEfetivo}, ordenados por menor idade e distribuídos pelas vagas disponíveis.`
    );

    setShowConfirmacaoModal(false);
    setReceiptSheetInitialSlots(slotsConfirmados);
    setShowReceiptSheetModal(true);
  };

  // Exportar Lista Completa de Alunos com Todos os Dados Pessoais, Saúde, Todas as Notas e Médias em Excel (.xlsx)
  const handleExportarAlunosXLSX = () => {
    const anoExport = selectedAnoLectivoFilter !== 'TODOS' ? selectedAnoLectivoFilter : escola.anoLectivoActivo;
    const notasCons = dbService.getNotasConsolidadas(escola.id, anoExport);
    const disciplinas = dbService.getDisciplinas(escola.id, anoExport);

    const linhas = (selectedAnoLectivoFilter !== 'TODOS' ? filteredAlunos : alunos).map((a, idx) => {
      const t = turmas.find(tm => tm.id === a.turmaId);
      
      // Notas do aluno
      const notasAluno = notasCons.filter(n => n.alunoId === a.id);
      
      // Médias trimestrais
      const notasT1 = notasAluno.filter(n => n.trimestre === '1' || (n.trimestre as string) === '1º');
      const notasT2 = notasAluno.filter(n => n.trimestre === '2' || (n.trimestre as string) === '2º');
      const notasT3 = notasAluno.filter(n => n.trimestre === '3' || (n.trimestre as string) === '3º');

      const calcMedia = (lista: typeof notasAluno) => {
        if (lista.length === 0) return '—';
        const soma = lista.reduce((acc, curr) => acc + (curr.mediaTrimestral || curr.provaTrimestral || curr.mac || 0), 0);
        return Number((soma / lista.length).toFixed(1));
      };

      const mt1Geral = calcMedia(notasT1);
      const mt2Geral = calcMedia(notasT2);
      const mt3Geral = calcMedia(notasT3);

      // Média Final Geral do Aluno
      let mediaFinalGeral: number | string = '—';
      const mediasValidas = [mt1Geral, mt2Geral, mt3Geral].filter(m => typeof m === 'number') as number[];
      if (mediasValidas.length > 0) {
        mediaFinalGeral = Number((mediasValidas.reduce((a, b) => a + b, 0) / mediasValidas.length).toFixed(1));
      }

      // Resultado Oficial MED
      let resultadoFinal = a.estado === 'Desistente' ? 'Desistente' : 'Em Avaliação';
      if (typeof mediaFinalGeral === 'number') {
        resultadoFinal = mediaFinalGeral >= 9.5 ? 'Aprovado' : mediaFinalGeral >= 7 ? 'Recurso' : 'Não Aprovado';
      }

      // Total de Faltas
      const totalFaltas = notasAluno.reduce((acc, curr) => acc + (curr.faltas || 0), 0);

      // Calcular idade
      let idadeStr = '—';
      if (a.dataNascimento) {
        const anos = new Date().getFullYear() - new Date(a.dataNascimento).getFullYear();
        if (!isNaN(anos)) idadeStr = `${anos} anos`;
      }

      // Detalhes por principais disciplinas angolanas
      const notaDisc = (nomeDisc: string) => {
        const d = disciplinas.find(disc => disc.nome.toLowerCase().includes(nomeDisc.toLowerCase()));
        if (!d) return '—';
        const nAlunoDisc = notasAluno.filter(n => n.disciplinaId === d.id);
        if (nAlunoDisc.length === 0) return '—';
        const soma = nAlunoDisc.reduce((acc, curr) => acc + (curr.notaFinal || curr.mediaTrimestral || 0), 0);
        return Number((soma / nAlunoDisc.length).toFixed(1));
      };

      const notas1T = notasAluno.filter(n => String(n.trimestre).includes('1'));
      const notas2T = notasAluno.filter(n => String(n.trimestre).includes('2'));
      const notas3T = notasAluno.filter(n => String(n.trimestre).includes('3'));

      const mac1 = notas1T.some(n => n.mac !== undefined) ? Number((notas1T.reduce((acc, c) => acc + (c.mac || 0), 0) / Math.max(1, notas1T.filter(n => n.mac !== undefined).length)).toFixed(1)) : '—';
      const npp1 = notas1T.some(n => n.npp !== undefined) ? Number((notas1T.reduce((acc, c) => acc + (c.npp || 0), 0) / Math.max(1, notas1T.filter(n => n.npp !== undefined).length)).toFixed(1)) : '—';
      const npt1 = notas1T.some(n => n.npt !== undefined) ? Number((notas1T.reduce((acc, c) => acc + (c.npt || 0), 0) / Math.max(1, notas1T.filter(n => n.npt !== undefined).length)).toFixed(1)) : '—';

      const mac2 = notas2T.some(n => n.mac !== undefined) ? Number((notas2T.reduce((acc, c) => acc + (c.mac || 0), 0) / Math.max(1, notas2T.filter(n => n.mac !== undefined).length)).toFixed(1)) : '—';
      const npp2 = notas2T.some(n => n.npp !== undefined) ? Number((notas2T.reduce((acc, c) => acc + (c.npp || 0), 0) / Math.max(1, notas2T.filter(n => n.npp !== undefined).length)).toFixed(1)) : '—';
      const npt2 = notas2T.some(n => n.npt !== undefined) ? Number((notas2T.reduce((acc, c) => acc + (c.npt || 0), 0) / Math.max(1, notas2T.filter(n => n.npt !== undefined).length)).toFixed(1)) : '—';

      const mac3 = notas3T.some(n => n.mac !== undefined) ? Number((notas3T.reduce((acc, c) => acc + (c.mac || 0), 0) / Math.max(1, notas3T.filter(n => n.mac !== undefined).length)).toFixed(1)) : '—';
      const npp3 = notas3T.some(n => n.npp !== undefined) ? Number((notas3T.reduce((acc, c) => acc + (c.npp || 0), 0) / Math.max(1, notas3T.filter(n => n.npp !== undefined).length)).toFixed(1)) : '—';
      const npt3 = notas3T.some(n => n.npt !== undefined) ? Number((notas3T.reduce((acc, c) => acc + (c.npt || 0), 0) / Math.max(1, notas3T.filter(n => n.npt !== undefined).length)).toFixed(1)) : '—';

      return {
        // Identificação por Instituição Escolar
        'Instituição Escolar': escola.nomeOficial,
        'Sigla Instituição': escola.sigla || 'MED',
        'Código SIGE': escola.codigoSIGE || escola.codigoMEC || escola.id,
        'Província da Escola': escola.provincia || 'Luanda',
        'Município da Escola': escola.municipio || 'Luanda',
        'Ano Lectivo': a.anoLectivo || t?.anoLectivo || escola.anoLectivoActivo || '—',

        'Nº': idx + 1,
        'Nº de Matrícula': a.codigoMatricula,
        'Nº de Processo': a.numeroProcesso || a.codigoMatricula || '—',
        'Nome Completo': a.nomeCompleto,
        'Gênero': a.genero === 'M' ? 'Masculino' : 'Feminino',
        'Documento de Identificação': podeVerDocIdentAluno ? `${a.tipoDocumento || 'BI'} ${a.numeroBI || a.numeroDocumento || ''}` : '*** Protegido ***',
        'Data Emissão BI': podeVerDocIdentAluno ? (a.dataEmissaoBI || '—') : '***',
        'Arquivo de Identificação': podeVerDocIdentAluno ? (a.arquivoIdentificacao || '—') : '***',
        'Data de Nascimento': a.dataNascimento || '—',
        'Idade': idadeStr,
        'Naturalidade': a.naturalidade || '—',
        'Município': a.municipioNascimento || a.municipio || '—',
        'Província de Origem': a.provinciaOrigem || '—',
        'Classe': a.classeId || t?.classe || '',
        'Turma': t?.nome || '',
        'Sala de Aula': getSalaDaTurma(t),
        'Turno': t?.turno || a.periodo || 'Manhã',
        'Curso / Área': isSegundoCiclo(a.classeId || t?.classe)
          ? (a.curso || t?.curso || 'Ciências Físicas e Biológicas (PUNIV)')
          : '—',
        'Estado da Matrícula': a.estado,
        'Propina': podeVerPropinaAluno ? (a.propinaStatus || 'Regularizada') : '*** Protegido ***',
        'Nome do Pai': a.nomePai || '—',
        'Nome da Mãe': a.nomeMae || '—',
        'Nome do Encarregado': a.nomeEncarregado || a.encarregadoNome || '—',
        'Parentesco': a.encarregadoParentesco || '—',
        'Telefone Encarregado': podeVerContactoAluno ? (a.telefoneEncarregado || a.encarregadoTelefone || '—') : '*** Protegido ***',
        'Email Encarregado': podeVerContactoAluno ? (a.encarregadoEmail || '—') : '*** Protegido ***',
        'Endereço Residencial': a.endereco || '—',
        'Foto Registada': a.fotoUrl ? 'Sim' : 'Não',
        // Saúde e Dados Médicos
        'Grupo Sanguíneo': a.grupoSanguineo || 'Não Informado',
        'Alergias': a.alergias || 'Nenhuma',
        'Doenças Crónicas': a.doencasCronicas || 'Nenhuma',
        'Necessidades Especiais': a.necessidadesEspeciais || a.condicaoEspecial || 'Nenhuma',
        'Restrição Ed. Física': a.restricaoEducacaoFisica ? 'Sim (Dispensado)' : 'Apto',
        'Contacto Emergência (Nome)': a.contactoEmergenciaNome || '—',
        'Contacto Emergência (Telefone)': podeVerContactoAluno ? (a.contactoEmergenciaTelefone || '—') : '*** Protegido ***',
        // Notas Detalhadas dos 3 Trimestres
        '1º Tri - MAC': mac1,
        '1º Tri - NPP': npp1,
        '1º Tri - NPT': npt1,
        'Média 1º Trimestre (MT1)': mt1Geral,
        '2º Tri - MAC': mac2,
        '2º Tri - NPP': npp2,
        '2º Tri - NPT': npt2,
        'Média 2º Trimestre (MT2)': mt2Geral,
        '3º Tri - MAC': mac3,
        '3º Tri - NPP': npp3,
        '3º Tri - NPT': npt3,
        'Média 3º Trimestre (MT3)': mt3Geral,
        'Média Final Geral (MF)': mediaFinalGeral,
        'Classificação Final': resultadoFinal,
        'Total de Faltas': totalFaltas,
        'Comportamento': a.comportamentoConceito || (notasAluno[0]?.comportamentoConceito) || '— (Não Registado)',
        // Notas Médias por Disciplina
        'Língua Portuguesa (MF)': notaDisc('Língua Portuguesa'),
        'Matemática (MF)': notaDisc('Matemática'),
        'Física (MF)': notaDisc('Física'),
        'Química (MF)': notaDisc('Química'),
        'Biologia (MF)': notaDisc('Biologia'),
        'História (MF)': notaDisc('História'),
        'Geografia (MF)': notaDisc('Geografia'),
        'Língua Inglesa (MF)': notaDisc('Inglesa'),
        'Língua Francesa (MF)': notaDisc('Francesa'),
        'Educação Física (MF)': notaDisc('Educação Física'),
        'Informática (MF)': notaDisc('Informática')
      };
    });

    downloadExcelFile('Alunos_Completos_Notas_Medias', linhas, `Lista_Completa_Estudantes_Notas_Medias_MED_${new Date().getFullYear()}.xlsx`);
  };

  const handleToggleEstado = (aluno: Aluno, novoEstado: EstadoAluno) => {
    onSalvarAluno({
      ...aluno,
      estado: novoEstado
    });
  };

  const handleConfirmarPreCadastroAluno = (aluno: Aluno) => {
    if (!podeConfirmarPreCadastro || !aluno.preCadastroPendente) return;
    const agoraIso = new Date().toISOString();
    const codigoAtual = String(aluno.codigoMatricula || '');
    const novoCodigo = codigoAtual.startsWith('PRE-') ? codigoAtual.replace(/^PRE-/, 'MAT-') : codigoAtual;
    const confirmado: Aluno = {
      ...aluno,
      codigoMatricula: novoCodigo,
      estado: aluno.estado || 'Ativo',
      preCadastroPendente: false,
      preCadastroConfirmadoPorId: effectiveUser?.id || '',
      preCadastroConfirmadoPorNome: effectiveUser?.nomeCompleto || '',
      preCadastroConfirmadoPorCargo: effectiveUser?.cargo || effectiveUser?.role || '',
      preCadastroConfirmadoEm: agoraIso,
      atualizadoEm: agoraIso
    };
    onSalvarAluno(confirmado);
    dbService.registarLog(
      'Confirmação de Pré-Cadastro OCR',
      `${effectiveUser?.nomeCompleto || 'Responsável'} (${effectiveUser?.role || ''}) confirmou o pré-cadastro padrão do estudante ${confirmado.nomeCompleto} (${novoCodigo}).`,
      escola.id
    );
    setFeedbackAlunoGeral(`Pré-cadastro de ${confirmado.nomeCompleto} confirmado oficialmente.`);
    setTimeout(() => setFeedbackAlunoGeral(null), 5000);
    if (alunoDetalhesModal?.id === aluno.id) {
      setAlunoDetalhesModal(confirmado);
    }
  };

  const handleConfirmarTodosPreCadastros = () => {
    if (!podeConfirmarPreCadastro || alunosPreCadastroPendentes.length === 0) return;
    const agoraIso = new Date().toISOString();
    const qtd = alunosPreCadastroPendentes.length;
    alunosPreCadastroPendentes.forEach((aluno) => {
      const codigoAtual = String(aluno.codigoMatricula || '');
      const novoCodigo = codigoAtual.startsWith('PRE-') ? codigoAtual.replace(/^PRE-/, 'MAT-') : codigoAtual;
      onSalvarAluno({
        ...aluno,
        codigoMatricula: novoCodigo,
        estado: aluno.estado || 'Ativo',
        preCadastroPendente: false,
        preCadastroConfirmadoPorId: effectiveUser?.id || '',
        preCadastroConfirmadoPorNome: effectiveUser?.nomeCompleto || '',
        preCadastroConfirmadoPorCargo: effectiveUser?.cargo || effectiveUser?.role || '',
        preCadastroConfirmadoEm: agoraIso,
        atualizadoEm: agoraIso
      });
    });
    dbService.registarLog(
      'Confirmação em Lote de Pré-Cadastros OCR',
      `${effectiveUser?.nomeCompleto || 'Responsável'} (${effectiveUser?.role || ''}) confirmou ${qtd} pré-cadastro(s) padrão originados de pauta digitalizada.`,
      escola.id
    );
    setFeedbackAlunoGeral(`${qtd} pré-cadastro(s) confirmado(s) oficialmente.`);
    setTimeout(() => setFeedbackAlunoGeral(null), 5000);
    if (selectedEstadoFilter === 'PRE_CADASTRO_PENDENTE') {
      setSelectedEstadoFilter('TODOS');
    }
  };

  // Sincronização automática do estado local de notas em lote com a classe ativa
  useEffect(() => {
    if (historicoCompleto && historicoCompleto.classes[classeAtivaIdx]) {
      const cls = historicoCompleto.classes[classeAtivaIdx];
      const initialNotas: Record<string, number> = {};
      cls.notasDisciplinas.forEach(nd => {
        initialNotas[nd.disciplinaNome] = nd.notaFinal;
      });
      setNotasEmLote(initialNotas);
    }
  }, [classeAtivaIdx, historicoCompleto]);

  // Sincronização centralizada do Histórico com Aluno e Certificados Multi-Ano
  const sincronizarHistoricoComAluno = (aluno: Aluno, classes: HistoricoClasseDisciplinas[]) => {
    const historicoAnteriorSincronizado: HistoricoAnoAnterior[] = classes.map(c => {
      const eInfo = obterInformacaoEscala(c.classe);
      return {
        classe: c.classe,
        anoLectivo: c.anoLectivo,
        escolaOrigem: c.escolaOrigem,
        mediaFinal: c.mediaGeralClasse || eInfo.notaAprovacao,
        aprovado: (c.mediaGeralClasse || 0) >= eInfo.notaAprovacao,
        concluido: true
      };
    });

    const discMap = new Map<string, {
      categoria: 'Formação Geral' | 'Formação Específica' | 'Disciplina Opcional';
      nota10?: number | string;
      nota11?: number | string;
      nota12?: number | string;
      notas: number[];
    }>();

    classes.forEach(c => {
      const nCls = normalizarClasse(c.classe);
      const is1 = nCls === '10ª' || nCls === '7ª' || nCls === '1ª';
      const is2 = nCls === '11ª' || nCls === '8ª' || nCls === '2ª';
      const is3 = nCls === '12ª' || nCls === '9ª' || nCls === '3ª';

      c.notasDisciplinas.forEach(nd => {
        const nome = nd.disciplinaNome.trim();
        if (!discMap.has(nome)) {
          discMap.set(nome, {
            categoria: 'Formação Geral',
            notas: []
          });
        }
        const item = discMap.get(nome)!;
        if (is1) item.nota10 = nd.notaFinal;
        if (is2) item.nota11 = nd.notaFinal;
        if (is3) item.nota12 = nd.notaFinal;
        item.notas.push(nd.notaFinal);
      });
    });

    const historicoMultiAno: NotaMultiAno[] = Array.from(discMap.entries()).map(([disciplinaNome, data]) => {
      const mf = data.notas.length > 0 ? Math.round(data.notas.reduce((a, b) => a + b, 0) / data.notas.length) : 10;
      return {
        disciplinaNome,
        categoria: data.categoria,
        nota10: data.nota10 ?? '—',
        nota11: data.nota11 ?? '—',
        nota12: data.nota12 ?? '—',
        mediaFinal: mf,
        notaFinal: mf
      };
    });

    const alunoAtualizado: Aluno = {
      ...aluno,
      historicoAnterior: historicoAnteriorSincronizado,
      historicoMultiAno
    };

    onSalvarAluno(alunoAtualizado);
    setHistoricoAluno(alunoAtualizado);
  };

  // Salvar TODAS as médias das disciplinas da classe de uma vez só!
  const handleSalvarTodasMediasNaClasse = () => {
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto || !historicoAluno) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;

    const escalaInfo = obterInformacaoEscala(classeAtual.classe);

    const notasAtualizadas = classeAtual.notasDisciplinas.map(nd => {
      const rawVal = notasEmLote[nd.disciplinaNome];
      let nota = rawVal !== undefined ? parseFloat(String(rawVal)) : nd.notaFinal;
      if (isNaN(nota)) nota = 0;
      if (nota < 0) nota = 0;
      if (nota > escalaInfo.escalaMaxima) nota = escalaInfo.escalaMaxima;

      return {
        ...nd,
        notaFinal: parseFloat(nota.toFixed(1)),
        resultado: (nota >= escalaInfo.notaAprovacao ? 'Aprovado' : 'Não Transita') as any
      };
    });

    const soma = notasAtualizadas.reduce((acc, d) => acc + d.notaFinal, 0);
    const mediaGeralClasse = notasAtualizadas.length > 0 ? Math.round(soma / notasAtualizadas.length) : 0;

    const classesAtualizadas = [...historicoCompleto.classes];
    classesAtualizadas[classeAtivaIdx] = {
      ...classeAtual,
      notasDisciplinas: notasAtualizadas,
      mediaGeralClasse
    };

    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);

    sincronizarHistoricoComAluno(historicoAluno, classesAtualizadas);

    setFeedbackHistorico(`✓ Todas as ${notasAtualizadas.length} médias da ${classeAtual.classe} classe foram gravadas e sincronizadas com sucesso (Média: ${mediaGeralClasse} Valores)!`);
    setTimeout(() => setFeedbackHistorico(null), 4000);
  };

  // Atribuir nota rápida a todas as disciplinas para agilizar lançamento em lote
  const handleAplicarNotaRapidaATodas = (valor: number) => {
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;

    const novoMapa: Record<string, number> = { ...notasEmLote };
    classeAtual.notasDisciplinas.forEach(nd => {
      novoMapa[nd.disciplinaNome] = valor;
    });
    setNotasEmLote(novoMapa);
  };

  // Funções do Histórico Escolar Completo
  const handleAdicionarDisciplinaNaClasse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto || !historicoAluno) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;

    const escalaInfo = obterInformacaoEscala(classeAtual.classe);
    let nota = parseFloat(novaDiscNota);
    if (isNaN(nota)) nota = escalaInfo.notaAprovacao;
    nota = Math.min(escalaInfo.escalaMaxima, Math.max(0, parseFloat(nota.toFixed(1))));
    const resultado = nota >= escalaInfo.notaAprovacao ? 'Aprovado' : 'Não Transita';

    const novaDisc: NotaFinalDisciplinaHistorico = {
      disciplinaNome: novaDiscNome.trim(),
      notaFinal: nota,
      resultado: resultado as any,
      professorNome: novoProfessorNome.trim() || undefined
    };

    // Atualiza ou insere disciplina
    const notasAtualizadas = [...classeAtual.notasDisciplinas];
    const idxExistente = notasAtualizadas.findIndex(d => d.disciplinaNome.toLowerCase() === novaDisc.disciplinaNome.toLowerCase());
    if (idxExistente >= 0) {
      notasAtualizadas[idxExistente] = novaDisc;
    } else {
      notasAtualizadas.push(novaDisc);
    }

    // Recalcula média geral da classe
    const somaNotas = notasAtualizadas.reduce((acc, d) => acc + d.notaFinal, 0);
    const mediaGeralClasse = notasAtualizadas.length > 0 ? Math.round(somaNotas / notasAtualizadas.length) : 0;

    const classesAtualizadas = [...historicoCompleto.classes];
    classesAtualizadas[classeAtivaIdx] = {
      ...classeAtual,
      notasDisciplinas: notasAtualizadas,
      mediaGeralClasse
    };

    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);

    // Sincronizar também com historicoAnterior do Aluno para manter elegibilidade do certificado MED
    sincronizarHistoricoComAluno(historicoAluno, classesAtualizadas);

    setNovoProfessorNome('');
  };

  const handleRemoverDisciplina = (idxDisc: number) => {
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto || !historicoAluno) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;

    const notasAtualizadas = classeAtual.notasDisciplinas.filter((_, i) => i !== idxDisc);
    const somaNotas = notasAtualizadas.reduce((acc, d) => acc + d.notaFinal, 0);
    const mediaGeralClasse = notasAtualizadas.length > 0
      ? Math.round(somaNotas / notasAtualizadas.length)
      : 0;

    const classesAtualizadas = [...historicoCompleto.classes];
    classesAtualizadas[classeAtivaIdx] = {
      ...classeAtual,
      notasDisciplinas: notasAtualizadas,
      mediaGeralClasse
    };

    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);

    // Sincronizar aluno
    sincronizarHistoricoComAluno(historicoAluno, classesAtualizadas);
  };

  // Alteração direta e rápida de nota final da disciplina na tabela
  const handleAlterarNotaDisciplina = (idxDisc: number, novoValorStr: string) => {
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto || !historicoAluno) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;

    const escalaInfo = obterInformacaoEscala(classeAtual.classe);
    let valor = parseFloat(novoValorStr);
    if (isNaN(valor)) valor = 0;
    if (valor < 0) valor = 0;
    if (valor > escalaInfo.escalaMaxima) valor = escalaInfo.escalaMaxima;

    const notasAtualizadas = [...classeAtual.notasDisciplinas];
    notasAtualizadas[idxDisc] = {
      ...notasAtualizadas[idxDisc],
      notaFinal: valor,
      resultado: valor >= escalaInfo.notaAprovacao ? 'Aprovado' : 'Não Transita'
    };

    const somaNotas = notasAtualizadas.reduce((acc, d) => acc + d.notaFinal, 0);
    const mediaGeralClasse = notasAtualizadas.length > 0
      ? Math.round(somaNotas / notasAtualizadas.length)
      : 0;

    const classesAtualizadas = [...historicoCompleto.classes];
    classesAtualizadas[classeAtivaIdx] = {
      ...classeAtual,
      notasDisciplinas: notasAtualizadas,
      mediaGeralClasse
    };

    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);

    // Sincronizar aluno
    const historicoAnteriorSincronizado: HistoricoAnoAnterior[] = classesAtualizadas.map(c => {
      const eInfo = obterInformacaoEscala(c.classe);
      return {
        classe: c.classe,
        anoLectivo: c.anoLectivo,
        escolaOrigem: c.escolaOrigem,
        mediaFinal: c.mediaGeralClasse || eInfo.notaAprovacao,
        aprovado: (c.mediaGeralClasse || 0) >= eInfo.notaAprovacao,
        concluido: true
      };
    });
    const alunoAtualizado = { ...historicoAluno, historicoAnterior: historicoAnteriorSincronizado };
    onSalvarAluno(alunoAtualizado);
    setHistoricoAluno(alunoAtualizado);
  };

  // Carregar toda a matriz de disciplinas curriculares da classe num só clique
  const handleCarregarCurriculoPadrao = () => {
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto || !historicoAluno) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;

    const escalaInfo = obterInformacaoEscala(classeAtual.classe);
    const todasDisciplinas = dbService.getDisciplinas(escola.id);
    const discFiltradas = filtrarDisciplinasDaClasse(todasDisciplinas, classeAtual.classe, historicoAluno.curso);
    const listaPadrao = discFiltradas.length > 0
      ? discFiltradas.map(d => d.nome)
      : (CURRICULO_POR_CLASSE[classeAtual.classe] || CURRICULO_POR_CLASSE['7ª'] || DISCIPLINAS_ANGOLA_PADRAO.slice(0, 8));

    const notasAtualizadas = [...classeAtual.notasDisciplinas];
    const nomesExistentes = notasAtualizadas.map(d => d.disciplinaNome.toLowerCase());

    listaPadrao.forEach(discNome => {
      if (!nomesExistentes.includes(discNome.toLowerCase())) {
        notasAtualizadas.push({
          disciplinaNome: discNome,
          notaFinal: escalaInfo.notaAprovacao,
          resultado: 'Aprovado'
        });
      }
    });

    const somaNotas = notasAtualizadas.reduce((acc, d) => acc + d.notaFinal, 0);
    const mediaGeralClasse = notasAtualizadas.length > 0 ? Math.round(somaNotas / notasAtualizadas.length) : 0;

    const classesAtualizadas = [...historicoCompleto.classes];
    classesAtualizadas[classeAtivaIdx] = {
      ...classeAtual,
      notasDisciplinas: notasAtualizadas,
      mediaGeralClasse
    };

    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);

    const historicoAnteriorSincronizado: HistoricoAnoAnterior[] = classesAtualizadas.map(c => {
      const eInfo = obterInformacaoEscala(c.classe);
      return {
        classe: c.classe,
        anoLectivo: c.anoLectivo,
        escolaOrigem: c.escolaOrigem,
        mediaFinal: c.mediaGeralClasse || eInfo.notaAprovacao,
        aprovado: (c.mediaGeralClasse || 0) >= eInfo.notaAprovacao,
        concluido: true
      };
    });

    const alunoAtualizado: Aluno = {
      ...historicoAluno,
      historicoAnterior: historicoAnteriorSincronizado
    };
    onSalvarAluno(alunoAtualizado);
    setHistoricoAluno(alunoAtualizado);
  };

  // Inicializa ou regenera todas as classes curriculares obrigatórias do ciclo do estudante
  const handleInicializarCicloCompleto = () => {
    if (!podeEditarHistoricoNotas) return;
    if (!historicoAluno) return;
    const turma = turmas.find(t => t.id === historicoAluno.turmaId);
    const classeRef = historicoAluno.classeId || turma?.classe || '10ª';
    const classesDoCiclo = obterClassesDoCiclo(classeRef, historicoAluno.curso);
    const anoBase = parseInt(escola.anoLectivoActivo?.split('/')[0] || '2025', 10);
    const classesExistentes = historicoCompleto?.classes || [];

    // REGRA DO MINISTÉRIO DA EDUCAÇÃO:
    // No histórico escolar só devem aparecer as notas verdadeiras do aluno dos anos lectivos passado e presente!
    const notasConsolidadasAluno = dbService.getNotasConsolidadas().filter(nc => nc.alunoId === historicoAluno.id);
    const todasDisciplinas = dbService.getDisciplinas(escola.id);

    const classesAtualizadas: HistoricoClasseDisciplinas[] = classesDoCiclo.map((cls, idx) => {
      const encontrada = classesExistentes.find(c => c.classe.replace(/\s/g, '').toLowerCase() === cls.replace(/\s/g, '').toLowerCase());
      if (encontrada && encontrada.notasDisciplinas && encontrada.notasDisciplinas.length > 0) {
        return {
          ...encontrada,
          notasDisciplinas: ordenarNotasHistoricoPorDisciplinas(
            encontrada.notasDisciplinas,
            todasDisciplinas,
            cls,
            historicoAluno.curso
          )
        };
      }

      const diffAnos = classesDoCiclo.length - 1 - idx;
      const anoLetivoEst = `${anoBase - diffAnos}/${anoBase - diffAnos + 1}`;
      const discFiltradas = filtrarDisciplinasDaClasse(todasDisciplinas, cls, historicoAluno.curso);
      const discPadrao = discFiltradas.length > 0
        ? discFiltradas.map(d => d.nome)
        : (CURRICULO_POR_CLASSE[cls] || CURRICULO_POR_CLASSE['7ª'] || DISCIPLINAS_ANGOLA_PADRAO.slice(0, 8));
      const escalaInfo = obterInformacaoEscala(cls);

      const histAnt = historicoAluno.historicoAnterior?.find(h => h.classe.replace(/\s/g, '').toLowerCase() === cls.replace(/\s/g, '').toLowerCase());

      const temNotasPresenteModal = cls.replace(/\s/g, '').toLowerCase() === classeRef.replace(/\s/g, '').toLowerCase() && notasConsolidadasAluno.length > 0;

      const notasDisciplinas: NotaFinalDisciplinaHistorico[] = discPadrao.map(nome => {
        const isClassePresente = cls.replace(/\s/g, '').toLowerCase() === classeRef.replace(/\s/g, '').toLowerCase();
        if (isClassePresente) {
          const discObj = todasDisciplinas.find(d => d.nome.toLowerCase() === nome.toLowerCase());
          const notaCons = discObj 
            ? notasConsolidadasAluno.find(nc => nc.disciplinaId === discObj.id) 
            : notasConsolidadasAluno.find(nc => todasDisciplinas.find(d => d.id === nc.disciplinaId)?.nome.toLowerCase() === nome.toLowerCase());
          
          if (notaCons) {
            const ptNota = typeof notaCons.npt === 'number' ? notaCons.npt : notaCons.provaTrimestral;
            const notaReal =
              typeof notaCons.notaFinal === 'number' ? notaCons.notaFinal :
              typeof notaCons.mediaTrimestral === 'number' ? notaCons.mediaTrimestral :
              typeof notaCons.mac === 'number'
                ? (typeof ptNota === 'number' ? (notaCons.mac + ptNota) / 2 : notaCons.mac / 2)
                : 0;
            return {
              disciplinaNome: nome,
              notaFinal: parseFloat(Math.max(0, notaReal).toFixed(1)),
              resultado: (notaReal >= escalaInfo.notaAprovacao ? 'Aprovado' : 'Não Transita') as any
            };
          }
          if (temNotasPresenteModal) {
            return {
              disciplinaNome: nome,
              notaFinal: 0,
              resultado: 'Não Transita' as any
            };
          }
        }

        if (histAnt && typeof histAnt.mediaFinal === 'number' && (histAnt.mediaFinal > 0 || typeof histAnt.aprovado === 'boolean')) {
          return {
            disciplinaNome: nome,
            notaFinal: histAnt.mediaFinal,
            resultado: (histAnt.mediaFinal >= escalaInfo.notaAprovacao ? 'Aprovado' : 'Não Transita') as any
          };
        }

        return {
          disciplinaNome: nome,
          notaFinal: 0,
          resultado: 'Pendente' as any
        };
      });

      const notasValidas = notasDisciplinas.filter(d => (d.resultado as string) !== 'Pendente');
      const mediaGeralClasse = notasValidas.length > 0
        ? Math.round(notasValidas.reduce((acc, d) => acc + d.notaFinal, 0) / notasValidas.length)
        : 0;

      return {
        classe: cls,
        anoLectivo: encontrada?.anoLectivo || histAnt?.anoLectivo || anoLetivoEst,
        escolaOrigem: encontrada?.escolaOrigem || histAnt?.escolaOrigem || escola.nomeOficial || 'Escola de Origem',
        mediaGeralClasse,
        notasDisciplinas,
        ocorrencias: historicoAluno.ocorrencias || [],
        faltas: {
          anoLectivo: encontrada?.anoLectivo || histAnt?.anoLectivo || anoLetivoEst,
          classe: cls,
          totalAulasPrevistas: 720,
          faltasJustificadas: 0,
          faltasInjustificadas: 0,
          totalPresencas: 720,
          percentualAssiduidade: 100,
          observacao: 'Frequência regular.'
        },
        dividas: {
          anoLectivo: encontrada?.anoLectivo || histAnt?.anoLectivo || anoLetivoEst,
          classe: cls,
          status: 'Regularizado',
          totalDividaAKZ: 0,
          totalPagoAKZ: 120000,
          mesesPendentes: [],
          observacoes: 'Regularizado.'
        }
      };
    });

    const classesCicloNorm = new Set(classesDoCiclo.map(c => normalizarClasse(c).toLowerCase()));
    const classesExtrasPreservadas = classesExistentes.filter(
      c => !classesCicloNorm.has(normalizarClasse(c.classe).toLowerCase())
    );
    const todasClassesCombinadas = ordenarClassesHistorico([
      ...classesExtrasPreservadas,
      ...classesAtualizadas
    ]);

    const novoHist: HistoricoEscolarCompleto = {
      alunoId: historicoAluno.id,
      classes: todasClassesCombinadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };
    dbService.salvarHistoricoEscolarCompleto(novoHist);
    setHistoricoCompleto(novoHist);
    setClasseAtivaIdx(0);
    sincronizarHistoricoComAluno(historicoAluno, todasClassesCombinadas);
    setFeedbackHistorico(`Ciclo completo gerado com sucesso: ${classesDoCiclo.join(', ')}.`);
    setTimeout(() => setFeedbackHistorico(null), 4000);
  };

  // Inicializa todas as classes do Ensino Primário (1ª à 6ª Classe, escala 0–10) preservando classes já existentes
  const handleInicializarEnsinoPrimario = () => {
    if (!podeEditarHistoricoNotas) return;
    if (!historicoAluno) return;
    const primarias = ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª'];
    const classesExistentes = historicoCompleto?.classes || [];
    const anoBase = parseInt(escola.anoLectivoActivo?.split('/')[0] || '2025', 10);
    const todasDisciplinas = dbService.getDisciplinas(escola.id);

    const primariasMap = primarias.map((cls, idx) => {
      const encontrada = classesExistentes.find(
        c => normalizarClasse(c.classe).toLowerCase() === cls.toLowerCase()
      );
      if (encontrada && encontrada.notasDisciplinas && encontrada.notasDisciplinas.length > 0) {
        return encontrada;
      }

      const diffAnos = 6 - idx;
      const anoLetivoEst = `${anoBase - diffAnos}/${anoBase - diffAnos + 1}`;
      const discFiltradas = filtrarDisciplinasDaClasse(todasDisciplinas, cls);
      const discPadrao = discFiltradas.length > 0
        ? discFiltradas.map(d => d.nome)
        : (CURRICULO_POR_CLASSE[cls] || CURRICULO_POR_CLASSE['1ª']);

      const notasDisciplinas: NotaFinalDisciplinaHistorico[] = discPadrao.map(nome => ({
        disciplinaNome: nome,
        notaFinal: 0,
        resultado: 'Pendente' as any
      }));

      return {
        classe: cls,
        anoLectivo: encontrada?.anoLectivo || anoLetivoEst,
        escolaOrigem: encontrada?.escolaOrigem || escola.nomeOficial || 'Escola Primária de Origem',
        mediaGeralClasse: 0,
        notasDisciplinas,
        ocorrencias: [],
        faltas: {
          anoLectivo: encontrada?.anoLectivo || anoLetivoEst,
          classe: cls,
          totalAulasPrevistas: 720,
          faltasJustificadas: 0,
          faltasInjustificadas: 0,
          totalPresencas: 720,
          percentualAssiduidade: 100,
          observacao: 'Frequência regular.'
        },
        dividas: {
          anoLectivo: encontrada?.anoLectivo || anoLetivoEst,
          classe: cls,
          status: 'Regularizado',
          totalDividaAKZ: 0,
          totalPagoAKZ: 0,
          mesesPendentes: [],
          observacoes: 'Regularizado.'
        }
      } as HistoricoClasseDisciplinas;
    });

    const primSet = new Set(primarias.map(p => p.toLowerCase()));
    const outrasClasses = classesExistentes.filter(
      c => !primSet.has(normalizarClasse(c.classe).toLowerCase())
    );
    const todasClassesCombinadas = ordenarClassesHistorico([...primariasMap, ...outrasClasses]);

    const novoHist: HistoricoEscolarCompleto = {
      alunoId: historicoAluno.id,
      classes: todasClassesCombinadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };
    dbService.salvarHistoricoEscolarCompleto(novoHist);
    setHistoricoCompleto(novoHist);
    setClasseAtivaIdx(0);
    sincronizarHistoricoComAluno(historicoAluno, todasClassesCombinadas);
    setFeedbackHistorico('Ensino Primário (1ª à 6ª Classe • Escala 0–10) adicionado ao histórico escolar!');
    setTimeout(() => setFeedbackHistorico(null), 4000);
  };

  // Exportar histórico escolar em Excel (.xlsx)
  const handleExportarHistoricoExcel = () => {
    if (!historicoCompleto || !historicoAluno) return;
    const wb = XLSX.utils.book_new();

    historicoCompleto.classes.forEach(c => {
      const eInfo = obterInformacaoEscala(c.classe);
      const rows = c.notasDisciplinas.map((d, idx) => ({
        'Nº': idx + 1,
        'Classe': c.classe,
        'Ano Lectivo': c.anoLectivo,
        'Escola de Origem': c.escolaOrigem || '',
        'Disciplina Curricular': d.disciplinaNome,
        'Nota Final': d.notaFinal,
        'Escala Oficial': eInfo.rotuloEscala,
        'Resultado': d.resultado,
        'Por Extenso': converterNotaParaCertificadoExtenso(d.notaFinal)
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, `${c.classe.replace(/[^a-zA-Z0-9]/g, '')}_Classe`);
    });

    const safeName = historicoAluno.nomeCompleto.replace(/[^a-zA-Z0-9]/g, '_');
    XLSX.writeFile(wb, `Historico_Escolar_${safeName}.xlsx`);
  };

  const handleCriarNovaClasse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto || !historicoAluno) return;

    const classeNormalizada = normalizarClasse(novaClasseNome.trim()) || novaClasseNome.trim();
    const existenteIdx = historicoCompleto.classes.findIndex(
      c => normalizarClasse(c.classe).toLowerCase() === classeNormalizada.toLowerCase()
    );
    if (existenteIdx >= 0) {
      setClasseAtivaIdx(existenteIdx);
      setShowAddClasseForm(false);
      setFeedbackHistorico(`A ${classeNormalizada} Classe já existe no histórico — selecionada para edição.`);
      setTimeout(() => setFeedbackHistorico(null), 3500);
      return;
    }

    const todasDisciplinas = dbService.getDisciplinas(escola.id);
    const discFiltradas = filtrarDisciplinasDaClasse(todasDisciplinas, classeNormalizada, historicoAluno.curso);
    const discPadrao = discFiltradas.length > 0
      ? discFiltradas.map(d => d.nome)
      : (CURRICULO_POR_CLASSE[classeNormalizada] || ['Língua Portuguesa', 'Matemática']);

    const novaClasse: HistoricoClasseDisciplinas = {
      classe: classeNormalizada,
      anoLectivo: novaClasseAno.trim(),
      escolaOrigem: novaClasseEscola.trim() || escola.nomeOficial || 'Escola de Origem',
      mediaGeralClasse: 0,
      notasDisciplinas: discPadrao.map(nome => ({
        disciplinaNome: nome,
        notaFinal: 0,
        resultado: 'Pendente' as any
      }))
    };

    const classesAtualizadas = ordenarClassesHistorico([...historicoCompleto.classes, novaClasse]);
    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);
    const novoIdx = classesAtualizadas.findIndex(
      c => normalizarClasse(c.classe).toLowerCase() === classeNormalizada.toLowerCase()
    );
    setClasseAtivaIdx(novoIdx >= 0 ? novoIdx : classesAtualizadas.length - 1);
    setShowAddClasseForm(false);
    sincronizarHistoricoComAluno(historicoAluno, classesAtualizadas);
  };

  const handleRemoverClasse = (idxClasse: number) => {
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto || !historicoAluno) return;
    if (historicoCompleto.classes.length <= 1) {
      setFeedbackHistorico('O histórico escolar deve conter pelo menos uma classe registada.');
      setTimeout(() => setFeedbackHistorico(null), 3500);
      return;
    }

    const classesAtualizadas = historicoCompleto.classes.filter((_, i) => i !== idxClasse);
    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);
    setClasseAtivaIdx(0);

    sincronizarHistoricoComAluno(historicoAluno, classesAtualizadas);
  };

  const obterStatusBadgeOcorrencia = (status?: OcorrenciaHistoricoAluno['statusAprovacao']) => {
    switch (status) {
      case 'Pendente_Coordenador':
        return { texto: 'Pendente Coordenador', cor: 'bg-amber-100 text-amber-900 border-amber-300' };
      case 'Aprovado_Coordenador':
        return { texto: 'Aprov. Coord. • Aguarda Sub. Pedagógico', cor: 'bg-blue-100 text-blue-900 border-blue-300' };
      case 'Rejeitado_Coordenador':
        return { texto: 'Rejeitada (Coordenador)', cor: 'bg-red-100 text-red-900 border-red-300' };
      case 'Rejeitado_Pedagogico':
        return { texto: 'Rejeitada (Sub. Pedagógico)', cor: 'bg-red-100 text-red-900 border-red-300' };
      case 'Aprovado_Pedagogico':
      default:
        return { texto: 'Aprovada no Dossiê', cor: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
    }
  };

  const calcularEstadoInicialOcorrencia = (alunoAlvo: Aluno) => {
    const agora = new Date().toISOString();
    const u = currentUser || dbService.getCurrentUser();
    if (podeHomologarSubPed) {
      return {
        statusAprovacao: 'Aprovado_Pedagogico' as const,
        coordenadorAprovadorId: u?.id,
        coordenadorAprovadorNome: u?.nomeCompleto,
        coordenadorAprovadorEm: agora,
        subdiretorAprovadorId: u?.id,
        subdiretorAprovadorNome: u?.nomeCompleto,
        subdiretorAprovadorEm: agora
      };
    }
    if (podeAprovarComoCoordenador(alunoAlvo)) {
      return {
        statusAprovacao: 'Aprovado_Coordenador' as const,
        coordenadorAprovadorId: u?.id,
        coordenadorAprovadorNome: u?.nomeCompleto,
        coordenadorAprovadorEm: agora
      };
    }
    return {
      statusAprovacao: 'Pendente_Coordenador' as const
    };
  };

  const handleDecidirOcorrencia = (
    alunoAlvo: Aluno,
    idOcorr: string,
    acao: 'Aprovar_Coord' | 'Rejeitar_Coord' | 'Aprovar_Ped' | 'Rejeitar_Ped'
  ) => {
    const u = currentUser || dbService.getCurrentUser();
    const agora = new Date().toISOString();
    const atualizarItem = (o: OcorrenciaHistoricoAluno): OcorrenciaHistoricoAluno => {
      if (o.id !== idOcorr) return o;
      if (acao === 'Aprovar_Coord') {
        return {
          ...o,
          statusAprovacao: 'Aprovado_Coordenador',
          coordenadorAprovadorId: u?.id,
          coordenadorAprovadorNome: u?.nomeCompleto,
          coordenadorAprovadorEm: agora
        };
      }
      if (acao === 'Rejeitar_Coord') {
        return {
          ...o,
          statusAprovacao: 'Rejeitado_Coordenador',
          rejeitadoPorId: u?.id,
          rejeitadoPorNome: u?.nomeCompleto,
          rejeitadoEm: agora
        };
      }
      if (acao === 'Aprovar_Ped') {
        return {
          ...o,
          statusAprovacao: 'Aprovado_Pedagogico',
          subdiretorAprovadorId: u?.id,
          subdiretorAprovadorNome: u?.nomeCompleto,
          subdiretorAprovadorEm: agora
        };
      }
      return {
        ...o,
        statusAprovacao: 'Rejeitado_Pedagogico',
        rejeitadoPorId: u?.id,
        rejeitadoPorNome: u?.nomeCompleto,
        rejeitadoEm: agora
      };
    };

    const ocorrenciasAtualizadas = (alunoAlvo.ocorrencias || []).map(atualizarItem);
    const alunoAtualizado: Aluno = { ...alunoAlvo, ocorrencias: ocorrenciasAtualizadas };
    onSalvarAluno(alunoAtualizado);

    if (alunoDossieModal?.id === alunoAlvo.id) {
      setAlunoDossieModal(alunoAtualizado);
    }
    if (historicoAluno?.id === alunoAlvo.id) {
      setHistoricoAluno(alunoAtualizado);
    }

    const hist = dbService.getHistoricoEscolarCompleto(alunoAlvo.id);
    if (hist) {
      const classesAt = hist.classes.map(c => ({
        ...c,
        ocorrencias: (c.ocorrencias || []).map(atualizarItem)
      }));
      const novoHist: HistoricoEscolarCompleto = {
        ...hist,
        classes: classesAt,
        dataUltimaAtualizacao: agora
      };
      dbService.salvarHistoricoEscolarCompleto(novoHist);
      if (historicoAluno?.id === alunoAlvo.id) {
        setHistoricoCompleto(novoHist);
      }
    }

    const descAcao =
      acao === 'Aprovar_Coord'
        ? 'Aprovada pelo Coordenador (encaminhada ao Subdiretor Pedagógico)'
        : acao === 'Rejeitar_Coord'
          ? 'Rejeitada pelo Coordenador'
          : acao === 'Aprovar_Ped'
            ? 'Homologada pelo Subdiretor Pedagógico no Dossiê'
            : 'Rejeitada pelo Subdiretor Pedagógico';
    dbService.registarLog(
      'Decisão em Ocorrência Escolar',
      `Ocorrência ${idOcorr} de ${alunoAlvo.nomeCompleto}: ${descAcao} por ${u?.nomeCompleto || 'Sistema'}.`
    );
    setFeedbackHistorico(`Ocorrência atualizada: ${descAcao}.`);
    setTimeout(() => setFeedbackHistorico(null), 3500);
  };

  // Adicionar acontecimento / ocorrência escolar (Professores registam -> Coordenador aprova -> Subdiretor Pedagógico homologa para Dossiê)
  const handleAdicionarOcorrencia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!historicoCompleto || !historicoAluno) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;

    if (!novaOcorrDescricao.trim()) return;

    const userLogado = currentUser || dbService.getCurrentUser();
    const nomeRegistador = novaOcorrRegistadoPor.trim() || userLogado?.nomeCompleto || 'Direção Escolar';
    const turmaAluno = turmasOriginais.find(t => t.id === historicoAluno.turmaId);
    const metaAprov = calcularEstadoInicialOcorrencia(historicoAluno);

    const novaOcorr: OcorrenciaHistoricoAluno = {
      id: `ocorr-${Date.now()}`,
      data: novaOcorrData,
      tipo: novaOcorrTipo,
      gravidade: novaOcorrGravidade,
      descricao: novaOcorrDescricao.trim(),
      registadoPor: nomeRegistador,
      cargo: novaOcorrCargo,
      anoLectivo: classeAtual.anoLectivo || escola.anoLectivoActivo || '',
      classe: classeAtual.classe,
      turmaId: historicoAluno.turmaId,
      turmaNome: turmaAluno?.nome,
      resolucao: novaOcorrResolucao.trim() || 'Averbado no processo do estudante.',
      notificarEncarregado: novaOcorrNotificarEncarregado,
      criadoPorId: userLogado?.id,
      criadoPorRole: userLogado?.role,
      criadoEm: new Date().toISOString(),
      ...metaAprov
    };

    const ocorrenciasAtualizadas = [novaOcorr, ...(classeAtual.ocorrencias || [])];
    const classesAtualizadas = [...historicoCompleto.classes];
    classesAtualizadas[classeAtivaIdx] = {
      ...classeAtual,
      ocorrencias: ocorrenciasAtualizadas
    };

    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);

    const alunoOcorrencias = [novaOcorr, ...(historicoAluno.ocorrencias || [])];
    const alunoAtualizado: Aluno = {
      ...historicoAluno,
      ocorrencias: alunoOcorrencias
    };
    onSalvarAluno(alunoAtualizado);
    setHistoricoAluno(alunoAtualizado);

    const notificadosCount = notificationService.notificarNovaOcorrenciaRegistrada(alunoAtualizado, novaOcorr, userLogado);

    dbService.registarLog(
      'Registo de Ocorrência Escolar',
      `Ocorrência (${novaOcorr.tipo} - ${novaOcorr.gravidade} • Estado: ${novaOcorr.statusAprovacao}) registada para ${historicoAluno.nomeCompleto} por ${nomeRegistador}.`
    );

    setFeedbackHistorico(
      novaOcorr.statusAprovacao === 'Aprovado_Pedagogico'
        ? 'Ocorrência registada e homologada no Dossiê do aluno.'
        : novaOcorr.statusAprovacao === 'Aprovado_Coordenador'
          ? 'Ocorrência registada e pré-aprovada; aguarda homologação do Subdiretor Pedagógico para constar no Dossiê.'
          : `Ocorrência submetida! Notificação enviada (${notificadosCount} destinatário(s): Coordenação de Classe/Turma/Turno e Subdiretor Pedagógico).`
    );
    setTimeout(() => setFeedbackHistorico(null), 4500);

    setNovaOcorrDescricao('');
    setNovaOcorrResolucao('');
    setShowNovaOcorrenciaForm(false);
  };

  const handleRegistarOcorrenciaNoDossie = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alunoDossieModal) return;

    const userLogado = currentUser || dbService.getCurrentUser();
    const nomeRegistador = novaOcorrRegistadoPor.trim() || userLogado?.nomeCompleto || 'Direção Escolar';
    const cargoRegistador = novaOcorrCargo || userLogado?.cargo || userLogado?.role || 'Professor';
    const turmaAluno = turmasOriginais.find(t => t.id === alunoDossieModal.turmaId);
    const metaAprov = calcularEstadoInicialOcorrencia(alunoDossieModal);

    const novaOcorr: OcorrenciaHistoricoAluno = {
      id: `ocorr-dos-${Date.now()}`,
      data: novaOcorrData || new Date().toISOString().split('T')[0],
      anoLectivo: escola.anoLectivoActivo || '',
      classe: turmaAluno?.classe || alunoDossieModal.classeId,
      turmaId: alunoDossieModal.turmaId,
      turmaNome: turmaAluno?.nome,
      tipo: novaOcorrTipo,
      gravidade: novaOcorrGravidade,
      descricao: novaOcorrDescricao.trim() || 'Ocorrência registada.',
      registadoPor: nomeRegistador,
      cargo: cargoRegistador,
      resolucao: novaOcorrResolucao.trim() || 'Encaminhado para acompanhamento pedagógico e disciplinar.',
      notificadoEncarregado: novaOcorrNotificarEncarregado,
      criadoPorId: userLogado?.id,
      criadoPorRole: userLogado?.role,
      criadoEm: new Date().toISOString(),
      ...metaAprov
    };

    const ocorrenciasAtualizadas = [novaOcorr, ...(alunoDossieModal.ocorrencias || [])];
    const alunoAtualizado: Aluno = {
      ...alunoDossieModal,
      ocorrencias: ocorrenciasAtualizadas
    };

    onSalvarAluno(alunoAtualizado);
    setAlunoDossieModal(alunoAtualizado);

    const notificadosCount = notificationService.notificarNovaOcorrenciaRegistrada(alunoAtualizado, novaOcorr, userLogado);

    try {
      const hist = dbService.getHistoricoEscolarCompleto(alunoDossieModal.id);
      if (hist && hist.classes.length > 0) {
        const idxUltima = hist.classes.length - 1;
        const classesAt = [...hist.classes];
        classesAt[idxUltima] = {
          ...classesAt[idxUltima],
          ocorrencias: [novaOcorr, ...(classesAt[idxUltima].ocorrencias || [])]
        };
        dbService.salvarHistoricoEscolarCompleto({
          ...hist,
          classes: classesAt,
          dataUltimaAtualizacao: new Date().toISOString()
        });
      }
    } catch {}

    dbService.registarLog(
      'Registo de Ocorrência no Dossiê',
      `Ocorrência (${novaOcorr.tipo} - ${novaOcorr.gravidade} • Estado: ${novaOcorr.statusAprovacao}) registada para ${alunoDossieModal.nomeCompleto} por ${nomeRegistador}.`
    );

    setFeedbackHistorico(
      novaOcorr.statusAprovacao === 'Aprovado_Pedagogico'
        ? 'Ocorrência homologada no Dossiê.'
        : `Ocorrência registada! Notificados Coordenador de Classe, Turma, Turno e Subdiretor Pedagógico (${notificadosCount} alerta(s)).`
    );
    setTimeout(() => setFeedbackHistorico(null), 4500);

    setNovaOcorrDescricao('');
    setNovaOcorrResolucao('');
    setShowDossieOcorrenciaForm(false);
  };

  const handleRemoverOcorrencia = (idOcorr: string) => {
    if (!historicoCompleto || !historicoAluno) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;
    const target = (classeAtual.ocorrencias || []).find(o => o.id === idOcorr);
    if (ehProfessorRestrito && !podeAprovarComoCoordenador(historicoAluno) && target?.criadoPorId !== currentUser?.id) return;

    const ocorrenciasAtualizadas = (classeAtual.ocorrencias || []).filter(o => o.id !== idOcorr);
    const classesAtualizadas = [...historicoCompleto.classes];
    classesAtualizadas[classeAtivaIdx] = {
      ...classeAtual,
      ocorrencias: ocorrenciasAtualizadas
    };

    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);

    const alunoOcorrencias = (historicoAluno.ocorrencias || []).filter(o => o.id !== idOcorr);
    const alunoAtualizado: Aluno = {
      ...historicoAluno,
      ocorrencias: alunoOcorrencias
    };
    onSalvarAluno(alunoAtualizado);
    setHistoricoAluno(alunoAtualizado);
  };

  const handleSalvarFaltas = (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto || !historicoAluno) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;

    const totalAulas = classeAtual.faltas?.totalAulasPrevistas || 720;
    const totalFaltas = Number(formFaltasJust) + Number(formFaltasInjust);
    const presencas = Math.max(0, totalAulas - totalFaltas);
    const percentual = Number(((presencas / totalAulas) * 100).toFixed(1));

    const novasFaltas: FaltasAnoHistorico = {
      anoLectivo: classeAtual.anoLectivo,
      classe: classeAtual.classe,
      totalAulasPrevistas: totalAulas,
      faltasJustificadas: Number(formFaltasJust),
      faltasInjustificadas: Number(formFaltasInjust),
      totalPresencas: presencas,
      percentualAssiduidade: percentual,
      observacao: formFaltasObs.trim() || 'Assiduidade registada.'
    };

    const classesAtualizadas = [...historicoCompleto.classes];
    classesAtualizadas[classeAtivaIdx] = {
      ...classeAtual,
      faltas: novasFaltas
    };

    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);
    setEditandoFaltas(false);
  };

  const handleSalvarDividas = (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeEditarHistoricoNotas) return;
    if (!historicoCompleto || !historicoAluno) return;
    const classeAtual = historicoCompleto.classes[classeAtivaIdx];
    if (!classeAtual) return;

    const novasDividas: DividasAnoHistorico = {
      anoLectivo: classeAtual.anoLectivo,
      classe: classeAtual.classe,
      status: formDividaStatus,
      totalDividaAKZ: Number(formDividaTotal),
      totalPagoAKZ: Number(formDividaPago),
      mesesPendentes: formDividaStatus === 'Regularizado' ? [] : ['Novembro', 'Dezembro'],
      observacoes: formDividaObs.trim() || 'Estado financeiro atualizado pela secretaria.'
    };

    const classesAtualizadas = [...historicoCompleto.classes];
    classesAtualizadas[classeAtivaIdx] = {
      ...classeAtual,
      dividas: novasDividas
    };

    const novoHistorico: HistoricoEscolarCompleto = {
      ...historicoCompleto,
      classes: classesAtualizadas,
      dataUltimaAtualizacao: new Date().toISOString()
    };

    dbService.salvarHistoricoEscolarCompleto(novoHistorico);
    setHistoricoCompleto(novoHistorico);
    setEditandoDividas(false);
  };

  // Consulta no portal público
  const handleConsultar = (e: React.FormEvent) => {
    e.preventDefault();
    const busca = consultaCodigo.toLowerCase().trim();
    const encontrado = alunos.find(a => 
      a.codigoMatricula.toLowerCase().trim() === busca ||
      (a.numeroDocumento || a.numeroBI || '').toLowerCase().trim() === busca
    );
    setResultadoConsulta(encontrado || null);
  };

  return (
    <div className="space-y-6">
      {effectiveUser && (
        <PeriodLockedBanner
          escola={escola}
          currentUser={effectiveUser}
          bloqueio={bloqueioAnoStudents}
          moduloOrigem="alunos"
          onSolicitado={() => setUnlockRefreshTick((t) => t + 1)}
        />
      )}
      {erroAlunoGeral && (
        <div className="p-3 bg-red-50 border border-red-300 text-red-800 rounded-xl text-xs font-bold flex items-center justify-between">
          <span>{erroAlunoGeral}</span>
          <button type="button" onClick={() => setErroAlunoGeral(null)} className="text-red-700 hover:text-red-900 font-black">✕</button>
        </div>
      )}
      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Gestão de Estudantes & Matrículas</h2>
          <p className="text-xs text-gray-500">Mapeamento em conformidade com as normas do MED Angola</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportarAlunosXLSX}
            className="px-3 py-2 text-xs font-bold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors inline-flex items-center space-x-1.5 cursor-pointer shadow-2xs"
            title="Baixar lista completa de estudantes com todos os dados pessoais, saúde, notas e médias em Excel (.xlsx)"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <span>Baixar Alunos com Notas e Médias (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => setShowListaNominalModal(true)}
            className="px-3 py-2 text-xs font-bold text-blue-900 bg-blue-50 border border-blue-300 rounded-lg hover:bg-blue-100 transition-colors inline-flex items-center space-x-1.5 cursor-pointer shadow-2xs"
            title="Baixar lista nominal oficial de estudantes com fotografia, sexo, idade e numeração em PDF"
          >
            <Users className="h-4 w-4 text-blue-600" />
            <span>Lista Nominal Oficial (PDF)</span>
          </button>

          {!ehProfessorRestrito && (
            <>
              <button
                type="button"
                onClick={() => setShowPublicPortal(true)}
                className="px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 border-2 border-blue-600 rounded-lg hover:bg-blue-100 transition-colors inline-flex items-center space-x-1.5 cursor-pointer"
              >
                <Search className="h-4 w-4 text-blue-600" />
                <span>Portal dos Pais</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReceiptSheetInitialSlots(undefined);
                  setShowReceiptSheetModal(true);
                }}
                className="px-3.5 py-2 text-xs font-bold text-indigo-950 bg-indigo-50 border-2 border-indigo-500 rounded-lg hover:bg-indigo-100 transition-colors inline-flex items-center space-x-1.5 cursor-pointer shadow-2xs"
                title={`Inserir nomes e baixar os recibos de matrícula/confirmação (${recibosMatriculaPorFolha} por folha A4)`}
              >
                <Receipt className="h-4 w-4 text-indigo-700" />
                <span>Recibos ({recibosMatriculaPorFolha} por A4)</span>
              </button>

              <button
                type="button"
                onClick={handleOpenConfirmacao}
                className="px-3.5 py-2 text-xs font-bold text-emerald-950 bg-emerald-100 border-2 border-emerald-600 rounded-lg hover:bg-emerald-200 transition-colors inline-flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                <FileCheck2 className="h-4 w-4 text-emerald-700" />
                <span>Confirmar Matrícula (Alunos Existentes)</span>
              </button>

              <button
                type="button"
                onClick={handleOpenCreate}
                className="px-3.5 py-2 text-xs font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors inline-flex items-center space-x-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="h-4 w-4" />
                <span>Matricular Novo Aluno</span>
              </button>

              {podeHomologarSubPed && (
                <button
                  type="button"
                  onClick={() => setShowExcelImportModal(true)}
                  className="px-3.5 py-2 text-xs font-bold text-indigo-900 bg-indigo-50 border border-indigo-300 rounded-lg hover:bg-indigo-100 transition-colors inline-flex items-center space-x-1.5 cursor-pointer shadow-2xs"
                  title="Carregar alunos e notas de anos anteriores via Excel com validação interativa"
                >
                  <Upload className="h-4 w-4 text-indigo-700" />
                  <span>Importar Excel (Rever &amp; Validar)</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {ehProfessorRestrito && turmas.length === 0 && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 text-xs flex items-center space-x-3 mb-4">
          <BookOpen className="w-5 h-5 text-amber-600 shrink-0" />
          <div>
            <p className="font-bold">Aviso aos Docentes:</p>
            <p>Ainda não constam turmas ou disciplinas atribuídas ao seu perfil docente para o ano letivo ativo. Contacte a Direção Pedagógica ou Secretaria para efetuar as devidas atribuições curriculares.</p>
          </div>
        </div>
      )}

      {/* Abas Principais: Quadro Geral vs Ranking vs Histórico Escolar & Dossiê */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3 no-print">
        <button
          type="button"
          onClick={() => setAbaAtiva('lista')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
            abaAtiva === 'lista'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Quadro Geral de Estudantes ({alunos.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setAbaAtiva('ranking')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
            abaAtiva === 'ranking'
              ? 'bg-gradient-to-r from-amber-500 to-yellow-600 text-white shadow-xs'
              : 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
          }`}
        >
          <Trophy className="h-4 w-4" />
          <span>Ranking de Desempenho (Top 5 & Menor Rendimento)</span>
        </button>

        {!ehProfessorRestrito && (
          <button
            type="button"
            onClick={() => {
              setAbaAtiva('historico');
              setPerfilAluno360(null);
              if (alunos.length > 0 && !alunoHistoricoId) {
                setAlunoHistoricoId(alunos[0].id);
              }
            }}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
              abaAtiva === 'historico'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-900 border border-emerald-300 hover:bg-emerald-100'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Histórico Escolar &amp; Dossiê de Ocorrências</span>
          </button>
        )}

        {(!ehProfessorRestrito || temDelegacaoMatriculas) && (
          <button
            type="button"
            onClick={() => {
              setAbaAtiva('consultas');
              setPerfilAluno360(null);
            }}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
              abaAtiva === 'consultas'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'bg-blue-50 text-blue-900 border border-blue-200 hover:bg-blue-100'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            <span>Consultas de Admissão ({consultasLista.length})</span>
          </button>
        )}

        {(!ehProfessorRestrito || temDelegacaoMatriculas) && (
          <button
            type="button"
            onClick={() => {
              setAbaAtiva('arquivo');
              setPerfilAluno360(null);
            }}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
              abaAtiva === 'arquivo'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200'
            }`}
          >
            <Archive className="h-4 w-4" />
            <span>Arquivo de Finalistas</span>
          </button>
        )}
      </div>

      {feedbackAlunoGeral && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-bold shadow-xs">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackAlunoGeral}</span>
          </div>
          <button type="button" onClick={() => setFeedbackAlunoGeral(null)} className="text-emerald-700 hover:text-emerald-950 font-black cursor-pointer">✕</button>
        </div>
      )}

      {perfilAluno360 ? (
        <StudentProfile360View
          escola={escola}
          aluno={perfilAluno360}
          turmas={turmasOriginais}
          currentUser={currentUser}
          podeVerDocIdentAluno={podeVerDocIdentAluno}
          podeVerContactoAluno={podeVerContactoAluno}
          podeVerPropinaAluno={podeVerPropinaAluno}
          onVoltar={() => setPerfilAluno360(null)}
          onSalvarAluno={(alAtualizado) => {
            onSalvarAluno(alAtualizado);
            setPerfilAluno360(alAtualizado);
          }}
          onEditar={(al) => handleOpenEdit(al)}
          onExcluir={podeEliminarAluno ? (al) => setAlunoParaEliminar(al) : undefined}
          onAbrirHistorico={(al) => handleOpenHistoricoModal(al)}
          onIrParaFinanceiro={onIrParaFinanceiro}
          onIrParaNotas={onIrParaNotas}
          onIrParaDocumentos={onIrParaDocumentos}
        />
      ) : abaAtiva === 'consultas' ? (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-blue-600" />
                  <span>Consultas de Admissão &amp; Pré-Candidaturas ({escola.anoLectivoActivo})</span>
                </h3>
                <p className="text-xs text-gray-500">
                  Registe pedidos de vaga e converta em matrícula oficial num clique.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConsNome('');
                  setConsGenero('M');
                  setConsDataNasc('2012-01-01');
                  setConsClasse('1ª');
                  setConsCurso('');
                  setConsTurno('Manhã');
                  setConsEncarregado('');
                  setConsTelefone('+244 9');
                  setConsEmail('');
                  setConsOrigem('Presencial');
                  setConsObs('');
                  setShowConsultaModal(true);
                }}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nova Consulta de Admissão</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={consultaBusca}
                  onChange={(e) => setConsultaBusca(e.target.value)}
                  placeholder="Pesquisar candidato, encarregado ou telefone..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-xl"
                />
              </div>
              <select
                value={consultaFiltroEstado}
                onChange={(e) => setConsultaFiltroEstado(e.target.value)}
                className="p-2 text-xs font-bold border border-gray-300 rounded-xl bg-white"
              >
                <option value="TODOS">Todos os Estados</option>
                <option value="Nova">Nova</option>
                <option value="Em_Analise">Em Análise</option>
                <option value="Agendada">Agendada</option>
                <option value="Convertida">Convertida</option>
                <option value="Desistiu">Desistiu</option>
              </select>
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b border-gray-200">
                  <tr>
                    <th className="py-2.5 px-3">Candidato</th>
                    <th className="py-2.5 px-3">Classe / Turno</th>
                    <th className="py-2.5 px-3">Encarregado / Contacto</th>
                    <th className="py-2.5 px-3">Origem / Data</th>
                    <th className="py-2.5 px-3 text-center">Estado</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {consultasLista
                    .filter(c => consultaFiltroEstado === 'TODOS' || c.estado === consultaFiltroEstado)
                    .filter(c => {
                      const t = consultaBusca.toLowerCase().trim();
                      if (!t) return true;
                      return (
                        c.nomeCandidato.toLowerCase().includes(t) ||
                        c.nomeEncarregado.toLowerCase().includes(t) ||
                        c.telefone.toLowerCase().includes(t)
                      );
                    })
                    .map(c => (
                      <tr key={c.id} className="hover:bg-gray-50/70">
                        <td className="py-2.5 px-3 font-bold text-gray-900">{c.nomeCandidato}</td>
                        <td className="py-2.5 px-3">
                          <span className="font-bold">{c.classePretendida}</span>
                          {c.cursoPretendido && <span className="text-[10px] text-purple-700 block">{c.cursoPretendido}</span>}
                          <span className="text-[10px] text-gray-500">{c.turnoPreferido || 'Manhã'}</span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold">{c.nomeEncarregado}</div>
                          <div className="text-[11px] font-mono text-gray-500">{c.telefone}</div>
                        </td>
                        <td className="py-2.5 px-3 text-gray-600">
                          <div>{c.origemContato || 'Presencial'}</div>
                          <div className="text-[10px] text-gray-400">{formatarDataAngolana(c.dataConsulta, 'curto')}</div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            c.estado === 'Convertida' ? 'bg-emerald-100 text-emerald-800' :
                            c.estado === 'Desistiu' ? 'bg-rose-100 text-rose-800' :
                            'bg-amber-100 text-amber-800'
                          }`}>
                            {c.estado}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {c.estado !== 'Convertida' && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleOpenCreate();
                                  setNomeCompleto(c.nomeCandidato);
                                  setGenero(c.genero);
                                  if (c.dataNascimento) setDataNascimento(c.dataNascimento);
                                  setModalClasse(normalizarClasse(c.classePretendida));
                                  if (c.cursoPretendido) setModalCurso(c.cursoPretendido);
                                  setNomeEncarregado(c.nomeEncarregado);
                                  setTelefoneEncarregado(c.telefone);
                                  if (c.email) setEncarregadoEmail(c.email);
                                  setConsultaOrigemConversaoId(c.id);
                                }}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                              >
                                Converter em Matrícula
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                dbService.eliminarConsultaAdmissao(c.id);
                                setConsultasLista(dbService.getConsultasAdmissao(escola.id, escola.anoLectivoActivo));
                              }}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg cursor-pointer"
                              title="Eliminar consulta"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  {consultasLista.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-gray-500">
                        Nenhuma consulta de admissão registada neste ano letivo.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {showConsultaModal && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h3 className="text-sm font-black text-gray-900">Registar Consulta de Admissão</h3>
                  <button type="button" onClick={() => setShowConsultaModal(false)} className="text-gray-400 hover:text-gray-700 cursor-pointer">✕</button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!consNome.trim() || !consEncarregado.trim()) return;
                    const nova: ConsultaAdmissao = {
                      id: `cons-${Date.now()}`,
                      escolaId: escola.id,
                      anoLectivo: escola.anoLectivoActivo || '',
                      nomeCandidato: consNome.trim(),
                      genero: consGenero,
                      dataNascimento: consDataNasc || undefined,
                      classePretendida: consClasse,
                      cursoPretendido: isSegundoCiclo(consClasse) ? consCurso : undefined,
                      turnoPreferido: consTurno,
                      nomeEncarregado: consEncarregado.trim(),
                      telefone: consTelefone.trim(),
                      email: consEmail.trim() || undefined,
                      origemContato: consOrigem,
                      estado: 'Nova',
                      observacoes: consObs.trim() || undefined,
                      dataConsulta: new Date().toISOString().split('T')[0],
                      registadoPorNome: currentUser?.nomeCompleto
                    };
                    dbService.salvarConsultaAdmissao(nova);
                    setConsultasLista(dbService.getConsultasAdmissao(escola.id, escola.anoLectivoActivo));
                    setShowConsultaModal(false);
                  }}
                  className="space-y-3 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-gray-700 mb-1">Nome do Candidato *</label>
                      <input type="text" required value={consNome} onChange={(e) => setConsNome(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Género</label>
                      <select value={consGenero} onChange={(e) => setConsGenero(e.target.value as Genero)} className="w-full p-2 border border-gray-300 rounded-lg bg-white">
                        <option value="M">Masculino</option>
                        <option value="F">Feminino</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Classe Pretendida</label>
                      <select value={consClasse} onChange={(e) => setConsClasse(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg bg-white">
                        {TODAS_CLASSES_HISTORICO.map(cl => <option key={cl} value={cl}>{cl}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Encarregado *</label>
                      <input type="text" required value={consEncarregado} onChange={(e) => setConsEncarregado(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Telefone / WhatsApp *</label>
                      <input type="text" required value={consTelefone} onChange={(e) => setConsTelefone(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Origem do Contacto</label>
                      <select value={consOrigem} onChange={(e) => setConsOrigem(e.target.value as any)} className="w-full p-2 border border-gray-300 rounded-lg bg-white">
                        <option value="Presencial">Presencial</option>
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="Telefone">Telefone</option>
                        <option value="Indicação">Indicação</option>
                        <option value="Online">Online</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Turno Preferido</label>
                      <select value={consTurno} onChange={(e) => setConsTurno(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg bg-white">
                        <option value="Manhã">Manhã</option>
                        <option value="Tarde">Tarde</option>
                        <option value="Noite">Noite</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setShowConsultaModal(false)} className="px-4 py-2 bg-gray-100 rounded-lg font-bold cursor-pointer">Cancelar</button>
                    <button type="submit" className="px-4 py-2 bg-blue-700 text-white rounded-lg font-bold cursor-pointer">Guardar Consulta</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      ) : abaAtiva === 'arquivo' ? (
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div>
              <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                <Archive className="w-5 h-5 text-slate-700" />
                <span>Arquivo de Finalistas, Concluintes &amp; Transferidos</span>
              </h3>
              <p className="text-xs text-gray-500">
                Estudantes arquivados, finalistas (6ª, 9ª, 12ª, 13ª Classes) ou transferidos no ano letivo {escola.anoLectivoActivo}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={arquivoBusca}
                onChange={(e) => setArquivoBusca(e.target.value)}
                placeholder="Pesquisar nome ou matrícula..."
                className="p-2 text-xs border border-gray-300 rounded-xl w-52"
              />
              <select
                value={arquivoFiltroTipo}
                onChange={(e) => setArquivoFiltroTipo(e.target.value as any)}
                className="p-2 text-xs font-bold border border-gray-300 rounded-xl bg-white"
              >
                <option value="TODOS">Todos (Arquivados + Finalistas)</option>
                <option value="ARQUIVADOS">Apenas Arquivados / Saídas</option>
                <option value="FINALISTAS_ATIVOS">Classes Finais (6ª, 9ª, 12ª, 13ª)</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px] border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-3">Estudante</th>
                  <th className="py-2.5 px-3">Classe / Turma</th>
                  <th className="py-2.5 px-3">Estado Arquivo</th>
                  <th className="py-2.5 px-3">Data Saída / Conclusão</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {alunos
                  .filter(a => {
                    const tr = turmas.find(t => t.id === a.turmaId);
                    const cls = normalizarClasse(a.classeId || tr?.classe || '');
                    const ehFinal = ['6ª', '9ª', '12ª', '13ª'].includes(cls);
                    const ehArq = a.estadoArquivo === 'Arquivado' || a.estadoArquivo === 'Finalista' || a.estadoArquivo === 'Transferido' || a.estado === 'Transferido' || a.estado === 'Desistente';
                    if (arquivoFiltroTipo === 'ARQUIVADOS' && !ehArq) return false;
                    if (arquivoFiltroTipo === 'FINALISTAS_ATIVOS' && !ehFinal) return false;
                    if (arquivoFiltroTipo === 'TODOS' && !ehArq && !ehFinal) return false;
                    const t = arquivoBusca.toLowerCase().trim();
                    if (t && !a.nomeCompleto.toLowerCase().includes(t) && !a.codigoMatricula.toLowerCase().includes(t)) return false;
                    return true;
                  })
                  .map(al => {
                    const tr = turmas.find(t => t.id === al.turmaId);
                    const jaArq = al.estadoArquivo === 'Arquivado' || al.estadoArquivo === 'Finalista';
                    return (
                      <tr key={`arq-${al.id}`} className="hover:bg-gray-50/70">
                        <td className="py-2.5 px-3">
                          <button type="button" onClick={() => setPerfilAluno360(al)} className="font-bold text-blue-700 hover:underline text-left cursor-pointer">
                            {al.nomeCompleto}
                          </button>
                          <div className="text-[10px] font-mono text-gray-500">{al.codigoMatricula}</div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold">{al.classeId || tr?.classe} {tr ? `· ${tr.nome}` : ''}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${jaArq ? 'bg-slate-200 text-slate-800' : 'bg-emerald-100 text-emerald-800'}`}>
                            {al.estadoArquivo || al.estado}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-gray-600">{al.dataConclusaoOuSaida ? formatarDataAngolana(al.dataConclusaoOuSaida, 'curto') : '—'}</td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPerfilAluno360(al)}
                              className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Ficha 360°
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSalvarAluno({
                                  ...al,
                                  estadoArquivo: jaArq ? 'Ativo' : 'Finalista',
                                  dataConclusaoOuSaida: jaArq ? undefined : new Date().toISOString().split('T')[0],
                                  atualizadoEm: new Date().toISOString()
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                jaArq ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-slate-800 text-white'
                              }`}
                            >
                              {jaArq ? 'Restaurar' : 'Marcar Finalista'}
                            </button>
                            {podeEliminarAluno && (
                              <button
                                type="button"
                                onClick={() => setAlunoParaEliminar(al)}
                                className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-[11px] font-bold inline-flex items-center space-x-1 cursor-pointer"
                                title="Eliminar registo deste estudante"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Eliminar</span>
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
      ) : abaAtiva === 'ranking' ? (
        <StudentRankingSection 
          escola={escola} 
          alunos={alunos} 
          turmas={turmas} 
          isDiretorPanel={false} 
        />
      ) : abaAtiva === 'historico' ? (
        <div className="space-y-6">
          {/* Seletor & Pesquisa do Estudante para Histórico */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-2">
              <div className="flex items-center space-x-2">
                <BookOpen className="w-5 h-5 text-emerald-700" />
                <h3 className="text-sm font-black text-gray-900">
                  Dossiê & Histórico Escolar Multianual do Estudante
                </h3>
              </div>
              <span className="text-[11px] text-gray-500">
                Averbe notas das classes anteriores (7ª, 8ª, 9ª, 10ª, 11ª, 12ª, 13ª), ocorrências e assiduidade
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Selecione o Estudante:
                </label>
                <select
                  value={alunoHistoricoId}
                  onChange={(e) => setAlunoHistoricoId(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-lg text-xs font-bold text-gray-900 focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                >
                  {alunos.map(a => {
                    const t = turmas.find(tm => tm.id === a.turmaId);
                    return (
                      <option key={`sel-hist-${a.id}`} value={a.id}>
                        {a.nomeCompleto} — Matrícula: {a.codigoMatricula} ({a.classeId || t?.classe} • {t?.nome || 'Turma'})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Pesquisa Rápida:
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Pesquisar por nome ou nº de matrícula..."
                    onChange={(e) => {
                      const termo = e.target.value.toLowerCase().trim();
                      if (termo) {
                        const match = alunos.find(a => 
                          a.nomeCompleto.toLowerCase().includes(termo) ||
                          a.codigoMatricula.toLowerCase().includes(termo) ||
                          (a.numeroDocumento || '').toLowerCase().includes(termo)
                        );
                        if (match) setAlunoHistoricoId(match.id);
                      }
                    }}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Cartão de Destaque do Aluno Selecionado */}
          {historicoAluno && (
            <div className="bg-white p-5 rounded-2xl border-2 border-emerald-500/30 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
                <div className="flex items-center space-x-3.5">
                  {historicoAluno.fotoUrl && historicoAluno.fotoUrl.trim() !== '' ? (
                    <img
                      src={historicoAluno.fotoUrl}
                      alt={historicoAluno.nomeCompleto}
                      className="h-14 w-14 rounded-full object-cover border-2 border-emerald-600 shadow-sm"
                    />
                  ) : (
                    <div className="h-14 w-14 rounded-full bg-emerald-100 text-emerald-800 font-black text-sm flex items-center justify-center border-2 border-emerald-600">
                      {historicoAluno.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('')}
                    </div>
                  )}

                  <div>
                    <div className="flex items-center space-x-2">
                      <h3 className="text-base font-black text-gray-950">{historicoAluno.nomeCompleto}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        historicoAluno.estado === 'Ativo' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {historicoAluno.estado}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 font-mono mt-0.5">
                      Nº Matrícula: <strong>{historicoAluno.codigoMatricula}</strong> • Nº Processo: <strong>{historicoAluno.numeroProcesso || historicoAluno.codigoMatricula}</strong>
                    </p>
                    <div className="flex flex-wrap gap-2 text-[11px] text-gray-600 mt-1">
                      <span>Classe Atual: <strong>{historicoAluno.classeId || '10ª Classe'}</strong></span>
                      <span>•</span>
                      <span>Turma: <strong>{turmas.find(t => t.id === historicoAluno.turmaId)?.nome || 'Turma A'}</strong></span>
                      {isSegundoCiclo(historicoAluno.classeId || turmas.find(t => t.id === historicoAluno.turmaId)?.classe) && historicoAluno.curso && (
                        <>
                          <span>•</span>
                          <span>Curso: <strong>{historicoAluno.curso}</strong></span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAlunoDossieModal(historicoAluno)}
                    className="px-3.5 py-2 text-xs font-bold text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl inline-flex items-center space-x-1.5 cursor-pointer shadow-2xs"
                  >
                    <FileText className="w-4 h-4 text-indigo-600" />
                    <span>Dossiê & Ficha Biográfica</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportarHistoricoExcel}
                    className="px-3.5 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl inline-flex items-center space-x-1.5 cursor-pointer shadow-2xs"
                  >
                    <Download className="w-4 h-4 text-emerald-700" />
                    <span>Exportar Excel (.xlsx)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenHistoricoModal(historicoAluno)}
                    className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center space-x-1.5 cursor-pointer shadow-xs"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Gerir no Modal Avançado</span>
                  </button>
                </div>
              </div>

              {/* Sub-abas de Navegação: Notas Anteriores vs Ocorrências vs Faltas vs Dívidas */}
              <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-2">
                <button
                  type="button"
                  onClick={() => setSubAbaHistorico('notas')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    subAbaHistorico === 'notas'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Notas das Classes Anteriores (Certificados MED)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubAbaHistorico('ocorrencias')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    subAbaHistorico === 'ocorrencias'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Ocorrências & Acontecimentos ({historicoAluno.ocorrencias?.length || 0})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubAbaHistorico('faltas')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    subAbaHistorico === 'faltas'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Assiduidade & Faltas</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubAbaHistorico('dividas')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    subAbaHistorico === 'dividas'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Dívidas & Encargos Financeiros</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubAbaHistorico('resumo')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    subAbaHistorico === 'resumo'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Quadro Consolidado Multianual</span>
                </button>
              </div>

              {/* CONTEÚDO DA SUB-ABA SELECIONADA */}
              {historicoCompleto && (() => {
                const classeAtual = historicoCompleto.classes[classeAtivaIdx] || historicoCompleto.classes[0];
                if (!classeAtual) {
                  return (
                    <div className="p-8 text-center text-xs text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                      Nenhuma classe anterior arquivada no histórico deste estudante.
                      {podeEditarHistoricoNotas && (
                        <div className="mt-3">
                          <button
                            type="button"
                            onClick={() => setShowAddClasseForm(true)}
                            className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg cursor-pointer"
                          >
                            + Adicionar Primeira Classe
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    {/* SELETOR DE CLASSES ANTERIORES */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 p-3 rounded-xl border border-gray-200">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-gray-600">Classe em Exibição:</span>
                        {historicoCompleto.classes.map((c, idx) => (
                          <button
                            key={`cls-sel-${idx}`}
                            type="button"
                            onClick={() => setClasseAtivaIdx(idx)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                              classeAtivaIdx === idx
                                ? 'bg-emerald-700 text-white shadow-xs'
                                : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-100'
                            }`}
                          >
                            {c.classe} Classe ({c.anoLectivo})
                          </button>
                        ))}
                      </div>

                      {podeEditarHistoricoNotas && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleInicializarEnsinoPrimario}
                            className="px-3 py-1 bg-amber-50 border border-amber-400 text-amber-900 hover:bg-amber-100 rounded-lg text-xs font-bold flex items-center space-x-1 cursor-pointer transition-colors"
                            title="Adiciona ou completa automaticamente as classes de 1ª à 6ª Classe (Ensino Primário, escala 0–10)"
                          >
                            <BookOpen className="w-3.5 h-3.5 text-amber-700" />
                            <span>Gerar 1ª à 6ª Classe (Primário)</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleInicializarCicloCompleto}
                            className="px-3 py-1 bg-emerald-50 border border-emerald-400 text-emerald-900 hover:bg-emerald-100 rounded-lg text-xs font-bold flex items-center space-x-1 cursor-pointer transition-colors"
                            title="Inicializa ou complementa automaticamente todas as classes obrigatórias do ciclo curricular atual (1ª à 6ª, 7ª à 9ª ou 10ª à 12ª/13ª)"
                          >
                            <Award className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Gerar Ciclo Atual</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddClasseForm(!showAddClasseForm)}
                            className="px-3 py-1 bg-white border border-emerald-400 text-emerald-800 hover:bg-emerald-50 rounded-lg text-xs font-bold flex items-center space-x-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Nova Classe</span>
                          </button>
                          {historicoCompleto.classes.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoverClasse(classeAtivaIdx)}
                              className="px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 rounded-lg font-bold border border-red-200 cursor-pointer"
                              title="Remover esta classe"
                            >
                              Eliminar Classe
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* FORMULÁRIO NOVA CLASSE */}
                    {showAddClasseForm && (
                      <form onSubmit={handleCriarNovaClasse} className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <h4 className="font-black text-emerald-900">Adicionar Classe ao Histórico Escolar (1ª à 13ª Classe)</h4>
                          <button type="button" onClick={() => setShowAddClasseForm(false)} className="text-gray-500 font-bold">✕</button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="font-bold text-gray-700 block mb-1">Classe Curricular *</label>
                            <select
                              value={novaClasseNome}
                              onChange={(e) => setNovaClasseNome(e.target.value)}
                              className="w-full p-2 border border-gray-300 rounded-lg bg-white font-bold"
                            >
                              {TODAS_CLASSES_HISTORICO.map(cls => (
                                <option key={`add-cls-tab-${cls}`} value={cls}>
                                  {cls === 'Iniciação' ? 'Iniciação (0–10)' : `${cls} Classe (${['1ª','2ª','3ª','4ª','5ª','6ª'].includes(cls) ? 'Primário 0–10' : 'Secundário 0–20'})`}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="font-bold text-gray-700 block mb-1">Ano Lectivo de Conclusão *</label>
                            <input
                              type="text"
                              required
                              value={novaClasseAno}
                              onChange={(e) => setNovaClasseAno(e.target.value)}
                              placeholder="Ex: 2023/2024"
                              className="w-full p-2 border border-gray-300 rounded-lg bg-white font-bold font-mono"
                            />
                          </div>
                          <div>
                            <label className="font-bold text-gray-700 block mb-1">Escola de Origem</label>
                            <input
                              type="text"
                              value={novaClasseEscola}
                              onChange={(e) => setNovaClasseEscola(e.target.value)}
                              placeholder="Ex: Colégio Esperança ou em branco"
                              className="w-full p-2 border border-gray-300 rounded-lg bg-white"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end space-x-2 pt-1">
                          <button type="button" onClick={() => setShowAddClasseForm(false)} className="px-3 py-1.5 text-gray-600">Cancelar</button>
                          <button type="submit" className="px-4 py-1.5 bg-emerald-700 text-white font-bold rounded-lg shadow-xs cursor-pointer">Gravar Classe</button>
                        </div>
                      </form>
                    )}

                    {/* 1. ABA NOTAS DAS DISCIPLINAS: LANÇAMENTO EM LOTE DE TODAS AS DISCIPLINAS DE UMA VEZ */}
                    {subAbaHistorico === 'notas' && (() => {
                      const escalaInfo = obterInformacaoEscala(classeAtual.classe);
                      const notasValores = classeAtual.notasDisciplinas.map(d => {
                        const val = notasEmLote[d.disciplinaNome];
                        return val !== undefined ? Number(val) : d.notaFinal;
                      });
                      const soma = notasValores.reduce((acc, v) => acc + (isNaN(v) ? 0 : v), 0);
                      const mediaAoVivo = notasValores.length > 0 ? Math.round(soma / notasValores.length) : 0;
                      const aprovadoAoVivo = mediaAoVivo >= escalaInfo.notaAprovacao;

                      return (
                        <div className="space-y-4">
                          {feedbackHistorico && (
                            <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-950 rounded-xl text-xs font-bold flex items-center justify-between shadow-2xs">
                              <span>{feedbackHistorico}</span>
                              <button type="button" onClick={() => setFeedbackHistorico(null)} className="text-emerald-800 font-bold cursor-pointer">✕</button>
                            </div>
                          )}

                          {/* Barra de Ações Rápidas de Lançamento em Lote */}
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-slate-50 border-2 border-emerald-500/30 rounded-2xl shadow-2xs">
                            <div className="space-y-1">
                              <div className="flex items-center space-x-2">
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-700 text-white font-black text-xs">
                                  {classeAtual.classe} Classe
                                </span>
                                <span className="text-xs font-bold text-gray-800">
                                  Ano Lectivo: {classeAtual.anoLectivo} • Origem: {classeAtual.escolaOrigem || escola.nomeOficial}
                                </span>
                              </div>
                              <p className="text-[11px] text-gray-600">
                                Todas as disciplinas curriculares desta classe dispostas para lançamento simultâneo. Alimenta automaticamente os Certificados Oficiais MED ({classeAtual.classe}).
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              {/* Indicador de Média Geral em Tempo Real */}
                              <div className="px-3 py-1.5 bg-white border border-gray-300 rounded-xl flex items-center space-x-2 shadow-2xs">
                                <span className="text-[10px] font-bold uppercase text-gray-500">Média Geral:</span>
                                <span className={`text-sm font-black ${aprovadoAoVivo ? 'text-emerald-700' : 'text-red-700'}`}>
                                  {mediaAoVivo} Val
                                </span>
                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${aprovadoAoVivo ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                                  {aprovadoAoVivo ? 'Aprovado' : 'Não Transita'}
                                </span>
                              </div>

                              {/* Botão de Gravação em Lote Principal */}
                              {podeEditarHistoricoNotas && (
                                <button
                                  type="button"
                                  onClick={handleSalvarTodasMediasNaClasse}
                                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-black text-xs shadow-xs inline-flex items-center space-x-1.5 cursor-pointer transition-all transform active:scale-95"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Guardar Todas as Médias Desta Classe de Uma Vez</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {!podeEditarHistoricoNotas ? (
                            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 font-semibold flex items-center space-x-2">
                              <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                              <span>
                                Modo de Consulta: Apenas Diretor, Subdiretores e Secretaria podem adicionar ou alterar notas no Histórico Escolar. Utilize a aba &quot;Ocorrências &amp; Acontecimentos&quot; para registos disciplinares ou pedagógicos.
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs">
                              <div className="flex items-center space-x-2">
                                <span className="font-bold text-gray-600 text-[11px]">Atribuir Nota Base ({escalaInfo.rotuloEscala}):</span>
                                {(escalaInfo.ehPrimario ? [5, 6, 7, 8, 9, 10] : [10, 12, 14, 15, 16, 18]).map(val => (
                                  <button
                                    key={`btn-val-${val}`}
                                    type="button"
                                    onClick={() => handleAplicarNotaRapidaATodas(val)}
                                    className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-900 border border-gray-300 hover:border-emerald-500 rounded-lg font-bold text-xs cursor-pointer shadow-2xs transition-colors"
                                    title={`Definir ${val} valores em todas as disciplinas desta classe`}
                                  >
                                    {val} Val
                                  </button>
                                ))}
                              </div>

                              <div className="flex items-center space-x-2">
                                <button
                                  type="button"
                                  onClick={handleCarregarCurriculoPadrao}
                                  className="px-3 py-1 bg-blue-50 border border-blue-300 text-blue-800 hover:bg-blue-100 rounded-lg text-xs font-bold inline-flex items-center space-x-1 cursor-pointer"
                                  title="Recarregar todas as disciplinas da matriz oficial MED de Angola"
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>Recarregar Matriz Oficial MED</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Tabela de Todas as Disciplinas com Inputs Diretos */}
                          <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                            <table className="w-full text-xs text-left">
                              <thead className="bg-gray-100 text-gray-800 uppercase font-black text-[10px] tracking-wider border-b border-gray-200">
                                <tr>
                                  <th className="p-3 w-10 text-center">Nº</th>
                                  <th className="p-3">Disciplina Curricular ({classeAtual.notasDisciplinas.length})</th>
                                  <th className="p-3 w-36 text-center">Média Final (0-{escalaInfo.escalaMaxima})</th>
                                  <th className="p-3 w-44">Classificação por Extenso</th>
                                  <th className="p-3 w-28 text-center">Aproveitamento</th>
                                  {podeEditarHistoricoNotas && <th className="p-3 w-16 text-center">Ações</th>}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-200">
                                {classeAtual.notasDisciplinas.map((d, dIdx) => {
                                  const notaAtual = notasEmLote[d.disciplinaNome] !== undefined 
                                    ? notasEmLote[d.disciplinaNome] 
                                    : d.notaFinal;
                                  const aprovado = Number(notaAtual) >= escalaInfo.notaAprovacao;

                                  return (
                                    <tr key={`disc-${dIdx}`} className="hover:bg-slate-50 transition-colors">
                                      <td className="p-3 text-center font-bold text-gray-500">{dIdx + 1}</td>
                                      <td className="p-3 font-bold text-gray-900">
                                        <div className="flex items-center space-x-2">
                                          <span>{d.disciplinaNome}</span>
                                          {d.professorNome && (
                                            <span className="text-[10px] text-gray-400 font-normal">({d.professorNome})</span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="p-3 text-center">
                                        {podeEditarHistoricoNotas ? (
                                          <div className="inline-flex items-center justify-center space-x-1">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const nv = Math.max(0, Number((Number(notaAtual) - 1).toFixed(1)));
                                                setNotasEmLote(prev => ({ ...prev, [d.disciplinaNome]: nv }));
                                              }}
                                              className="h-6 w-6 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold flex items-center justify-center text-xs cursor-pointer"
                                            >
                                              -
                                            </button>
                                            <input
                                              type="number"
                                              min="0"
                                              max={escalaInfo.escalaMaxima}
                                              step="0.5"
                                              value={notaAtual}
                                              onChange={(e) => {
                                                const v = parseFloat(e.target.value) || 0;
                                                setNotasEmLote(prev => ({ ...prev, [d.disciplinaNome]: Math.min(escalaInfo.escalaMaxima, Math.max(0, v)) }));
                                              }}
                                              className="w-16 p-1 text-center font-black text-sm border-2 border-emerald-500/40 rounded-lg bg-emerald-50/20 focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const nv = Math.min(escalaInfo.escalaMaxima, Number((Number(notaAtual) + 1).toFixed(1)));
                                                setNotasEmLote(prev => ({ ...prev, [d.disciplinaNome]: nv }));
                                              }}
                                              className="h-6 w-6 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold flex items-center justify-center text-xs cursor-pointer"
                                            >
                                              +
                                            </button>
                                          </div>
                                        ) : (
                                          <span className="font-mono font-black text-sm text-gray-900">
                                            {Number(notaAtual) > 0 ? notaAtual : '—'}
                                          </span>
                                        )}
                                      </td>
                                      <td className="p-3 font-semibold text-gray-600">
                                        {Number(notaAtual) <= 0 ? '—' : converterNotaParaCertificadoExtenso(Number(notaAtual))}
                                      </td>
                                      <td className="p-3 text-center">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                          Number(notaAtual) <= 0
                                            ? 'bg-gray-100 text-gray-500'
                                            : aprovado 
                                            ? 'bg-emerald-100 text-emerald-800' 
                                            : 'bg-red-100 text-red-800'
                                        }`}>
                                          {Number(notaAtual) <= 0 ? 'Pendente' : (aprovado ? 'Aprovado' : 'Não Transita')}
                                        </span>
                                      </td>
                                      {podeEditarHistoricoNotas && (
                                        <td className="p-3 text-center">
                                          <button
                                            type="button"
                                            onClick={() => handleRemoverDisciplina(dIdx)}
                                            className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                                            title="Remover disciplina"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {podeEditarHistoricoNotas && (
                            <>
                              {/* Botão de Gravação no Rodapé */}
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                <span className="text-xs text-gray-500">
                                  Lançamento em lote: clique no botão ao lado para persistir simultaneamente todas as classificações e atualizar o certificado oficial.
                                </span>
                                <button
                                  type="button"
                                  onClick={handleSalvarTodasMediasNaClasse}
                                  className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-black text-xs shadow-xs inline-flex items-center space-x-2 cursor-pointer transition-all justify-center"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Guardar Todas as Médias Desta Classe de Uma Vez</span>
                                </button>
                              </div>

                              {/* Formulário para Adicionar Disciplina Avulsa */}
                              <form onSubmit={handleAdicionarDisciplinaNaClasse} className="flex flex-wrap items-end gap-3 p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs">
                                <div className="flex-1 min-w-[200px]">
                                  <label className="font-bold text-gray-700 block mb-1">Adicionar Disciplina Avulsa / Opcional:</label>
                                  <input
                                    type="text"
                                    required
                                    value={novaDiscNome}
                                    onChange={(e) => setNovaDiscNome(e.target.value)}
                                    placeholder="Nome da disciplina curricular..."
                                    className="w-full p-2 border border-gray-300 rounded-lg bg-white"
                                  />
                                </div>
                                <div className="w-28">
                                  <label className="font-bold text-gray-700 block mb-1">Nota Final (0-{escalaInfo.escalaMaxima}):</label>
                                  <input
                                    type="number"
                                    min="0"
                                    max={escalaInfo.escalaMaxima}
                                    step="0.5"
                                    value={novaDiscNota}
                                    onChange={(e) => setNovaDiscNota(e.target.value)}
                                    placeholder={String(escalaInfo.notaAprovacao)}
                                    className="w-full p-2 border border-gray-300 rounded-lg bg-white font-bold"
                                  />
                                </div>
                                <button
                                  type="submit"
                                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg shadow-xs cursor-pointer flex items-center space-x-1"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Adicionar Disciplina</span>
                                </button>
                              </form>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {/* 2. ABA OCORRÊNCIAS & ACONTECIMENTOS */}
                    {subAbaHistorico === 'ocorrencias' && (
                      <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                          <div>
                            <span className="text-xs font-black text-amber-950 block">
                              Registo de Ocorrências & Acontecimentos na {classeAtual.classe} Classe
                            </span>
                            <span className="text-[11px] text-amber-800">
                              Podem ser averbadas por professores, coordenadores pedagógicos, diretores, subdiretores e secretários.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowNovaOcorrenciaForm(!showNovaOcorrenciaForm)}
                            className="px-3.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg text-xs flex items-center space-x-1 shadow-xs cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{showNovaOcorrenciaForm ? 'Fechar Formulário' : 'Nova Ocorrência'}</span>
                          </button>
                        </div>

                        {/* Formulário Nova Ocorrência */}
                        {showNovaOcorrenciaForm && (
                          <form onSubmit={handleAdicionarOcorrencia} className="p-4 bg-white border-2 border-amber-400 rounded-xl shadow-md space-y-3 text-xs">
                            <h4 className="font-black text-gray-900 border-b pb-1">Registar Acontecimento Escolar</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                              <div>
                                <label className="font-bold text-gray-700 block mb-1">Tipo de Ocorrência *</label>
                                <select
                                  value={novaOcorrTipo}
                                  onChange={(e) => setNovaOcorrTipo(e.target.value as any)}
                                  className="w-full p-2 border rounded-lg font-bold bg-white"
                                >
                                  <option value="Disciplinar">Disciplinar</option>
                                  <option value="Pedagógico">Pedagógico</option>
                                  <option value="Advertência">Advertência Formal</option>
                                  <option value="Louvor">Louvor / Mérito</option>
                                  <option value="Elogio">Elogio</option>
                                  <option value="Reunião Encarregado">Reunião com Encarregado</option>
                                  <option value="Outro">Outro</option>
                                </select>
                              </div>
                              <div>
                                <label className="font-bold text-gray-700 block mb-1">Gravidade *</label>
                                <select
                                  value={novaOcorrGravidade}
                                  onChange={(e) => setNovaOcorrGravidade(e.target.value as any)}
                                  className="w-full p-2 border rounded-lg font-bold bg-white"
                                >
                                  <option value="Leve">Leve</option>
                                  <option value="Média">Média</option>
                                  <option value="Grave">Grave</option>
                                </select>
                              </div>
                              <div>
                                <AngolaDateInput
                                  label="Data *"
                                  required
                                  value={novaOcorrData}
                                  onChange={setNovaOcorrData}
                                />
                              </div>
                              <div>
                                <label className="font-bold text-gray-700 block mb-1">Registado Por (Cargo) *</label>
                                <select
                                  value={novaOcorrCargo}
                                  onChange={(e) => setNovaOcorrCargo(e.target.value)}
                                  className="w-full p-2 border rounded-lg font-bold bg-white"
                                >
                                  <option value="Professor">Professor(a)</option>
                                  <option value="Coordenador">Coordenador(a)</option>
                                  <option value="Diretor Geral">Diretor(a) Geral</option>
                                  <option value="Subdiretor Pedagógico">Subdiretor(a) Pedagógico</option>
                                  <option value="Subdiretor Administrativo">Subdiretor(a) Administrativo</option>
                                  <option value="Secretário">Secretário(a)</option>
                                </select>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="font-bold text-gray-700 block mb-1">Descrição do Ocorrido *</label>
                                <textarea
                                  required
                                  rows={2}
                                  value={novaOcorrDescricao}
                                  onChange={(e) => setNovaOcorrDescricao(e.target.value)}
                                  placeholder="Relate detalhadamente o acontecimento..."
                                  className="w-full p-2 border rounded-lg"
                                />
                              </div>
                              <div>
                                <label className="font-bold text-gray-700 block mb-1">Resolução / Medida Adotada *</label>
                                <textarea
                                  required
                                  rows={2}
                                  value={novaOcorrResolucao}
                                  onChange={(e) => setNovaOcorrResolucao(e.target.value)}
                                  placeholder="Medida pedagógica ou disciplinar tomada..."
                                  className="w-full p-2 border rounded-lg"
                                />
                              </div>
                            </div>
                            <div className="flex justify-between items-center pt-2">
                              <label className="flex items-center space-x-2 text-xs font-semibold text-gray-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={novaOcorrNotificarEncarregado}
                                  onChange={(e) => setNovaOcorrNotificarEncarregado(e.target.checked)}
                                  className="rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                                />
                                <span>Notificar encarregado de educação</span>
                              </label>
                              <div className="flex space-x-2">
                                <button type="button" onClick={() => setShowNovaOcorrenciaForm(false)} className="px-3 py-1.5 text-gray-600">Cancelar</button>
                                <button type="submit" className="px-4 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg shadow-xs cursor-pointer">Averbar Ocorrência</button>
                              </div>
                            </div>
                          </form>
                        )}

                        {/* Lista de Ocorrências */}
                        {classeAtual.ocorrencias && classeAtual.ocorrencias.length > 0 ? (
                          <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-2xs text-xs">
                            <table className="w-full text-left">
                              <thead className="bg-gray-100 text-gray-800 uppercase font-black text-[10px] tracking-wider border-b border-gray-200">
                                <tr>
                                  <th className="p-3 w-24">Data</th>
                                  <th className="p-3 w-28">Tipo</th>
                                  <th className="p-3 w-20">Gravidade</th>
                                  <th className="p-3">Descrição</th>
                                  <th className="p-3 w-36">Registado Por</th>
                                  <th className="p-3 w-40">Resolução &amp; Estado</th>
                                  <th className="p-3 w-36 text-center">Decisão / Ações</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-200">
                                {classeAtual.ocorrencias.map((o) => {
                                  const badge = obterStatusBadgeOcorrencia(o.statusAprovacao);
                                  const podeCoord = historicoAluno && podeAprovarComoCoordenador(historicoAluno);
                                  return (
                                    <tr key={o.id} className="hover:bg-amber-50/30 transition-colors">
                                      <td className="p-3 font-mono text-gray-600">{o.data}</td>
                                      <td className="p-3 font-bold text-gray-900">{o.tipo}</td>
                                      <td className="p-3">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                          o.gravidade === 'Grave' ? 'bg-red-100 text-red-800' : o.gravidade === 'Média' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                                        }`}>
                                          {o.gravidade}
                                        </span>
                                      </td>
                                      <td className="p-3 text-gray-800">{o.descricao}</td>
                                      <td className="p-3 text-gray-700">
                                        <strong>{o.registadoPor}</strong>
                                        <span className="block text-[10px] text-gray-500">{o.cargo}</span>
                                      </td>
                                      <td className="p-3 text-gray-700 space-y-1">
                                        <div>{o.resolucao || '—'}</div>
                                        <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-bold border ${badge.cor}`}>
                                          {badge.texto}
                                        </span>
                                      </td>
                                      <td className="p-3 text-center">
                                        <div className="flex flex-col items-center gap-1">
                                          {o.statusAprovacao === 'Pendente_Coordenador' && podeCoord && historicoAluno && (
                                            <div className="flex gap-1">
                                              <button
                                                type="button"
                                                onClick={() => handleDecidirOcorrencia(historicoAluno, o.id, 'Aprovar_Coord')}
                                                className="px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                              >
                                                Aprovar (Coord.)
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleDecidirOcorrencia(historicoAluno, o.id, 'Rejeitar_Coord')}
                                                className="px-2 py-0.5 bg-red-100 hover:bg-red-200 text-red-800 rounded text-[10px] font-bold cursor-pointer"
                                              >
                                                Rejeitar
                                              </button>
                                            </div>
                                          )}
                                          {(o.statusAprovacao === 'Aprovado_Coordenador' || o.statusAprovacao === 'Pendente_Coordenador') && podeHomologarSubPed && historicoAluno && (
                                            <div className="flex gap-1">
                                              <button
                                                type="button"
                                                onClick={() => handleDecidirOcorrencia(historicoAluno, o.id, 'Aprovar_Ped')}
                                                className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                              >
                                                Homologar Dossiê
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleDecidirOcorrencia(historicoAluno, o.id, 'Rejeitar_Ped')}
                                                className="px-2 py-0.5 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded text-[10px] font-bold cursor-pointer"
                                              >
                                                Rejeitar
                                              </button>
                                            </div>
                                          )}
                                          {(!ehProfessorRestrito || podeCoord || o.criadoPorId === currentUser?.id) && (
                                            <button
                                              type="button"
                                              onClick={() => handleRemoverOcorrencia(o.id)}
                                              className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                                              title="Remover ocorrência"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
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
                        ) : (
                          <div className="p-6 text-center text-xs text-gray-500 bg-gray-50 rounded-xl border border-gray-200">
                            Nenhuma ocorrência averbada nesta classe para este estudante.
                          </div>
                        )}
                      </div>
                    )}

                    {/* 3. ABA FALTAS E ASSIDUIDADE */}
                    {subAbaHistorico === 'faltas' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs">
                            <span className="text-[10px] font-bold uppercase text-gray-500 block">Total Aulas Previstas</span>
                            <span className="text-xl font-black text-gray-900">{classeAtual.faltas?.totalAulasPrevistas || 720}</span>
                          </div>
                          <div className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs">
                            <span className="text-[10px] font-bold uppercase text-blue-600 block">Faltas Justificadas</span>
                            <span className="text-xl font-black text-blue-900">{classeAtual.faltas?.faltasJustificadas ?? 0}</span>
                          </div>
                          <div className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs">
                            <span className="text-[10px] font-bold uppercase text-red-600 block">Faltas Injustificadas</span>
                            <span className="text-xl font-black text-red-900">{classeAtual.faltas?.faltasInjustificadas ?? 0}</span>
                          </div>
                          <div className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs">
                            <span className="text-[10px] font-bold uppercase text-emerald-600 block">Taxa de Assiduidade</span>
                            <span className="text-xl font-black text-emerald-900">{classeAtual.faltas?.percentualAssiduidade ?? 100}%</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 4. ABA DÍVIDAS E ENCARGOS */}
                    {subAbaHistorico === 'dividas' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <div className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs">
                            <span className="text-[10px] font-bold uppercase text-gray-500 block">Situação Financeira</span>
                            <span className="text-sm font-black px-2.5 py-0.5 rounded-full inline-block mt-1 bg-emerald-100 text-emerald-800">
                              {classeAtual.dividas?.status || 'Regularizado'}
                            </span>
                          </div>
                          <div className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs">
                            <span className="text-[10px] font-bold uppercase text-gray-500 block">Total Liquidado</span>
                            <span className="text-base font-black text-emerald-900 mt-1 block">
                              {(classeAtual.dividas?.totalPagoAKZ || 120000).toLocaleString('pt-AO')} Kz
                            </span>
                          </div>
                          <div className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs">
                            <span className="text-[10px] font-bold uppercase text-gray-500 block">Saldo Pendente</span>
                            <span className="text-base font-black text-gray-900 mt-1 block">
                              0 Kz (Sem Dívida)
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 5. ABA RESUMO MULTIANUAL */}
                    {subAbaHistorico === 'resumo' && (
                      <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-2xs text-xs">
                        <table className="w-full text-left">
                          <thead className="bg-gray-100 text-gray-800 uppercase font-black text-[10px] tracking-wider border-b border-gray-200">
                            <tr>
                              <th className="p-3">Classe</th>
                              <th className="p-3">Ano Letivo</th>
                              <th className="p-3">Escola de Origem</th>
                              <th className="p-3 text-center">Média Geral</th>
                              <th className="p-3 text-center">Ocorrências</th>
                              <th className="p-3 text-center">Situação Final</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200">
                            {historicoCompleto.classes.map((c, cIdx) => {
                              const eInfo = obterInformacaoEscala(c.classe);
                              const aprov = (c.mediaGeralClasse || 0) >= eInfo.notaAprovacao;
                              return (
                                <tr key={`res-${cIdx}`} className="hover:bg-slate-50 transition-colors">
                                  <td className="p-3 font-bold text-gray-900">{c.classe} Classe</td>
                                  <td className="p-3 font-mono text-gray-600">{c.anoLectivo}</td>
                                  <td className="p-3 text-gray-700">{c.escolaOrigem || escola.nomeOficial}</td>
                                  <td className="p-3 text-center font-black">
                                    <span className={aprov ? 'text-emerald-700' : 'text-red-700'}>
                                      {c.mediaGeralClasse ?? 0} / {eInfo.escalaMaxima}
                                    </span>
                                  </td>
                                  <td className="p-3 text-center font-bold text-amber-700">{c.ocorrencias?.length || 0}</td>
                                  <td className="p-3 text-center">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      (c.mediaGeralClasse || 0) <= 0
                                        ? 'bg-gray-100 text-gray-600'
                                        : aprov
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-red-100 text-red-800'
                                    }`}>
                                      {(c.mediaGeralClasse || 0) <= 0 ? 'Pendente' : (aprov ? 'Transitou' : 'Não Transita')}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Filter Bar com Hierarquia Coerente: Ano Lectivo -> Classe -> Turma -> Sala -> Curso e Proteções Anti-DDoS/ReDoS */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-2">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-gray-900">Pesquisa Coerente & Filtros Acadêmicos:</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
              Ano Lectivo • Classe • Turma • Sala {selectedClasseFilter !== 'TODAS' && isSegundoCiclo(selectedClasseFilter) ? '• Curso (2º Ciclo)' : ''}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-gray-500">
              Mostrando <strong className="tabular-nums">{filteredAlunos.length}</strong> de <span className="tabular-nums">{alunos.length}</span> estudantes · Toque numa fotografia para abrir ações
            </span>
            <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setModoListaAlunos('miniaturas')}
                className={`px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                  modoListaAlunos === 'miniaturas' ? 'bg-blue-700 text-white' : 'text-gray-600'
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
                <span>Miniaturas</span>
              </button>
              <button
                type="button"
                onClick={() => setModoListaAlunos('detalhado')}
                className={`px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                  modoListaAlunos === 'detalhado' ? 'bg-blue-700 text-white' : 'text-gray-600'
                }`}
              >
                <List className="w-3 h-3" />
                <span>Cartões</span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* 1. Seleção de Ano Letivo */}
          <div>
            <select
              value={selectedAnoLectivoFilter}
              onChange={(e) => {
                const novoAno = e.target.value;
                setSelectedAnoLectivoFilter(novoAno);
                setSelectedTurmaFilter('TODAS');
              }}
              className="w-full py-2 px-3 text-xs font-black text-blue-900 border-2 border-blue-200 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none bg-blue-50/60"
            >
              <option value="TODOS">Todos os Anos</option>
              {anosLectivosDisponiveis.map((ano: string) => (
                <option key={`flt-ano-${ano}`} value={ano}>
                  Ano {ano} {ano === escola.anoLectivoActivo ? '(Vigente)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Pesquisa Sanitizada com Debounce e Proteção Anti-ReDoS */}
          <div className="relative sm:col-span-2">
            <Search className="h-4 w-4 absolute left-3 top-3 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(sanitizeSearchInput(e.target.value, 100))}
              placeholder="Pesquisar estudante, nº matrícula, BI, sala ou curso..."
              maxLength={100}
              className="w-full pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          {/* 3. Seleção de Classe */}
          <div>
            <select
              value={selectedClasseFilter}
              onChange={(e) => {
                const novaClasse = e.target.value;
                setSelectedClasseFilter(novaClasse);
                if (novaClasse !== 'TODAS') {
                  const turmasValidas = getTurmasPorClasse(turmasDoAnoFiltro, novaClasse);
                  if (turmasValidas.length > 0 && !turmasValidas.some(t => t.id === selectedTurmaFilter)) {
                    setSelectedTurmaFilter('TODAS');
                  }
                  if (!isSegundoCiclo(novaClasse)) {
                    setSelectedCursoFilter('TODOS');
                  }
                }
              }}
              className="w-full py-2 px-3 text-xs font-bold text-gray-900 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white"
            >
              <option value="TODAS">Todas as Classes</option>
              {todasClasses.map(c => (
                <option key={`flt-cls-${c}`} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* 4. Seleção de Turma (Filtrada dinamicamente pela Classe e Ano Letivo) */}
          <div>
            <select
              value={selectedTurmaFilter}
              onChange={(e) => setSelectedTurmaFilter(e.target.value)}
              className="w-full py-2 px-3 text-xs font-bold text-gray-900 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white"
            >
              <option value="TODAS">
                {selectedClasseFilter !== 'TODAS' ? `Todas as Turmas (${selectedClasseFilter})` : 'Todas as Turmas'}
              </option>
              {turmasDoFiltro.map((t: Turma) => (
                <option key={`flt-turma-${t.id}`} value={t.id}>
                  {t.nome} ({t.sala || 'Sala'})
                </option>
              ))}
            </select>
          </div>

          {/* 5. Seleção de Sala */}
          <div>
            <select
              value={selectedSalaFilter}
              onChange={(e) => setSelectedSalaFilter(e.target.value)}
              className="w-full py-2 px-3 text-xs font-semibold text-gray-800 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white"
            >
              <option value="TODAS">Todas as Salas</option>
              {todasSalas.map((s: string) => (
                <option key={`flt-sala-${s}`} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Linha Opcional para Curso (exclusivo 2º Ciclo) e Estado do Aluno */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {/* Seletor de Curso apenas quando houver/estiver selecionado o 2º Ciclo */}
          {(selectedClasseFilter === 'TODAS'
            ? turmasDoAnoFiltro.some(t => isSegundoCiclo(t.classe))
            : isSegundoCiclo(selectedClasseFilter)) && (
            <div>
              <select
                value={selectedCursoFilter}
                onChange={(e) => setSelectedCursoFilter(e.target.value)}
                className="w-full py-2 px-3 text-xs font-medium border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white text-gray-800"
              >
                <option value="TODOS">Todos os Cursos (2º Ciclo)</option>
                {cursosAnoConfirmacao.map(c => (
                  <option key={`flt-curso-${c}`} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}

          {/* Seletor de Estado */}
          <div className="flex items-center gap-2">
            <select
              value={selectedEstadoFilter}
              onChange={(e) => setSelectedEstadoFilter(e.target.value)}
              className="w-full py-2 px-3 text-xs font-medium border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none bg-white text-gray-800"
            >
              <option value="TODOS">Todos os Estados de Matrícula</option>
              <option value="Ativo">Apenas Ativos</option>
              <option value="PRE_CADASTRO_PENDENTE">
                Pré-Cadastros Pendentes (OCR) ({alunosPreCadastroPendentes.length})
              </option>
              <option value="Desistente">Apenas Desistentes</option>
              <option value="Transferido">Apenas Transferidos</option>
            </select>
            {(alunosDocsAlertaCount > 0 || apenasDocsEmAlerta) && (
              <button
                type="button"
                onClick={() => setApenasDocsEmAlerta((prev) => !prev)}
                className={`px-3 py-2 rounded-md text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 ${
                  apenasDocsEmAlerta
                    ? 'bg-red-600 text-white border-red-700'
                    : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                }`}
                title="Filtrar estudantes com BI/Cédula caducado ou prestes a caducar"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Docs. Caducados ({alunosDocsAlertaCount})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Aviso / Fila de Confirmação de Pré-Cadastros Padrão (OCR) */}
      {alunosPreCadastroPendentes.length > 0 && (
        <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border-2 border-amber-300 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <UserPlus className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-black">
                {alunosPreCadastroPendentes.length} Pré-Cadastro(s) Padrão (OCR) a aguardar confirmação
              </p>
              <p className="text-[11px] text-amber-900">
                {podeConfirmarPreCadastro
                  ? 'Estes alunos foram adicionados automaticamente na digitalização de pautas. Reveja os nomes/dados ou confirme-os oficialmente.'
                  : 'Estes alunos foram criados na digitalização de pautas e aguardam confirmação do Diretor, Subdiretor Pedagógico ou Secretaria.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedEstadoFilter((prev) =>
                  prev === 'PRE_CADASTRO_PENDENTE' ? 'TODOS' : 'PRE_CADASTRO_PENDENTE'
                )
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                selectedEstadoFilter === 'PRE_CADASTRO_PENDENTE'
                  ? 'bg-amber-700 text-white border-amber-800'
                  : 'bg-white text-amber-900 border-amber-400 hover:bg-amber-100'
              }`}
            >
              {selectedEstadoFilter === 'PRE_CADASTRO_PENDENTE' ? 'Mostrar Todos' : `Rever Pendentes (${alunosPreCadastroPendentes.length})`}
            </button>
            {podeConfirmarPreCadastro && (
              <button
                type="button"
                onClick={handleConfirmarTodosPreCadastros}
                className="px-3 py-1.5 rounded-lg text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Confirmar Todos</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Students Directory Grid */}
      {modoListaAlunos === 'miniaturas' ? (
        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-2 sm:gap-2.5">
          {filteredAlunos.map((aluno) => {
            const turma = turmas.find(t => t.id === aluno.turmaId);
            const initials = (aluno.nomeCompleto || 'AL')
              .split(' ')
              .filter(Boolean)
              .map(n => n[0])
              .slice(0, 2)
              .join('')
              .toUpperCase();
            const isAtivo = aluno.estado === 'Ativo';
            const dotColor = isAtivo
              ? 'bg-emerald-500'
              : aluno.estado === 'Desistente'
                ? 'bg-red-500'
                : 'bg-amber-500';
            const avDoc = avaliarEstadoDocumento(getDataValidadeAluno(aluno));

            return (
              <button
                key={aluno.id}
                type="button"
                onClick={() => setAlunoDetalhesModal(aluno)}
                title={`${aluno.nomeCompleto} — ${aluno.classeId || turma?.classe || ''} · ${turma?.nome || ''}${
                  avDoc.estado === 'caducado' || avDoc.estado === 'a_caducar' ? ` · ${avDoc.badgeLabel}` : ''
                }`}
                className={`group rounded-xl border bg-white hover:border-blue-500 hover:shadow-md p-1.5 transition-all text-left flex flex-col cursor-pointer active:scale-[0.97] ${
                  isAtivo ? 'border-slate-200' : 'border-amber-300 bg-amber-50/30'
                }`}
              >
                <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-slate-100 border border-slate-200/80 mb-1.5">
                  {aluno.fotoUrl && aluno.fotoUrl.trim() !== '' ? (
                    <img
                      src={aluno.fotoUrl}
                      alt={aluno.nomeCompleto}
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-50 to-slate-100 text-blue-800 font-black text-base">
                      {initials}
                    </div>
                  )}
                  <span
                    className={`absolute top-1 right-1 w-2.5 h-2.5 rounded-full ring-2 ring-white ${dotColor}`}
                    title={aluno.estado}
                  />
                  {aluno.preCadastroPendente && (
                    <span
                      className="absolute top-1 left-1 px-1 py-0.5 rounded bg-amber-500 text-white text-[8px] font-black shadow-xs"
                      title="Pré-cadastro OCR aguardando confirmação da Direção, Subdiretor Pedagógico ou Secretaria"
                    >
                      PRÉ
                    </span>
                  )}
                  {(avDoc.estado === 'caducado' || avDoc.estado === 'a_caducar') && (
                    <span
                      className={`absolute bottom-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-black shadow-xs ${
                        avDoc.estado === 'caducado' ? 'bg-red-600 text-white' : 'bg-amber-400 text-slate-950'
                      }`}
                      title={avDoc.descricaoCurta}
                    >
                      {avDoc.estado === 'caducado' ? 'BI Caduc.' : 'BI ≤30d'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-bold text-slate-900 leading-tight line-clamp-2 text-center w-full">
                  {aluno.nomeCompleto}
                </p>
                <p className="text-[10px] font-semibold text-blue-700 truncate text-center w-full mt-0.5">
                  {aluno.classeId || turma?.classe || '—'} · {turma?.nome || 'S/T'}
                </p>
              </button>
            );
          })}
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredAlunos.map((aluno) => {
          const turma = turmas.find(t => t.id === aluno.turmaId);
          const ehClasseFinal = turmasFinais.includes(aluno.classeId);
          const elegivelCertificado = validarElegibilidadeCertificado(aluno);
          const generoInfo = formatarTextoPorGenero(aluno.genero);

          return (
            <div 
              key={aluno.id}
              className={`bg-white rounded-xl border-2 p-4 space-y-3 shadow-2xs transition-shadow ${
                aluno.preCadastroPendente
                  ? 'border-amber-400 bg-amber-50/35 hover:border-amber-500'
                  : aluno.estado === 'Ativo'
                    ? 'border-gray-200 hover:border-blue-400'
                    : 'border-amber-300 bg-amber-50/20'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-3">
                  {aluno.fotoUrl && aluno.fotoUrl.trim() !== '' ? (
                    <img
                      src={aluno.fotoUrl}
                      alt={aluno.nomeCompleto}
                      className="h-12 w-12 rounded-full object-cover border-2 border-blue-600 shrink-0"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-full bg-blue-100 border-2 border-blue-600 flex items-center justify-center font-bold text-blue-800 text-sm shrink-0">
                      {aluno.nomeCompleto ? aluno.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('') : 'AL'}
                    </div>
                  )}
                  <div>
                    <button
                      type="button"
                      onClick={() => setPerfilAluno360(aluno)}
                      className="text-xs font-bold text-gray-900 hover:text-blue-700 leading-snug text-left cursor-pointer"
                      title="Abrir Perfil 360° do Estudante"
                    >
                      {aluno.nomeCompleto}
                    </button>
                    <p className="text-[11px] text-gray-500 font-mono">{aluno.codigoMatricula}</p>
                    <span className="text-[10px] text-blue-700 font-semibold">{generoInfo.artigoDefinido} Estudante</span>
                  </div>
                </div>

                <div className="flex flex-col items-end space-y-1">
                  {ehProfessorRestrito ? (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      aluno.estado === 'Ativo'
                        ? 'bg-green-100 text-green-800 border-green-300'
                        : aluno.estado === 'Desistente'
                        ? 'bg-red-100 text-red-800 border-red-300'
                        : 'bg-amber-100 text-amber-800 border-amber-300'
                    }`}>
                      {aluno.estado}
                    </span>
                  ) : (
                    <select
                      value={aluno.estado}
                      onChange={(e) => handleToggleEstado(aluno, e.target.value as EstadoAluno)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border cursor-pointer ${
                        aluno.estado === 'Ativo'
                          ? 'bg-green-100 text-green-800 border-green-300'
                          : aluno.estado === 'Desistente'
                          ? 'bg-red-100 text-red-800 border-red-300'
                          : 'bg-amber-100 text-amber-800 border-amber-300'
                      }`}
                    >
                      <option value="Ativo">Ativo</option>
                      <option value="Desistente">Desistente</option>
                      <option value="Transferido">Transferido</option>
                    </select>
                  )}
                  {aluno.preCadastroPendente && (
                    <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-white">
                      Pré-Cadastro OCR
                    </span>
                  )}
                </div>
              </div>

              {/* Informações acadêmicas coerentes MED: Ano Lectivo • Classe • Turma • Sala • Curso */}
              <div className="text-xs text-gray-600 space-y-1 pt-1 border-t border-gray-100">
                <div className="flex justify-between items-center">
                  <span>Ano Lectivo:</span>
                  <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded text-[11px] border border-indigo-200">
                    {aluno.anoLectivo || aluno.anoMatricula || turma?.anoLectivo || escola.anoLectivoActivo || '—'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span>Classe / Turma:</span>
                  <strong className="text-gray-900">{aluno.classeId || turma?.classe} • {turma?.nome}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span>Sala de Aula:</span>
                  <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded text-[11px] border border-blue-200">
                    {getSalaDaTurma(turma)} ({turma?.turno || 'Manhã'})
                  </span>
                </div>
                {isSegundoCiclo(aluno.classeId || turma?.classe) && (
                  <div className="flex justify-between items-center">
                    <span>Curso (2º Ciclo):</span>
                    <span 
                      className="font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded text-[10px] border border-purple-200 truncate max-w-[170px]"
                      title={aluno.curso || turma?.curso || 'Ciências Físicas e Biológicas (PUNIV)'}
                    >
                      {aluno.curso || turma?.curso || 'Ciências Físicas e Biológicas (PUNIV)'}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Documento:</span>
                  <span className="font-mono text-gray-800">{podeVerDocIdentAluno ? `${aluno.tipoDocumento} nº ${aluno.numeroDocumento}` : '*** Protegido ***'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Encarregado:</span>
                  <span className="text-gray-800 truncate max-w-[150px]">{aluno.nomeEncarregado}</span>
                </div>
                <div className="flex justify-between">
                  <span>Contacto:</span>
                  <span className="text-gray-800">{podeVerContactoAluno ? aluno.telefoneEncarregado : '*** Protegido ***'}</span>
                </div>
              </div>

              {/* Verificação Inteligente de Histórico para Classes Finais */}
              {ehClasseFinal && (
                <div className={`p-2.5 rounded-lg border text-[11px] ${
                  elegivelCertificado.elegivel 
                    ? 'bg-green-50 border-green-300 text-green-800' 
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}>
                  <div className="flex items-center justify-between font-bold">
                    <span>Certificado MED ({aluno.classeId} Classe):</span>
                    <span>{elegivelCertificado.elegivel ? 'Desbloqueado' : 'Bloqueado'}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-tight">
                    {elegivelCertificado.mensagem}
                  </p>
                  {!ehProfessorRestrito && (
                    <button
                      onClick={() => handleOpenHistoricoModal(aluno)}
                      className="mt-2 w-full py-1 text-center font-bold text-xs text-blue-700 bg-white border border-blue-400 rounded hover:bg-blue-50 inline-flex items-center justify-center space-x-1"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                      <span>Notas Finais de Cada Disciplina</span>
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-1.5 pt-2 border-t border-gray-100">
                {aluno.preCadastroPendente && podeConfirmarPreCadastro && (
                  <button
                    type="button"
                    onClick={() => handleConfirmarPreCadastroAluno(aluno)}
                    className="px-2.5 py-1 text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center space-x-1 cursor-pointer shadow-xs"
                    title="Confirmar oficialmente este pré-cadastro criado via OCR"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Confirmar Cadastro</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPerfilAluno360(aluno)}
                  className="px-2.5 py-1 text-xs font-bold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                  title="Abrir Perfil Completo 360° do Estudante"
                >
                  <Eye className="h-3 w-3 text-blue-600" />
                  <span>Ficha 360°</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDossieOcorrenciaForm(false);
                    setAlunoDossieModal(aluno);
                  }}
                  className="px-2.5 py-1 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                  title="Aceder ao dossiê biográfico e cadastral completo do aluno"
                >
                  <FileText className="h-3 w-3 text-indigo-600" />
                  <span>Dossiê</span>
                </button>
                {ehProfessorRestrito ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDossieOcorrenciaForm(true);
                      setAlunoDossieModal(aluno);
                    }}
                    className="px-2.5 py-1 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                    title="Registar ocorrência disciplinar ou pedagógica deste estudante"
                  >
                    <AlertTriangle className="h-3 w-3 text-amber-700" />
                    <span>Registar Ocorrência</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const anoAlvo = escola.anoLectivoActivo || (selectedAnoLectivoFilter !== 'TODOS' ? selectedAnoLectivoFilter : '') || anosLectivosDisponiveis[0] || '';
                        setConfirmAnoLectivo(anoAlvo);
                        setConfirmSearchTerm('');
                        setConfirmFiltroClasseAnterior('TODAS');
                        setConfirmFiltroAnoAnterior('TODOS');
                        handleSelectAlunoConfirmacao(aluno.id, anoAlvo);
                        setShowConfirmacaoModal(true);
                      }}
                      className="px-2.5 py-1 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                      title="Confirmar ou renovar matrícula deste estudante"
                    >
                      <FileCheck2 className="h-3 w-3 text-emerald-600" />
                      <span>Confirmar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptSheetInitialSlots([
                          converterAlunoParaSlot(
                            aluno,
                            turmas,
                            escola,
                            0,
                            'Matricula',
                            undefined,
                            currentUser?.nomeCompleto || dbService.getCurrentUser()?.nomeCompleto
                          )
                        ]);
                        setShowReceiptSheetModal(true);
                      }}
                      className="px-2 py-1 text-xs font-bold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                      title="Emitir recibo deste estudante (até 3 por folha A4)"
                    >
                      <Receipt className="h-3 w-3 text-indigo-600" />
                      <span>Recibo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFichaMatriculaModalData({
                          aluno,
                          tipoAto: aluno.tipoUltimoAtoMatricula || 'Matricula'
                        })
                      }
                      className="px-2 py-1 text-xs font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                      title="Baixar Ficha Oficial de Matrícula ou Confirmação em PDF com assinaturas"
                    >
                      <Download className="h-3 w-3 text-teal-600" />
                      <span>Ficha PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenHistoricoModal(aluno)}
                      className="px-2.5 py-1 text-xs font-semibold text-green-700 hover:bg-green-50 rounded inline-flex items-center space-x-1 cursor-pointer"
                    >
                      <BookOpen className="h-3 w-3" />
                      <span>Histórico</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(aluno)}
                      className="px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                    >
                      Editar
                    </button>
                    {podeEliminarAluno && (
                      <button
                        type="button"
                        onClick={() => setAlunoParaEliminar(aluno)}
                        className="px-2 py-1 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg inline-flex items-center space-x-1 cursor-pointer"
                        title="Eliminar registo do aluno feito por engano"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Eliminar</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Modal de Detalhes & Ações ao clicar numa miniatura do Estudante */}
      {alunoDetalhesModal && (() => {
        const al = alunos.find(x => x.id === alunoDetalhesModal.id) || alunoDetalhesModal;
        const turmaAl = turmas.find(t => t.id === al.turmaId);
        const ehFinalAl = turmasFinais.includes(al.classeId);
        const elegivelAl = validarElegibilidadeCertificado(al);
        const generoAl = formatarTextoPorGenero(al.genero);

        return (
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
            onClick={() => setAlunoDetalhesModal(null)}
          >
            <div
              className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  {al.fotoUrl && al.fotoUrl.trim() !== '' ? (
                    <img
                      src={al.fotoUrl}
                      alt={al.nomeCompleto}
                      className="w-16 h-16 rounded-xl object-cover object-top border-2 border-blue-600 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-blue-100 border-2 border-blue-600 flex items-center justify-center font-black text-blue-800 text-lg shrink-0">
                      {al.nomeCompleto ? al.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('') : 'AL'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-black text-slate-900 leading-snug">
                      {al.nomeCompleto}
                    </h3>
                    <p className="text-xs font-mono text-slate-600 mt-0.5">
                      {al.codigoMatricula} · {generoAl.artigoDefinido} Estudante
                    </p>
                    <p className="text-xs font-bold text-blue-700 mt-0.5">
                      {al.classeId || turmaAl?.classe || '—'} · Turma {turmaAl?.nome || '—'} · {getSalaDaTurma(turmaAl)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAlunoDetalhesModal(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Ano Letivo</span>
                    <span className="font-bold text-slate-900">{al.anoLectivo || al.anoMatricula || turmaAl?.anoLectivo || escola.anoLectivoActivo || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Estado</span>
                    {ehProfessorRestrito ? (
                      <span className="font-bold text-slate-900">{al.estado}</span>
                    ) : (
                      <select
                        value={al.estado}
                        onChange={(e) => handleToggleEstado(al, e.target.value as EstadoAluno)}
                        className="mt-0.5 text-xs font-bold px-2 py-0.5 rounded border border-slate-300 bg-white cursor-pointer"
                      >
                        <option value="Ativo">Ativo</option>
                        <option value="Desistente">Desistente</option>
                        <option value="Transferido">Transferido</option>
                      </select>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Documento</span>
                    <span className="font-mono text-slate-800 block">{podeVerDocIdentAluno ? `${al.tipoDocumento} nº ${al.numeroDocumento}` : '*** Protegido ***'}</span>
                    {(() => {
                      const avDocAl = avaliarEstadoDocumento(getDataValidadeAluno(al));
                      if (avDocAl.estado === 'caducado' || avDocAl.estado === 'a_caducar') {
                        return (
                          <span
                            className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                              avDocAl.estado === 'caducado' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {avDocAl.badgeLabel} ({avDocAl.dataFormatada})
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Encarregado</span>
                    <span className="font-semibold text-slate-800 block truncate">{al.nomeEncarregado || '—'}</span>
                    <span className="text-[10px] text-slate-500">{podeVerContactoAluno ? al.telefoneEncarregado : '***'}</span>
                  </div>
                  {isSegundoCiclo(al.classeId || turmaAl?.classe) && (
                    <div className="col-span-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Curso (2º Ciclo)</span>
                      <span className="font-bold text-purple-800">{al.curso || turmaAl?.curso || '—'}</span>
                    </div>
                  )}
                </div>

                {ehFinalAl && (
                  <div className={`p-2.5 rounded-xl border text-[11px] ${elegivelAl.elegivel ? 'bg-green-50 border-green-300 text-green-800' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
                    <div className="flex items-center justify-between font-bold">
                      <span>Certificado ({al.classeId} Classe):</span>
                      <span>{elegivelAl.elegivel ? 'Desbloqueado' : 'Bloqueado'}</span>
                    </div>
                    <p className="mt-0.5 text-[10px]">{elegivelAl.mensagem}</p>
                  </div>
                )}

                {al.preCadastroPendente && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold">
                      Pré-Cadastro Padrão (OCR) · Aguarda confirmação da Direção, Subdiretor Pedagógico ou Secretaria.
                    </span>
                    {podeConfirmarPreCadastro && (
                      <button
                        type="button"
                        onClick={() => handleConfirmarPreCadastroAluno(al)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirmar Agora</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAlunoDetalhesModal(null);
                      setPerfilAluno360(al);
                    }}
                    className="px-3 py-2 font-bold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Ficha 360°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAlunoDetalhesModal(null);
                      setShowDossieOcorrenciaForm(false);
                      setAlunoDossieModal(al);
                    }}
                    className="px-3 py-2 font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Dossiê</span>
                  </button>
                  {ehProfessorRestrito ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAlunoDetalhesModal(null);
                        setShowDossieOcorrenciaForm(true);
                        setAlunoDossieModal(al);
                      }}
                      className="px-3 py-2 font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Ocorrência</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setAlunoDetalhesModal(null);
                          const anoAlvo = escola.anoLectivoActivo || (selectedAnoLectivoFilter !== 'TODOS' ? selectedAnoLectivoFilter : '') || anosLectivosDisponiveis[0] || '';
                          setConfirmAnoLectivo(anoAlvo);
                          setConfirmSearchTerm('');
                          setConfirmFiltroClasseAnterior('TODAS');
                          setConfirmFiltroAnoAnterior('TODOS');
                          handleSelectAlunoConfirmacao(al.id, anoAlvo);
                          setShowConfirmacaoModal(true);
                        }}
                        className="px-3 py-2 font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>Confirmar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAlunoDetalhesModal(null);
                          setReceiptSheetInitialSlots([
                            converterAlunoParaSlot(
                              al,
                              turmas,
                              escola,
                              0,
                              'Matricula',
                              undefined,
                              currentUser?.nomeCompleto || dbService.getCurrentUser()?.nomeCompleto
                            )
                          ]);
                          setShowReceiptSheetModal(true);
                        }}
                        className="px-3 py-2 font-bold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>Recibo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAlunoDetalhesModal(null);
                          setFichaMatriculaModalData({
                            aluno: al,
                            tipoAto: al.tipoUltimoAtoMatricula || 'Matricula'
                          });
                        }}
                        className="px-3 py-2 font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Ficha PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAlunoDetalhesModal(null);
                          handleOpenHistoricoModal(al);
                        }}
                        className="px-3 py-2 font-bold text-green-800 bg-green-50 hover:bg-green-100 border border-green-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Histórico</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAlunoDetalhesModal(null);
                          handleOpenEdit(al);
                        }}
                        className="px-3 py-2 font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      {podeEliminarAluno && (
                        <button
                          type="button"
                          onClick={() => {
                            setAlunoDetalhesModal(null);
                            setAlunoParaEliminar(al);
                          }}
                          className="px-3 py-2 font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
        </>
      )}

      {/* Modal Matricular / Editar Aluno - Formulário Completo Oficial MED */}
      {showAlunoModal && (
        <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 border-2 border-blue-600 shadow-2xl space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="border-b pb-3 border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-gray-900">
                  {editingAluno ? 'Atualização de Dados do Estudante' : 'Ficha Oficial de Matrícula e Cadastro (MED Angola)'}
                </h3>
                <p className="text-xs text-gray-500">Registo oficial com fotografia, filiação e dados civis completos</p>
              </div>
              <span className="text-xs font-mono font-bold bg-blue-100 text-blue-800 px-2.5 py-1 rounded-md">
                {editingAluno ? editingAluno.codigoMatricula : 'Novo Processo'}
              </span>
            </div>

            <form onSubmit={handleSaveAluno} className="space-y-5 text-xs">
              {erroModalAluno && (
                <div className="p-2.5 bg-red-50 border border-red-300 text-red-800 rounded-lg text-xs font-bold flex items-center justify-between">
                  <span>{erroModalAluno}</span>
                  <button type="button" onClick={() => setErroModalAluno(null)} className="text-red-700 hover:text-red-900 font-black">✕</button>
                </div>
              )}
              {/* 1. SELEÇÃO DE FOTO DO DISPOSITIVO */}
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                <label className="font-bold text-gray-800 block mb-2">Fotografia Tipo Passe do Estudante</label>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {fotoUrl && fotoUrl.trim() !== '' ? (
                    <div className="relative group">
                      <img 
                        src={fotoUrl} 
                        alt="Foto do Aluno" 
                        className="h-24 w-24 rounded-xl object-cover border-2 border-blue-600 shadow-sm" 
                      />
                      <button 
                        type="button" 
                        onClick={() => setFotoUrl('')} 
                        className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full p-1 shadow hover:bg-red-700"
                        title="Remover fotografia"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="h-24 w-24 rounded-xl bg-gray-200 border-2 border-dashed border-gray-400 flex flex-col items-center justify-center text-gray-500">
                      <Camera className="h-8 w-8 text-gray-400 mb-1" />
                      <span className="text-[10px] font-semibold">Sem Foto</span>
                    </div>
                  )}

                  <div className="flex-1 space-y-2 text-center sm:text-left">
                    <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                      <label className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer shadow-xs transition-colors">
                        <Upload className="h-4 w-4" />
                        <span>{comprimindoFoto ? 'A Processar Foto (10 MB)...' : 'Selecionar Foto no Dispositivo'}</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={handleFotoUpload} 
                          disabled={comprimindoFoto}
                          className="hidden" 
                        />
                      </label>

                      {fotoUrl && (
                        <button 
                          type="button" 
                          onClick={() => setFotoUrl('')} 
                          className="px-3 py-2 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
                        >
                          Limpar Foto
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500">
                      Selecione uma imagem do seu telefone ou computador (PNG, JPG, máx. 10 MB com compressão inteligente em alta resolução). Esta foto constará nos cartões escolares e boletins oficiais.
                    </p>
                  </div>
                </div>
              </div>

              {/* 2. DADOS PESSOAIS E IDENTIFICAÇÃO */}
              <div>
                <h4 className="font-bold text-gray-800 text-sm mb-2 text-blue-900 border-b pb-1">1. Identificação Civil & Escolar</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="font-semibold text-gray-700 block mb-1">Nome Completo do Aluno *</label>
                    <input
                      type="text"
                      required
                      value={nomeCompleto}
                      onChange={(e) => setNomeCompleto(e.target.value)}
                      placeholder="Ex: Ana Paula Afonso Ndilu"
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Gênero *</label>
                    <select
                      value={genero}
                      onChange={(e) => setGenero(e.target.value as Genero)}
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="M">Masculino (O Aluno / Aprovado)</option>
                      <option value="F">Feminino (A Aluna / Aprovada)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Tipo de Documento *</label>
                    <select
                      value={tipoDocumento}
                      onChange={(e) => setTipoDocumento(e.target.value as any)}
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="BI">Bilhete de Identidade (BI)</option>
                      <option value="Cédula">Cédula Pessoal</option>
                      <option value="Passaporte">Passaporte</option>
                      <option value="Cartão de Residente">Cartão de Residente (Estrangeiro)</option>
                      <option value="Outro">Outro Documento Oficial</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">
                      Número do {tipoDocumento === 'BI' ? 'BI' : tipoDocumento} *
                    </label>
                    <input
                      type="text"
                      required
                      value={numeroDocumento}
                      onChange={(e) => setNumeroDocumento(e.target.value)}
                      placeholder={
                        tipoDocumento === 'Passaporte'
                          ? 'Ex: P12345678'
                          : tipoDocumento === 'Cédula'
                          ? 'Ex: Cédula nº 4521/2020'
                          : tipoDocumento === 'Cartão de Residente'
                          ? 'Ex: CR-908213-AO'
                          : 'Ex: 005819234LA048'
                      }
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-mono"
                    />
                  </div>

                  <div>
                    <AngolaDateInput
                      label={`Data de Emissão (${tipoDocumento})`}
                      value={dataEmissaoBI}
                      onChange={setDataEmissaoBI}
                      placeholder="DD/MM/AAAA"
                    />
                  </div>

                  <div>
                    <AngolaDateInput
                      label={`Data de Validade (${tipoDocumento})`}
                      value={dataValidadeBI}
                      onChange={setDataValidadeBI}
                      placeholder="DD/MM/AAAA"
                    />
                    {(() => {
                      const avForm = avaliarEstadoDocumento(dataValidadeBI);
                      if (avForm.estado === 'caducado') {
                        return (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-800">
                            {avForm.badgeLabel} · Solicitar renovação
                          </span>
                        );
                      }
                      if (avForm.estado === 'a_caducar') {
                        return (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800">
                            {avForm.badgeLabel}
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">
                      {(nacionalidade && nacionalidade !== 'Angolana') || (paisOrigem && paisOrigem !== 'Angola')
                        ? 'Entidade / País Emissor do Documento'
                        : 'Arquivo / Conservatória de Identificação'}
                    </label>
                    <input
                      type="text"
                      value={arquivoIdentificacao}
                      onChange={(e) => setArquivoIdentificacao(e.target.value)}
                      placeholder={
                        (nacionalidade && nacionalidade !== 'Angolana') || (paisOrigem && paisOrigem !== 'Angola')
                          ? 'Ex: Embaixada / SME Angola / Serviços Migratórios'
                          : 'Ex: Arquivo de Identificação de Luanda'
                      }
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <AngolaDateInput
                      label="Data de Nascimento"
                      required
                      value={dataNascimento}
                      onChange={setDataNascimento}
                      placeholder="DD/MM/AAAA"
                    />
                  </div>

                  <div>
                    <NaturalidadeInput
                      label="Naturalidade"
                      value={naturalidade}
                      onChange={setNaturalidade}
                    />
                  </div>

                  <div>
                    <NacionalidadeInput
                      label="Nacionalidade"
                      value={nacionalidade}
                      onChange={(val) => {
                        setNacionalidade(val);
                        if (val && val.trim().toLowerCase() !== 'angolana') {
                          if (tipoDocumento === 'BI') {
                            setTipoDocumento('Passaporte');
                          }
                          if (arquivoIdentificacao === 'Arquivo de Identificação de Luanda') {
                            setArquivoIdentificacao('Serviço de Migração / Consulado');
                          }
                        } else if (val && val.trim().toLowerCase() === 'angolana') {
                          setPaisOrigem('Angola');
                        }
                      }}
                    />
                  </div>

                  {((nacionalidade && nacionalidade.trim().toLowerCase() !== 'angolana') ||
                    (paisOrigem && paisOrigem.trim().toLowerCase() !== 'angola')) && (
                    <div className="sm:col-span-3 p-2.5 bg-purple-50 border border-purple-200 rounded-lg text-[11px] text-purple-900 font-medium">
                      <strong>Registo de Estudante Estrangeiro Ativo:</strong> Pode usar Passaporte, Cartão de Residente ou Cédula Consular sem restrição de formato nacional e indicar o país, província/estado e cidade de origem abaixo.
                    </div>
                  )}

                  <div className="sm:col-span-3">
                    <LocationPicker
                      provinciaSelecionada={provinciaOrigem}
                      onProvinciaChange={setProvinciaOrigem}
                      municipioSelecionado={municipioNascimento}
                      onMunicipioChange={setMunicipioNascimento}
                      paisSelecionado={paisOrigem}
                      onPaisChange={setPaisOrigem}
                    />
                  </div>
                </div>
              </div>

              {/* 2. DADOS ESCOLARES & TURMA COM ASSOCIAÇÃO COERENTE ANO LECTIVO -> CLASSE -> TURMA -> SALA -> CURSO */}
              <div className="bg-gray-50/80 p-4 rounded-xl border border-gray-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b pb-2 border-gray-200">
                  <h4 className="font-bold text-gray-800 text-sm text-blue-900">
                    2. Enquadramento Escolar & Matrícula Oficial (MED Angola)
                  </h4>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 self-start sm:self-auto">
                    Associação Estrita: Ano Lectivo • Classe • Turma • Sala {isSegundoCiclo(modalClasse) ? '• Curso' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Ano Lectivo *</label>
                    <select
                      value={modalAnoLectivo}
                      onChange={(e) => {
                        const novoAno = e.target.value;
                        setModalAnoLectivo(novoAno);
                        const turmasDoNovoAno = turmas.filter(t => !novoAno || t.anoLectivo === novoAno);
                        const porCls = getTurmasPorClasse(turmasDoNovoAno, modalClasse);
                        if (porCls.length > 0) {
                          setTurmaId(porCls[0].id);
                          if (porCls[0].curso) setModalCurso(porCls[0].curso);
                        }
                      }}
                      className="w-full p-2 border border-blue-400 bg-blue-50/40 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-bold text-blue-950"
                    >
                      {anosLectivosDisponiveis.length === 0 ? (
                        <option value="">Sem ano letivo cadastrado</option>
                      ) : (
                        anosLectivosDisponiveis.map((ano: string) => (
                          <option key={`modal-ano-${ano}`} value={ano}>
                            {ano} {ano === escola.anoLectivoActivo ? '(Vigente)' : ''}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Nº de Matrícula *</label>
                    <input
                      type="text"
                      required
                      value={codigoMatricula}
                      onChange={(e) => setCodigoMatricula(sanitizeSearchInput(e.target.value, 40))}
                      placeholder="Ex: 2026/MED-7419"
                      className="w-full p-2 border border-blue-500 bg-blue-50/60 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-mono font-bold text-blue-900"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">1º Passo: Classe *</label>
                    <select
                      value={modalClasse}
                      onChange={(e) => {
                        const novaClasse = e.target.value;
                        setModalClasse(novaClasse);
                        const turmasDoAnoAtual = turmas.filter(t => !modalAnoLectivo || t.anoLectivo === modalAnoLectivo);
                        const turmasDaNovaCls = getTurmasPorClasse(turmasDoAnoAtual, novaClasse);
                        if (turmasDaNovaCls.length > 0) {
                          setTurmaId(turmasDaNovaCls[0].id);
                          if (turmasDaNovaCls[0].curso) {
                            setModalCurso(turmasDaNovaCls[0].curso);
                          }
                        }
                      }}
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-semibold bg-white"
                    >
                      {todasClasses.map(c => (
                        <option key={`modal-cls-opt-${c}`} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">2º Passo: Turma ({modalClasse}) *</label>
                    <select
                      value={turmaId}
                      onChange={(e) => {
                        const tId = e.target.value;
                        setTurmaId(tId);
                        const tSel = turmas.find(t => t.id === tId);
                        if (tSel?.curso) setModalCurso(tSel.curso);
                      }}
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-semibold bg-white"
                    >
                      {turmasDoModal.length === 0 ? (
                        <option value="">Nenhuma turma para {modalClasse} em {modalAnoLectivo}</option>
                      ) : (
                        turmasDoModal.map((t: Turma) => {
                          const occ = calcularOcupacaoTurma(t, editingAluno?.id);
                          return (
                            <option key={`modal-t-${t.id}`} value={t.id}>
                              {t.nome} ({t.turno}) — {occ.ocupadas}/{occ.capacidade} ({occ.lotada ? 'LOTADA' : `${occ.livres} vagas`})
                            </option>
                          );
                        })
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Sala & Vagas da Turma</label>
                    {(() => {
                      const occSel = calcularOcupacaoTurma(turmaSelecionadaModal, editingAluno?.id);
                      return (
                        <div className={`w-full p-2 border rounded-md text-xs font-bold flex items-center justify-between shadow-2xs ${
                          occSel.lotada ? 'border-red-300 bg-red-50 text-red-800' : 'border-gray-200 bg-white text-blue-800'
                        }`}>
                          <span>{getSalaDaTurma(turmaSelecionadaModal)}</span>
                          <span className={`text-[10px] font-bold ${occSel.lotada ? 'text-red-700' : 'text-emerald-700'}`}>
                            {occSel.ocupadas}/{occSel.capacidade} • {occSel.lotada ? 'LOTADA' : `${occSel.livres} livres`}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Bloco Obrigatório do 2º Ciclo: Associação de Curso e Disciplinas da Matriz */}
                {isSegundoCiclo(modalClasse) && (
                  <div className="p-3 bg-purple-50/80 rounded-xl border border-purple-200 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-purple-900 block">
                          3º Passo Obrigatório (2º Ciclo): Curso Curricular
                        </span>
                        <span className="text-[11px] text-purple-700">
                          Vinculação indispensável para emissão de pautas e certificados de conclusão (10ª à 13ª classe)
                        </span>
                      </div>
                      <select
                        value={modalCurso}
                        onChange={(e) => setModalCurso(e.target.value)}
                        className="text-xs font-bold p-2 border border-purple-300 rounded-md bg-white text-purple-900"
                      >
                        {Array.from(new Set([...cursosAnoConfirmacao, ...CURSOS_SEGUNDO_CICLO])).map(c => (
                          <option key={`modal-cr-${c}`} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>

                    <div className="pt-2 border-t border-purple-200 text-[11px] text-purple-900">
                      <strong>Matriz de Disciplinas da {modalClasse} ({modalCurso}):</strong>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {resolverNomesDisciplinasPorClasseECurso(dbService.getDisciplinas(escola.id, modalAnoLectivo || escola.anoLectivoActivo), modalClasse, modalCurso).map(d => (
                          <span key={d} className="px-2 py-0.5 bg-white text-purple-900 rounded-md border border-purple-200 font-medium text-[10px]">
                            {d}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Nº de Processo Individual</label>
                    <input
                      type="text"
                      value={numeroProcesso}
                      onChange={(e) => setNumeroProcesso(sanitizeSearchInput(e.target.value, 40))}
                      placeholder="Ex: PROC-7419"
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-mono"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Estado da Matrícula</label>
                    <select
                      value={estado}
                      onChange={(e) => setEstado(e.target.value as EstadoAluno)}
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-semibold bg-white"
                    >
                      <option value="Ativo">Ativo</option>
                      <option value="Desistente">Desistente</option>
                      <option value="Transferido">Transferido</option>
                      <option value="Inativo">Inativo</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Comportamento / Conduta</label>
                    <select
                      value={comportamentoConceito}
                      onChange={(e) => setComportamentoConceito(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-semibold bg-white text-gray-900"
                    >
                      <option value="">— Não Registado / A Avaliar —</option>
                      <option value="Excelente">Excelente</option>
                      <option value="Muito Bom">Muito Bom</option>
                      <option value="Bom">Bom</option>
                      <option value="Suficiente">Suficiente</option>
                      <option value="Mau">Mau</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 4. FILIAÇÃO E ENCARREGADO DE EDUCAÇÃO */}
              <div>
                <h4 className="font-bold text-gray-800 text-sm mb-2 text-blue-900 border-b pb-1">3. Filiação & Encarregado de Educação</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Nome do Pai</label>
                    <input
                      type="text"
                      value={nomePai}
                      onChange={(e) => setNomePai(e.target.value)}
                      placeholder="Ex: Afonso Ndilu"
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Nome da Mãe</label>
                    <input
                      type="text"
                      value={nomeMae}
                      onChange={(e) => setNomeMae(e.target.value)}
                      placeholder="Ex: Maria António Ndilu"
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Nome do Encarregado de Educação *</label>
                    <input
                      type="text"
                      required
                      value={nomeEncarregado}
                      onChange={(e) => setNomeEncarregado(e.target.value)}
                      placeholder="Ex: Afonso Ndilu"
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Grau de Parentesco</label>
                    <select
                      value={encarregadoParentesco}
                      onChange={(e) => setEncarregadoParentesco(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="Pai">Pai</option>
                      <option value="Mãe">Mãe</option>
                      <option value="Tio(a)">Tio(a)</option>
                      <option value="Avô(ó)">Avô(ó)</option>
                      <option value="Irmão(ã)">Irmão(ã)</option>
                      <option value="Tutor Legal">Tutor Legal</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Telefone do Encarregado *</label>
                    <input
                      type="text"
                      required
                      value={telefoneEncarregado}
                      onChange={(e) => setTelefoneEncarregado(e.target.value)}
                      placeholder="+244 923 000 000"
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-mono"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Email do Encarregado (opcional)</label>
                    <input
                      type="email"
                      value={encarregadoEmail}
                      onChange={(e) => setEncarregadoEmail(e.target.value)}
                      placeholder="encarregado@exemplo.com"
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="font-semibold text-gray-700 block mb-1">Endereço Residencial / Bairro</label>
                    <input
                      type="text"
                      value={endereco}
                      onChange={(e) => setEndereco(e.target.value)}
                      placeholder="Ex: Rua Direita do Zaire, Casa 45, Luanda"
                      className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 4. DADOS MÉDICOS E DE SAÚDE DO ESTUDANTE */}
              <div className="bg-red-50/50 p-4 rounded-xl border border-red-200 space-y-3">
                <h4 className="font-bold text-red-950 text-sm mb-2 border-b border-red-200 pb-1 flex items-center space-x-2">
                  <HeartPulse className="h-4 w-4 text-red-600" />
                  <span>4. Ficha Médica e Dados de Saúde do Estudante</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Grupo Sanguíneo</label>
                    <select
                      value={grupoSanguineo}
                      onChange={(e) => setGrupoSanguineo(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-md font-bold text-red-700 bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    >
                      <option value="O+">O+ (Dador Universal O Positivo)</option>
                      <option value="O-">O- (O Negativo)</option>
                      <option value="A+">A+ (A Positivo)</option>
                      <option value="A-">A- (A Negativo)</option>
                      <option value="B+">B+ (B Positivo)</option>
                      <option value="B-">B- (B Negativo)</option>
                      <option value="AB+">AB+ (Recetor Universal AB Positivo)</option>
                      <option value="AB-">AB- (AB Negativo)</option>
                      <option value="Não Sabido">Não Sabido / A Testar</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Alergias Conhecidas</label>
                    <input
                      type="text"
                      value={alergias}
                      onChange={(e) => setAlergias(e.target.value)}
                      placeholder="Ex: Penicilina, Pólen, Amendoim, Nenhuma"
                      className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Doenças Crónicas / Cuidados Médicos</label>
                    <input
                      type="text"
                      value={doencasCronicas}
                      onChange={(e) => setDoencasCronicas(e.target.value)}
                      placeholder="Ex: Asma, Diabetes, Epilepsia, Nenhuma"
                      className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Necessidades Especiais / Condição</label>
                    <input
                      type="text"
                      value={condicaoEspecial}
                      onChange={(e) => setCondicaoEspecial(e.target.value)}
                      placeholder="Ex: Baixa Visão, Auditiva, Nenhuma"
                      className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Contacto de Emergência (Nome)</label>
                    <input
                      type="text"
                      value={contactoEmergenciaNome}
                      onChange={(e) => setContactoEmergenciaNome(e.target.value)}
                      placeholder="Ex: Mãe, Tio, Avô"
                      className="w-full p-2 border border-gray-300 rounded-md bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-gray-700 block mb-1">Contacto de Emergência (Telefone)</label>
                    <input
                      type="text"
                      value={contactoEmergenciaTelefone}
                      onChange={(e) => setContactoEmergenciaTelefone(e.target.value)}
                      placeholder="+244 923 000 000"
                      className="w-full p-2 border border-gray-300 rounded-md font-mono bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-3 pt-1">
                    <label className="flex items-center space-x-2 text-xs font-semibold text-gray-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={restricaoEducacaoFisica}
                        onChange={(e) => setRestricaoEducacaoFisica(e.target.checked)}
                        className="h-4 w-4 text-red-600 rounded"
                      />
                      <span>Dispensa / Restrição Médica de Prática em Educação Física (Requer Atestado)</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-gray-200">
                {editingAluno && (
                  <button
                    type="button"
                    onClick={() =>
                      setFichaMatriculaModalData({
                        aluno: editingAluno,
                        tipoAto: editingAluno.tipoUltimoAtoMatricula || 'Matricula'
                      })
                    }
                    className="px-3.5 py-2 text-xs font-bold text-teal-900 bg-teal-50 border border-teal-300 rounded-lg hover:bg-teal-100 inline-flex items-center space-x-1.5 cursor-pointer mr-auto"
                  >
                    <Download className="h-3.5 w-3.5 text-teal-700" />
                    <span>Baixar Ficha (PDF)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEmitirReciboAoSalvarMatricula(false);
                    setShowAlunoModal(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  onClick={() => setEmitirReciboAoSalvarMatricula(true)}
                  className="px-4 py-2 text-xs font-bold text-emerald-900 bg-emerald-100 border border-emerald-400 rounded-lg hover:bg-emerald-200 shadow-2xs inline-flex items-center space-x-1.5 cursor-pointer"
                >
                  <Receipt className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Salvar e Emitir Recibo ({recibosMatriculaPorFolha} por A4)</span>
                </button>
                <button
                  type="submit"
                  onClick={() => setEmitirReciboAoSalvarMatricula(false)}
                  className="px-5 py-2 text-xs font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 shadow-sm cursor-pointer"
                >
                  Salvar Ficha de Matrícula
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DE MATRÍCULA (RENOVAÇÃO DE ALUNOS JÁ NO SISTEMA)     */}
      {/* ========================================================================= */}
      {showConfirmacaoModal && (
        <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 border-2 border-emerald-600 shadow-2xl space-y-4 my-8 max-h-[92vh] overflow-y-auto">
            <div className="border-b pb-3 border-gray-200 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-emerald-100 text-emerald-800 rounded-lg">
                  <FileCheck2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900">
                    Confirmação de Matrícula (Renovação Oficial)
                  </h3>
                  <p className="text-xs text-gray-500">
                    Individual ou automática por turma do ano passado (aprovados avançam, reprovados/desistentes mantêm a classe, ordenados por menor idade conforme vagas).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowConfirmacaoModal(false)}
                className="text-gray-400 hover:text-gray-600 font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Alternador de Modo: Individual vs Automática por Turma */}
            <div className="flex flex-wrap gap-2 bg-gray-100 p-1.5 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setConfirmModo('individual');
                  setErroConfirmacaoModal(null);
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  confirmModo === 'individual'
                    ? 'bg-white text-emerald-800 shadow-xs border border-emerald-200'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Confirmação Individual
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmModo('automatica_turma');
                  setErroConfirmacaoModal(null);
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  confirmModo === 'automatica_turma'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Confirmação Automática por Turma (Menor Idade & Vagas)
              </button>
            </div>

            {erroConfirmacaoModal && (
              <div className="p-3 bg-red-50 border border-red-300 text-red-900 rounded-xl text-xs font-bold flex items-center justify-between gap-2">
                <span>{erroConfirmacaoModal}</span>
                <button
                  type="button"
                  onClick={() => setErroConfirmacaoModal(null)}
                  className="text-red-700 hover:text-red-950 font-black px-1"
                >
                  ✕
                </button>
              </div>
            )}

            {confirmModo === 'automatica_turma' ? (
              <div className="space-y-4 text-xs">
                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Ano Letivo de Origem (Ano Passado)
                    </label>
                    <select
                      value={autoAnoOrigem}
                      onChange={e => {
                        const novoAno = e.target.value;
                        setAutoAnoOrigem(novoAno);
                        const matchT = turmasOriginais.find(t => !novoAno || t.anoLectivo === novoAno);
                        setAutoTurmaOrigemId(matchT?.id || '');
                        setAutoOverridesTurma({});
                      }}
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white font-bold"
                    >
                      <option value="">Todos os Anos</option>
                      {anosOrigemAutoConfirmacao.map(ano => (
                        <option key={`auto-orig-${ano}`} value={ano}>
                          Ano {ano}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Turma do Ano Passado *
                    </label>
                    <select
                      value={autoTurmaOrigemId}
                      onChange={e => {
                        setAutoTurmaOrigemId(e.target.value);
                        setAutoOverridesTurma({});
                      }}
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white font-bold"
                    >
                      {turmasOrigemAutoConfirmacao.length === 0 ? (
                        <option value="">Nenhuma turma encontrada</option>
                      ) : (
                        turmasOrigemAutoConfirmacao.map(t => {
                          const qtd = alunosOriginais.filter(
                            a =>
                              a.turmaId === t.id &&
                              a.estado !== 'Transferido' &&
                              (!autoAnoOrigem || (a.anoLectivo || a.anoMatricula) === autoAnoOrigem)
                          ).length;
                          return (
                            <option key={`auto-t-orig-${t.id}`} value={t.id}>
                              {t.nome} ({t.classe} • {t.turno}) — {qtd} aluno(s)
                            </option>
                          );
                        })
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Ano Letivo de Destino (Novo Ano) *
                    </label>
                    <select
                      value={autoAnoDestino}
                      onChange={e => {
                        setAutoAnoDestino(e.target.value);
                        setAutoOverridesTurma({});
                      }}
                      className="w-full p-2 border border-emerald-400 rounded-lg bg-white font-bold text-emerald-950"
                    >
                      {anosLectivosDisponiveis.map(ano => (
                        <option key={`auto-dest-${ano}`} value={ano}>
                          Ano {ano} {ano === escola.anoLectivoActivo ? '(Ativo)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Resumo do Plano */}
                {(() => {
                  const totalEleg = planoConfirmacaoAutomatica.length;
                  const alocados = planoConfirmacaoAutomatica.filter(i => !i.finalistaConcluinte && i.turmaDestino).length;
                  const semVaga = planoConfirmacaoAutomatica.filter(i => i.semVaga).length;
                  const aprovados = planoConfirmacaoAutomatica.filter(i => i.avaliacao.situacao === 'Aprovado').length;
                  const repetentes = planoConfirmacaoAutomatica.filter(
                    i => i.avaliacao.situacao === 'Reprovado' || i.avaliacao.situacao === 'Desistente'
                  ).length;

                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                        <span className="text-[10px] font-bold text-slate-500 uppercase block">Elegíveis</span>
                        <strong className="text-base font-black text-slate-900">{totalEleg}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                        <span className="text-[10px] font-bold text-emerald-700 uppercase block">Aprovados</span>
                        <strong className="text-base font-black text-emerald-900">{aprovados}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-center">
                        <span className="text-[10px] font-bold text-amber-700 uppercase block">Repetentes</span>
                        <strong className="text-base font-black text-amber-900">{repetentes}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-center">
                        <span className="text-[10px] font-bold text-blue-700 uppercase block">Com Vaga</span>
                        <strong className="text-base font-black text-blue-900">{alocados}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-center">
                        <span className="text-[10px] font-bold text-rose-700 uppercase block">Sem Vaga</span>
                        <strong className="text-base font-black text-rose-900">{semVaga}</strong>
                      </div>
                    </div>
                  );
                })()}

                {/* Tabela de Pré-Visualização Ordenada por Menor Idade */}
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="max-h-72 overflow-y-auto overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-gray-100 text-gray-800 font-black uppercase text-[10px] sticky top-0 border-b border-gray-200">
                        <tr>
                          <th className="p-2 w-8 text-center">#</th>
                          <th className="p-2">Estudante (Menor Idade → Maior)</th>
                          <th className="p-2">Idade / Nasc.</th>
                          <th className="p-2">Situação</th>
                          <th className="p-2">Progressão</th>
                          <th className="p-2">Turma Destino ({autoAnoDestino || 'Ativo'})</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {planoConfirmacaoAutomatica.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-gray-500 font-semibold">
                              Nenhum estudante encontrado na turma selecionada para confirmar.
                            </td>
                          </tr>
                        ) : (
                          planoConfirmacaoAutomatica.map((item, idx) => {
                            const turmasCompativeis = turmasDestinoAutoConfirmacao.filter(
                              t => normalizarClasse(t.classe) === item.classeDestino
                            );
                            const badgeSit =
                              item.avaliacao.situacao === 'Aprovado'
                                ? 'bg-emerald-100 text-emerald-900'
                                : item.avaliacao.situacao === 'Reprovado'
                                ? 'bg-rose-100 text-rose-900'
                                : item.avaliacao.situacao === 'Desistente'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-blue-100 text-blue-900';

                            return (
                              <tr key={`auto-row-${item.aluno.id}`} className="hover:bg-gray-50">
                                <td className="p-2 text-center font-mono font-bold text-gray-500">{idx + 1}</td>
                                <td className="p-2 font-bold text-gray-900">
                                  <div>{item.aluno.nomeCompleto}</div>
                                  <div className="text-[10px] font-mono text-gray-500">{item.aluno.codigoMatricula}</div>
                                </td>
                                <td className="p-2 whitespace-nowrap">
                                  <span className="font-bold text-gray-800">{item.idadeLabel}</span>
                                  <span className="block text-[9.5px] text-gray-500">
                                    {item.aluno.dataNascimento ? formatarDataAngolana(item.aluno.dataNascimento) : '—'}
                                  </span>
                                </td>
                                <td className="p-2">
                                  <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${badgeSit}`}>
                                    {item.avaliacao.situacao}
                                  </span>
                                </td>
                                <td className="p-2 font-bold whitespace-nowrap">
                                  {item.avaliacao.classeAnterior} → {item.classeDestino}
                                </td>
                                <td className="p-2 min-w-[180px]">
                                  {item.finalistaConcluinte ? (
                                    <span className="px-2 py-0.5 bg-purple-100 text-purple-900 rounded font-bold text-[10px]">
                                      Concluinte de Ciclo
                                    </span>
                                  ) : (
                                    <select
                                      value={autoOverridesTurma[item.aluno.id] || item.turmaDestino?.id || ''}
                                      onChange={e =>
                                        setAutoOverridesTurma(prev => ({
                                          ...prev,
                                          [item.aluno.id]: e.target.value
                                        }))
                                      }
                                      className={`w-full p-1.5 border rounded font-bold text-[11px] ${
                                        item.semVaga && !autoOverridesTurma[item.aluno.id]
                                          ? 'border-rose-400 bg-rose-50 text-rose-900'
                                          : 'border-emerald-300 bg-emerald-50/40 text-emerald-950'
                                      }`}
                                    >
                                      <option value="">Sem vaga / Não alocar</option>
                                      {turmasCompativeis.map(td => {
                                        const occ = calcularOcupacaoTurma(td);
                                        return (
                                          <option key={`auto-opt-${item.aluno.id}-${td.id}`} value={td.id}>
                                            {td.nome} ({td.turno}) • {occ.ocupadas}/{occ.capacidade} ({occ.livres} livres)
                                          </option>
                                        );
                                      })}
                                    </select>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={() => setShowConfirmacaoModal(false)}
                    className="px-4 py-2 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={planoConfirmacaoAutomatica.filter(i => !i.finalistaConcluinte && i.turmaDestino).length === 0}
                    onClick={handleExecutarConfirmacaoAutomatica}
                    className="px-6 py-2 text-xs font-black text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg shadow-sm flex items-center space-x-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      Confirmar Lote ({planoConfirmacaoAutomatica.filter(i => !i.finalistaConcluinte && i.turmaDestino).length} Alunos) & Emitir Recibos ({recibosMatriculaPorFolha}/A4)
                    </span>
                  </button>
                </div>
              </div>
            ) : (
            <>
            {/* 1. Pesquisa por Nome ou Classe do Ano Letivo Passado */}
            <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-bold text-gray-700 mb-1">
                    Pesquisar Aluno (Nome / Matrícula / BI)
                  </label>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={confirmSearchTerm}
                      onChange={(e) => {
                        const novoTermo = e.target.value;
                        setConfirmSearchTerm(novoTermo);
                      }}
                      placeholder="Nome ou classe passada..."
                      className="w-full pl-8 pr-2 py-2 text-xs border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-700 mb-1">
                    Classe do Ano Passado
                  </label>
                  <select
                    value={confirmFiltroClasseAnterior}
                    onChange={(e) => setConfirmFiltroClasseAnterior(e.target.value)}
                    className="w-full p-2 text-xs font-semibold border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  >
                    <option value="TODAS">Todas as Classes ({alunos.length})</option>
                    {classesAnterioresComAlunos.map(cls => (
                      <option key={`conf-filt-cls-${cls}`} value={cls}>
                        {cls === 'Iniciação' ? 'Iniciação' : `${cls} Classe`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-700 mb-1">
                    Ano Letivo de Origem
                  </label>
                  <select
                    value={confirmFiltroAnoAnterior}
                    onChange={(e) => setConfirmFiltroAnoAnterior(e.target.value)}
                    className="w-full p-2 text-xs font-semibold border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  >
                    <option value="ANTERIORES">Apenas Anos Letivos Anteriores</option>
                    <option value="TODOS">Todos os Anos Letivos</option>
                    {anosAnterioresDisponiveisConfirmacao.map(ano => (
                      <option key={`conf-orig-ano-${ano}`} value={ano}>
                        Ano {ano}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-gray-800">
                    Selecionar Aluno ({alunosElegiveisConfirmacao.length} encontrado{alunosElegiveisConfirmacao.length === 1 ? '' : 's'}) *
                  </label>
                </div>
                <select
                  value={confirmAlunoId}
                  onChange={(e) => handleSelectAlunoConfirmacao(e.target.value)}
                  className="w-full p-2.5 text-xs font-bold bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                >
                  {alunosElegiveisConfirmacao.length === 0 ? (
                    <option value="">Nenhum aluno corresponde aos filtros — ajuste a pesquisa ou mude para Todos os Anos</option>
                  ) : (
                    alunosElegiveisConfirmacao.map(al => {
                      const t = turmas.find(tm => tm.id === al.turmaId);
                      const av = mapaAvaliacaoConfirmacao.get(al.id);
                      const rotuloSituacao =
                        av?.situacao === 'Aprovado'
                          ? `Aprovou → ${av.classeSugerida}`
                          : av?.situacao === 'Reprovado'
                          ? `Reprovou → Mantém ${av.classeAnterior}`
                          : av?.situacao === 'Desistente'
                          ? `Desistiu → Mantém ${av.classeAnterior}`
                          : `Sugerida ${av?.classeSugerida || ''}`;
                      return (
                        <option key={al.id} value={al.id}>
                          {al.nomeCompleto} • {al.codigoMatricula} | {al.classeId || t?.classe || ''} ({t?.nome || 'S/T'} • {al.anoLectivo || al.anoMatricula || t?.anoLectivo || '—'}) [{rotuloSituacao}]
                        </option>
                      );
                    })
                  )}
                </select>
              </div>
            </div>

            {/* 2. Cartão de Identificação + Diagnóstico Automático de Progressão do Ano Passado */}
            {(() => {
              const al = alunos.find(a => a.id === confirmAlunoId);
              if (!al) return null;
              const tAtual = turmas.find(tm => tm.id === al.turmaId);
              const av = confirmAvaliacao || mapaAvaliacaoConfirmacao.get(al.id);

              const badgeBg =
                av?.situacao === 'Aprovado'
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                  : av?.situacao === 'Reprovado'
                  ? 'bg-rose-50 border-rose-400 text-rose-950'
                  : av?.situacao === 'Desistente'
                  ? 'bg-amber-50 border-amber-400 text-amber-950'
                  : 'bg-blue-50 border-blue-300 text-blue-950';

              return (
                <div className="space-y-2.5">
                  <div className="p-3 bg-emerald-50/50 border border-emerald-200 rounded-xl flex items-center space-x-3 text-xs">
                    {al.fotoUrl && al.fotoUrl.trim() !== '' ? (
                      <img
                        src={al.fotoUrl}
                        alt={al.nomeCompleto}
                        className="h-14 w-14 rounded-lg object-cover border-2 border-emerald-600 shrink-0"
                      />
                    ) : (
                      <div className="h-14 w-14 rounded-lg bg-emerald-100 border-2 border-emerald-600 flex items-center justify-center font-bold text-emerald-800 text-xs shrink-0">
                        {al.nomeCompleto.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <h4 className="font-black text-gray-900 truncate">{al.nomeCompleto}</h4>
                      <p className="text-gray-600">
                        Doc.: <strong className="font-mono">{podeVerDocIdentAluno ? (al.numeroDocumento || al.numeroBI || '—') : '*** Protegido ***'}</strong> • Gênero: <strong>{al.genero === 'M' ? 'Masculino' : 'Feminino'}</strong>
                      </p>
                      <p className="text-gray-600">
                        Enc.: {al.nomeEncarregado || al.encarregadoNome || '—'} ({podeVerContactoAluno ? (al.telefoneEncarregado || al.telefone || '—') : '*** Protegido ***'})
                      </p>
                      <span className="inline-block text-[10px] font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded">
                        Enquadramento Anterior ({al.anoLectivo || al.anoMatricula || tAtual?.anoLectivo || '—'}): {al.classeId || tAtual?.classe} • {tAtual?.nome || 'Sem Turma'} ({tAtual?.turno || 'Manhã'}) • Estado: {al.estado}
                      </span>
                    </div>
                  </div>

                  {av && (
                    <div className={`p-3 rounded-xl border-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${badgeBg}`}>
                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className="font-black uppercase tracking-wide text-[11px]">
                            {av.situacao === 'Aprovado'
                              ? 'Aprovado no Ano Passado — Transita para Classe Superior'
                              : av.situacao === 'Reprovado'
                              ? 'Reprovado no Ano Passado — Continua na Classe Anterior'
                              : av.situacao === 'Desistente'
                              ? 'Desistente no Ano Passado — Continua na Classe Anterior'
                              : 'Avaliação de Progressão'}
                          </span>
                          {av.mediaCalculada !== null && (
                            <span className="px-2 py-0.5 bg-white/80 border border-current/20 rounded font-mono font-bold text-[10px]">
                              Média: {av.mediaCalculada.toFixed(1)}/{av.escalaMaxima}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-medium">{av.motivo}</p>
                      </div>
                      <div className="shrink-0 text-right bg-white/80 px-3 py-1.5 rounded-lg border border-current/20">
                        <span className="text-[9.5px] uppercase font-bold block opacity-75">Progressão Definida</span>
                        <strong className="text-xs font-black">
                          {av.classeAnterior} → {av.classeSugerida}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 3. Campos do Ano Letivo Ativo: Ano, Classe, Turma, Turno, Curso, Matrícula */}
            <form onSubmit={handleExecutarConfirmacao} className="space-y-4 pt-2 border-t border-gray-100 text-xs">
              <div className="bg-white p-3.5 border border-emerald-300 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase text-emerald-900">
                    Enquadramento no Ano Letivo de Destino ({anoConfirmacaoEfetivo || 'Ativo'})
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {turmasAnoConfirmacao.length} turma(s) • {classesComTurmasNoAnoDestino.length} classe(s) • {turnosAnoConfirmacao.length} turno(s) no ano ativo
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Ano Lectivo Ativo / Destino *</label>
                    <select
                      value={confirmAnoLectivo}
                      onChange={(e) => {
                        const novoAno = e.target.value;
                        setConfirmAnoLectivo(novoAno);
                        if (confirmAlunoId) {
                          handleSelectAlunoConfirmacao(confirmAlunoId, novoAno);
                        }
                      }}
                      className="w-full p-2 border border-emerald-400 rounded-lg font-bold bg-emerald-50/50 text-emerald-950 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    >
                      {anosLectivosDisponiveis.length === 0 ? (
                        <option value="">Sem ano letivo cadastrado</option>
                      ) : (
                        anosLectivosDisponiveis.map((ano: string) => (
                          <option key={`conf-ano-${ano}`} value={ano}>
                            Ano {ano} {ano === escola.anoLectivoActivo ? '(Ativo)' : ''}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Classe a Confirmar *</label>
                    <select
                      value={confirmClasse}
                      onChange={(e) => {
                        const novaClasse = e.target.value;
                        setConfirmClasse(novaClasse);
                        const turmasCls = getTurmasPorClasse(turmasAnoConfirmacao, novaClasse);
                        const tNova = turmasCls[0];
                        setConfirmTurmaId(tNova?.id || '');
                        if (tNova?.turno) setConfirmTurno(tNova.turno);
                        if (isSegundoCiclo(novaClasse)) {
                          setConfirmCurso(tNova?.curso || cursosAnoConfirmacao[0] || '');
                        } else {
                          setConfirmCurso('');
                        }
                      }}
                      className="w-full p-2 border border-gray-300 rounded-lg font-bold bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    >
                      {classesConfirmacaoDisponiveis.map(c => {
                        const qtdTurmas = getTurmasPorClasse(turmasAnoConfirmacao, c).length;
                        return (
                          <option key={c} value={c}>
                            {c === 'Iniciação' ? 'Iniciação' : `${c} Classe`}
                            {qtdTurmas > 0 ? ` (${qtdTurmas} turma${qtdTurmas > 1 ? 's' : ''})` : ' (sem turma no ano ativo)'}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Turma do Ano Letivo Ativo *
                    </label>
                    <select
                      value={confirmTurmaId}
                      onChange={(e) => {
                        setConfirmTurmaId(e.target.value);
                        const tSel = turmasAnoConfirmacao.find(t => t.id === e.target.value) || turmas.find(t => t.id === e.target.value);
                        if (tSel?.turno) setConfirmTurno(tSel.turno);
                        if (isSegundoCiclo(confirmClasse) && tSel?.curso) {
                          setConfirmCurso(tSel.curso);
                        }
                      }}
                      className="w-full p-2 border border-gray-300 rounded-lg font-bold bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    >
                      {(() => {
                        const turmasDaClasse = getTurmasPorClasse(turmasAnoConfirmacao, confirmClasse);
                        if (turmasDaClasse.length === 0) {
                          return (
                            <option value="">
                              Nenhuma turma criada para {confirmClasse} em {anoConfirmacaoEfetivo}
                            </option>
                          );
                        }
                        return turmasDaClasse.map((t: Turma) => {
                          const occ = calcularOcupacaoTurma(t, confirmAlunoId);
                          return (
                            <option key={t.id} value={t.id}>
                              {t.nome} ({t.turno} • {occ.ocupadas}/{occ.capacidade} • {occ.lotada ? 'LOTADA' : `${occ.livres} vagas`}{isSegundoCiclo(t.classe) && t.curso ? ` • ${t.curso}` : ''})
                            </option>
                          );
                        });
                      })()}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Turno (Ano Ativo) *</label>
                    <select
                      value={confirmTurno}
                      onChange={(e) => {
                        const novoTurno = e.target.value;
                        setConfirmTurno(novoTurno);
                        const match = getTurmasPorClasse(turmasAnoConfirmacao, confirmClasse).find(
                          t => t.turno === novoTurno && (!isSegundoCiclo(confirmClasse) || !confirmCurso || t.curso === confirmCurso)
                        );
                        if (match) setConfirmTurmaId(match.id);
                      }}
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white font-semibold focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    >
                      {turnosAnoConfirmacao.map(tr => (
                        <option key={`conf-turno-${tr}`} value={tr}>
                          {tr}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isSegundoCiclo(confirmClasse) && (
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Curso (IIº Ciclo — Ano Ativo) *</label>
                      <select
                        value={confirmCurso}
                        onChange={(e) => {
                          const novoCurso = e.target.value;
                          setConfirmCurso(novoCurso);
                          const match = getTurmasPorClasse(turmasAnoConfirmacao, confirmClasse).find(
                            t => t.curso === novoCurso
                          );
                          if (match) {
                            setConfirmTurmaId(match.id);
                            if (match.turno) setConfirmTurno(match.turno);
                          }
                        }}
                        className="w-full p-2 border border-purple-300 rounded-lg bg-purple-50/40 font-semibold text-purple-950 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                      >
                        <option value="">Selecionar Curso...</option>
                        {cursosAnoConfirmacao.map(cur => (
                          <option key={`conf-curso-${cur}`} value={cur}>
                            {cur}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className={isSegundoCiclo(confirmClasse) ? '' : 'sm:col-span-2'}>
                    <label className="block font-bold text-gray-800 mb-1">
                      N.º de Matrícula (Ano Letivo {anoConfirmacaoEfetivo}) *
                    </label>
                    <input
                      type="text"
                      required
                      value={confirmCodigoMatricula}
                      onChange={(e) => setConfirmCodigoMatricula(e.target.value)}
                      placeholder="Ex: 2026/MED-8910"
                      className="w-full p-2 border-2 border-emerald-500 bg-emerald-50 font-mono font-black text-xs text-emerald-950 rounded-lg focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowConfirmacaoModal(false);
                      setReceiptSheetInitialSlots(undefined);
                      setShowReceiptSheetModal(true);
                    }}
                    className="px-3.5 py-2 text-xs font-bold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg inline-flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    <span>Emitir {recibosMatriculaPorFolha} Recibo(s) numa Folha A4</span>
                  </button>
                  {confirmAlunoId && (
                    <button
                      type="button"
                      onClick={() => {
                        const alSel = alunos.find(a => a.id === confirmAlunoId);
                        if (alSel) {
                          setFichaMatriculaModalData({
                            aluno: {
                              ...alSel,
                              classeId: confirmClasse || alSel.classeId,
                              anoLectivo: confirmAnoLectivo || alSel.anoLectivo
                            },
                            tipoAto: 'Confirmacao',
                            classeAnterior: alSel.classeId
                          });
                        }
                      }}
                      className="px-3.5 py-2 text-xs font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Baixar Ficha Confirmação (PDF)</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setShowConfirmacaoModal(false)}
                    className="px-4 py-2 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!confirmAlunoId}
                    className="px-6 py-2 text-xs font-black text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg shadow-sm flex items-center space-x-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Gravar Confirmação & Gerar Recibo ({recibosMatriculaPorFolha}/A4)</span>
                  </button>
                </div>
              </div>
            </form>
            </>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DE RECIBOS DE MATRÍCULA E CONFIRMAÇÃO (3 POR FOLHA A4)              */}
      {/* ========================================================================= */}
      <EnrollmentReceiptSheetModal
        isOpen={showReceiptSheetModal}
        onClose={() => setShowReceiptSheetModal(false)}
        escola={escola}
        alunos={alunos}
        turmas={turmas}
        currentUser={currentUser}
        initialSlots={receiptSheetInitialSlots}
      />

      <StudentEnrollmentFormPdfModal
        isOpen={Boolean(fichaMatriculaModalData)}
        onClose={() => setFichaMatriculaModalData(null)}
        escola={escola}
        aluno={fichaMatriculaModalData?.aluno || null}
        turmas={turmas}
        currentUser={currentUser}
        tipoAto={fichaMatriculaModalData?.tipoAto}
        classeAnterior={fichaMatriculaModalData?.classeAnterior}
      />

      {/* Modal Histórico Escolar Completo: Notas Finais de Cada Disciplina em Cada Classe */}
      {showHistoricoModal && historicoAluno && historicoCompleto && (
        <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 border-2 border-green-600 shadow-2xl space-y-5 my-8 max-h-[92vh] overflow-y-auto">
            {/* Header Modal */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3 border-gray-200">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-green-100 text-green-700 rounded-xl">
                  <BookOpen className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900">Histórico Escolar Oficial de Notas Finais</h3>
                  <p className="text-xs text-gray-500">
                    Notas finais de cada disciplina em cada classe do ciclo escolar • Conforme Normas do MED
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-gray-900 block">{historicoAluno.nomeCompleto}</span>
                <span className="text-[11px] font-mono text-gray-500">{historicoAluno.codigoMatricula}</span>
              </div>
            </div>

            {/* SELETOR DE CLASSES / ABAS */}
            <div className="flex flex-wrap items-center gap-2 border-b pb-2 border-gray-200">
              {historicoCompleto.classes.map((classeItem, idx) => (
                <button
                  key={idx}
                  onClick={() => setClasseAtivaIdx(idx)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
                    classeAtivaIdx === idx
                      ? 'bg-green-700 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Award className="h-3.5 w-3.5" />
                  <span>{classeItem.classe} Classe ({classeItem.anoLectivo})</span>
                </button>
              ))}

              {podeEditarHistoricoNotas && (
                <>
                  <button
                    type="button"
                    onClick={handleInicializarEnsinoPrimario}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 inline-flex items-center space-x-1 cursor-pointer"
                    title="Adiciona automaticamente as classes de 1ª à 6ª Classe (Ensino Primário, escala 0–10)"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Gerar 1ª à 6ª Classe (Primário)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowAddClasseForm(!showAddClasseForm)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-green-800 bg-green-50 hover:bg-green-100 border border-green-300 inline-flex items-center space-x-1 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Adicionar Nova Classe</span>
                  </button>
                </>
              )}
            </div>

            {/* FORMULÁRIO PARA ADICIONAR NOVA CLASSE */}
            {showAddClasseForm && (
              <form onSubmit={handleCriarNovaClasse} className="p-4 bg-green-50 border border-green-300 rounded-xl space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-green-900">Adicionar Nova Classe ao Histórico Escolar (1ª à 13ª Classe)</h4>
                  <button 
                    type="button" 
                    onClick={() => setShowAddClasseForm(false)} 
                    className="text-gray-500 hover:text-gray-700 font-bold"
                  >
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-0.5">Classe</label>
                    <select
                      value={novaClasseNome}
                      onChange={(e) => setNovaClasseNome(e.target.value)}
                      className="w-full p-2 border rounded-md bg-white font-bold"
                    >
                      {TODAS_CLASSES_HISTORICO.map(cls => (
                        <option key={`add-cls-mod-${cls}`} value={cls}>
                          {cls === 'Iniciação' ? 'Iniciação (0–10)' : `${cls} Classe (${['1ª','2ª','3ª','4ª','5ª','6ª'].includes(cls) ? 'Primário 0–10' : 'Secundário 0–20'})`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-0.5">Ano Letivo</label>
                    <input
                      type="text"
                      required
                      value={novaClasseAno}
                      onChange={(e) => setNovaClasseAno(e.target.value)}
                      placeholder="Ex: 2023/2024"
                      className="w-full p-2 border rounded-md bg-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-0.5">Escola de Origem</label>
                    <input
                      type="text"
                      required
                      value={novaClasseEscola}
                      onChange={(e) => setNovaClasseEscola(e.target.value)}
                      placeholder="Ex: Complexo Escolar nº 151"
                      className="w-full p-2 border rounded-md bg-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddClasseForm(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-300 rounded hover:bg-gray-100"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-bold text-white bg-green-700 rounded hover:bg-green-800"
                  >
                    Confirmar e Iniciar Lançamentos
                  </button>
                </div>
              </form>
            )}

            {/* DETALHES DA CLASSE SELECIONADA */}
            {historicoCompleto.classes[classeAtivaIdx] && (() => {
              const classeAtual = historicoCompleto.classes[classeAtivaIdx];
              const escalaInfo = obterInformacaoEscala(classeAtual.classe);

              return (
                <div className="space-y-4">
                  {/* Cabeçalho da Classe e Indicadores de Escala */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl gap-3">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-base font-black text-slate-900">
                          {classeAtual.classe} Classe ({classeAtual.anoLectivo})
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          escalaInfo.ehPrimario
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-blue-100 text-blue-900 border border-blue-300'
                        }`}>
                          {escalaInfo.rotuloEscala}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Estabelecimento de Origem: <strong>{classeAtual.escolaOrigem || 'Não especificado'}</strong> •
                        Nota Mínima Positiva: <strong className="text-emerald-700">{escalaInfo.notaAprovacao}.0 Valores</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-right px-3 py-1 bg-white rounded-lg border border-slate-200 shadow-2xs">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-semibold">Média Geral da Classe:</span>
                        <span className={`text-sm font-black px-2 py-0.5 rounded ${
                          (classeAtual.mediaGeralClasse || 0) >= escalaInfo.notaAprovacao
                            ? 'text-emerald-700 bg-emerald-50'
                            : 'text-red-700 bg-red-50'
                        }`}>
                          {classeAtual.mediaGeralClasse ?? escalaInfo.notaAprovacao} / {escalaInfo.escalaMaxima}
                        </span>
                      </div>

                      {podeEditarHistoricoNotas && (
                        <button
                          type="button"
                          onClick={handleCarregarCurriculoPadrao}
                          className="px-3 py-1.5 text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-300 rounded-lg shadow-2xs transition-colors flex items-center space-x-1 cursor-pointer"
                          title="Preencher automaticamente todas as disciplinas curriculares oficiais desta classe no plano curricular"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-blue-700" />
                          <span>Carregar Matriz Completa</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleExportarHistoricoExcel}
                        className="px-3 py-1.5 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg shadow-2xs transition-colors flex items-center space-x-1 cursor-pointer"
                        title="Descarregar histórico escolar de todas as classes em Excel (.xlsx)"
                      >
                        <FileText className="h-3.5 w-3.5 text-emerald-700" />
                        <span>Excel (.xlsx)</span>
                      </button>

                      {podeEditarHistoricoNotas && (
                        <button
                          type="button"
                          onClick={() => handleRemoverClasse(classeAtivaIdx)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg border border-red-200 transition-colors"
                          title="Eliminar esta classe do histórico"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* SUB-NAVEGAÇÃO DAS DIMENSÕES DO HISTÓRICO ESCOLAR (REQUISITO EXPLÍCITO DO PROMPT) */}
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-gray-200 pb-2">
                    <button
                      type="button"
                      onClick={() => setSubAbaHistorico('notas')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                        subAbaHistorico === 'notas'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Notas Curriculares ({classeAtual.notasDisciplinas.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubAbaHistorico('ocorrencias')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                        subAbaHistorico === 'ocorrencias'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Acontecimentos & Ocorrências ({classeAtual.ocorrencias?.length || 0})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSubAbaHistorico('faltas');
                        setFormFaltasJust(classeAtual.faltas?.faltasJustificadas || 0);
                        setFormFaltasInjust(classeAtual.faltas?.faltasInjustificadas || 0);
                        setFormFaltasObs(classeAtual.faltas?.observacao || '');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                        subAbaHistorico === 'faltas'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Faltas & Assiduidade ({(classeAtual.faltas?.faltasJustificadas || 0) + (classeAtual.faltas?.faltasInjustificadas || 0)} faltas)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSubAbaHistorico('dividas');
                        setFormDividaStatus(classeAtual.dividas?.status || 'Regularizado');
                        setFormDividaTotal(classeAtual.dividas?.totalDividaAKZ || 0);
                        setFormDividaPago(classeAtual.dividas?.totalPagoAKZ || 120000);
                        setFormDividaObs(classeAtual.dividas?.observacoes || '');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                        subAbaHistorico === 'dividas'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Dívidas & Encargos ({classeAtual.dividas?.status || 'Regularizado'})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubAbaHistorico('resumo')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                        subAbaHistorico === 'resumo'
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>Resumo Multianual Integrado</span>
                    </button>
                  </div>

                  {/* 1. ABA NOTAS CURRICULARES */}
                  {subAbaHistorico === 'notas' && (
                    <div className="space-y-4">
                      {/* Informação Rápida de Usabilidade */}
                      <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-blue-900 flex items-center justify-between">
                        <span className="flex items-center space-x-1.5">
                          <CheckCircle className="h-4 w-4 text-blue-600 shrink-0" />
                          <span>
                            {podeEditarHistoricoNotas ? (
                              <><strong>Edição Rápida em Lista:</strong> Digite diretamente as notas finais nas caixas de texto abaixo. As médias e os resultados de transição são calculados automaticamente em tempo real na escala <strong>0 a {escalaInfo.escalaMaxima}</strong>.</>
                            ) : (
                              <><strong>Modo de Consulta:</strong> Apenas Diretor, Subdiretores e Secretaria podem editar ou adicionar notas no Histórico Escolar.</>
                            )}
                          </span>
                        </span>
                        <span className="text-[11px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded">
                          {classeAtual.notasDisciplinas.length} Disciplinas
                        </span>
                      </div>

                      {/* TABELA COMPLETA DE DISCIPLINAS DISPOSTAS EM LISTA (COM INPUT DIRETO) */}
                      <div className="border border-gray-200 rounded-xl overflow-hidden shadow-2xs bg-white">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-gray-100 text-gray-700 uppercase font-black text-[10px] tracking-wider border-b border-gray-200">
                            <tr>
                              <th className="p-3 w-8 text-center">Nº</th>
                              <th className="p-3">Disciplina Curricular Oficial</th>
                              <th className="p-3 text-center w-36">Nota Final (0 a {escalaInfo.escalaMaxima})</th>
                              <th className="p-3">Classificação Oficial por Extenso (MED)</th>
                              <th className="p-3 text-center w-28">Situação</th>
                              {podeEditarHistoricoNotas && <th className="p-3 text-right w-16">Ação</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200 bg-white">
                            {classeAtual.notasDisciplinas.length === 0 ? (
                              <tr>
                                <td colSpan={podeEditarHistoricoNotas ? 6 : 5} className="p-8 text-center text-gray-500">
                                  <p className="font-semibold text-gray-700 mb-2">Nenhuma disciplina cadastrada nesta classe ainda.</p>
                                  {podeEditarHistoricoNotas && (
                                    <button
                                      type="button"
                                      onClick={handleCarregarCurriculoPadrao}
                                      className="px-4 py-2 bg-green-700 hover:bg-green-800 text-white rounded-lg font-bold text-xs shadow-xs inline-flex items-center space-x-1.5 cursor-pointer"
                                    >
                                      <Plus className="h-4 w-4" />
                                      <span>Carregar Todas as Disciplinas do Currículo Oficial</span>
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ) : (
                              classeAtual.notasDisciplinas.map((disc, dIdx) => {
                                const aprovado = disc.notaFinal >= escalaInfo.notaAprovacao;
                                return (
                                  <tr key={dIdx} className="hover:bg-slate-50 transition-colors">
                                    <td className="p-3 text-center text-gray-400 font-mono font-bold">
                                      {dIdx + 1}
                                    </td>
                                    <td className="p-3">
                                      <span className="font-bold text-gray-900 block text-xs">
                                        {disc.disciplinaNome}
                                      </span>
                                      {disc.professorNome && (
                                        <span className="text-[10px] text-gray-500">Docente: {disc.professorNome}</span>
                                      )}
                                    </td>
                                    <td className="p-2 text-center">
                                      {podeEditarHistoricoNotas ? (
                                        <div className="flex items-center justify-center space-x-1">
                                          <input
                                            type="number"
                                            min="0"
                                            max={escalaInfo.escalaMaxima}
                                            step="0.5"
                                            value={disc.notaFinal}
                                            onChange={(e) => handleAlterarNotaDisciplina(dIdx, e.target.value)}
                                            className={`w-20 text-center font-black p-1.5 rounded-lg border-2 text-sm focus:ring-2 focus:outline-none transition-all ${
                                              aprovado
                                                ? 'border-blue-400 bg-blue-50/40 text-blue-950 focus:ring-blue-600 focus:border-blue-600'
                                                : 'border-red-400 bg-red-50/40 text-red-950 focus:ring-red-600 focus:border-red-600'
                                            }`}
                                          />
                                          <span className="text-[10px] font-semibold text-gray-400">
                                            /{escalaInfo.escalaMaxima}
                                          </span>
                                        </div>
                                      ) : (
                                        <span className="font-mono font-black text-sm text-gray-900">
                                          {disc.notaFinal} / {escalaInfo.escalaMaxima}
                                        </span>
                                      )}
                                    </td>
                                    <td className="p-3 text-gray-700 italic font-medium">
                                      {converterNotaParaCertificadoExtenso(disc.notaFinal)}
                                    </td>
                                    <td className="p-3 text-center">
                                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-block ${
                                        aprovado 
                                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                                          : 'bg-red-100 text-red-800 border border-red-300'
                                      }`}>
                                        {aprovado ? 'Aprovado' : 'Não Transita'}
                                      </span>
                                    </td>
                                    {podeEditarHistoricoNotas && (
                                      <td className="p-3 text-right">
                                        <button
                                          type="button"
                                          onClick={() => handleRemoverDisciplina(dIdx)}
                                          className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1 rounded transition-colors"
                                          title="Remover disciplina da lista"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* ADICIONAR DISCIPLINA EXTRA (AVULSA) */}
                      {podeEditarHistoricoNotas && (
                        <form onSubmit={handleAdicionarDisciplinaNaClasse} className="p-3.5 bg-gray-50 border border-gray-200 rounded-xl space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <h5 className="font-bold text-gray-800 text-[11px] uppercase tracking-wider flex items-center space-x-1.5">
                              <Plus className="h-3.5 w-3.5 text-green-700" />
                              <span>Adicionar Outra Disciplina à Lista</span>
                            </h5>
                            <span className="text-[10px] text-gray-500">Caso a disciplina não conste da matriz</span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <div className="sm:col-span-2">
                              <div className="flex gap-1.5">
                                <select
                                  value={DISCIPLINAS_ANGOLA_PADRAO.includes(novaDiscNome) ? novaDiscNome : 'OUTRA'}
                                  onChange={(e) => {
                                    if (e.target.value !== 'OUTRA') setNovaDiscNome(e.target.value);
                                    else setNovaDiscNome('');
                                  }}
                                  className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs font-semibold"
                                >
                                  <option value="">-- Escolher Disciplina --</option>
                                  {DISCIPLINAS_ANGOLA_PADRAO.map((d, i) => (
                                    <option key={i} value={d}>{d}</option>
                                  ))}
                                  <option value="OUTRA">Outra (Digitar Nome Personalizado)</option>
                                </select>
                                {!DISCIPLINAS_ANGOLA_PADRAO.includes(novaDiscNome) && (
                                  <input
                                    type="text"
                                    required
                                    value={novaDiscNome}
                                    onChange={(e) => setNovaDiscNome(e.target.value)}
                                    placeholder="Nome da disciplina..."
                                    className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs font-semibold"
                                  />
                                )}
                              </div>
                            </div>

                            <div>
                              <input
                                type="number"
                                min="0"
                                max={escalaInfo.escalaMaxima}
                                step="0.5"
                                required
                                value={novaDiscNota}
                                onChange={(e) => setNovaDiscNota(e.target.value)}
                                placeholder={`Nota (0-${escalaInfo.escalaMaxima})`}
                                className="w-full p-2 border border-gray-300 rounded-lg bg-white font-black text-center text-xs"
                              />
                            </div>

                            <div>
                              <button
                                type="submit"
                                className="w-full py-2 px-3 text-xs font-bold text-white bg-green-700 hover:bg-green-800 rounded-lg shadow-2xs flex items-center justify-center space-x-1 cursor-pointer transition-colors"
                              >
                                <Plus className="h-4 w-4" />
                                <span>Adicionar à Lista</span>
                              </button>
                            </div>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {/* 2. ABA ACONTECIMENTOS & OCORRÊNCIAS REGISTADAS (COORDENADORES E PROFESSORES) */}
                  {subAbaHistorico === 'ocorrencias' && (
                    <div className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-indigo-50 border border-indigo-200 rounded-xl gap-3">
                        <div>
                          <h4 className="text-sm font-black text-indigo-950 flex items-center space-x-2">
                            <MessageSquare className="w-4 h-4 text-indigo-700" />
                            <span>Dossiê de Ocorrências & Acontecimentos do Estudante</span>
                          </h4>
                          <p className="text-xs text-indigo-800 mt-0.5">
                            Registo disciplinar, pedagógico, advertências, elogios e reuniões com encarregados. Autorizado para professores, coordenadores, direção, subdiretores e secretários ({classeAtual.classe} Classe • {classeAtual.anoLectivo}).
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const u = dbService.getCurrentUser();
                            if (u) {
                              setNovaOcorrRegistadoPor(u.nomeCompleto);
                              if (u.role === 'Professor' || u.ehProfessor) setNovaOcorrCargo('Professor');
                              else if (u.role === 'DiretorGeral') setNovaOcorrCargo('Diretor Geral');
                              else if (u.role === 'SubdiretorPedagogico') setNovaOcorrCargo('Subdiretor Pedagógico');
                              else if (u.role === 'SubdiretorAdministrativo') setNovaOcorrCargo('Subdiretor Administrativo');
                              else if (u.role === 'ChefeSecretaria') setNovaOcorrCargo('Chefe da Secretaria');
                              else if (u.role === 'Secretaria' || u.role === 'Secretario') setNovaOcorrCargo('Secretário(a) Escolar');
                              else if (u.role === 'CoordenadorTurno') setNovaOcorrCargo('Coordenador de Turno');
                              else if (u.role === 'CoordenadorPedagogico') setNovaOcorrCargo('Coordenador Pedagógico');
                            }
                            setShowNovaOcorrenciaForm(!showNovaOcorrenciaForm);
                          }}
                          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-xs cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Registar Nova Ocorrência</span>
                        </button>
                      </div>

                      {/* Formulário Novo Acontecimento */}
                      {showNovaOcorrenciaForm && (
                        <form onSubmit={handleAdicionarOcorrencia} className="p-4 bg-white border-2 border-indigo-400 rounded-xl shadow-md space-y-3 text-xs">
                          <div className="flex items-center justify-between border-b pb-2">
                            <span className="font-black text-indigo-950">Novo Registo de Ocorrência no Dossiê do Aluno</span>
                            <button type="button" onClick={() => setShowNovaOcorrenciaForm(false)} className="text-gray-400 hover:text-gray-600 font-bold">✕</button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <AngolaDateInput
                                label="Data da Ocorrência *"
                                required
                                value={novaOcorrData}
                                onChange={setNovaOcorrData}
                              />
                            </div>

                            <div>
                              <label className="block font-bold text-gray-700 mb-1">Tipo de Ocorrência *</label>
                              <select
                                value={novaOcorrTipo}
                                onChange={(e) => setNovaOcorrTipo(e.target.value as any)}
                                className="w-full p-2 border rounded-lg bg-white font-bold"
                              >
                                <option value="Disciplinar">Disciplinar</option>
                                <option value="Pedagógico">Pedagógico</option>
                                <option value="Advertência">Advertência Formal</option>
                                <option value="Elogio">Elogio / Mérito</option>
                                <option value="Reunião Encarregado">Reunião com Encarregado</option>
                                <option value="Louvor">Louvor Oficial</option>
                                <option value="Outro">Outra Ocorrência</option>
                              </select>
                            </div>

                            <div>
                              <label className="block font-bold text-gray-700 mb-1">Gravidade *</label>
                              <select
                                value={novaOcorrGravidade}
                                onChange={(e) => setNovaOcorrGravidade(e.target.value as any)}
                                className="w-full p-2 border rounded-lg bg-white font-bold"
                              >
                                <option value="Leve">Leve (Advertência / Registo)</option>
                                <option value="Média">Média (Reunião / Acompanhamento)</option>
                                <option value="Grave">Grave (Suspensão / Termo de Culpa)</option>
                              </select>
                            </div>

                            <div>
                              <label className="block font-bold text-gray-700 mb-1">Cargo do Responsável *</label>
                              <select
                                value={novaOcorrCargo}
                                onChange={(e) => setNovaOcorrCargo(e.target.value)}
                                className="w-full p-2 border rounded-lg bg-white font-bold"
                              >
                                <option value="Professor">Professor da Turma</option>
                                <option value="Diretor de Turma">Diretor de Turma</option>
                                <option value="Coordenador Pedagógico">Coordenador Pedagógico</option>
                                <option value="Coordenador de Turno">Coordenador de Turno</option>
                                <option value="Coordenador de Disciplina">Coordenador de Disciplina</option>
                                <option value="Subdiretor Pedagógico">Subdiretor Pedagógico</option>
                                <option value="Subdiretor Administrativo">Subdiretor Administrativo</option>
                                <option value="Chefe da Secretaria">Chefe da Secretaria</option>
                                <option value="Secretário(a) Escolar">Secretário(a) Escolar</option>
                                <option value="Diretor Geral">Diretor Geral</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-bold text-gray-700 mb-1">Registado Por (Nome do Operador / Docente) *</label>
                              <input
                                type="text"
                                required
                                value={novaOcorrRegistadoPor}
                                onChange={(e) => setNovaOcorrRegistadoPor(e.target.value)}
                                placeholder="Nome completo do responsável pelo registo..."
                                className="w-full p-2 border rounded-lg bg-white"
                              />
                            </div>

                            <div className="flex items-center pt-5">
                              <label className="flex items-center space-x-2 font-bold text-gray-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={novaOcorrNotificarEncarregado}
                                  onChange={(e) => setNovaOcorrNotificarEncarregado(e.target.checked)}
                                  className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                                />
                                <span>Notificar Encarregado de Educação no Portal</span>
                              </label>
                            </div>
                          </div>

                          <div>
                            <label className="block font-bold text-gray-700 mb-1">Descrição Detalhada da Ocorrência *</label>
                            <textarea
                              required
                              rows={3}
                              value={novaOcorrDescricao}
                              onChange={(e) => setNovaOcorrDescricao(e.target.value)}
                              placeholder="Descreva o facto ocorrido com rigor pedagógico e detalhes circunstanciais..."
                              className="w-full p-2 border rounded-lg bg-white"
                            />
                          </div>

                          <div>
                            <label className="block font-bold text-gray-700 mb-1">Resolução / Medida Adotada ou Encaminhamento</label>
                            <input
                              type="text"
                              value={novaOcorrResolucao}
                              onChange={(e) => setNovaOcorrResolucao(e.target.value)}
                              placeholder="Ex: Assinado termo de compromisso, convocado encarregado, advertência oral averbada..."
                              className="w-full p-2 border rounded-lg bg-white"
                            />
                          </div>

                          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                            <button
                              type="button"
                              onClick={() => setShowNovaOcorrenciaForm(false)}
                              className="px-3.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-xs cursor-pointer"
                            >
                              Salvar no Dossiê do Estudante
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Lista de Ocorrências Registadas */}
                      {(!classeAtual.ocorrencias || classeAtual.ocorrencias.length === 0) ? (
                        <div className="p-8 text-center bg-gray-50 border border-dashed border-gray-300 rounded-xl">
                          <MessageSquare className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                          <p className="text-xs font-bold text-gray-700">Nenhuma ocorrência registada no dossiê para a {classeAtual.classe} Classe.</p>
                          <p className="text-[11px] text-gray-500 mt-1">Professores, coordenadores, subdiretores, secretários e direção podem registar acontecimentos disciplinares ou pedagógicos.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {classeAtual.ocorrencias.map((ocorr, oIdx) => {
                            const badgeColor = ocorr.tipo === 'Elogio' || ocorr.tipo === 'Louvor'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : ocorr.tipo === 'Disciplinar' || ocorr.tipo === 'Advertência'
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : ocorr.tipo === 'Reunião Encarregado'
                                  ? 'bg-purple-100 text-purple-800 border-purple-300'
                                  : 'bg-blue-100 text-blue-800 border-blue-300';

                            const gravidadeBadge = ocorr.gravidade === 'Grave'
                              ? 'bg-red-600 text-white'
                              : ocorr.gravidade === 'Média'
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-200 text-slate-800';

                            const badgeStatus = obterStatusBadgeOcorrencia(ocorr.statusAprovacao);
                            const podeCoord = historicoAluno && podeAprovarComoCoordenador(historicoAluno);

                            return (
                              <div key={ocorr.id || oIdx} className="p-4 bg-white border border-gray-200 rounded-xl shadow-2xs space-y-2 hover:border-indigo-300 transition-all">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeColor}`}>
                                      {ocorr.tipo}
                                    </span>
                                    {ocorr.gravidade && (
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${gravidadeBadge}`}>
                                        {ocorr.gravidade}
                                      </span>
                                    )}
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeStatus.cor}`}>
                                      {badgeStatus.texto}
                                    </span>
                                    <span className="text-xs font-bold text-gray-900">
                                      Data: {ocorr.data}
                                    </span>
                                    {ocorr.notificarEncarregado && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                        Encarregado Notificado
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center space-x-2 text-[11px] text-gray-500">
                                    <span>Registado por: <strong>{ocorr.registadoPor}</strong> ({ocorr.cargo})</span>
                                    {(!ehProfessorRestrito || podeCoord || ocorr.criadoPorId === currentUser?.id) && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemoverOcorrencia(ocorr.id)}
                                        className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                                        title="Remover este acontecimento"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <p className="text-xs text-gray-800 leading-relaxed font-medium whitespace-pre-wrap">
                                  {ocorr.descricao}
                                </p>

                                {ocorr.resolucao && (
                                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700 flex items-center space-x-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                    <span><strong>Providência / Resolução:</strong> {ocorr.resolucao}</span>
                                  </div>
                                )}

                                {((ocorr.statusAprovacao === 'Pendente_Coordenador' && podeCoord) ||
                                  ((ocorr.statusAprovacao === 'Aprovado_Coordenador' || ocorr.statusAprovacao === 'Pendente_Coordenador') && podeHomologarSubPed)) && historicoAluno && (
                                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-gray-100">
                                    {ocorr.statusAprovacao === 'Pendente_Coordenador' && podeCoord && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleDecidirOcorrencia(historicoAluno, ocorr.id, 'Aprovar_Coord')}
                                          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                                        >
                                          Aprovar (Coordenador)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDecidirOcorrencia(historicoAluno, ocorr.id, 'Rejeitar_Coord')}
                                          className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-800 rounded-lg text-[11px] font-bold cursor-pointer"
                                        >
                                          Rejeitar (Coord.)
                                        </button>
                                      </>
                                    )}
                                    {(ocorr.statusAprovacao === 'Aprovado_Coordenador' || ocorr.statusAprovacao === 'Pendente_Coordenador') && podeHomologarSubPed && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleDecidirOcorrencia(historicoAluno, ocorr.id, 'Aprovar_Ped')}
                                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                                        >
                                          Homologar no Dossiê (Sub. Pedagógico)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDecidirOcorrencia(historicoAluno, ocorr.id, 'Rejeitar_Ped')}
                                          className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-lg text-[11px] font-bold cursor-pointer"
                                        >
                                          Rejeitar (Sub. Ped.)
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. ABA FALTAS & ASSIDUIDADE */}
                  {subAbaHistorico === 'faltas' && (
                    <div className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-amber-50 border border-amber-200 rounded-xl gap-3">
                        <div>
                          <h4 className="text-sm font-black text-amber-950 flex items-center space-x-2">
                            <Clock className="w-4 h-4 text-amber-700" />
                            <span>Histórico de Faltas & Assiduidade no Ano Letivo</span>
                          </h4>
                          <p className="text-xs text-amber-800 mt-0.5">
                            Faltas justificadas e injustificadas registradas durante o ano letivo <strong>{classeAtual.anoLectivo}</strong> na <strong>{classeAtual.classe} Classe</strong>.
                          </p>
                        </div>

                        {podeEditarHistoricoNotas && (
                          <button
                            type="button"
                            onClick={() => setEditandoFaltas(!editandoFaltas)}
                            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-xs cursor-pointer shrink-0"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>{editandoFaltas ? 'Cancelar Edição' : 'Retificar Faltas'}</span>
                          </button>
                        )}
                      </div>

                      {/* Painel de Métricas de Faltas */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-2xs">
                          <span className="text-[10px] font-bold uppercase text-gray-500 block">Total Aulas Previstas</span>
                          <span className="text-xl font-black text-gray-900">{classeAtual.faltas?.totalAulasPrevistas || 720}</span>
                          <span className="text-[10px] text-gray-400 block">Carga curricular</span>
                        </div>

                        <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-2xs">
                          <span className="text-[10px] font-bold uppercase text-blue-600 block">Faltas Justificadas</span>
                          <span className="text-xl font-black text-blue-900">{classeAtual.faltas?.faltasJustificadas ?? 0}</span>
                          <span className="text-[10px] text-blue-500 block">Com atestado / aviso</span>
                        </div>

                        <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-2xs">
                          <span className="text-[10px] font-bold uppercase text-red-600 block">Faltas Injustificadas</span>
                          <span className="text-xl font-black text-red-900">{classeAtual.faltas?.faltasInjustificadas ?? 0}</span>
                          <span className="text-[10px] text-red-500 block">Sem comprovação</span>
                        </div>

                        <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-2xs">
                          <span className="text-[10px] font-bold uppercase text-emerald-600 block">Taxa de Assiduidade</span>
                          <span className="text-xl font-black text-emerald-900">{classeAtual.faltas?.percentualAssiduidade ?? 99.2}%</span>
                          <span className="text-[10px] text-emerald-500 block">Frequência anual</span>
                        </div>
                      </div>

                      {/* Formulário de Retificação de Faltas */}
                      {editandoFaltas && (
                        <form onSubmit={handleSalvarFaltas} className="p-4 bg-white border-2 border-amber-400 rounded-xl shadow-md space-y-3 text-xs">
                          <h5 className="font-black text-gray-900">Atualizar Registo Anual de Assiduidade</h5>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-bold text-gray-700 mb-1">Faltas Justificadas</label>
                              <input
                                type="number"
                                min="0"
                                max="200"
                                value={formFaltasJust}
                                onChange={(e) => setFormFaltasJust(Number(e.target.value))}
                                className="w-full p-2 border rounded-lg font-bold"
                              />
                            </div>

                            <div>
                              <label className="block font-bold text-gray-700 mb-1">Faltas Injustificadas</label>
                              <input
                                type="number"
                                min="0"
                                max="200"
                                value={formFaltasInjust}
                                onChange={(e) => setFormFaltasInjust(Number(e.target.value))}
                                className="w-full p-2 border rounded-lg font-bold text-red-900"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block font-bold text-gray-700 mb-1">Observações da Coordenação / Direção de Turma</label>
                            <input
                              type="text"
                              value={formFaltasObs}
                              onChange={(e) => setFormFaltasObs(e.target.value)}
                              placeholder="Ex: Assiduidade exemplar; justificativos homologados pela direção..."
                              className="w-full p-2 border rounded-lg"
                            />
                          </div>

                          <div className="flex justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setEditandoFaltas(false)}
                              className="px-3.5 py-1.5 bg-gray-100 text-gray-700 rounded-lg font-bold"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold shadow-xs cursor-pointer"
                            >
                              Guardar Faltas
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Observações da Assiduidade */}
                      {classeAtual.faltas?.observacao && !editandoFaltas && (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
                          <span className="font-bold text-slate-900">Averbamento da Assiduidade: </span>
                          <span>{classeAtual.faltas.observacao}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4. ABA DÍVIDAS & ENCARGOS FINANCEIROS */}
                  {subAbaHistorico === 'dividas' && (
                    <div className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-emerald-50 border border-emerald-200 rounded-xl gap-3">
                        <div>
                          <h4 className="text-sm font-black text-emerald-950 flex items-center space-x-2">
                            <CreditCard className="w-4 h-4 text-emerald-700" />
                            <span>Histórico Financeiro & Dívidas por Ano Letivo</span>
                          </h4>
                          <p className="text-xs text-emerald-800 mt-0.5">
                            Registo de propinas, emolumentos e liquidações do ano letivo <strong>{classeAtual.anoLectivo}</strong> ({classeAtual.classe} Classe).
                          </p>
                        </div>

                        {podeEditarHistoricoNotas && (
                          <button
                            type="button"
                            onClick={() => setEditandoDividas(!editandoDividas)}
                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-xs cursor-pointer shrink-0"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>{editandoDividas ? 'Cancelar Edição' : 'Atualizar Estado Financeiro'}</span>
                          </button>
                        )}
                      </div>

                      {/* Painel Financeiro */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-2xs">
                          <span className="text-[10px] font-bold uppercase text-gray-500 block">Situação Financeira</span>
                          <span className={`text-sm font-black px-2 py-0.5 rounded inline-block mt-1 ${
                            classeAtual.dividas?.status === 'Regularizado' || classeAtual.dividas?.status === 'Isento'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {classeAtual.dividas?.status || 'Regularizado'}
                          </span>
                        </div>

                        <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-2xs">
                          <span className="text-[10px] font-bold uppercase text-gray-500 block">Total Devido (AKZ)</span>
                          <span className="text-base font-black text-gray-900 mt-1 block">
                            {(classeAtual.dividas?.totalDividaAKZ || 0).toLocaleString('pt-AO')} Kz
                          </span>
                        </div>

                        <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-2xs">
                          <span className="text-[10px] font-bold uppercase text-emerald-600 block">Total Liquidado (AKZ)</span>
                          <span className="text-base font-black text-emerald-900 mt-1 block">
                            {(classeAtual.dividas?.totalPagoAKZ || 120000).toLocaleString('pt-AO')} Kz
                          </span>
                        </div>

                        <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-2xs">
                          <span className="text-[10px] font-bold uppercase text-gray-500 block">Saldo Pendente</span>
                          <span className={`text-base font-black mt-1 block ${
                            Math.max(0, (classeAtual.dividas?.totalDividaAKZ || 0) - (classeAtual.dividas?.totalPagoAKZ || 0)) > 0
                              ? 'text-red-600'
                              : 'text-emerald-700'
                          }`}>
                            {Math.max(0, (classeAtual.dividas?.totalDividaAKZ || 0) - (classeAtual.dividas?.totalPagoAKZ || 0)).toLocaleString('pt-AO')} Kz
                          </span>
                        </div>
                      </div>

                      {/* Formulário de Atualização Financeira */}
                      {editandoDividas && (
                        <form onSubmit={handleSalvarDividas} className="p-4 bg-white border-2 border-emerald-400 rounded-xl shadow-md space-y-3 text-xs">
                          <h5 className="font-black text-gray-900">Atualizar Quitação de Propinas & Dívidas</h5>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block font-bold text-gray-700 mb-1">Estado Financeiro</label>
                              <select
                                value={formDividaStatus}
                                onChange={(e) => setFormDividaStatus(e.target.value as any)}
                                className="w-full p-2 border rounded-lg font-bold bg-white"
                              >
                                <option value="Regularizado">Regularizado (Sem Dívida)</option>
                                <option value="Pendente">Pendente</option>
                                <option value="Acordo de Pagamento">Acordo de Pagamento</option>
                                <option value="Isento">Isento / Bolsa</option>
                              </select>
                            </div>

                            <div>
                              <label className="block font-bold text-gray-700 mb-1">Total Devido (AKZ)</label>
                              <input
                                type="number"
                                min="0"
                                step="1000"
                                value={formDividaTotal}
                                onChange={(e) => setFormDividaTotal(Number(e.target.value))}
                                className="w-full p-2 border rounded-lg font-bold"
                              />
                            </div>

                            <div>
                              <label className="block font-bold text-gray-700 mb-1">Total Pago (AKZ)</label>
                              <input
                                type="number"
                                min="0"
                                step="1000"
                                value={formDividaPago}
                                onChange={(e) => setFormDividaPago(Number(e.target.value))}
                                className="w-full p-2 border rounded-lg font-bold text-emerald-900"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block font-bold text-gray-700 mb-1">Observações da Tesouraria</label>
                            <input
                              type="text"
                              value={formDividaObs}
                              onChange={(e) => setFormDividaObs(e.target.value)}
                              placeholder="Ex: Todas as mensalidades liquidadas sob recibo tesouraria..."
                              className="w-full p-2 border rounded-lg"
                            />
                          </div>

                          <div className="flex justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setEditandoDividas(false)}
                              className="px-3.5 py-1.5 bg-gray-100 text-gray-700 rounded-lg font-bold"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs cursor-pointer"
                            >
                              Guardar Dados Financeiros
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Observações da Tesouraria */}
                      {classeAtual.dividas?.observacoes && !editandoDividas && (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
                          <span className="font-bold text-slate-900">Averbamento Financeiro: </span>
                          <span>{classeAtual.dividas.observacoes}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 5. ABA RESUMO MULTIANUAL INTEGRADO */}
                  {subAbaHistorico === 'resumo' && (
                    <div className="space-y-4">
                      <div className="p-4 bg-slate-900 text-white rounded-xl space-y-1">
                        <h4 className="text-sm font-black flex items-center space-x-2">
                          <Award className="w-4 h-4 text-amber-400" />
                          <span>Quadro Consolidado Multianual do Estudante</span>
                        </h4>
                        <p className="text-xs text-slate-300">
                          Trajetória completa por ano letivo com notas, faltas, dívidas e ocorrências registradas na escola por professores e coordenadores.
                        </p>
                      </div>

                      <div className="border border-gray-200 rounded-xl overflow-hidden shadow-2xs bg-white">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 text-slate-800 uppercase font-black text-[10px] tracking-wider border-b border-gray-200">
                            <tr>
                              <th className="p-3">Classe</th>
                              <th className="p-3">Ano Letivo</th>
                              <th className="p-3">Escola de Origem</th>
                              <th className="p-3 text-center">Média Geral</th>
                              <th className="p-3 text-center">Faltas (Total)</th>
                              <th className="p-3 text-center">Assiduidade</th>
                              <th className="p-3 text-center">Dívidas</th>
                              <th className="p-3 text-center">Ocorrências</th>
                              <th className="p-3 text-center">Situação</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200">
                            {historicoCompleto.classes.map((c, cIdx) => {
                              const eInfo = obterInformacaoEscala(c.classe);
                              const aprov = (c.mediaGeralClasse || 0) >= eInfo.notaAprovacao;
                              const totalF = (c.faltas?.faltasJustificadas || 0) + (c.faltas?.faltasInjustificadas || 0);

                              return (
                                <tr key={cIdx} className="hover:bg-slate-50 transition-colors">
                                  <td className="p-3 font-bold text-gray-900">{c.classe} Classe</td>
                                  <td className="p-3 font-mono text-gray-600">{c.anoLectivo}</td>
                                  <td className="p-3 text-gray-700">{c.escolaOrigem || 'Estabelecimento Escolar'}</td>
                                  <td className="p-3 text-center font-black">
                                    <span className={aprov ? 'text-emerald-700' : 'text-red-700'}>
                                      {c.mediaGeralClasse ?? eInfo.notaAprovacao} / {eInfo.escalaMaxima}
                                    </span>
                                  </td>
                                  <td className="p-3 text-center font-mono font-bold text-gray-800">{totalF}</td>
                                  <td className="p-3 text-center font-mono text-emerald-800 font-bold">
                                    {c.faltas?.percentualAssiduidade ?? 99.2}%
                                  </td>
                                  <td className="p-3 text-center">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      c.dividas?.status === 'Regularizado'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-rose-100 text-rose-800'
                                    }`}>
                                      {c.dividas?.status || 'Regularizado'}
                                    </span>
                                  </td>
                                  <td className="p-3 text-center font-bold text-indigo-700 font-mono">
                                    {c.ocorrencias?.length || 0}
                                  </td>
                                  <td className="p-3 text-center">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      aprov
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-red-100 text-red-800'
                                    }`}>
                                      {aprov ? 'Transitou' : 'Não Transita'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* MODAL FOOTER */}
            <div className="flex justify-between items-center pt-3 border-t border-gray-200">
              <span className="text-xs text-gray-500 font-medium">
                Total de classes arquivadas: <strong>{historicoCompleto.classes.length}</strong>
              </span>

              <button
                type="button"
                onClick={() => setShowHistoricoModal(false)}
                className="px-5 py-2 text-xs font-bold text-white bg-green-700 hover:bg-green-800 rounded-lg shadow-sm"
              >
                Concluir & Validar Histórico
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Consulta Pública / Portal dos Pais */}
      {showPublicPortal && (
        <div className="fixed inset-0 bg-gray-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 border-2 border-blue-600 shadow-xl space-y-4">
            <div className="text-center space-y-1">
              <div className="h-10 w-10 rounded-full bg-blue-100 text-blue-600 mx-auto flex items-center justify-center">
                <Search className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-gray-900">Portal dos Pais & Encarregados de Educação</h3>
              <p className="text-xs text-gray-500">
                Consulta pública rápida sem login prévio. Introduza o número de matrícula ou BI do educando.
              </p>
            </div>

            <form onSubmit={handleConsultar} className="flex gap-2">
              <input
                type="text"
                required
                value={consultaCodigo}
                onChange={(e) => setConsultaCodigo(e.target.value)}
                placeholder="Ex: 2025/MED-001 ou BI..."
                className="flex-1 p-2 text-xs border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-600 focus:outline-none font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 rounded-md hover:bg-blue-700"
              >
                Pesquisar
              </button>
            </form>

            {resultadoConsulta && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg space-y-2 text-xs">
                <div className="flex items-center space-x-3">
                  {resultadoConsulta.fotoUrl && resultadoConsulta.fotoUrl.trim() !== '' ? (
                    <img
                      src={resultadoConsulta.fotoUrl}
                      alt={resultadoConsulta.nomeCompleto}
                      className="h-12 w-12 rounded-full object-cover border shrink-0"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm shrink-0">
                      {resultadoConsulta.nomeCompleto ? resultadoConsulta.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('') : 'AL'}
                    </div>
                  )}
                  <div>
                    <h4 className="font-bold text-gray-900">{resultadoConsulta.nomeCompleto}</h4>
                    <p className="text-gray-500 font-mono text-[11px]">Matrícula: {resultadoConsulta.codigoMatricula}</p>
                    <span className="text-[10px] font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                      Estado: {resultadoConsulta.estado}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-blue-200 text-gray-700 space-y-1">
                  <div className="flex justify-between">
                    <span>Encarregado Registado:</span>
                    <strong className="text-gray-900">{resultadoConsulta.nomeEncarregado}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Ano Lectivo:</span>
                    <strong className="text-gray-900">{resultadoConsulta.anoMatricula}</strong>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-gray-200">
              <button
                type="button"
                onClick={() => {
                  setShowPublicPortal(false);
                  setResultadoConsulta(null);
                  setConsultaCodigo('');
                }}
                className="px-4 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-md"
              >
                Fechar Consulta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Dossiê e Ficha Cadastral Oficial Completa do Aluno (Normas MED) */}
      {alunoDossieModal && (
        <div className="fixed inset-0 bg-gray-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto print:p-0 print:bg-white">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 sm:p-8 border border-gray-200 shadow-2xl space-y-6 my-6 max-h-[92vh] overflow-y-auto print:max-h-none print:shadow-none print:border-none print:my-0">
            {/* Header de Ações no Topo (Oculto na Impressão) */}
            <div className="flex items-center justify-between border-b pb-4 border-gray-200 print:hidden">
              <div className="flex items-center space-x-2 text-indigo-700">
                <FileText className="w-6 h-6" />
                <h3 className="text-base font-extrabold text-gray-900">
                  Dossiê Oficial e Ficha Biográfica do Estudante
                </h3>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={async () => {
                    await downloadExactPdf(
                      'dossie-aluno-oficial-doc',
                      `Dossie_Estudante_${alunoDossieModal.codigoMatricula || alunoDossieModal.nomeCompleto}`
                    );
                  }}
                  className="flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar PDF (.pdf)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center space-x-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir Dossiê</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAlunoDossieModal(null)}
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  ✕ Fechar
                </button>
              </div>
            </div>

            <div id="dossie-aluno-oficial-doc" className="space-y-6 bg-white">
            {/* Cabeçalho Oficial da República de Angola */}
            <div className="text-center space-y-1.5 border-b-2 border-gray-900 pb-4">
              <div className="flex justify-center">
                <InsigniaAngola size={56} customUrl={configSistema.insigniaNacionalUrl} />
              </div>
              <div className="text-xs font-black uppercase tracking-widest text-gray-900">
                República de Angola
              </div>
              <div className="text-xs font-bold uppercase tracking-wider text-gray-800">
                Governo Provincial de {(escola.provincia || 'Angola')} • Ministério da Educação
              </div>
              <div className="text-sm font-black text-gray-950 uppercase mt-1">
                {escola.nomeOficial}
              </div>
              <div className="inline-block mt-2 px-4 py-1 bg-gray-900 text-white rounded-md text-xs font-black uppercase tracking-wider">
                {alunoDossieModal.genero === 'F' ? 'Ficha Individual & Dossiê Biográfico da Aluna' : 'Ficha Individual & Dossiê Biográfico do Aluno'}
              </div>
            </div>

            {/* Identificação Geral com Foto */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="shrink-0 text-center">
                {alunoDossieModal.fotoUrl && alunoDossieModal.fotoUrl.trim() !== '' ? (
                  <img
                    src={alunoDossieModal.fotoUrl}
                    alt={alunoDossieModal.nomeCompleto}
                    className="w-28 h-32 rounded-xl object-cover border-2 border-gray-300 shadow-sm mx-auto"
                  />
                ) : (
                  <div className="w-28 h-32 rounded-xl bg-indigo-100 border-2 border-dashed border-indigo-300 flex flex-col items-center justify-center text-indigo-700 mx-auto">
                    <UserCheck className="w-10 h-10 opacity-70 mb-1" />
                    <span className="text-[10px] font-bold uppercase tracking-wider">Foto 3x4</span>
                  </div>
                )}
                <span className={`inline-block mt-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  alunoDossieModal.estado === 'Ativo' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-amber-100 text-amber-800'
                }`}>
                  {alunoDossieModal.estado}
                </span>
              </div>

              <div className="flex-1 space-y-2 text-xs w-full">
                <div>
                  <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                    {alunoDossieModal.genero === 'F' ? 'Nome Completo da Aluna' : 'Nome Completo do Aluno'}
                  </span>
                  <div className="text-base font-black text-gray-950">{alunoDossieModal.nomeCompleto}</div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase">Nº de Matrícula</span>
                    <div className="font-mono font-bold text-gray-900">{alunoDossieModal.codigoMatricula}</div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase">Nº do Processo</span>
                    <div className="font-mono font-bold text-gray-900">{alunoDossieModal.numeroProcesso || alunoDossieModal.codigoMatricula}</div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase">Ano de Ingresso</span>
                    <div className="font-bold text-gray-900">{alunoDossieModal.anoMatricula || alunoDossieModal.anoLectivo || '—'}</div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase">Turma Ativa</span>
                    <div className="font-bold text-gray-900">
                      {turmas.find(t => t.id === alunoDossieModal.turmaId)?.nome || 'Turma A'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase">Classe Curricular</span>
                    <div className="font-bold text-gray-900">
                      {turmas.find(t => t.id === alunoDossieModal.turmaId)?.classe || alunoDossieModal.classeId || '7ª Classe'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase">Turno / Período</span>
                    <div className="font-bold text-gray-900">
                      {turmas.find(t => t.id === alunoDossieModal.turmaId)?.periodo || alunoDossieModal.periodo || 'Manhã'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Seção 1: Identificação Civil e Dados Pessoais */}
            <div className="space-y-2">
              <div className="border-b border-gray-300 pb-1 flex items-center space-x-2">
                <FileText className="w-4 h-4 text-indigo-700" />
                <h4 className="text-xs font-black text-gray-900 uppercase tracking-wide">
                  1. Identificação Civil & Naturalidade
                </h4>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 p-3 rounded-lg text-xs">
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Tipo de Documento:</span>
                  <strong className="text-gray-900">{alunoDossieModal.tipoDocumento || 'Bilhete de Identidade (BI)'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Nº do Documento:</span>
                  <strong className="text-gray-900 font-mono">{podeVerDocIdentAluno ? (alunoDossieModal.numeroDocumento || 'Pendente') : '*** Protegido ***'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Local de Emissão:</span>
                  <strong className="text-gray-900">{podeVerDocIdentAluno ? (alunoDossieModal.arquivoIdentificacao || 'Arquivo de Identificação de Luanda') : '*** Protegido ***'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Data de Emissão:</span>
                  <strong className="text-gray-900">{podeVerDocIdentAluno ? formatarDataAngolana(alunoDossieModal.dataEmissaoBI, 'curto', 'Não averbada') : '***'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Data de Nascimento:</span>
                  <strong className="text-gray-900">
                    {formatarDataAngolana(alunoDossieModal.dataNascimento, 'curto', 'Não averbada')}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Idade:</span>
                  <strong className="text-gray-900">
                    {alunoDossieModal.dataNascimento 
                      ? Math.max(5, Math.floor((new Date().getTime() - new Date(alunoDossieModal.dataNascimento).getTime()) / (365.25 * 24 * 60 * 60 * 1000)))
                      : 14} anos
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Género:</span>
                  <strong className="text-gray-900">{alunoDossieModal.genero === 'M' ? 'Masculino' : 'Feminino'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Naturalidade / Província / País:</span>
                  <strong className="text-gray-900">
                    {alunoDossieModal.naturalidade || 'Luanda'} ({alunoDossieModal.municipioNascimento || 'Luanda'}) • {alunoDossieModal.provinciaOrigem || 'Luanda'} • {alunoDossieModal.paisOrigem || 'Angola'}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Nacionalidade:</span>
                  <strong className="text-gray-900">{alunoDossieModal.nacionalidade || 'Angolana'}</strong>
                </div>
              </div>
            </div>

            {/* Seção 2: Filiação e Família */}
            <div className="space-y-2">
              <div className="border-b border-gray-300 pb-1 flex items-center space-x-2">
                <Users className="w-4 h-4 text-indigo-700" />
                <h4 className="text-xs font-black text-gray-900 uppercase tracking-wide">
                  2. Filiação & Encarregados de Educação
                </h4>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 p-3 rounded-lg text-xs">
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">
                    {alunoDossieModal.genero === 'F' ? 'Filha de (Pai):' : 'Filho de (Pai):'}
                  </span>
                  <strong className="text-gray-900">{alunoDossieModal.nomePai || 'Não declarado'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">E de (Mãe):</span>
                  <strong className="text-gray-900">{alunoDossieModal.nomeMae || 'Não declarado'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Encarregado de Educação:</span>
                  <strong className="text-gray-900">{alunoDossieModal.nomeEncarregado || alunoDossieModal.nomePai || 'Pendente'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Grau de Parentesco / Profissão:</span>
                  <strong className="text-gray-900">{alunoDossieModal.encarregadoParentesco || 'Pai'} • {alunoDossieModal.encarregadoProfissao || 'Funcionário'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Contacto Telefónico:</span>
                  <strong className="text-gray-900 font-mono">{podeVerContactoAluno ? (alunoDossieModal.telefoneEncarregado || '+244 923 000 000') : '*** Protegido ***'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Morada de Residência / Bairro:</span>
                  <strong className="text-gray-900">{alunoDossieModal.endereco || 'Município de Luanda, Bairro Central'}</strong>
                </div>
              </div>
            </div>

            {/* Seção 3: Ficha Médica e de Saúde */}
            <div className="space-y-2">
              <div className="border-b border-gray-300 pb-1 flex items-center space-x-2">
                <HeartPulse className="w-4 h-4 text-rose-600" />
                <h4 className="text-xs font-black text-gray-900 uppercase tracking-wide">
                  3. Ficha Médica & Dados de Saúde
                </h4>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-rose-50/50 p-3 rounded-lg text-xs border border-rose-200">
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Grupo Sanguíneo:</span>
                  <strong className="text-rose-900 font-extrabold">{alunoDossieModal.grupoSanguineo || 'Não testado'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Alergias Declaradas:</span>
                  <strong className="text-gray-900">{alunoDossieModal.alergias || 'Nenhuma alergia registada'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Doenças Crónicas:</span>
                  <strong className="text-gray-900">{alunoDossieModal.doencasCronicas || 'Nenhuma'}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 font-bold block">Necessidades Especiais (NEE):</span>
                  <strong className="text-gray-900">{alunoDossieModal.necessidadesEspeciais || 'Nenhuma'}</strong>
                </div>
              </div>
            </div>

            {/* Seção 4: Dossiê de Ocorrências e Acontecimentos Escolares Recentes */}
            <div className="space-y-3">
              <div className="border-b border-gray-300 pb-1.5 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  <h4 className="text-xs font-black text-gray-900 uppercase tracking-wide">
                    4. Dossiê de Ocorrências & Acontecimentos Escolares Recentes
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDossieOcorrenciaForm(!showDossieOcorrenciaForm)}
                  className="px-2.5 py-1 text-[11px] font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg inline-flex items-center space-x-1 cursor-pointer print:hidden"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showDossieOcorrenciaForm ? 'Cancelar' : 'Registar Ocorrência'}</span>
                </button>
              </div>

              {/* Formulário de Nova Ocorrência dentro do Dossiê */}
              {showDossieOcorrenciaForm && (
                <form onSubmit={handleRegistarOcorrenciaNoDossie} className="p-3.5 bg-amber-50/60 border border-amber-300 rounded-xl space-y-3 text-xs print:hidden">
                  <div className="flex items-center justify-between border-b border-amber-200 pb-1.5">
                    <span className="font-bold text-amber-950">Averbar Ocorrência / Acontecimento no Dossiê do Estudante</span>
                    <span className="text-[10px] text-amber-800">Professor • Coordenador • Diretor • Subdiretor • Secretário</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="font-semibold text-gray-700 block mb-1">Tipo de Acontecimento *</label>
                      <select
                        value={novaOcorrTipo}
                        onChange={(e) => setNovaOcorrTipo(e.target.value as any)}
                        className="w-full p-2 border border-gray-300 rounded-lg font-bold bg-white"
                      >
                        <option value="Disciplinar">Disciplinar</option>
                        <option value="Pedagógico">Pedagógico</option>
                        <option value="Advertência">Advertência Formal</option>
                        <option value="Louvor">Louvor / Mérito</option>
                        <option value="Elogio">Elogio</option>
                        <option value="Reunião Encarregado">Reunião com Encarregado</option>
                        <option value="Outro">Outro Acontecimento</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-gray-700 block mb-1">Gravidade *</label>
                      <select
                        value={novaOcorrGravidade}
                        onChange={(e) => setNovaOcorrGravidade(e.target.value as any)}
                        className="w-full p-2 border border-gray-300 rounded-lg font-bold bg-white"
                      >
                        <option value="Leve">Leve</option>
                        <option value="Média">Média</option>
                        <option value="Grave">Grave</option>
                      </select>
                    </div>

                    <div>
                      <AngolaDateInput
                        label="Data do Registo *"
                        required
                        value={novaOcorrData}
                        onChange={setNovaOcorrData}
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-gray-700 block mb-1">Registado Por (Cargo) *</label>
                      <select
                        value={novaOcorrCargo}
                        onChange={(e) => setNovaOcorrCargo(e.target.value)}
                        className="w-full p-2 border border-gray-300 rounded-lg font-bold bg-white"
                      >
                        <option value="Professor">Professor(a)</option>
                        <option value="Coordenador">Coordenador(a) Pedagógico(a)</option>
                        <option value="Diretor Geral">Diretor(a) Geral</option>
                        <option value="Subdiretor Pedagógico">Subdiretor(a) Pedagógico(a)</option>
                        <option value="Subdiretor Administrativo">Subdiretor(a) Administrativo(a)</option>
                        <option value="Secretário">Secretário(a) / Chefe Secretaria</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="font-semibold text-gray-700 block mb-1">Descrição Detalhada do Acontecimento *</label>
                      <textarea
                        required
                        rows={2}
                        value={novaOcorrDescricao}
                        onChange={(e) => setNovaOcorrDescricao(e.target.value)}
                        placeholder="Descreva o acontecimento com rigor pedagógico..."
                        className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 bg-white"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-gray-700 block mb-1">Resolução / Medida Adotada *</label>
                      <textarea
                        required
                        rows={2}
                        value={novaOcorrResolucao}
                        onChange={(e) => setNovaOcorrResolucao(e.target.value)}
                        placeholder="Ex: Termo de compromisso assinado; encaminhado ao apoio pedagógico..."
                        className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center space-x-2 text-[11px] font-semibold text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={novaOcorrNotificarEncarregado}
                        onChange={(e) => setNovaOcorrNotificarEncarregado(e.target.checked)}
                        className="rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                      />
                      <span>Notificar e convocar encarregado de educação</span>
                    </label>

                    <div className="flex space-x-2">
                      <button
                        type="button"
                        onClick={() => setShowDossieOcorrenciaForm(false)}
                        className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 rounded-lg"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 text-xs font-bold text-white bg-amber-700 hover:bg-amber-800 rounded-lg shadow-xs cursor-pointer"
                      >
                        Averbar no Dossiê
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Painel de Fluxo de Aprovação de Ocorrências Pendentes (oculto na impressão) */}
              {(() => {
                const pendentesOuRejeitadas = (alunoDossieModal.ocorrencias || []).filter(
                  o => o.statusAprovacao && o.statusAprovacao !== 'Aprovado_Pedagogico'
                );
                if (pendentesOuRejeitadas.length === 0) return null;
                const podeCoord = podeAprovarComoCoordenador(alunoDossieModal);
                return (
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2 text-xs print:hidden">
                    <div className="font-bold text-amber-950 flex items-center justify-between">
                      <span>Ocorrências em Tramitação / Aguardando Aprovação ({pendentesOuRejeitadas.length})</span>
                      <span className="text-[10px] font-normal text-amber-800">
                        Só constam no Dossiê impresso após homologação do Subdiretor Pedagógico
                      </span>
                    </div>
                    <div className="space-y-2">
                      {pendentesOuRejeitadas.map((o) => {
                        const badge = obterStatusBadgeOcorrencia(o.statusAprovacao);
                        return (
                          <div key={`pend-${o.id}`} className="p-2.5 bg-white border border-amber-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                <span className="font-bold text-gray-900">{o.tipo}</span>
                                <span className="text-[10px] font-mono text-gray-500">({formatarDataAngolana(o.data, 'curto')})</span>
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${badge.cor}`}>{badge.texto}</span>
                              </div>
                              <p className="text-[11px] text-gray-800">{o.descricao}</p>
                              <p className="text-[10px] text-gray-500">Por: {o.registadoPor} ({o.cargo})</p>
                            </div>
                            <div className="flex flex-wrap gap-1.5 shrink-0">
                              {o.statusAprovacao === 'Pendente_Coordenador' && podeCoord && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDecidirOcorrencia(alunoDossieModal, o.id, 'Aprovar_Coord')}
                                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                  >
                                    Aprovar (Coord.)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDecidirOcorrencia(alunoDossieModal, o.id, 'Rejeitar_Coord')}
                                    className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-800 rounded text-[10px] font-bold cursor-pointer"
                                  >
                                    Rejeitar
                                  </button>
                                </>
                              )}
                              {(o.statusAprovacao === 'Aprovado_Coordenador' || o.statusAprovacao === 'Pendente_Coordenador') && podeHomologarSubPed && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDecidirOcorrencia(alunoDossieModal, o.id, 'Aprovar_Ped')}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                  >
                                    Homologar Dossiê (Sub. Ped.)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDecidirOcorrencia(alunoDossieModal, o.id, 'Rejeitar_Ped')}
                                    className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded text-[10px] font-bold cursor-pointer"
                                  >
                                    Rejeitar
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Lista Oficial de Ocorrências Homologadas no Dossiê */}
              {(() => {
                const ocorrenciasAprovadasDossie = dbService.obterOcorrenciasAprovadasDossie(alunoDossieModal.ocorrencias);
                return ocorrenciasAprovadasDossie.length > 0 ? (
                  <div className="border border-gray-200 rounded-lg overflow-hidden bg-white text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-gray-100 text-gray-800 uppercase font-black text-[10px] tracking-wider border-b border-gray-200">
                        <tr>
                          <th className="p-2 w-24">Data</th>
                          <th className="p-2 w-28">Tipo</th>
                          <th className="p-2 w-20">Gravidade</th>
                          <th className="p-2">Descrição do Acontecimento</th>
                          <th className="p-2 w-32">Registado Por</th>
                          <th className="p-2 w-36">Resolução Adotada</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {ocorrenciasAprovadasDossie.map((o) => (
                          <tr key={o.id} className="hover:bg-amber-50/30 transition-colors">
                            <td className="p-2 font-mono text-[11px] text-gray-600">{formatarDataAngolana(o.data, 'curto')}</td>
                            <td className="p-2 font-bold text-gray-900">{o.tipo}</td>
                            <td className="p-2">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                o.gravidade === 'Grave' 
                                  ? 'bg-red-100 text-red-800' 
                                  : o.gravidade === 'Média' 
                                    ? 'bg-amber-100 text-amber-800' 
                                    : 'bg-blue-100 text-blue-800'
                              }`}>
                                {o.gravidade}
                              </span>
                            </td>
                            <td className="p-2 text-gray-800">{o.descricao}</td>
                            <td className="p-2 text-[11px] text-gray-700">
                              <strong>{o.registadoPor}</strong>
                              <span className="block text-[10px] text-gray-500">{o.cargo}</span>
                            </td>
                            <td className="p-2 text-gray-700">{o.resolucao || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 bg-gray-50 rounded-lg text-center text-xs text-gray-500 italic border border-gray-200">
                    Nenhuma ocorrência disciplinar ou pedagógica homologada no dossiê deste estudante. Comportamento exemplar.
                  </div>
                );
              })()}
            </div>

            {/* Assinaturas Oficiais (Título -> Linha -> Nome) e Validação Digital QR */}
            {(() => {
              const funcionariosEscDossie = dbService.getFuncionarios(escola.id);
              return (
                <div className="pt-6 border-t-2 border-gray-900 grid grid-cols-3 gap-6 items-end text-center text-xs">
                  <div className="flex flex-col items-center justify-end space-y-1">
                    <p className="font-bold text-gray-900 uppercase text-[11px]">{obterTituloChefeSecretaria(escola, funcionariosEscDossie)}</p>
                    <div className="h-8" />
                    <div className="border-b border-gray-900 w-48 mx-auto" />
                    <p className="font-bold text-gray-800 text-[11px] uppercase">
                      {obterNomeChefeSecretaria(escola, funcionariosEscDossie)}
                    </p>
                  </div>

                  <div className="flex flex-col items-center justify-center">
                    <OfficialQrCode
                      value={gerarPayloadQrEstudante(
                        alunoDossieModal,
                        escola,
                        turmas.find(t => t.id === alunoDossieModal.turmaId)
                      )}
                      size={64}
                      label="QR Biográfico"
                    />
                  </div>

                  <div className="flex flex-col items-center justify-end space-y-1">
                    <p className="font-bold text-gray-900 uppercase text-[11px]">
                      {obterTituloDiretorSimples(escola, funcionariosEscDossie)}
                    </p>
                    <div className="h-8" />
                    <div className="border-b border-gray-900 w-48 mx-auto" />
                    <p className="font-bold text-gray-800 text-[11px] uppercase">
                      {obterNomeDiretorGeral(escola, funcionariosEscDossie)}
                    </p>
                  </div>
                </div>
              );
            })()}
            </div>
          </div>
        </div>
      )}

      {showListaNominalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-4 sm:p-6 shadow-2xl border border-gray-200 max-h-[95vh] overflow-y-auto">
            <StudentClassListPdfDocument
              escola={escola}
              turma={turmas.find(t => t.id === selectedTurmaFilter)}
              alunos={filteredAlunos}
              turmasDisponiveis={turmas}
              todosAlunos={alunos}
              selectedAnoLectivo={selectedAnoLectivoFilter !== 'TODOS' ? selectedAnoLectivoFilter : (escola.anoLectivoActivo || '')}
              initialClasse={selectedClasseFilter}
              initialCurso={selectedCursoFilter}
              initialTurmaId={selectedTurmaFilter}
              onClose={() => setShowListaNominalModal(false)}
            />
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO PARA ELIMINAR REGISTO DE ALUNO FEITO POR ENGANO */}
      {alunoParaEliminar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border-2 border-red-300 space-y-4">
            <div className="flex items-center space-x-2 text-red-700 border-b border-red-100 pb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-black text-gray-900">Eliminar Registo de Estudante</h3>
            </div>
            <div className="space-y-2 text-xs text-gray-700 leading-relaxed">
              <p>
                Tem a certeza que pretende eliminar permanentemente o registo do estudante abaixo? Esta acção destina-se à remoção de matrículas efectuadas por engano.
              </p>
              <div className="p-3 bg-red-50/70 border border-red-200 rounded-xl space-y-1">
                <div className="font-black text-gray-900 text-sm">{alunoParaEliminar.nomeCompleto}</div>
                <div className="text-[11px] text-gray-700">
                  Matrícula/Processo: <strong className="font-mono">{alunoParaEliminar.codigoMatricula || alunoParaEliminar.numeroProcesso || '—'}</strong>
                </div>
                <div className="text-[11px] text-gray-700">
                  Classe / Turma:{' '}
                  <strong>
                    {alunoParaEliminar.classeId || turmas.find(t => t.id === alunoParaEliminar.turmaId)?.classe || '—'}
                    {turmas.find(t => t.id === alunoParaEliminar.turmaId)?.nome
                      ? ` • ${turmas.find(t => t.id === alunoParaEliminar.turmaId)?.nome}`
                      : ''}
                  </strong>
                </div>
              </div>
              <p className="text-[11px] text-red-700 font-semibold">
                O registo será removido localmente e sincronizado com a base de dados institucional.
              </p>
            </div>
            <div className="pt-3 border-t border-gray-100 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setAlunoParaEliminar(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const alvo = alunoParaEliminar;
                  const anoAl = alvo.anoLectivo || alvo.anoMatricula || escola.anoLectivoActivo || '';
                  const blkDel = dbService.verificarBloqueioPeriodo(escola.id, anoAl, undefined, effectiveUser?.id);
                  if (blkDel.bloqueado) {
                    setAlunoParaEliminar(null);
                    setErroAlunoGeral(`${blkDel.motivo} Solicite o desbloqueio à Direção antes de eliminar registos deste ano.`);
                    return;
                  }
                  setAlunoParaEliminar(null);
                  if (perfilAluno360?.id === alvo.id) {
                    setPerfilAluno360(null);
                  }
                  onExcluirAluno(alvo.id);
                  setFeedbackAlunoGeral(`Registo do estudante "${alvo.nomeCompleto}" eliminado definitivamente.`);
                }}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-black flex items-center space-x-1.5 cursor-pointer shadow-sm"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Sim, Eliminar Registo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showExcelImportModal && (
        <ExcelSchoolDataImportModal
          isOpen={showExcelImportModal}
          onClose={() => setShowExcelImportModal(false)}
          escola={escola}
          onImportacaoConcluida={(msg) => {
            setFeedbackAlunoGeral(msg);
          }}
        />
      )}
    </div>
  );
};
