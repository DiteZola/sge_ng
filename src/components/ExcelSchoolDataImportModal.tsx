import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Database,
  Calendar,
  Layers,
  ShieldCheck,
  Download,
  X,
  Building2,
  Search,
  Edit3,
  AlertCircle,
  CheckSquare
} from 'lucide-react';
import {
  Aluno,
  Turma,
  Disciplina,
  Escola,
  AnoLectivoConfig,
  Funcionario,
  NotaTrimestralConsolidada
} from '../types';
import { dbService } from '../services/storage';
import { firebaseSyncEngine } from '../services/firebaseSyncEngine';
import { normalizarClasse } from '../services/academicHierarchyService';
import {
  TipoFolhaExcelImport,
  extrairLinhasComCabecalhoAutomatico,
  classificarFolhaExcel,
  obterCampoFlexivel,
  obterCampoBrutoFlexivel,
  converterValorDataExcel,
  converterNumeroNotaExcel,
  normalizarClasseImportacao,
  inferirNivelEnsinoPorClasse,
  normalizarTurnoImportacao,
  normalizarGeneroImportacao,
  normalizarAnoLectivoImportacao,
  normalizarRoleImportacao,
  normalizarTextoComparacao,
  ALIASES_ALUNO,
  ALIASES_FUNCIONARIO,
  ALIASES_NOTA
} from '../utils/flexibleExcelImport';

interface ExcelSchoolDataImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  escola: Escola;
  onImportacaoConcluida: (mensagem: string) => void;
}

type StatusValidacaoLinha = 'confirmado' | 'aviso' | 'erro';

interface EditableAlunoRow {
  nomeCompleto: string;
  codigoMatricula: string;
  numeroBI: string;
  genero: 'M' | 'F';
  dataNascimento: string;
  classe: string;
  turmaNome: string;
  curso: string;
  turno: 'Manhã' | 'Tarde' | 'Noite';
  sala: string;
  anoLectivo: string;
  encarregadoNome: string;
  encarregadoTelefone: string;
  estado: Aluno['estado'];
  naturalidade: string;
  provinciaOrigem: string;
  telefone: string;
  nomePai: string;
  nomeMae: string;
  numeroOrdem: string;
}

interface EditableNotaMultiTrim {
  mac1: string;
  npp1: string;
  npt1: string;
  mt1: string;
  mac2: string;
  npp2: string;
  npt2: string;
  mt2: string;
  mac3: string;
  npp3: string;
  npt3: string;
  mt3: string;
}

interface EditableNotaRow {
  alunoNome: string;
  codigoMatricula: string;
  numeroBI: string;
  classe: string;
  turmaNome: string;
  disciplinaNome: string;
  anoLectivo: string;
  trimestre: '1' | '2' | '3';
  mac: string;
  npp: string;
  npt: string;
  mt: string;
  ne: string;
  mf: string;
  temMultiTrim: boolean;
  multiTrim: EditableNotaMultiTrim;
}

interface EditableTurmaRow {
  nomeTurma: string;
  classe: string;
  turno: 'Manhã' | 'Tarde' | 'Noite';
  sala: string;
  capacidade: string;
  curso: string;
  anoLectivo: string;
}

interface EditableDisciplinaRow {
  nomeDisciplina: string;
  sigla: string;
  codigo: string;
  cargaHoraria: string;
  componente: string;
  classes: string;
  ciclo: string;
}

interface EditableFuncionarioRow {
  nomeCompleto: string;
  cargo: string;
  role: string;
  numeroBI: string;
  numeroAgente: string;
  genero: 'M' | 'F';
  telefone: string;
  email: string;
  dataNascimento: string;
  dataAdmissao: string;
  habilitacoes: string;
  especialidade: string;
  ehProfessor: boolean;
}

interface EditableAnoRow {
  rotulo: string;
  dataInicio: string;
  dataFim: string;
}

interface EditableSheetRow {
  rowIndex: number;
  incluir: boolean;
  rawRow: Record<string, any>;
  aluno?: EditableAlunoRow;
  nota?: EditableNotaRow;
  turma?: EditableTurmaRow;
  disciplina?: EditableDisciplinaRow;
  func?: EditableFuncionarioRow;
  ano?: EditableAnoRow;
}

interface SheetPreviewData {
  sheetName: string;
  rowCount: number;
  columns: string[];
  sampleRows: Record<string, any>[];
  allRows: Record<string, any>[];
  editableRows: EditableSheetRow[];
  headerRowIndex: number;
  tipoDetectado: TipoFolhaExcelImport;
  escolaDetectada?: string;
  anoDetectado?: string;
  turmaDetectada?: string;
  classeDetectada?: string;
  selecionado: boolean;
}

interface ValidationResult {
  status: StatusValidacaoLinha;
  motivos: string[];
  duplicado?: boolean;
  alunoNovo?: boolean;
}

const TIPOS_FOLHA_OPCOES: { value: TipoFolhaExcelImport; label: string }[] = [
  { value: 'Alunos', label: 'Alunos / Matrículas' },
  { value: 'Turmas', label: 'Turmas' },
  { value: 'Disciplinas', label: 'Disciplinas' },
  { value: 'Funcionarios', label: 'Funcionários / RH' },
  { value: 'Notas', label: 'Notas / Pautas' },
  { value: 'AnoLectivo', label: 'Ano Lectivo' },
  { value: 'Desconhecido', label: 'Ignorar Folha' }
];

const CLASSES_PRIMARIO = new Set(['1ª', '2ª', '3ª', '4ª', '5ª', '6ª']);
const CLASSES_VALIDAS_MED = [
  'Iniciação',
  '1ª',
  '2ª',
  '3ª',
  '4ª',
  '5ª',
  '6ª',
  '7ª',
  '8ª',
  '9ª',
  '10ª',
  '11ª',
  '12ª',
  '13ª'
];

const fmtNotaNum = (n: number | undefined): string =>
  n !== undefined && Number.isFinite(n) ? String(n) : '';

const parseNotaInput = (raw?: string): { valid: boolean; num?: number } => {
  const txt = (raw ?? '').trim().replace(',', '.');
  if (!txt) return { valid: true, num: undefined };
  const n = Number(txt);
  if (!Number.isFinite(n)) return { valid: false };
  return { valid: true, num: n };
};

function buildEditableRowsForSheet(
  allRows: Record<string, any>[],
  tipo: TipoFolhaExcelImport,
  meta: { anoDetectado?: string; turmaDetectada?: string; classeDetectada?: string },
  anoAlvoFallback: string,
  escolaProvincia: string
): EditableSheetRow[] {
  return allRows.map((row, rowIndex) => {
    const base: EditableSheetRow = { rowIndex, incluir: true, rawRow: row };

    if (tipo === 'Alunos') {
      const nomeCompleto = obterCampoFlexivel(row, ALIASES_ALUNO.nomeCompleto);
      const anoLectivo = normalizarAnoLectivoImportacao(
        obterCampoFlexivel(row, ALIASES_ALUNO.anoLectivo) || meta.anoDetectado,
        anoAlvoFallback
      );
      const classe = normalizarClasse(
        normalizarClasseImportacao(obterCampoFlexivel(row, ALIASES_ALUNO.classe) || meta.classeDetectada || '1ª')
      );
      const turmaNome = obterCampoFlexivel(row, ALIASES_ALUNO.turmaNome) || meta.turmaDetectada || '';
      const estadoRaw = obterCampoFlexivel(row, ALIASES_ALUNO.estado) || 'Ativo';
      const estado: Aluno['estado'] =
        estadoRaw === 'Desistente' || estadoRaw === 'Transferido' ? estadoRaw : 'Ativo';

      base.incluir = Boolean(nomeCompleto.trim());
      base.aluno = {
        nomeCompleto,
        codigoMatricula: obterCampoFlexivel(row, ALIASES_ALUNO.codigoMatricula),
        numeroBI: obterCampoFlexivel(row, ALIASES_ALUNO.numeroBI),
        genero: normalizarGeneroImportacao(obterCampoFlexivel(row, ALIASES_ALUNO.genero)),
        dataNascimento:
          converterValorDataExcel(obterCampoBrutoFlexivel(row, ALIASES_ALUNO.dataNascimento)) || '2014-01-01',
        classe,
        turmaNome,
        curso: obterCampoFlexivel(row, ALIASES_ALUNO.curso),
        turno: normalizarTurnoImportacao(obterCampoFlexivel(row, ALIASES_ALUNO.turno)),
        sala: obterCampoFlexivel(row, ALIASES_ALUNO.sala),
        anoLectivo,
        encarregadoNome: obterCampoFlexivel(row, ALIASES_ALUNO.encarregadoNome) || 'Encarregado de Educação',
        encarregadoTelefone: obterCampoFlexivel(row, ALIASES_ALUNO.encarregadoTelefone),
        estado,
        naturalidade: obterCampoFlexivel(row, ALIASES_ALUNO.naturalidade) || 'Luanda',
        provinciaOrigem: obterCampoFlexivel(row, ALIASES_ALUNO.provinciaOrigem) || escolaProvincia || 'Luanda',
        telefone: obterCampoFlexivel(row, ALIASES_ALUNO.telefone),
        nomePai: obterCampoFlexivel(row, ALIASES_ALUNO.nomePai),
        nomeMae: obterCampoFlexivel(row, ALIASES_ALUNO.nomeMae),
        numeroOrdem: obterCampoFlexivel(row, ALIASES_ALUNO.numeroOrdem)
      };
    } else if (tipo === 'Notas') {
      const alunoNome = obterCampoFlexivel(row, ALIASES_NOTA.alunoNome);
      const codigoMatricula = obterCampoFlexivel(row, ALIASES_NOTA.codigoMatricula);
      const numeroBI = obterCampoFlexivel(row, ALIASES_NOTA.numeroBI);
      const disciplinaNome = obterCampoFlexivel(row, ALIASES_NOTA.disciplinaNome);
      const anoLectivo = normalizarAnoLectivoImportacao(
        obterCampoFlexivel(row, ALIASES_NOTA.anoLectivo) || meta.anoDetectado,
        anoAlvoFallback
      );
      const classe = normalizarClasse(
        normalizarClasseImportacao(obterCampoFlexivel(row, ALIASES_NOTA.classe) || meta.classeDetectada || '1ª')
      );
      const turmaNome = obterCampoFlexivel(row, ALIASES_NOTA.turmaNome) || meta.turmaDetectada || '';
      const trimSingle = obterCampoFlexivel(row, ALIASES_NOTA.trimestre);
      const trimestre: '1' | '2' | '3' = trimSingle.includes('2') ? '2' : trimSingle.includes('3') ? '3' : '1';

      const mt1 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.mt1));
      const mac1 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.mac1));
      const npp1 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.npp1));
      const npt1 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.npt1));
      const mt2 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.mt2));
      const mac2 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.mac2));
      const npp2 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.npp2));
      const npt2 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.npt2));
      const mt3 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.mt3));
      const mac3 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.mac3));
      const npp3 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.npp3));
      const npt3 = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.npt3));
      const neVal = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.ne));
      const mfVal = converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.mf));
      const temMultiTrim = [mt1, mac1, npp1, npt1, mt2, mac2, npp2, npt2, mt3, mac3, npp3, npt3].some(
        v => v !== undefined
      );

      base.incluir = Boolean((alunoNome.trim() || codigoMatricula.trim()) && disciplinaNome.trim());
      base.nota = {
        alunoNome,
        codigoMatricula,
        numeroBI,
        classe,
        turmaNome,
        disciplinaNome,
        anoLectivo,
        trimestre,
        mac: fmtNotaNum(converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.mac))),
        npp: fmtNotaNum(converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.npp))),
        npt: fmtNotaNum(converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.npt))),
        mt: fmtNotaNum(converterNumeroNotaExcel(obterCampoBrutoFlexivel(row, ALIASES_NOTA.mt))),
        ne: fmtNotaNum(neVal),
        mf: fmtNotaNum(mfVal),
        temMultiTrim,
        multiTrim: {
          mac1: fmtNotaNum(mac1),
          npp1: fmtNotaNum(npp1),
          npt1: fmtNotaNum(npt1),
          mt1: fmtNotaNum(mt1),
          mac2: fmtNotaNum(mac2),
          npp2: fmtNotaNum(npp2),
          npt2: fmtNotaNum(npt2),
          mt2: fmtNotaNum(mt2),
          mac3: fmtNotaNum(mac3),
          npp3: fmtNotaNum(npp3),
          npt3: fmtNotaNum(npt3),
          mt3: fmtNotaNum(mt3)
        }
      };
    } else if (tipo === 'Turmas') {
      const nomeTurma = obterCampoFlexivel(row, ['Nome da Turma', 'Nome', 'Turma', 'Designação', 'turmaNome']);
      const classe = normalizarClasse(
        normalizarClasseImportacao(
          obterCampoFlexivel(row, ['Classe', 'classe', 'ClasseID', 'Ano Escolar']) || meta.classeDetectada || '1ª'
        )
      );
      base.incluir = Boolean(nomeTurma.trim() || classe.trim());
      base.turma = {
        nomeTurma: nomeTurma || `${classe} A`,
        classe,
        turno: normalizarTurnoImportacao(obterCampoFlexivel(row, ['Turno', 'Período', 'turno', 'periodo'])),
        sala: obterCampoFlexivel(row, ['Sala', 'Sala de Aula', 'sala']) || 'Sala 01',
        capacidade: String(Number(obterCampoFlexivel(row, ['Capacidade', 'Capacidade Máxima', 'Vagas', 'capacidade'])) || 45),
        curso: obterCampoFlexivel(row, ['Curso', 'Curso / Área', 'Especialidade', 'curso']),
        anoLectivo: normalizarAnoLectivoImportacao(
          obterCampoFlexivel(row, ['Ano Lectivo', 'Ano Letivo', 'AnoLectivo']) || meta.anoDetectado,
          anoAlvoFallback
        )
      };
    } else if (tipo === 'Disciplinas') {
      const nomeDisciplina = obterCampoFlexivel(row, ['Disciplina', 'Nome', 'Nome da Disciplina', 'Cadeira']);
      base.incluir = Boolean(nomeDisciplina.trim());
      base.disciplina = {
        nomeDisciplina,
        sigla: obterCampoFlexivel(row, ['Sigla', 'sigla']) || nomeDisciplina.substring(0, 3).toUpperCase(),
        codigo: obterCampoFlexivel(row, ['Codigo', 'Código', 'codigo']) || `${nomeDisciplina.substring(0, 3).toUpperCase()}-MED`,
        cargaHoraria: String(Number(obterCampoFlexivel(row, ['CargaHoraria', 'Carga Horária', 'cargaHoraria'])) || 4),
        componente: obterCampoFlexivel(row, ['Componente', 'componente']) || 'Geral',
        classes: obterCampoFlexivel(row, ['Classes', 'Classe', 'classes', 'classe']),
        ciclo: obterCampoFlexivel(row, ['Ciclo', 'ciclo']) || 'Geral'
      };
    } else if (tipo === 'Funcionarios') {
      const nomeCompleto = obterCampoFlexivel(row, ALIASES_FUNCIONARIO.nomeCompleto);
      const cargo = obterCampoFlexivel(row, ALIASES_FUNCIONARIO.cargo) || 'Professor';
      const role = normalizarRoleImportacao(obterCampoFlexivel(row, ALIASES_FUNCIONARIO.role), cargo);
      base.incluir = Boolean(nomeCompleto.trim()) && role !== 'AdminGeral';
      base.func = {
        nomeCompleto,
        cargo,
        role,
        numeroBI: obterCampoFlexivel(row, ALIASES_FUNCIONARIO.numeroBI).replace(/\*\*\*.*?\*\*\*/g, '').trim(),
        numeroAgente: obterCampoFlexivel(row, ALIASES_FUNCIONARIO.numeroAgente),
        genero: normalizarGeneroImportacao(obterCampoFlexivel(row, ALIASES_FUNCIONARIO.genero)),
        telefone: obterCampoFlexivel(row, ALIASES_FUNCIONARIO.telefone).replace(/\*\*\*.*?\*\*\*/g, '').trim(),
        email: obterCampoFlexivel(row, ALIASES_FUNCIONARIO.email).replace(/\*\*\*.*?\*\*\*/g, '').trim(),
        dataNascimento:
          converterValorDataExcel(obterCampoBrutoFlexivel(row, ALIASES_FUNCIONARIO.dataNascimento)) || '1990-01-01',
        dataAdmissao:
          converterValorDataExcel(obterCampoBrutoFlexivel(row, ALIASES_FUNCIONARIO.dataAdmissao)) ||
          new Date().toISOString().split('T')[0],
        habilitacoes: obterCampoFlexivel(row, ALIASES_FUNCIONARIO.habilitacoes) || 'Licenciatura',
        especialidade: obterCampoFlexivel(row, ALIASES_FUNCIONARIO.especialidade),
        ehProfessor:
          role === 'Professor' ||
          ['sim', 'true', '1'].includes(normalizarTextoComparacao(obterCampoFlexivel(row, ALIASES_FUNCIONARIO.ehProfessor)))
      };
    } else if (tipo === 'AnoLectivo') {
      const rotulo = normalizarAnoLectivoImportacao(
        obterCampoFlexivel(row, ['Rotulo', 'AnoLectivo', 'Ano Lectivo', 'Ano Letivo', 'Ano']),
        anoAlvoFallback
      );
      base.incluir = Boolean(rotulo);
      base.ano = {
        rotulo,
        dataInicio: converterValorDataExcel(obterCampoBrutoFlexivel(row, ['DataInicio', 'Data Início', 'Inicio'])) || '2025-09-01',
        dataFim: converterValorDataExcel(obterCampoBrutoFlexivel(row, ['DataFim', 'Data Fim', 'Fim'])) || '2026-07-31'
      };
    }

    return base;
  });
}

export const ExcelSchoolDataImportModal: React.FC<ExcelSchoolDataImportModalProps> = ({
  isOpen,
  onClose,
  escola,
  onImportacaoConcluida
}) => {
  const [fileName, setFileName] = useState('');
  const [loading, setLoading] = useState(false);
  const [sheets, setSheets] = useState<SheetPreviewData[]>([]);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);

  // Configurações flexíveis do Ano Letivo e origem
  const [anoLetivoAlvo, setAnoLetivoAlvo] = useState(escola.anoLectivoActivo || '');
  const [escolaOrigemDetectada, setEscolaOrigemDetectada] = useState('');
  const [definirComoAtivo, setDefinirComoAtivo] = useState(false);
  const [respeitarVagasTurma, setRespeitarVagasTurma] = useState(true);
  const [validarNotasAoImportar, setValidarNotasAoImportar] = useState(true);
  const [dataInicioAno, setDataInicioAno] = useState('2025-09-01');
  const [dataFimAno, setDataFimAno] = useState('2026-07-31');

  // Pré-visualização e filtro de validação interativa
  const [modoVisualizacao, setModoVisualizacao] = useState<'validacao' | 'original'>('validacao');
  const [filtroValidacao, setFiltroValidacao] = useState<'todos' | StatusValidacaoLinha>('todos');
  const [pesquisaLinha, setPesquisaLinha] = useState('');

  const [confirmouTiposDados, setConfirmouTiposDados] = useState(false);
  const [confirmouAnoLetivo, setConfirmouAnoLetivo] = useState(true);
  const [feedback, setFeedback] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);

  const alunosEscolaBase = useMemo(
    () => dbService.getAlunos().filter(a => a.escolaId === escola.id),
    [escola.id, isOpen]
  );
  const turmasEscolaBase = useMemo(
    () => dbService.getTurmas().filter(t => t.escolaId === escola.id),
    [escola.id, isOpen]
  );
  const disciplinasEscolaBase = useMemo(
    () => dbService.getDisciplinas().filter(d => !d.escolaId || d.escolaId === escola.id),
    [escola.id, isOpen]
  );
  const funcsEscolaBase = useMemo(
    () => dbService.getFuncionariosBruto().filter(f => f.escolaId === escola.id),
    [escola.id, isOpen]
  );

  // Lista combinada de nomes de estudantes (existentes + folha Alunos do Excel) para autocompletar
  const nomesAlunosSugeridos = useMemo(() => {
    const setNomes = new Set<string>();
    alunosEscolaBase.forEach(a => {
      if (a.nomeCompleto) setNomes.add(a.nomeCompleto);
    });
    sheets
      .filter(s => s.selecionado && s.tipoDetectado === 'Alunos')
      .forEach(s => {
        s.editableRows.forEach(r => {
          if (r.incluir && r.aluno?.nomeCompleto?.trim()) {
            setNomes.add(r.aluno.nomeCompleto.trim());
          }
        });
      });
    return Array.from(setNomes).sort((a, b) => a.localeCompare(b, 'pt'));
  }, [alunosEscolaBase, sheets]);

  // Mapa rápido de alunos presentes em folhas 'Alunos' do próprio Excel
  const alunosDoExcelLookup = useMemo(() => {
    const lista: Array<{ nomeNorm: string; matNorm: string; biNorm: string }> = [];
    sheets
      .filter(s => s.selecionado && s.tipoDetectado === 'Alunos')
      .forEach(s => {
        s.editableRows.forEach(r => {
          if (r.incluir && r.aluno?.nomeCompleto?.trim()) {
            lista.push({
              nomeNorm: normalizarTextoComparacao(r.aluno.nomeCompleto),
              matNorm: normalizarTextoComparacao(r.aluno.codigoMatricula),
              biNorm: normalizarTextoComparacao(r.aluno.numeroBI)
            });
          }
        });
      });
    return lista;
  }, [sheets]);

  const avaliarValidacaoLinha = (
    row: EditableSheetRow,
    tipo: TipoFolhaExcelImport
  ): ValidationResult => {
    const anoRefGlobal = normalizarAnoLectivoImportacao(anoLetivoAlvo, escola.anoLectivoActivo);

    if (tipo === 'Alunos' && row.aluno) {
      const a = row.aluno;
      const erros: string[] = [];
      const avisos: string[] = [];
      if (!a.nomeCompleto.trim()) erros.push('Nome completo em falta');
      const classeNorm = normalizarClasse(normalizarClasseImportacao(a.classe || ''));
      if (!classeNorm) erros.push('Classe inválida ou em falta');

      const anoAl = normalizarAnoLectivoImportacao(a.anoLectivo, anoRefGlobal);
      const dup = alunosEscolaBase.find(ex => {
        if (a.codigoMatricula && ex.codigoMatricula && normalizarTextoComparacao(ex.codigoMatricula) === normalizarTextoComparacao(a.codigoMatricula)) {
          return true;
        }
        if (
          a.numeroBI &&
          a.numeroBI !== 'S/Doc' &&
          ex.numeroBI &&
          normalizarTextoComparacao(ex.numeroBI) === normalizarTextoComparacao(a.numeroBI)
        ) {
          return true;
        }
        if (
          a.nomeCompleto &&
          normalizarTextoComparacao(ex.nomeCompleto) === normalizarTextoComparacao(a.nomeCompleto) &&
          (!anoAl || (ex.anoLectivo || ex.anoMatricula) === anoAl) &&
          (!a.dataNascimento || !ex.dataNascimento || ex.dataNascimento === a.dataNascimento)
        ) {
          return true;
        }
        return false;
      });

      if (dup) {
        avisos.push('Já registado na escola (será ignorado se mantido)');
      }
      if (!a.turmaNome.trim()) {
        avisos.push('Sem turma — criará turma automática');
      }

      if (erros.length > 0) return { status: 'erro', motivos: erros };
      if (avisos.length > 0) return { status: 'aviso', motivos: avisos, duplicado: Boolean(dup) };
      return { status: 'confirmado', motivos: ['Registo completo confirmado'] };
    }

    if (tipo === 'Notas' && row.nota) {
      const n = row.nota;
      const erros: string[] = [];
      const avisos: string[] = [];

      if (!n.alunoNome.trim() && !n.codigoMatricula.trim()) {
        erros.push('Estudante não identificado');
      }
      if (!n.disciplinaNome.trim()) {
        erros.push('Disciplina em falta');
      }

      const classeNorm = normalizarClasse(normalizarClasseImportacao(n.classe || '1ª'));
      const maxEscala = CLASSES_PRIMARIO.has(classeNorm) ? 10 : 20;

      const camposNota = n.temMultiTrim
        ? [
            n.multiTrim.mac1,
            n.multiTrim.npp1,
            n.multiTrim.npt1,
            n.multiTrim.mt1,
            n.multiTrim.mac2,
            n.multiTrim.npp2,
            n.multiTrim.npt2,
            n.multiTrim.mt2,
            n.multiTrim.mac3,
            n.multiTrim.npp3,
            n.multiTrim.npt3,
            n.multiTrim.mt3,
            n.ne,
            n.mf
          ]
        : [n.mac, n.npp, n.npt, n.mt, n.ne, n.mf];

      let qtdNotasPreenchidas = 0;
      let temNotaForaEscala = false;
      camposNota.forEach(val => {
        const parsed = parseNotaInput(val);
        if (!parsed.valid) {
          temNotaForaEscala = true;
        } else if (parsed.num !== undefined) {
          qtdNotasPreenchidas++;
          if (parsed.num < 0 || parsed.num > maxEscala) {
            temNotaForaEscala = true;
          }
        }
      });

      if (temNotaForaEscala) {
        erros.push(`Nota inválida ou fora da escala (0–${maxEscala})`);
      }
      if (qtdNotasPreenchidas === 0) {
        avisos.push('Sem notas numéricas preenchidas');
      }

      const nomeNorm = normalizarTextoComparacao(n.alunoNome);
      const matNorm = normalizarTextoComparacao(n.codigoMatricula);
      const biNorm = normalizarTextoComparacao(n.numeroBI);

      const encontradoEscola = alunosEscolaBase.some(
        a =>
          (matNorm && a.codigoMatricula && normalizarTextoComparacao(a.codigoMatricula) === matNorm) ||
          (biNorm && a.numeroBI && normalizarTextoComparacao(a.numeroBI) === biNorm) ||
          (nomeNorm && normalizarTextoComparacao(a.nomeCompleto) === nomeNorm)
      );
      const encontradoExcel = alunosDoExcelLookup.some(
        a =>
          (matNorm && a.matNorm === matNorm) ||
          (biNorm && a.biNorm === biNorm) ||
          (nomeNorm && a.nomeNorm === nomeNorm)
      );

      if (!encontradoEscola && !encontradoExcel && (nomeNorm || matNorm)) {
        avisos.push('Aluno novo (não encontrado) — será criado ao importar ou corrija o nome');
      }

      if (n.disciplinaNome.trim()) {
        const discExiste = disciplinasEscolaBase.some(
          d => normalizarTextoComparacao(d.nome) === normalizarTextoComparacao(n.disciplinaNome)
        );
        if (!discExiste) {
          avisos.push('Disciplina nova — será registada');
        }
      }

      if (erros.length > 0) return { status: 'erro', motivos: erros };
      if (avisos.length > 0) {
        return {
          status: 'aviso',
          motivos: avisos,
          alunoNovo: !encontradoEscola && !encontradoExcel
        };
      }
      return { status: 'confirmado', motivos: ['Aluno, disciplina e notas confirmados'] };
    }

    if (tipo === 'Turmas' && row.turma) {
      const t = row.turma;
      if (!t.nomeTurma.trim()) return { status: 'erro', motivos: ['Nome da turma em falta'] };
      const dupT = turmasEscolaBase.some(
        ex =>
          normalizarTextoComparacao(ex.nome) === normalizarTextoComparacao(t.nomeTurma) &&
          (!t.anoLectivo || ex.anoLectivo === t.anoLectivo)
      );
      if (dupT) return { status: 'aviso', motivos: ['Turma já existente neste ano'] };
      return { status: 'confirmado', motivos: ['Turma confirmada'] };
    }

    if (tipo === 'Disciplinas' && row.disciplina) {
      const d = row.disciplina;
      if (!d.nomeDisciplina.trim()) return { status: 'erro', motivos: ['Nome da disciplina em falta'] };
      const dupD = disciplinasEscolaBase.some(
        ex => normalizarTextoComparacao(ex.nome) === normalizarTextoComparacao(d.nomeDisciplina)
      );
      if (dupD) return { status: 'aviso', motivos: ['Disciplina já existente na escola'] };
      return { status: 'confirmado', motivos: ['Disciplina confirmada'] };
    }

    if (tipo === 'Funcionarios' && row.func) {
      const f = row.func;
      if (!f.nomeCompleto.trim()) return { status: 'erro', motivos: ['Nome do funcionário em falta'] };
      if (f.role === 'AdminGeral') return { status: 'erro', motivos: ['Perfil AdminGeral não importável'] };
      const dupF = funcsEscolaBase.some(
        ex =>
          (f.numeroBI && ex.numeroBI && normalizarTextoComparacao(ex.numeroBI) === normalizarTextoComparacao(f.numeroBI)) ||
          (f.numeroAgente && ex.numeroAgente && normalizarTextoComparacao(ex.numeroAgente) === normalizarTextoComparacao(f.numeroAgente)) ||
          normalizarTextoComparacao(ex.nomeCompleto) === normalizarTextoComparacao(f.nomeCompleto)
      );
      if (dupF) return { status: 'aviso', motivos: ['Funcionário já existente'] };
      return { status: 'confirmado', motivos: ['Funcionário confirmado'] };
    }

    if (tipo === 'AnoLectivo' && row.ano) {
      if (!row.ano.rotulo.trim()) return { status: 'erro', motivos: ['Rótulo do ano em falta'] };
      return { status: 'confirmado', motivos: ['Configuração de ano confirmada'] };
    }

    return { status: 'aviso', motivos: ['Folha ignorada ou sem mapeamento'] };
  };

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    setLoading(true);
    setFileName(uploadedFile.name);
    setFeedback(null);
    setFiltroValidacao('todos');
    setPesquisaLinha('');

    try {
      const buffer = await uploadedFile.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', cellDates: true });

      let escolaEncontrada = '';
      let anoEncontradoGlobal = '';

      const rawParsed = wb.SheetNames.map(sheetName => {
        const ws = wb.Sheets[sheetName];
        const parsed = extrairLinhasComCabecalhoAutomatico(XLSX, ws);
        const tipoDetectado = classificarFolhaExcel(sheetName, parsed.headers);

        if (!escolaEncontrada && parsed.metadados.escolaDetectada) {
          escolaEncontrada = parsed.metadados.escolaDetectada;
        }
        if (!anoEncontradoGlobal && parsed.metadados.anoLectivoDetectado) {
          anoEncontradoGlobal = parsed.metadados.anoLectivoDetectado;
        }
        return { sheetName, parsed, tipoDetectado };
      });

      const anoFallback = anoEncontradoGlobal || anoLetivoAlvo || escola.anoLectivoActivo || '';

      const parsedSheets: SheetPreviewData[] = rawParsed.map(({ sheetName, parsed, tipoDetectado }) => {
        const meta = {
          anoDetectado: parsed.metadados.anoLectivoDetectado,
          turmaDetectada: parsed.metadados.turmaDetectada,
          classeDetectada: parsed.metadados.classeDetectada
        };
        const editableRows = buildEditableRowsForSheet(
          parsed.rows,
          tipoDetectado,
          meta,
          anoFallback,
          escola.provincia || 'Luanda'
        );

        return {
          sheetName,
          rowCount: parsed.rows.length,
          columns: parsed.headers,
          sampleRows: parsed.rows.slice(0, 50),
          allRows: parsed.rows,
          editableRows,
          headerRowIndex: parsed.headerRowIndex,
          tipoDetectado,
          escolaDetectada: parsed.metadados.escolaDetectada,
          anoDetectado: parsed.metadados.anoLectivoDetectado,
          turmaDetectada: parsed.metadados.turmaDetectada,
          classeDetectada: parsed.metadados.classeDetectada,
          selecionado: tipoDetectado !== 'Desconhecido' && parsed.rows.length > 0
        };
      });

      setSheets(parsedSheets);
      setSelectedSheetIndex(0);
      setEscolaOrigemDetectada(escolaEncontrada);

      const folhaAno = parsedSheets.find(s => s.tipoDetectado === 'AnoLectivo');
      if (folhaAno && folhaAno.allRows.length > 0) {
        const primeiro = folhaAno.allRows[0];
        const rot = obterCampoFlexivel(primeiro, ['Rotulo', 'AnoLectivo', 'Ano Lectivo', 'Ano Letivo', 'Ano']);
        if (rot) anoEncontradoGlobal = normalizarAnoLectivoImportacao(rot, anoEncontradoGlobal);
      }

      if (anoEncontradoGlobal) {
        setAnoLetivoAlvo(anoEncontradoGlobal);
      }

      setLoading(false);
    } catch (err: any) {
      console.error(err);
      setFeedback({ tipo: 'erro', texto: `Erro ao ler ficheiro Excel: ${err.message || 'Formato não reconhecido'}` });
      setLoading(false);
    }
  };

  const handleToggleSheet = (index: number) => {
    setSheets(prev => prev.map((s, idx) => (idx === index ? { ...s, selecionado: !s.selecionado } : s)));
  };

  const handleAlterarTipoSheet = (index: number, novoTipo: TipoFolhaExcelImport) => {
    const anoFallback = anoLetivoAlvo || escola.anoLectivoActivo || '';
    setSheets(prev =>
      prev.map((s, idx) => {
        if (idx !== index) return s;
        return {
          ...s,
          tipoDetectado: novoTipo,
          selecionado: novoTipo !== 'Desconhecido',
          editableRows: buildEditableRowsForSheet(
            s.allRows,
            novoTipo,
            { anoDetectado: s.anoDetectado, turmaDetectada: s.turmaDetectada, classeDetectada: s.classeDetectada },
            anoFallback,
            escola.provincia || 'Luanda'
          )
        };
      })
    );
  };

  const updateEditableRow = (
    sheetIdx: number,
    rowIndex: number,
    updater: (row: EditableSheetRow) => EditableSheetRow
  ) => {
    setSheets(prev =>
      prev.map((s, sIdx) => {
        if (sIdx !== sheetIdx) return s;
        return {
          ...s,
          editableRows: s.editableRows.map(r => (r.rowIndex === rowIndex ? updater(r) : r))
        };
      })
    );
  };

  const handleDesmarcarComErro = (sheetIdx: number) => {
    setSheets(prev =>
      prev.map((s, sIdx) => {
        if (sIdx !== sheetIdx) return s;
        return {
          ...s,
          editableRows: s.editableRows.map(r => {
            const val = avaliarValidacaoLinha(r, s.tipoDetectado);
            return val.status === 'erro' ? { ...r, incluir: false } : r;
          })
        };
      })
    );
  };

  const handleSelecionarSoConfirmados = (sheetIdx: number) => {
    setSheets(prev =>
      prev.map((s, sIdx) => {
        if (sIdx !== sheetIdx) return s;
        return {
          ...s,
          editableRows: s.editableRows.map(r => {
            const val = avaliarValidacaoLinha(r, s.tipoDetectado);
            return { ...r, incluir: val.status === 'confirmado' };
          })
        };
      })
    );
  };

  const handleBaixarModeloExemplo = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          Rotulo: escola.anoLectivoActivo || '2025/2026',
          DataInicio: '2025-09-01',
          DataFim: '2026-07-31',
          Estado: 'Aberto',
          Descricao: 'Ano Lectivo Oficial MED Angola'
        }
      ]),
      'Ano_Lectivo'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { Nome: '7ª A', Classe: '7ª', NivelEnsino: 'ICiclo', Turno: 'Manhã', Sala: 'Sala 01', Capacidade: 45, AnoLectivo: escola.anoLectivoActivo || '2025/2026', Curso: 'Geral' },
        { Nome: '10ª CFB-1', Classe: '10ª', NivelEnsino: 'IICiclo', Turno: 'Tarde', Sala: 'Sala 04', Capacidade: 40, AnoLectivo: escola.anoLectivoActivo || '2025/2026', Curso: 'Ciências Físicas e Biológicas (PUNIV)' }
      ]),
      'Turmas'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          NumeroOrdem: 1,
          CodigoMatricula: 'MED-2025-001',
          NomeCompleto: 'António Domingos Manuel',
          Genero: 'M',
          DataNascimento: '2010-04-12',
          BI: '005432198LA045',
          Telefone: '923456789',
          Encarregado: 'Manuel Domingos',
          TelefoneEncarregado: '912345678',
          Classe: '7ª',
          TurmaNome: '7ª A',
          Estado: 'Ativo'
        }
      ]),
      'Alunos'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { Nome: 'Língua Portuguesa', Sigla: 'LP', Codigo: 'LP-MED', CargaHoraria: 5, Componente: 'Geral', Classes: '7ª, 8ª, 9ª' },
        { Nome: 'Matemática', Sigla: 'MAT', Codigo: 'MAT-MED', CargaHoraria: 5, Componente: 'Geral', Classes: '7ª, 8ª, 9ª' }
      ]),
      'Disciplinas'
    );
    XLSX.writeFile(wb, 'Modelo_Oficial_Importacao_Escolar_MED_Angola.xlsx');
  };

  const handleConfirmarImportacao = () => {
    if (sheets.length === 0) {
      setFeedback({ tipo: 'erro', texto: 'Por favor, carregue primeiro um ficheiro Excel válido.' });
      return;
    }
    if (!confirmouTiposDados) {
      setFeedback({ tipo: 'erro', texto: 'Por favor, confirme a revisão e validação dos dados antes de importar.' });
      return;
    }

    // Impedir importação se houver linhas selecionadas com erro crítico
    const errosMarcados: string[] = [];
    sheets
      .filter(s => s.selecionado && s.tipoDetectado !== 'Desconhecido')
      .forEach(s => {
        s.editableRows.forEach(r => {
          if (!r.incluir) return;
          const v = avaliarValidacaoLinha(r, s.tipoDetectado);
          if (v.status === 'erro') {
            errosMarcados.push(`${s.sheetName} (Linha ${r.rowIndex + 1}): ${v.motivos.join(', ')}`);
          }
        });
      });

    if (errosMarcados.length > 0) {
      setFeedback({
        tipo: 'erro',
        texto: `Corrija ou desmarque ${errosMarcados.length} linha(s) com erro antes de confirmar (ex: ${errosMarcados[0]}).`
      });
      return;
    }

    setLoading(true);

    try {
      const escolaId = escola.id;
      const anoAlvoNorm = normalizarAnoLectivoImportacao(anoLetivoAlvo, escola.anoLectivoActivo);
      let totalAlunos = 0;
      let totalTurmas = 0;
      let totalDisciplinas = 0;
      let totalFuncionarios = 0;
      let totalNotas = 0;
      let totalDuplicadosIgnorados = 0;
      let totalIgnoradosSemVaga = 0;

      // 1. Ano Lectivo
      const folhaAno = sheets.find(s => s.selecionado && s.tipoDetectado === 'AnoLectivo');
      let anoCadastrado = false;
      if (folhaAno) {
        const linhaAno = folhaAno.editableRows.find(r => r.incluir && r.ano);
        if (linhaAno?.ano) {
          const rotulo = normalizarAnoLectivoImportacao(linhaAno.ano.rotulo, anoAlvoNorm);
          const dtIni = linhaAno.ano.dataInicio || dataInicioAno;
          const dtFim = linhaAno.ano.dataFim || dataFimAno;
          if (rotulo) {
            const novaConfigAno: AnoLectivoConfig = {
              id: `ano-${escolaId}-${rotulo.replace(/\//g, '-')}`,
              escolaId,
              rotulo,
              dataInicio: dtIni,
              dataFim: dtFim,
              estado: 'Aberto',
              trimestres: [
                { trimestre: '1º Trimestre', nome: 'Iº Trimestre', dataInicio: dtIni, dataFim: '2025-12-15', estado: 'Aberto' },
                { trimestre: '2º Trimestre', nome: 'IIº Trimestre', dataInicio: '2026-01-05', dataFim: '2026-04-10', estado: 'Aberto' },
                { trimestre: '3º Trimestre', nome: 'IIIº Trimestre', dataInicio: '2026-04-20', dataFim: dtFim, estado: 'Aberto' }
              ],
              criadoEm: new Date().toISOString(),
              descricao: `Importado via Excel${escolaOrigemDetectada ? ` (Origem: ${escolaOrigemDetectada})` : ''}`
            };
            dbService.salvarAnoLectivoConfig(novaConfigAno);
            anoCadastrado = true;
          }
        }
      }

      if (!anoCadastrado && anoAlvoNorm) {
        const anosExistentes = dbService.getAnosLectivos(escolaId);
        if (!anosExistentes.includes(anoAlvoNorm)) {
          const novaConfigAno: AnoLectivoConfig = {
            id: `ano-${escolaId}-${anoAlvoNorm.replace(/\//g, '-')}`,
            escolaId,
            rotulo: anoAlvoNorm,
            dataInicio: dataInicioAno,
            dataFim: dataFimAno,
            estado: 'Aberto',
            trimestres: [
              { trimestre: '1º Trimestre', nome: 'Iº Trimestre', dataInicio: dataInicioAno, dataFim: '2025-12-15', estado: 'Aberto' },
              { trimestre: '2º Trimestre', nome: 'IIº Trimestre', dataInicio: '2026-01-05', dataFim: '2026-04-10', estado: 'Aberto' },
              { trimestre: '3º Trimestre', nome: 'IIIº Trimestre', dataInicio: '2026-04-20', dataFim: dataFimAno, estado: 'Aberto' }
            ],
            criadoEm: new Date().toISOString(),
            descricao: 'Criado via Importador Flexível Excel'
          };
          dbService.salvarAnoLectivoConfig(novaConfigAno);
        }
      }

      if (definirComoAtivo && anoAlvoNorm) {
        dbService.salvarEscola({ ...escola, anoLectivoActivo: anoAlvoNorm });
      }

      // 2. Coleções base
      const turmasExistentes = [...dbService.getTurmas()];
      const alunosExistentes = [...dbService.getAlunos()];
      const discExistentes = [...dbService.getDisciplinas()];
      const funcsExistentes = [...dbService.getFuncionariosBruto()];
      const notasExistentes = [...dbService.getNotasConsolidadas()];

      const ensureTurma = (
        nomeTurmaRaw: string,
        classeRaw: string,
        turnoRaw: string,
        cursoRaw: string,
        salaRaw: string,
        anoRow: string,
        capacidadeRaw?: number
      ): Turma | null => {
        const classeNorm = normalizarClasse(normalizarClasseImportacao(classeRaw || '1ª'));
        const anoT = normalizarAnoLectivoImportacao(anoRow, anoAlvoNorm);
        const nomeFinal = (nomeTurmaRaw || '').trim() || `${classeNorm} A`;

        const found = turmasExistentes.find(
          t =>
            t.escolaId === escolaId &&
            normalizarTextoComparacao(t.nome) === normalizarTextoComparacao(nomeFinal) &&
            (!anoT || t.anoLectivo === anoT)
        );
        if (found) return found;

        const novaT: Turma = {
          id: `turma-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          escolaId,
          nome: nomeFinal,
          classe: classeNorm,
          nivelEnsino: inferirNivelEnsinoPorClasse(classeNorm),
          turno: normalizarTurnoImportacao(turnoRaw),
          sala: salaRaw || 'Sala 01',
          capacidade: capacidadeRaw || 45,
          capacidadeMaxima: capacidadeRaw || 45,
          anoLectivo: anoT,
          curso: cursoRaw || (['10ª', '11ª', '12ª', '13ª'].includes(classeNorm) ? 'Ciências Físicas e Biológicas (PUNIV)' : 'Ensino Geral')
        };
        turmasExistentes.push(novaT);
        firebaseSyncEngine.salvarTurma(novaT);
        totalTurmas++;
        return novaT;
      };

      const ensureDisciplina = (nomeDiscRaw: string, classeNorm?: string): Disciplina | null => {
        const nomeD = (nomeDiscRaw || '').trim();
        if (!nomeD || nomeD === '—') return null;
        const found = discExistentes.find(
          d => (!d.escolaId || d.escolaId === escolaId) && normalizarTextoComparacao(d.nome) === normalizarTextoComparacao(nomeD)
        );
        if (found) return found;
        const novaD: Disciplina = {
          id: `disc-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          escolaId,
          nome: nomeD,
          sigla: nomeD.substring(0, 3).toUpperCase(),
          codigo: `${nomeD.substring(0, 3).toUpperCase()}-MED`,
          cargaHorariaSemanal: 4,
          componente: 'Geral' as any,
          nivelEnsino: inferirNivelEnsinoPorClasse(classeNorm || '10ª'),
          classe: classeNorm || undefined,
          classes: classeNorm ? [classeNorm] : undefined,
          anoLectivo: anoAlvoNorm
        };
        discExistentes.push(novaD);
        firebaseSyncEngine.salvarDisciplina(novaD);
        totalDisciplinas++;
        return novaD;
      };

      // 3. Turmas (usando linhas editadas/validadas)
      for (const sheet of sheets.filter(s => s.selecionado && s.tipoDetectado === 'Turmas')) {
        for (const row of sheet.editableRows) {
          if (!row.incluir || !row.turma) continue;
          const t = row.turma;
          if (!t.nomeTurma.trim() && !t.classe.trim()) continue;
          ensureTurma(
            t.nomeTurma,
            t.classe,
            t.turno,
            t.curso,
            t.sala,
            t.anoLectivo || anoAlvoNorm,
            Number(t.capacidade) || 45
          );
        }
      }

      // 4. Disciplinas (usando linhas editadas/validadas)
      for (const sheet of sheets.filter(s => s.selecionado && s.tipoDetectado === 'Disciplinas')) {
        for (const row of sheet.editableRows) {
          if (!row.incluir || !row.disciplina) continue;
          const d = row.disciplina;
          if (!d.nomeDisciplina.trim()) continue;
          const classesArray = d.classes
            ? d.classes.split(/[,;]/).map(c => normalizarClasse(normalizarClasseImportacao(c.trim()))).filter(Boolean)
            : [];
          const existing = discExistentes.find(
            ex => (!ex.escolaId || ex.escolaId === escolaId) && normalizarTextoComparacao(ex.nome) === normalizarTextoComparacao(d.nomeDisciplina)
          );
          if (!existing) {
            const novaDisc: Disciplina = {
              id: `disc-imp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              escolaId,
              nome: d.nomeDisciplina.trim(),
              sigla: d.sigla || d.nomeDisciplina.substring(0, 3).toUpperCase(),
              codigo: d.codigo || `${d.nomeDisciplina.substring(0, 3).toUpperCase()}-MED`,
              cargaHorariaSemanal: Number(d.cargaHoraria) || 4,
              componente: (d.componente || 'Geral') as any,
              nivelEnsino: inferirNivelEnsinoPorClasse(classesArray[0] || '7ª'),
              classe: classesArray[0] || undefined,
              classes: classesArray.length > 0 ? classesArray : undefined,
              ciclo: d.ciclo || 'Geral',
              anoLectivo: anoAlvoNorm
            };
            discExistentes.push(novaDisc);
            firebaseSyncEngine.salvarDisciplina(novaDisc);
            totalDisciplinas++;
          }
        }
      }

      // 5. Funcionários (usando linhas editadas/validadas)
      for (const sheet of sheets.filter(s => s.selecionado && s.tipoDetectado === 'Funcionarios')) {
        for (const row of sheet.editableRows) {
          if (!row.incluir || !row.func) continue;
          const f = row.func;
          if (!f.nomeCompleto.trim()) continue;
          const roleF = normalizarRoleImportacao(f.role, f.cargo);
          if (roleF === 'AdminGeral') continue;

          const existente = funcsExistentes.find(
            ex =>
              ex.escolaId === escolaId &&
              ((f.numeroBI && ex.numeroBI && normalizarTextoComparacao(ex.numeroBI) === normalizarTextoComparacao(f.numeroBI)) ||
                (f.numeroAgente && ex.numeroAgente && normalizarTextoComparacao(ex.numeroAgente) === normalizarTextoComparacao(f.numeroAgente)) ||
                normalizarTextoComparacao(ex.nomeCompleto) === normalizarTextoComparacao(f.nomeCompleto))
          );
          if (existente) {
            totalDuplicadosIgnorados++;
            continue;
          }

          const novoFunc: Funcionario = {
            id: `func-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            escolaId,
            nomeCompleto: f.nomeCompleto.trim(),
            numeroBI: f.numeroBI || `BI-${Date.now().toString().slice(-6)}`,
            numeroAgente: f.numeroAgente || undefined,
            genero: f.genero,
            dataNascimento: f.dataNascimento || '1990-01-01',
            telefone: f.telefone,
            email: f.email || `${normalizarTextoComparacao(f.nomeCompleto).replace(/\s+/g, '.')}@escola.gov.ao`,
            cargo: f.cargo || 'Professor',
            role: roleF,
            ehProfessor: roleF === 'Professor' || f.ehProfessor,
            ehAdministrativoQueLeciona: false,
            fotoUrl: '',
            habilitacoes: f.habilitacoes || 'Licenciatura',
            especialidade: f.especialidade || undefined,
            dataAdmissao: f.dataAdmissao || new Date().toISOString().split('T')[0],
            ativo: true,
            statusConta: 'Ativa',
            atualizadoEm: new Date().toISOString()
          };
          funcsExistentes.push(novoFunc);
          firebaseSyncEngine.salvarFuncionariosLote([novoFunc]);
          totalFuncionarios++;
        }
      }

      // 6. Alunos (usando linhas editadas/validadas)
      const ocupacaoPorTurma = new Map<string, number>();
      alunosExistentes
        .filter(a => a.escolaId === escolaId && a.estado !== 'Desistente' && a.estado !== 'Transferido')
        .forEach(a => {
          if (a.turmaId) ocupacaoPorTurma.set(a.turmaId, (ocupacaoPorTurma.get(a.turmaId) || 0) + 1);
        });

      for (const sheet of sheets.filter(s => s.selecionado && s.tipoDetectado === 'Alunos')) {
        for (const row of sheet.editableRows) {
          if (!row.incluir || !row.aluno) continue;
          const a = row.aluno;
          const nomeAluno = a.nomeCompleto.trim();
          if (!nomeAluno) continue;

          const anoAluno = normalizarAnoLectivoImportacao(a.anoLectivo, anoAlvoNorm);
          const classe = normalizarClasse(normalizarClasseImportacao(a.classe || '1ª'));
          const turmaObj = ensureTurma(a.turmaNome, classe, a.turno, a.curso, a.sala, anoAluno);
          const turmaId = turmaObj?.id || '';

          const duplicadoExistente = alunosExistentes.find(ex => {
            if (ex.escolaId !== escolaId) return false;
            if (a.codigoMatricula && ex.codigoMatricula && normalizarTextoComparacao(ex.codigoMatricula) === normalizarTextoComparacao(a.codigoMatricula)) return true;
            if (a.numeroBI && a.numeroBI !== 'S/Doc' && ex.numeroBI && normalizarTextoComparacao(ex.numeroBI) === normalizarTextoComparacao(a.numeroBI)) return true;
            if (
              normalizarTextoComparacao(ex.nomeCompleto) === normalizarTextoComparacao(nomeAluno) &&
              (!anoAluno || (ex.anoLectivo || ex.anoMatricula) === anoAluno) &&
              (!a.dataNascimento || !ex.dataNascimento || ex.dataNascimento === a.dataNascimento)
            ) {
              return true;
            }
            return false;
          });

          if (duplicadoExistente) {
            totalDuplicadosIgnorados++;
            continue;
          }

          if (respeitarVagasTurma && turmaObj && a.estado !== 'Desistente' && a.estado !== 'Transferido') {
            const cap = Math.max(1, Number(turmaObj.capacidade || turmaObj.capacidadeMaxima || 45));
            const ocup = ocupacaoPorTurma.get(turmaObj.id) || 0;
            if (ocup >= cap) {
              totalIgnoradosSemVaga++;
              continue;
            }
            ocupacaoPorTurma.set(turmaObj.id, ocup + 1);
          }

          const novoAluno: Aluno = {
            id: `aluno-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            escolaId,
            codigoMatricula: a.codigoMatricula || `MED-${Date.now().toString().slice(-6)}-${totalAlunos + 1}`,
            numeroProcesso: a.codigoMatricula || `PROC-${Date.now().toString().slice(-6)}-${totalAlunos + 1}`,
            numeroOrdem: Number(a.numeroOrdem) || totalAlunos + 1,
            nomeCompleto: nomeAluno,
            genero: a.genero,
            dataNascimento: a.dataNascimento || '2014-01-01',
            naturalidade: a.naturalidade || 'Luanda',
            provinciaOrigem: a.provinciaOrigem || escola.provincia || 'Luanda',
            numeroBI: a.numeroBI || 'S/Doc',
            numeroDocumento: a.numeroBI || undefined,
            telefone: a.telefone,
            fotoUrl: '',
            nomePai: a.nomePai || undefined,
            nomeMae: a.nomeMae || undefined,
            encarregadoNome: a.encarregadoNome || 'Encarregado de Educação',
            encarregadoParentesco: 'Encarregado',
            encarregadoTelefone: a.encarregadoTelefone,
            estado: a.estado,
            turmaId,
            classeId: classe,
            curso: a.curso || turmaObj?.curso,
            turno: a.turno,
            anoLectivo: anoAluno,
            anoMatricula: anoAluno,
            propinaStatus: 'Regularizada',
            historicoAnterior: [],
            cadastradoEm: new Date().toISOString().split('T')[0],
            atualizadoEm: new Date().toISOString()
          };

          alunosExistentes.push(novoAluno);
          firebaseSyncEngine.salvarAluno(novoAluno);
          totalAlunos++;
        }
      }

      // 7. Notas (usando linhas editadas/validadas)
      for (const sheet of sheets.filter(s => s.selecionado && s.tipoDetectado === 'Notas')) {
        for (const row of sheet.editableRows) {
          if (!row.incluir || !row.nota) continue;
          const n = row.nota;
          const alunoNome = n.alunoNome.trim();
          const matAluno = n.codigoMatricula.trim();
          const biAluno = n.numeroBI.trim();
          const discNome = n.disciplinaNome.trim();
          if ((!alunoNome && !matAluno) || !discNome) continue;

          const anoNota = normalizarAnoLectivoImportacao(n.anoLectivo, anoAlvoNorm);
          const classeNota = normalizarClasse(normalizarClasseImportacao(n.classe || '1ª'));

          let alunoTarget = alunosExistentes.find(
            a =>
              a.escolaId === escolaId &&
              ((matAluno && a.codigoMatricula && normalizarTextoComparacao(a.codigoMatricula) === normalizarTextoComparacao(matAluno)) ||
                (biAluno && a.numeroBI && normalizarTextoComparacao(a.numeroBI) === normalizarTextoComparacao(biAluno)) ||
                (alunoNome && normalizarTextoComparacao(a.nomeCompleto) === normalizarTextoComparacao(alunoNome)))
          );

          if (!alunoTarget && alunoNome) {
            const turmaResolvida = ensureTurma(n.turmaNome, classeNota, 'Manhã', '', 'Sala 01', anoNota);
            alunoTarget = {
              id: `aluno-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              escolaId,
              codigoMatricula: matAluno || `MED-${Date.now().toString().slice(-6)}`,
              numeroOrdem: alunosExistentes.length + 1,
              nomeCompleto: alunoNome,
              genero: 'M',
              dataNascimento: '2014-01-01',
              naturalidade: 'Luanda',
              provinciaOrigem: escola.provincia || 'Luanda',
              numeroBI: biAluno || 'S/Doc',
              telefone: '',
              fotoUrl: '',
              encarregadoNome: 'Encarregado de Educação',
              encarregadoParentesco: 'Encarregado',
              encarregadoTelefone: '',
              estado: 'Ativo',
              turmaId: turmaResolvida?.id || '',
              classeId: classeNota || turmaResolvida?.classe || '1ª',
              anoLectivo: anoNota,
              propinaStatus: 'Regularizada',
              historicoAnterior: [],
              cadastradoEm: new Date().toISOString().split('T')[0],
              atualizadoEm: new Date().toISOString()
            };
            alunosExistentes.push(alunoTarget);
            firebaseSyncEngine.salvarAluno(alunoTarget);
            totalAlunos++;
          }

          if (!alunoTarget) continue;
          const discTarget = ensureDisciplina(discNome, alunoTarget.classeId || classeNota);
          if (!discTarget) continue;

          const gravarNota = (trim: '1' | '2' | '3', mac?: number, npp?: number, npt?: number, mtRaw?: number, ne?: number, mf?: number) => {
            const vals = [mac, npp, npt].filter((v): v is number => v !== undefined);
            const mtCalc = mtRaw !== undefined ? mtRaw : vals.length > 0 ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : mf;
            if (mtCalc === undefined && mac === undefined && npp === undefined && npt === undefined && ne === undefined) return;
            const notaId = `${alunoTarget!.id}_${discTarget.id}_${trim}_${anoNota || 'padrao'}`;
            const idxN = notasExistentes.findIndex(
              ex =>
                ex.id === notaId ||
                (ex.alunoId === alunoTarget!.id && ex.disciplinaId === discTarget.id && String(ex.trimestre).includes(trim) && (!anoNota || ex.anoLectivo === anoNota))
            );
            const novaNota: NotaTrimestralConsolidada = {
              ...(idxN >= 0 ? notasExistentes[idxN] : {}),
              id: idxN >= 0 ? notasExistentes[idxN].id : notaId,
              escolaId,
              alunoId: alunoTarget!.id,
              turmaId: alunoTarget!.turmaId,
              disciplinaId: discTarget.id,
              disciplinaNome: discTarget.nome,
              trimestre: trim as any,
              anoLectivo: anoNota,
              mac: mac ?? 0,
              npp,
              npt: npt ?? 0,
              mediaTrimestral: mtCalc ?? 0,
              notaExame: trim === '3' ? ne : undefined,
              notaFinal: mf ?? mtCalc ?? 0,
              faltas: idxN >= 0 ? (notasExistentes[idxN].faltas ?? 0) : 0,
              validadaPelaDirecao: validarNotasAoImportar || (idxN >= 0 ? Boolean(notasExistentes[idxN].validadaPelaDirecao) : false),
              atualizadoEm: new Date().toISOString()
            };
            if (idxN >= 0) notasExistentes[idxN] = novaNota;
            else notasExistentes.push(novaNota);
            firebaseSyncEngine.salvarNotasConsolidadasLote([novaNota]);
            totalNotas++;
          };

          const neVal = parseNotaInput(n.ne).num;
          const mfVal = parseNotaInput(n.mf).num;

          if (n.temMultiTrim) {
            gravarNota(
              '1',
              parseNotaInput(n.multiTrim.mac1).num,
              parseNotaInput(n.multiTrim.npp1).num,
              parseNotaInput(n.multiTrim.npt1).num,
              parseNotaInput(n.multiTrim.mt1).num
            );
            gravarNota(
              '2',
              parseNotaInput(n.multiTrim.mac2).num,
              parseNotaInput(n.multiTrim.npp2).num,
              parseNotaInput(n.multiTrim.npt2).num,
              parseNotaInput(n.multiTrim.mt2).num
            );
            gravarNota(
              '3',
              parseNotaInput(n.multiTrim.mac3).num,
              parseNotaInput(n.multiTrim.npp3).num,
              parseNotaInput(n.multiTrim.npt3).num,
              parseNotaInput(n.multiTrim.mt3).num,
              neVal,
              mfVal
            );
          } else {
            gravarNota(
              n.trimestre,
              parseNotaInput(n.mac).num,
              parseNotaInput(n.npp).num,
              parseNotaInput(n.npt).num,
              parseNotaInput(n.mt).num,
              neVal,
              mfVal
            );
          }
        }
      }

      dbService.salvarTurmas(turmasExistentes);
      dbService.salvarAlunos(alunosExistentes);
      dbService.salvarDisciplinas(discExistentes);
      if (totalFuncionarios > 0) dbService.salvarFuncionarios(funcsExistentes);
      if (totalNotas > 0) dbService.salvarNotasConsolidadas(notasExistentes);
      dbService.normalizarAnosLectivosLegado(true);

      const extras = [
        totalDuplicadosIgnorados > 0 ? `${totalDuplicadosIgnorados} duplicado(s) ignorado(s)` : '',
        totalIgnoradosSemVaga > 0 ? `${totalIgnoradosSemVaga} sem vaga na turma` : ''
      ].filter(Boolean);
      const sufixo = extras.length > 0 ? ` (${extras.join('; ')})` : '';

      dbService.registarLog(
        'Importação Excel Validada pela Direção',
        `Ano ${anoAlvoNorm}: ${totalAlunos} alunos, ${totalTurmas} turmas, ${totalDisciplinas} disciplinas, ${totalFuncionarios} funcionários, ${totalNotas} notas${sufixo}.`
      );

      setLoading(false);
      onImportacaoConcluida(
        `Importação validada e concluída (${anoAlvoNorm})! ${totalAlunos} aluno(s), ${totalTurmas} turma(s), ${totalDisciplinas} disciplina(s), ${totalFuncionarios} funcionário(s) e ${totalNotas} nota(s)${sufixo}.`
      );
      onClose();
    } catch (err: any) {
      console.error('Falha na importação flexível:', err);
      setFeedback({ tipo: 'erro', texto: `Erro ao integrar dados: ${err.message || 'Erro inesperado'}` });
      setLoading(false);
    }
  };

  const folhaAtiva = sheets[selectedSheetIndex];

  // Estatísticas de validação da folha ativa
  const statsFolhaAtiva = (() => {
    if (!folhaAtiva) return { total: 0, confirmados: 0, avisos: 0, erros: 0, selecionadas: 0 };
    let confirmados = 0;
    let avisos = 0;
    let erros = 0;
    let selecionadas = 0;
    folhaAtiva.editableRows.forEach(r => {
      const v = avaliarValidacaoLinha(r, folhaAtiva.tipoDetectado);
      if (v.status === 'confirmado') confirmados++;
      else if (v.status === 'aviso') avisos++;
      else erros++;
      if (r.incluir) selecionadas++;
    });
    return {
      total: folhaAtiva.editableRows.length,
      confirmados,
      avisos,
      erros,
      selecionadas
    };
  })();

  const linhasFiltradasFolhaAtiva = (() => {
    if (!folhaAtiva) return [];
    const termo = normalizarTextoComparacao(pesquisaLinha);
    return folhaAtiva.editableRows
      .map(row => ({
        row,
        validacao: avaliarValidacaoLinha(row, folhaAtiva.tipoDetectado)
      }))
      .filter(({ validacao }) => filtroValidacao === 'todos' || validacao.status === filtroValidacao)
      .filter(({ row }) => {
        if (!termo) return true;
        const txt = normalizarTextoComparacao(JSON.stringify(row.aluno || row.nota || row.turma || row.disciplina || row.func || row.ano || row.rawRow));
        return txt.includes(termo);
      });
  })();

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-6 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-6xl w-full border-2 border-blue-600 dark:border-blue-500 shadow-2xl flex flex-col max-h-[94vh] overflow-hidden">
        {/* Datalist de Alunos para Correção Rápida em Notas */}
        <datalist id="excel-alunos-datalist">
          {nomesAlunosSugeridos.map(n => (
            <option key={n} value={n} />
          ))}
        </datalist>

        {/* CABEÇALHO */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="p-2.5 bg-white/10 rounded-2xl border border-white/20 backdrop-blur-md shrink-0">
              <FileSpreadsheet className="w-6 h-6 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight">
                  Importação &amp; Validação Interativa de Dados via Excel
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-blue-950">
                  Revisão e Edição Antes de Confirmar
                </span>
              </div>
              <p className="text-xs text-blue-100 mt-0.5">
                Veja o que o sistema reconheceu e confirmou, edite diretamente qualquer nome, classe, turma ou nota e só depois valide a integração.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {/* UPLOAD E MODELO */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 border-2 border-dashed border-blue-300 dark:border-blue-700 hover:border-blue-500 rounded-2xl p-4 text-center bg-blue-50/50 dark:bg-blue-950/30 transition-colors">
              <input
                type="file"
                id="excelFileInput"
                accept=".xlsx, .xls"
                onChange={handleFileUpload}
                className="hidden"
              />
              <label htmlFor="excelFileInput" className="cursor-pointer flex flex-col items-center justify-center space-y-1.5">
                <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-md">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-black text-blue-900 dark:text-blue-200 block">
                    {fileName ? `Ficheiro carregado: ${fileName}` : 'Clique para carregar livro Excel (.xlsx / .xls)'}
                  </span>
                  <span className="text-[11px] text-gray-500 dark:text-slate-400">
                    Carrega alunos, pautas e notas de anos anteriores ou outras escolas para conferência e validação
                  </span>
                </div>
              </label>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex flex-col justify-between space-y-2.5">
              <div>
                <span className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center space-x-1.5">
                  <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Modelo de Referência</span>
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Descarregue um exemplo estruturado ou importe qualquer ficheiro Excel da escola.
                </p>
              </div>
              <button
                type="button"
                onClick={handleBaixarModeloExemplo}
                className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Baixar Modelo Excel (.xlsx)</span>
              </button>
            </div>
          </div>

          {escolaOrigemDetectada && (
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs flex items-center gap-2 text-indigo-900 dark:text-indigo-200">
              <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                <strong>Escola de Origem Detetada no Ficheiro:</strong> {escolaOrigemDetectada} (será integrada em{' '}
                <strong>{escola.nomeOficial}</strong>)
              </span>
            </div>
          )}

          {feedback && (
            <div
              className={`p-3.5 rounded-xl text-xs font-bold flex items-center space-x-2 ${
                feedback.tipo === 'sucesso'
                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  : 'bg-red-100 text-red-900 border border-red-300'
              }`}
            >
              {feedback.tipo === 'sucesso' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
              <span>{feedback.texto}</span>
            </div>
          )}

          {/* PARÂMETROS ANO LETIVO */}
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center space-x-2 border-b border-slate-200 dark:border-slate-700 pb-1.5">
              <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h4 className="text-xs font-black uppercase text-slate-800 dark:text-slate-100 tracking-wider">
                Ano Lectivo de Destino &amp; Regras de Validação
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Ano Lectivo Alvo</label>
                <input
                  type="text"
                  value={anoLetivoAlvo}
                  onChange={e => setAnoLetivoAlvo(e.target.value)}
                  placeholder="Ex: 2024/2025"
                  className="w-full p-2 border border-gray-300 dark:border-slate-600 rounded-xl font-black bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Início do Ano</label>
                <input
                  type="date"
                  value={dataInicioAno}
                  onChange={e => setDataInicioAno(e.target.value)}
                  className="w-full p-2 border border-gray-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Fim do Ano</label>
                <input
                  type="date"
                  value={dataFimAno}
                  onChange={e => setDataFimAno(e.target.value)}
                  className="w-full p-2 border border-gray-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>
              <div className="flex flex-col justify-center gap-1.5 pt-1">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={definirComoAtivo}
                    onChange={e => setDefinirComoAtivo(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded"
                  />
                  <span className="text-[11px] font-bold">Definir como Ano Activo</span>
                </label>
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={respeitarVagasTurma}
                    onChange={e => setRespeitarVagasTurma(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded"
                  />
                  <span className="text-[11px] font-bold">Validar Lotação de Turmas</span>
                </label>
              </div>
            </div>
          </div>

          {/* FOLHAS DETETADAS & CONFERÊNCIA EDITÁVEL */}
          {sheets.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black uppercase text-slate-800 dark:text-slate-100 tracking-wider flex items-center space-x-1.5">
                    <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Folhas Detectadas ({sheets.length}) — Clique para Rever e Editar</span>
                  </h4>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-b border-gray-200 dark:border-slate-800 pb-2">
                {sheets.map((s, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                      selectedSheetIndex === idx
                        ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-200 border-gray-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={s.selecionado}
                      onChange={() => handleToggleSheet(idx)}
                      className="w-3.5 h-3.5 rounded cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSheetIndex(idx);
                        setFiltroValidacao('todos');
                      }}
                      className="cursor-pointer flex items-center space-x-1.5"
                    >
                      <span>{s.sheetName}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                          selectedSheetIndex === idx ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-slate-300'
                        }`}
                      >
                        {s.rowCount}
                      </span>
                    </button>
                  </div>
                ))}
              </div>

              {folhaAtiva && (
                <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs">
                  {/* Cabeçalho da folha e Mapeamento */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 border-b border-gray-100 dark:border-slate-800 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Edit3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span className="text-xs font-black">
                        Folha: <span className="text-blue-700 dark:text-blue-400 font-mono">{folhaAtiva.sheetName}</span>
                      </span>
                      <span className="text-[10px] text-slate-500">
                        (Cabeçalho linha {folhaAtiva.headerRowIndex + 1} · {statsFolhaAtiva.selecionadas}/{statsFolhaAtiva.total} selecionadas)
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
                        <button
                          type="button"
                          onClick={() => setModoVisualizacao('validacao')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer flex items-center gap-1 ${
                            modoVisualizacao === 'validacao'
                              ? 'bg-blue-700 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <CheckSquare className="w-3 h-3" />
                          <span>Edição &amp; Validação</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoVisualizacao('original')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer flex items-center gap-1 ${
                            modoVisualizacao === 'original'
                              ? 'bg-blue-700 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Eye className="w-3 h-3" />
                          <span>Original Excel</span>
                        </button>
                      </div>

                      <span className="font-bold text-slate-600 dark:text-slate-400">Mapear:</span>
                      <select
                        value={folhaAtiva.tipoDetectado}
                        onChange={e => handleAlterarTipoSheet(selectedSheetIndex, e.target.value as TipoFolhaExcelImport)}
                        className="px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 font-bold text-indigo-900 dark:text-indigo-200 text-xs"
                      >
                        {TIPOS_FOLHA_OPCOES.map(op => (
                          <option key={op.value} value={op.value}>
                            {op.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Resumo e Filtros de Validação */}
                  {modoVisualizacao === 'validacao' && folhaAtiva.tipoDetectado !== 'Desconhecido' && (
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFiltroValidacao('todos')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            filtroValidacao === 'todos'
                              ? 'bg-slate-800 text-white'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          Todos ({statsFolhaAtiva.total})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFiltroValidacao('confirmado')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            filtroValidacao === 'confirmado'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                          }`}
                        >
                          Confirmados ({statsFolhaAtiva.confirmados})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFiltroValidacao('aviso')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            filtroValidacao === 'aviso'
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          Rever / Avisos ({statsFolhaAtiva.avisos})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFiltroValidacao('erro')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            filtroValidacao === 'erro'
                              ? 'bg-red-600 text-white'
                              : 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800'
                          }`}
                        >
                          Erros ({statsFolhaAtiva.erros})
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                          <input
                            type="text"
                            value={pesquisaLinha}
                            onChange={e => setPesquisaLinha(e.target.value)}
                            placeholder="Filtrar linha..."
                            className="pl-7 pr-2.5 py-1 text-[11px] border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 w-40"
                          />
                        </div>
                        {statsFolhaAtiva.erros > 0 && (
                          <button
                            type="button"
                            onClick={() => handleDesmarcarComErro(selectedSheetIndex)}
                            className="px-2.5 py-1 bg-white dark:bg-slate-900 border border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 rounded-lg text-[11px] font-bold hover:bg-red-50 cursor-pointer"
                          >
                            Desmarcar Erros
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSelecionarSoConfirmados(selectedSheetIndex)}
                          className="px-2.5 py-1 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 rounded-lg text-[11px] font-bold hover:bg-emerald-50 cursor-pointer"
                        >
                          Só Confirmados
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TABELA INTERATIVA EDITÁVEL VS ORIGINAL */}
                  {modoVisualizacao === 'original' || folhaAtiva.tipoDetectado === 'Desconhecido' ? (
                    <div className="overflow-x-auto max-h-72 border border-gray-200 dark:border-slate-700 rounded-xl">
                      <table className="w-full text-[11px] text-left">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-black uppercase text-[10px] border-b border-gray-200 dark:border-slate-700 sticky top-0">
                          <tr>
                            <th className="p-2 w-8 text-center">#</th>
                            {folhaAtiva.columns.map((col, cIdx) => (
                              <th key={cIdx} className="p-2 whitespace-nowrap">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                          {folhaAtiva.sampleRows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-blue-50/50 dark:hover:bg-slate-800/70">
                              <td className="p-2 text-center text-gray-400 font-mono font-bold">{rIdx + 1}</td>
                              {folhaAtiva.columns.map((col, cIdx) => (
                                <td key={cIdx} className="p-2 whitespace-nowrap text-gray-700 dark:text-slate-200">
                                  {String(row[col] ?? '')}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-80 border border-gray-200 dark:border-slate-700 rounded-xl">
                      <table className="w-full text-[11px] text-left border-collapse">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-black uppercase text-[10px] border-b border-gray-200 dark:border-slate-700 sticky top-0 z-10">
                          <tr>
                            <th className="p-2 w-8 text-center">Inc.</th>
                            <th className="p-2 w-8 text-center">#</th>
                            <th className="p-2 min-w-[190px]">Estado Confirmado</th>
                            {folhaAtiva.tipoDetectado === 'Alunos' && (
                              <>
                                <th className="p-2 min-w-[180px]">Nome Completo</th>
                                <th className="p-2 min-w-[100px]">Matrícula</th>
                                <th className="p-2 min-w-[75px]">Classe</th>
                                <th className="p-2 min-w-[95px]">Turma</th>
                                <th className="p-2 min-w-[65px]">Género</th>
                                <th className="p-2 min-w-[115px]">Nascimento</th>
                                <th className="p-2 min-w-[110px]">BI / Doc.</th>
                                <th className="p-2 min-w-[85px]">Ano Lect.</th>
                              </>
                            )}
                            {folhaAtiva.tipoDetectado === 'Notas' && (
                              <>
                                <th className="p-2 min-w-[170px]">Nome do Estudante</th>
                                <th className="p-2 min-w-[95px]">Matrícula</th>
                                <th className="p-2 min-w-[72px]">Classe</th>
                                <th className="p-2 min-w-[80px]">Turma</th>
                                <th className="p-2 min-w-[130px]">Disciplina</th>
                                <th className="p-2 min-w-[80px]">Ano</th>
                                <th className="p-2 min-w-[65px]">Trim.</th>
                                <th className="p-2 min-w-[58px]">MAC</th>
                                <th className="p-2 min-w-[58px]">NPP</th>
                                <th className="p-2 min-w-[58px]">NPT</th>
                                <th className="p-2 min-w-[58px]">MT</th>
                                <th className="p-2 min-w-[58px]">NE</th>
                                <th className="p-2 min-w-[58px]">MF</th>
                              </>
                            )}
                            {folhaAtiva.tipoDetectado === 'Turmas' && (
                              <>
                                <th className="p-2 min-w-[130px]">Nome da Turma</th>
                                <th className="p-2 min-w-[80px]">Classe</th>
                                <th className="p-2 min-w-[90px]">Turno</th>
                                <th className="p-2 min-w-[85px]">Sala</th>
                                <th className="p-2 min-w-[70px]">Vagas</th>
                                <th className="p-2 min-w-[140px]">Curso</th>
                                <th className="p-2 min-w-[90px]">Ano</th>
                              </>
                            )}
                            {folhaAtiva.tipoDetectado === 'Disciplinas' && (
                              <>
                                <th className="p-2 min-w-[170px]">Nome da Disciplina</th>
                                <th className="p-2 min-w-[75px]">Sigla</th>
                                <th className="p-2 min-w-[95px]">Código</th>
                                <th className="p-2 min-w-[75px]">C.H.</th>
                                <th className="p-2 min-w-[130px]">Classes</th>
                              </>
                            )}
                            {folhaAtiva.tipoDetectado === 'Funcionarios' && (
                              <>
                                <th className="p-2 min-w-[180px]">Nome Completo</th>
                                <th className="p-2 min-w-[130px]">Cargo</th>
                                <th className="p-2 min-w-[120px]">BI</th>
                                <th className="p-2 min-w-[100px]">Nº Agente</th>
                                <th className="p-2 min-w-[110px]">Telefone</th>
                              </>
                            )}
                            {folhaAtiva.tipoDetectado === 'AnoLectivo' && (
                              <>
                                <th className="p-2 min-w-[120px]">Ano Lectivo</th>
                                <th className="p-2 min-w-[120px]">Início</th>
                                <th className="p-2 min-w-[120px]">Fim</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                          {linhasFiltradasFolhaAtiva.slice(0, 120).map(({ row, validacao }) => {
                            const statusChip =
                              validacao.status === 'confirmado' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
                                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  <span>Confirmado</span>
                                </span>
                              ) : validacao.status === 'aviso' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>Rever</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 dark:bg-red-900/60 text-red-800 dark:text-red-200">
                                  <AlertCircle className="w-3 h-3 shrink-0" />
                                  <span>Erro</span>
                                </span>
                              );

                            return (
                              <tr
                                key={row.rowIndex}
                                className={`${
                                  !row.incluir
                                    ? 'opacity-45 bg-slate-50 dark:bg-slate-800/30'
                                    : validacao.status === 'erro'
                                      ? 'bg-red-50/40 dark:bg-red-950/20'
                                      : validacao.status === 'aviso'
                                        ? 'bg-amber-50/30 dark:bg-amber-950/15'
                                        : 'hover:bg-blue-50/40 dark:hover:bg-slate-800/40'
                                }`}
                              >
                                <td className="p-1.5 text-center">
                                  <input
                                    type="checkbox"
                                    checked={row.incluir}
                                    onChange={e =>
                                      updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                        ...r,
                                        incluir: e.target.checked
                                      }))
                                    }
                                    className="w-3.5 h-3.5 rounded cursor-pointer"
                                  />
                                </td>
                                <td className="p-1.5 text-center text-gray-400 font-mono font-bold">
                                  {row.rowIndex + 1}
                                </td>
                                <td className="p-1.5">
                                  <div className="space-y-0.5">
                                    {statusChip}
                                    <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-tight">
                                      {validacao.motivos[0]}
                                    </p>
                                  </div>
                                </td>

                                {/* EDITÁVEIS: ALUNOS */}
                                {folhaAtiva.tipoDetectado === 'Alunos' && row.aluno && (
                                  <>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.aluno.nomeCompleto}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            aluno: r.aluno ? { ...r.aluno, nomeCompleto: e.target.value } : r.aluno
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.aluno.codigoMatricula}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            aluno: r.aluno ? { ...r.aluno, codigoMatricula: e.target.value } : r.aluno
                                          }))
                                        }
                                        placeholder="Auto"
                                        className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <select
                                        value={row.aluno.classe}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            aluno: r.aluno ? { ...r.aluno, classe: e.target.value } : r.aluno
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      >
                                        {CLASSES_VALIDAS_MED.map(cl => (
                                          <option key={cl} value={cl}>{cl}</option>
                                        ))}
                                      </select>
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.aluno.turmaNome}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            aluno: r.aluno ? { ...r.aluno, turmaNome: e.target.value } : r.aluno
                                          }))
                                        }
                                        placeholder="Ex: 6ª A"
                                        className="w-full px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <select
                                        value={row.aluno.genero}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            aluno: r.aluno ? { ...r.aluno, genero: e.target.value as 'M' | 'F' } : r.aluno
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      >
                                        <option value="M">M</option>
                                        <option value="F">F</option>
                                      </select>
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="date"
                                        value={row.aluno.dataNascimento}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            aluno: r.aluno ? { ...r.aluno, dataNascimento: e.target.value } : r.aluno
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.aluno.numeroBI}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            aluno: r.aluno ? { ...r.aluno, numeroBI: e.target.value } : r.aluno
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.aluno.anoLectivo}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            aluno: r.aluno ? { ...r.aluno, anoLectivo: e.target.value } : r.aluno
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                  </>
                                )}

                                {/* EDITÁVEIS: NOTAS */}
                                {folhaAtiva.tipoDetectado === 'Notas' && row.nota && (
                                  <>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        list="excel-alunos-datalist"
                                        value={row.nota.alunoNome}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            nota: r.nota ? { ...r.nota, alunoNome: e.target.value } : r.nota
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.nota.codigoMatricula}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            nota: r.nota ? { ...r.nota, codigoMatricula: e.target.value } : r.nota
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <select
                                        value={row.nota.classe}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            nota: r.nota ? { ...r.nota, classe: e.target.value } : r.nota
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      >
                                        {CLASSES_VALIDAS_MED.map(cl => (
                                          <option key={cl} value={cl}>{cl}</option>
                                        ))}
                                      </select>
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.nota.turmaNome}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            nota: r.nota ? { ...r.nota, turmaNome: e.target.value } : r.nota
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.nota.disciplinaNome}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            nota: r.nota ? { ...r.nota, disciplinaNome: e.target.value } : r.nota
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-semibold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.nota.anoLectivo}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            nota: r.nota ? { ...r.nota, anoLectivo: e.target.value } : r.nota
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    {row.nota.temMultiTrim ? (
                                      <>
                                        <td className="p-1.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                                          1T/2T/3T
                                        </td>
                                        <td className="p-1.5" colSpan={4}>
                                          <div className="flex items-center gap-1">
                                            <span className="text-[10px] text-slate-500">MT1:</span>
                                            <input
                                              type="text"
                                              value={row.nota.multiTrim.mt1}
                                              onChange={e =>
                                                updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                                  ...r,
                                                  nota: r.nota
                                                    ? { ...r.nota, multiTrim: { ...r.nota.multiTrim, mt1: e.target.value } }
                                                    : r.nota
                                                }))
                                              }
                                              className="w-12 px-1 py-0.5 text-[11px] text-center border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 tabular-nums"
                                            />
                                            <span className="text-[10px] text-slate-500">MT2:</span>
                                            <input
                                              type="text"
                                              value={row.nota.multiTrim.mt2}
                                              onChange={e =>
                                                updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                                  ...r,
                                                  nota: r.nota
                                                    ? { ...r.nota, multiTrim: { ...r.nota.multiTrim, mt2: e.target.value } }
                                                    : r.nota
                                                }))
                                              }
                                              className="w-12 px-1 py-0.5 text-[11px] text-center border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 tabular-nums"
                                            />
                                            <span className="text-[10px] text-slate-500">MT3:</span>
                                            <input
                                              type="text"
                                              value={row.nota.multiTrim.mt3}
                                              onChange={e =>
                                                updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                                  ...r,
                                                  nota: r.nota
                                                    ? { ...r.nota, multiTrim: { ...r.nota.multiTrim, mt3: e.target.value } }
                                                    : r.nota
                                                }))
                                              }
                                              className="w-12 px-1 py-0.5 text-[11px] text-center border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 tabular-nums"
                                            />
                                          </div>
                                        </td>
                                      </>
                                    ) : (
                                      <>
                                        <td className="p-1.5">
                                          <select
                                            value={row.nota.trimestre}
                                            onChange={e =>
                                              updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                                ...r,
                                                nota: r.nota ? { ...r.nota, trimestre: e.target.value as '1' | '2' | '3' } : r.nota
                                              }))
                                            }
                                            className="w-full px-1 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                          >
                                            <option value="1">1º</option>
                                            <option value="2">2º</option>
                                            <option value="3">3º</option>
                                          </select>
                                        </td>
                                        <td className="p-1.5">
                                          <input
                                            type="text"
                                            value={row.nota.mac}
                                            onChange={e =>
                                              updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                                ...r,
                                                nota: r.nota ? { ...r.nota, mac: e.target.value } : r.nota
                                              }))
                                            }
                                            className="w-14 px-1.5 py-1 text-[11px] text-center border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 tabular-nums"
                                          />
                                        </td>
                                        <td className="p-1.5">
                                          <input
                                            type="text"
                                            value={row.nota.npp}
                                            onChange={e =>
                                              updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                                ...r,
                                                nota: r.nota ? { ...r.nota, npp: e.target.value } : r.nota
                                              }))
                                            }
                                            className="w-14 px-1.5 py-1 text-[11px] text-center border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 tabular-nums"
                                          />
                                        </td>
                                        <td className="p-1.5">
                                          <input
                                            type="text"
                                            value={row.nota.npt}
                                            onChange={e =>
                                              updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                                ...r,
                                                nota: r.nota ? { ...r.nota, npt: e.target.value } : r.nota
                                              }))
                                            }
                                            className="w-14 px-1.5 py-1 text-[11px] text-center border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 tabular-nums"
                                          />
                                        </td>
                                        <td className="p-1.5">
                                          <input
                                            type="text"
                                            value={row.nota.mt}
                                            onChange={e =>
                                              updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                                ...r,
                                                nota: r.nota ? { ...r.nota, mt: e.target.value } : r.nota
                                              }))
                                            }
                                            className="w-14 px-1.5 py-1 text-[11px] font-bold text-center border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 tabular-nums"
                                          />
                                        </td>
                                      </>
                                    )}
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.nota.ne}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            nota: r.nota ? { ...r.nota, ne: e.target.value } : r.nota
                                          }))
                                        }
                                        className="w-14 px-1.5 py-1 text-[11px] text-center border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 tabular-nums"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.nota.mf}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            nota: r.nota ? { ...r.nota, mf: e.target.value } : r.nota
                                          }))
                                        }
                                        className="w-14 px-1.5 py-1 text-[11px] font-bold text-center border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 tabular-nums"
                                      />
                                    </td>
                                  </>
                                )}

                                {/* EDITÁVEIS: TURMAS */}
                                {folhaAtiva.tipoDetectado === 'Turmas' && row.turma && (
                                  <>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.turma.nomeTurma}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            turma: r.turma ? { ...r.turma, nomeTurma: e.target.value } : r.turma
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <select
                                        value={row.turma.classe}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            turma: r.turma ? { ...r.turma, classe: e.target.value } : r.turma
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      >
                                        {CLASSES_VALIDAS_MED.map(cl => (
                                          <option key={cl} value={cl}>{cl}</option>
                                        ))}
                                      </select>
                                    </td>
                                    <td className="p-1.5">
                                      <select
                                        value={row.turma.turno}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            turma: r.turma ? { ...r.turma, turno: e.target.value as any } : r.turma
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      >
                                        <option value="Manhã">Manhã</option>
                                        <option value="Tarde">Tarde</option>
                                        <option value="Noite">Noite</option>
                                      </select>
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.turma.sala}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            turma: r.turma ? { ...r.turma, sala: e.target.value } : r.turma
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="number"
                                        value={row.turma.capacidade}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            turma: r.turma ? { ...r.turma, capacidade: e.target.value } : r.turma
                                          }))
                                        }
                                        className="w-16 px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.turma.curso}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            turma: r.turma ? { ...r.turma, curso: e.target.value } : r.turma
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.turma.anoLectivo}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            turma: r.turma ? { ...r.turma, anoLectivo: e.target.value } : r.turma
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                  </>
                                )}

                                {/* EDITÁVEIS: DISCIPLINAS */}
                                {folhaAtiva.tipoDetectado === 'Disciplinas' && row.disciplina && (
                                  <>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.disciplina.nomeDisciplina}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            disciplina: r.disciplina ? { ...r.disciplina, nomeDisciplina: e.target.value } : r.disciplina
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.disciplina.sigla}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            disciplina: r.disciplina ? { ...r.disciplina, sigla: e.target.value } : r.disciplina
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.disciplina.codigo}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            disciplina: r.disciplina ? { ...r.disciplina, codigo: e.target.value } : r.disciplina
                                          }))
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="number"
                                        value={row.disciplina.cargaHoraria}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            disciplina: r.disciplina ? { ...r.disciplina, cargaHoraria: e.target.value } : r.disciplina
                                          }))
                                        }
                                        className="w-16 px-1.5 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.disciplina.classes}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            disciplina: r.disciplina ? { ...r.disciplina, classes: e.target.value } : r.disciplina
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                  </>
                                )}

                                {/* EDITÁVEIS: FUNCIONARIOS */}
                                {folhaAtiva.tipoDetectado === 'Funcionarios' && row.func && (
                                  <>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.func.nomeCompleto}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            func: r.func ? { ...r.func, nomeCompleto: e.target.value } : r.func
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.func.cargo}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            func: r.func ? { ...r.func, cargo: e.target.value } : r.func
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.func.numeroBI}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            func: r.func ? { ...r.func, numeroBI: e.target.value } : r.func
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.func.numeroAgente}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            func: r.func ? { ...r.func, numeroAgente: e.target.value } : r.func
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.func.telefone}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            func: r.func ? { ...r.func, telefone: e.target.value } : r.func
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                  </>
                                )}

                                {/* EDITÁVEIS: ANO LECTIVO */}
                                {folhaAtiva.tipoDetectado === 'AnoLectivo' && row.ano && (
                                  <>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={row.ano.rotulo}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            ano: r.ano ? { ...r.ano, rotulo: e.target.value } : r.ano
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="date"
                                        value={row.ano.dataInicio}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            ano: r.ano ? { ...r.ano, dataInicio: e.target.value } : r.ano
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="date"
                                        value={row.ano.dataFim}
                                        onChange={e =>
                                          updateEditableRow(selectedSheetIndex, row.rowIndex, r => ({
                                            ...r,
                                            ano: r.ano ? { ...r.ano, dataFim: e.target.value } : r.ano
                                          }))
                                        }
                                        className="w-full px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                                      />
                                    </td>
                                  </>
                                )}
                              </tr>
                            );
                          })}
                          {linhasFiltradasFolhaAtiva.length === 0 && (
                            <tr>
                              <td colSpan={15} className="p-6 text-center text-xs text-slate-500">
                                Nenhuma linha corresponde ao filtro selecionado.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {linhasFiltradasFolhaAtiva.length > 120 && (
                    <p className="text-[10px] text-slate-500 italic">
                      A pré-visualização editável mostra as primeiras 120 linhas de {linhasFiltradasFolhaAtiva.length}. Todas as linhas selecionadas serão importadas ao confirmar.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VALIDAÇÃO */}
          <div className="p-3.5 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl space-y-2 text-xs">
            <div className="flex items-center space-x-2 text-amber-900 dark:text-amber-300 font-black uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Confirmação e Validação pela Direção</span>
            </div>
            <label className="flex items-start space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmouTiposDados}
                onChange={e => setConfirmouTiposDados(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded mt-0.5 cursor-pointer"
              />
              <span className="text-gray-800 dark:text-slate-200 font-medium">
                <strong>Confirmo que revi os dados confirmados e editados na pré-visualização:</strong> apenas as linhas marcadas serão integradas nesta escola.
              </span>
            </label>
            <label className="flex items-start space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={validarNotasAoImportar}
                onChange={e => setValidarNotasAoImportar(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded mt-0.5 cursor-pointer"
              />
              <span className="text-gray-800 dark:text-slate-200 font-medium">
                <strong>Validar imediatamente notas importadas pela Direção</strong> (para histórico e emissão de pautas/certificados).
              </span>
            </label>
            <label className="flex items-start space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmouAnoLetivo}
                onChange={e => setConfirmouAnoLetivo(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded mt-0.5 cursor-pointer"
              />
              <span className="text-gray-800 dark:text-slate-200 font-medium">
                <strong>Associar registos sem ano explícito ao Ano Lectivo {anoLetivoAlvo || escola.anoLectivoActivo}.</strong>
              </span>
            </label>
          </div>
        </div>

        {/* RODAPÉ */}
        <div className="p-4 bg-gray-50 dark:bg-slate-800/80 border-t border-gray-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-gray-500 dark:text-slate-400 flex items-center space-x-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Revise, edite e confirme os dados antes de gravar no sistema.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-xl text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={loading || sheets.length === 0 || !confirmouTiposDados}
              onClick={handleConfirmarImportacao}
              className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 shadow-md transition-all ${
                loading || sheets.length === 0 || !confirmouTiposDados
                  ? 'bg-gray-300 dark:bg-slate-700 text-gray-500 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
              }`}
            >
              {loading ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Database className="w-4 h-4" />}
              <span>Confirmar e Validar em {escola.sigla || escola.nomeOficial}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
