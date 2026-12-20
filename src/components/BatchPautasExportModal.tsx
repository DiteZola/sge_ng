import React, { useMemo, useState, useEffect } from 'react';
import {
  X,
  FileSpreadsheet,
  FileDown,
  CheckSquare,
  Square,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Filter
} from 'lucide-react';
import {
  Aluno,
  AtribuicaoDocente,
  AvaliacaoCriada,
  Disciplina,
  Escola,
  Funcionario,
  NotaEstudante,
  NotaTrimestralConsolidada,
  RegraCalculoMAC,
  Turma
} from '../types';
import { getDisciplinasDaTurma, getDisciplinasPermitidasProfessor, normalizarClasse } from '../services/academicHierarchyService';
import { ordenarClassesMED } from '../utils/enrollmentProgression';
import { dbService } from '../services/storage';
import { exportarPautasLoteExcel, PautaBatchItem } from '../utils/pautaExcelExporter';
import { exportarPautasLotePdf } from '../utils/pautaBatchPdfExporter';
import { obterNomeDiretorGeral, obterNomeSubdiretorPedagogico } from '../utils/directorHelper';

export interface BatchPautasExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  escola: Escola;
  currentUser?: Funcionario;
  turmas: Turma[];
  disciplinas: Disciplina[];
  alunos: Aluno[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notasAvaliacoes?: NotaEstudante[];
  atribuicoes?: AtribuicaoDocente[];
  regrasMAC?: RegraCalculoMAC[];
  anoLectivo?: string;
  initialModo?: 'geral_final' | 'trimestral' | 'disciplina';
  initialTrimestre?: '1' | '2' | '3' | 'anual';
  provaProfessorAtiva?: boolean;
}

function normTri(tri?: string | number | null): '1' | '2' | '3' | '' {
  if (tri === undefined || tri === null) return '';
  const s = String(tri).toUpperCase().trim();
  if (s.includes('3') || s.includes('III')) return '3';
  if (s.includes('2') || s.includes('II')) return '2';
  if (s.includes('1') || s.includes('I')) return '1';
  return '';
}

function normDisc(nome?: string): string {
  if (!nome) return '';
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.\-_()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const BatchPautasExportModal: React.FC<BatchPautasExportModalProps> = ({
  isOpen,
  onClose,
  escola,
  currentUser,
  turmas,
  disciplinas,
  alunos,
  notasConsolidadas,
  avaliacoes = [],
  notasAvaliacoes = [],
  atribuicoes = [],
  regrasMAC = [],
  anoLectivo,
  initialModo,
  initialTrimestre,
  provaProfessorAtiva = true
}) => {
  const anoEfetivo = anoLectivo || escola.anoLectivoActivo || '';
  const isProfessor = currentUser?.role === 'Professor';

  const atribuicoesEfetivas = useMemo(() => {
    if (atribuicoes && atribuicoes.length > 0) return atribuicoes;
    try {
      return dbService.getAtribuicoes ? dbService.getAtribuicoes(escola.id, anoEfetivo) : [];
    } catch {
      return [];
    }
  }, [atribuicoes, escola.id, anoEfetivo]);

  const horariosEfetivos = useMemo(() => {
    try {
      return dbService.obterHorarios ? dbService.obterHorarios(escola.id, anoEfetivo) : [];
    } catch {
      return [];
    }
  }, [escola.id, anoEfetivo]);

  const turmasCoordenadasIds = useMemo(() => {
    const ids = new Set<string>();
    if (!currentUser) return ids;
    turmas.forEach(t => {
      if (t.coordenadorId === currentUser.id) ids.add(t.id);
    });
    return ids;
  }, [turmas, currentUser]);

  const podeExportarPautaGeral = !isProfessor || turmasCoordenadasIds.size > 0;

  const [modo, setModo] = useState<'geral_final' | 'trimestral' | 'disciplina'>(() => {
    if (isProfessor && turmasCoordenadasIds.size === 0) return 'disciplina';
    return initialModo || (isProfessor ? 'disciplina' : 'geral_final');
  });
  const [trimestre, setTrimestre] = useState<'1' | '2' | '3' | 'anual'>(() => {
    if (initialTrimestre) return initialTrimestre;
    return modo === 'disciplina' ? '1' : '1';
  });
  const [classeFiltro, setClasseFiltro] = useState<string>('TODAS');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isExporting, setIsExporting] = useState<'excel' | 'pdf' | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; msg: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    if (isProfessor && turmasCoordenadasIds.size === 0) {
      setModo('disciplina');
    } else if (initialModo) {
      setModo(initialModo);
    }
  }, [isOpen, isProfessor, turmasCoordenadasIds.size, initialModo]);

  const regrasEfetivas = useMemo(() => {
    if (regrasMAC && regrasMAC.length > 0) return regrasMAC;
    try {
      return dbService.obterRegrasMAC ? dbService.obterRegrasMAC() : [];
    } catch {
      return [];
    }
  }, [regrasMAC]);

  const obterRegra = (turma: Turma): RegraCalculoMAC | undefined => {
    const clNorm = normalizarClasse(turma.classe || '');
    const triStr = trimestre !== 'anual' ? `${trimestre}º Trimestre` : '';
    return (
      regrasEfetivas.find(r => normalizarClasse(r.classe) === clNorm && (!triStr || r.trimestre === triStr)) ||
      regrasEfetivas.find(r => normalizarClasse(r.classe) === clNorm) ||
      regrasEfetivas.find(r => r.nivelEnsino === turma.nivelEnsino) ||
      regrasEfetivas[0]
    );
  };

  // Construir a lista de pautas elegíveis conforme o perfil (Direção, Secretaria ou Professor)
  const itensDisponiveis: PautaBatchItem[] = useMemo(() => {
    const turmasElegiveis = isProfessor
      ? (() => {
          if (modo !== 'disciplina') {
            return turmas.filter(t => turmasCoordenadasIds.has(t.id));
          }
          const idsAtrib = new Set(atribuicoesEfetivas.filter(a => a.professorId === currentUser?.id).map(a => a.turmaId));
          const idsHor = new Set(horariosEfetivos.filter(h => h.professorId === currentUser?.id).map(h => h.turmaId));
          return turmas.filter(t => idsAtrib.has(t.id) || idsHor.has(t.id) || turmasCoordenadasIds.has(t.id));
        })()
      : turmas;

    const list: PautaBatchItem[] = [];
    const turmasOrdenadas = [...turmasElegiveis].sort((a, b) => {
      const cA = normalizarClasse(a.classe || '');
      const cB = normalizarClasse(b.classe || '');
      if (cA !== cB) return cA.localeCompare(cB, 'pt', { numeric: true });
      return (a.nome || '').localeCompare(b.nome || '', 'pt', { numeric: true });
    });

    turmasOrdenadas.forEach(turma => {
      const alunosTurma = alunos.filter(a => a.turmaId === turma.id);
      const discsTurma = getDisciplinasDaTurma(disciplinas, turma);
      const regra = obterRegra(turma);

      if (modo === 'disciplina') {
        const ehCoordenadorTurma = Boolean(currentUser && turma.coordenadorId === currentUser.id);
        const discsElegiveis = isProfessor && currentUser && !ehCoordenadorTurma
          ? getDisciplinasPermitidasProfessor(
              disciplinas,
              turma,
              atribuicoesEfetivas,
              currentUser.id,
              horariosEfetivos
            )
          : discsTurma;

        const targetDiscs = discsElegiveis.length > 0 ? discsElegiveis : (isProfessor ? [] : discsTurma);
        targetDiscs.forEach(disc => {
          const discNorm = normDisc(disc.nome);
          const avsTurma = avaliacoes.filter(av => {
            if (av.turmaId !== turma.id) return false;
            if (trimestre !== 'anual' && normTri(av.trimestre) !== trimestre) return false;
            if (av.disciplinaId === disc.id) return true;
            const avNorm = normDisc(av.disciplinaNome);
            return Boolean(discNorm && avNorm && (avNorm === discNorm || (avNorm.length >= 6 && discNorm.length >= 6 && (avNorm.includes(discNorm) || discNorm.includes(avNorm)))));
          });
          list.push({
            id: `${turma.id}::${disc.id}`,
            label: `${turma.classe} • ${turma.nome} — ${disc.nome}`,
            sublabel: `${alunosTurma.length} aluno(s) · Turno: ${turma.turno || '—'}`,
            turma,
            disciplina: disc,
            disciplinas: discsTurma,
            alunos: alunosTurma,
            avaliacoesDaTurma: avsTurma,
            regraVigente: regra
          });
        });
      } else {
        list.push({
          id: turma.id,
          label: `${turma.classe} • Turma ${turma.nome}`,
          sublabel: `${alunosTurma.length} aluno(s) · ${discsTurma.length} disc. · Turno: ${turma.turno || '—'}`,
          turma,
          disciplinas: discsTurma,
          alunos: alunosTurma,
          regraVigente: regra
        });
      }
    });

    return list;
  }, [
    isProfessor,
    modo,
    turmas,
    turmasCoordenadasIds,
    atribuicoesEfetivas,
    horariosEfetivos,
    currentUser,
    alunos,
    disciplinas,
    avaliacoes,
    trimestre,
    regrasEfetivas
  ]);

  const classesDisponiveis = useMemo(() => {
    const unicas = Array.from(new Set(itensDisponiveis.map(it => normalizarClasse(it.turma.classe || '')).filter(Boolean)));
    return ordenarClassesMED(unicas);
  }, [itensDisponiveis]);

  const itensFiltrados = useMemo(() => {
    if (classeFiltro === 'TODAS') return itensDisponiveis;
    return itensDisponiveis.filter(it => normalizarClasse(it.turma.classe || '') === classeFiltro);
  }, [itensDisponiveis, classeFiltro]);

  // Selecionar automaticamente todas as pautas filtradas ao abrir ou trocar de modo/filtro
  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds(new Set(itensFiltrados.map(i => i.id)));
  }, [isOpen, modo, classeFiltro, itensDisponiveis.length]);

  if (!isOpen) return null;

  const itensSelecionados = itensFiltrados.filter(it => selectedIds.has(it.id));
  const todosSelecionados = itensFiltrados.length > 0 && itensSelecionados.length === itensFiltrados.length;

  const toggleItem = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleTodos = () => {
    if (todosSelecionados) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(itensFiltrados.map(i => i.id)));
    }
  };

  const handleExportarExcel = () => {
    if (itensSelecionados.length === 0) return;
    setIsExporting('excel');
    setFeedback(null);
    setTimeout(() => {
      try {
        const res = exportarPautasLoteExcel({
          escola,
          anoLectivo: anoEfetivo,
          modo,
          trimestre: modo === 'geral_final' ? 'anual' : trimestre,
          provaProfessorAtiva,
          notasConsolidadas,
          avaliacoes,
          notasAvaliacoes,
          itens: itensSelecionados
        });
        setFeedback({
          tipo: 'ok',
          msg: `Ficheiro Excel único transferido com sucesso (${res.totalFolhas} pauta(s) + folha Resumo_Lote).`
        });
      } catch (err: any) {
        console.error('Erro ao exportar pautas em lote Excel:', err);
        setFeedback({ tipo: 'erro', msg: 'Não foi possível gerar o ficheiro Excel. Tente reduzir a seleção.' });
      } finally {
        setIsExporting(null);
      }
    }, 30);
  };

  const handleExportarPdf = () => {
    if (itensSelecionados.length === 0) return;
    setIsExporting('pdf');
    setFeedback(null);
    setTimeout(() => {
      try {
        const funcs = dbService.getFuncionarios ? dbService.getFuncionarios(escola.id) : [];
        const nomeDiretor = obterNomeDiretorGeral(escola, funcs);
        const nomeSubdiretor = obterNomeSubdiretorPedagogico(escola, funcs);
        const res = exportarPautasLotePdf({
          escola,
          anoLectivo: anoEfetivo,
          modo,
          trimestre: modo === 'geral_final' ? 'anual' : trimestre,
          provaProfessorAtiva,
          notasConsolidadas,
          avaliacoes,
          notasAvaliacoes,
          itens: itensSelecionados,
          nomeDiretor,
          nomeSubdiretor
        });
        setFeedback({
          tipo: 'ok',
          msg: `PDF único transferido com sucesso (${res.totalPautas} pauta(s) em ${res.totalPaginas} página(s)).`
        });
      } catch (err: any) {
        console.error('Erro ao exportar pautas em lote PDF:', err);
        setFeedback({ tipo: 'erro', msg: 'Não foi possível gerar o ficheiro PDF único.' });
      } finally {
        setIsExporting(null);
      }
    }, 30);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              Baixar Várias Pautas num Único Ficheiro
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Exporte todas as pautas selecionadas em um único Excel (.xlsx com várias folhas) ou em um único PDF oficial.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Opções */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Tipo de Pauta</label>
              <select
                value={modo}
                onChange={(e) => {
                  const val = e.target.value as 'geral_final' | 'trimestral' | 'disciplina';
                  setModo(val);
                  if (val === 'trimestral' && trimestre === 'anual') setTrimestre('1');
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-900 dark:text-slate-100"
              >
                {podeExportarPautaGeral && (
                  <>
                    <option value="geral_final">Pauta Geral / Final</option>
                    <option value="trimestral">Pauta Trimestral Oficial</option>
                  </>
                )}
                <option value="disciplina">Por Disciplina</option>
              </select>
            </div>

            {modo !== 'geral_final' && (
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Período</label>
                <select
                  value={trimestre}
                  onChange={(e) => setTrimestre(e.target.value as '1' | '2' | '3' | 'anual')}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-900 dark:text-slate-100"
                >
                  <option value="1">1º Trimestre</option>
                  <option value="2">2º Trimestre</option>
                  <option value="3">3º Trimestre</option>
                  {modo === 'disciplina' && <option value="anual">Anual Completo</option>}
                </select>
              </div>
            )}

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1">
                <Filter className="h-3 w-3" /> Classe
              </label>
              <select
                value={classeFiltro}
                onChange={(e) => setClasseFiltro(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-900 dark:text-slate-100"
              >
                <option value="TODAS">Todas as Classes ({itensDisponiveis.length})</option>
                {classesDisponiveis.map(cl => (
                  <option key={cl} value={cl}>{cl} Classe</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={toggleTodos}
              className="inline-flex items-center gap-1.5 font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {todosSelecionados ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
              <span>{todosSelecionados ? 'Desmarcar todas' : 'Selecionar todas'}</span>
            </button>
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
              {itensSelecionados.length} de {itensFiltrados.length} pauta(s) selecionada(s)
            </span>
          </div>
        </div>

        {/* Lista de pautas */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1.5 min-h-[180px]">
          {itensFiltrados.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
              Nenhuma pauta disponível para este perfil e filtro.
            </div>
          ) : (
            itensFiltrados.map(item => {
              const checked = selectedIds.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    checked
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {checked ? (
                      <CheckSquare className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {item.label}
                      </div>
                      {item.sublabel && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.sublabel}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Feedback */}
        {feedback && (
          <div
            className={`mx-5 mb-2 px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 ${
              feedback.tipo === 'ok'
                ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-rose-50 text-rose-900 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
            }`}
          >
            {feedback.tipo === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
            <span>{feedback.msg}</span>
          </div>
        )}

        {/* Rodapé de Ações */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
          >
            Fechar
          </button>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleExportarExcel}
              disabled={itensSelecionados.length === 0 || isExporting !== null}
              className="px-4 py-2 text-xs font-black text-emerald-950 bg-emerald-100 hover:bg-emerald-200 border border-emerald-400 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isExporting === 'excel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 text-emerald-800" />}
              <span>Baixar Excel Único ({itensSelecionados.length} folhas)</span>
            </button>
            <button
              type="button"
              onClick={handleExportarPdf}
              disabled={itensSelecionados.length === 0 || isExporting !== null}
              className="px-4 py-2 text-xs font-black text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            >
              {isExporting === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              <span>Baixar PDF Único ({itensSelecionados.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
