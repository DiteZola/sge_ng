import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  X,
  FileSpreadsheet,
  FileDown,
  CheckSquare,
  Square,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Filter,
  BookOpen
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

type ModoPautaLote = 'geral_final' | 'trimestral' | 'disciplina' | 'consolidada_classe';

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
  initialModo?: ModoPautaLote;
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

function siglaFallback(nome: string): string {
  const palavras = (nome || 'DISC').trim().split(/\s+/).filter(p => p.length > 2 || nome.length <= 6);
  if (palavras.length >= 2) return palavras.slice(0, 3).map(p => p[0]).join('').toUpperCase();
  return (nome || 'DISC').slice(0, 5).toUpperCase();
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

  const disciplinasEfetivas = useMemo(() => {
    if (disciplinas && disciplinas.length > 0) return disciplinas;
    try {
      return dbService.getDisciplinas ? dbService.getDisciplinas(escola.id, anoEfetivo) : [];
    } catch {
      return [];
    }
  }, [disciplinas, escola.id, anoEfetivo]);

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

  const [modo, setModo] = useState<ModoPautaLote>(() => {
    if (isProfessor && turmasCoordenadasIds.size === 0) return 'disciplina';
    return initialModo || (isProfessor ? 'disciplina' : 'geral_final');
  });
  const [trimestre, setTrimestre] = useState<'1' | '2' | '3' | 'anual'>(() => {
    if (initialTrimestre) return initialTrimestre;
    return modo === 'consolidada_classe' ? 'anual' : '1';
  });
  const [classeFiltro, setClasseFiltro] = useState<string>('TODAS');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedDiscIds, setSelectedDiscIds] = useState<Set<string>>(new Set());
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

  const obterRegra = useCallback((turma: Turma): RegraCalculoMAC | undefined => {
    const clNorm = normalizarClasse(turma.classe || '');
    const triStr = trimestre !== 'anual' ? `${trimestre}º Trimestre` : '';
    return (
      regrasEfetivas.find(r => normalizarClasse(r.classe) === clNorm && (!triStr || r.trimestre === triStr)) ||
      regrasEfetivas.find(r => normalizarClasse(r.classe) === clNorm) ||
      regrasEfetivas.find(r => r.nivelEnsino === turma.nivelEnsino) ||
      regrasEfetivas[0]
    );
  }, [regrasEfetivas, trimestre]);

  // Resolver disciplinas da turma com fallback para notas/avaliações/atribuições reais
  const resolverDisciplinasTurma = useCallback((turma: Turma): Disciplina[] => {
    const map = new Map<string, Disciplina>();
    const addDisc = (d?: Disciplina | null) => {
      if (!d || !d.nome) return;
      const key = normDisc(d.nome) || d.id;
      if (!map.has(key)) map.set(key, d);
    };

    getDisciplinasDaTurma(disciplinasEfetivas, turma).forEach(addDisc);

    // Completar com disciplinas realmente atribuídas ou com notas/avaliações lançadas para esta turma
    const alunosTurmaIds = new Set(alunos.filter(a => a.turmaId === turma.id).map(a => a.id));
    const discById = new Map(disciplinasEfetivas.map(d => [d.id, d]));
    const discByNorm = new Map(disciplinasEfetivas.map(d => [normDisc(d.nome), d]));

    const registerRef = (id?: string, nome?: string) => {
      if (id && discById.has(id)) {
        addDisc(discById.get(id));
        return;
      }
      const nKey = normDisc(nome);
      if (nKey && discByNorm.has(nKey)) {
        addDisc(discByNorm.get(nKey));
        return;
      }
      if (nome && nome.trim().length >= 2) {
        addDisc({
          id: id || `ref-${nKey}`,
          escolaId: escola.id,
          nome: nome.trim(),
          sigla: siglaFallback(nome.trim()),
          nivelEnsino: turma.nivelEnsino,
          classes: [turma.classe],
          cargaHorariaSemanal: 0,
          obrigatoria: true
        } as Disciplina);
      }
    };

    atribuicoesEfetivas
      .filter(at => at.turmaId === turma.id)
      .forEach(at => registerRef(at.disciplinaId, (at as any).disciplinaNome));

    avaliacoes
      .filter(av => av.turmaId === turma.id)
      .forEach(av => registerRef(av.disciplinaId, av.disciplinaNome));

    notasConsolidadas
      .filter(nc => (nc.turmaId === turma.id || alunosTurmaIds.has(nc.alunoId)))
      .forEach(nc => registerRef(nc.disciplinaId, nc.disciplinaNome));

    if (map.size === 0) {
      disciplinasEfetivas.forEach(addDisc);
    }

    return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
  }, [disciplinasEfetivas, alunos, atribuicoesEfetivas, avaliacoes, notasConsolidadas, escola.id]);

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

    if (modo === 'consolidada_classe') {
      const gruposPorClasse = new Map<string, Turma[]>();
      turmasOrdenadas.forEach(t => {
        const cl = normalizarClasse(t.classe || 'Geral');
        if (!gruposPorClasse.has(cl)) gruposPorClasse.set(cl, []);
        gruposPorClasse.get(cl)!.push(t);
      });

      const classesOrd = ordenarClassesMED(Array.from(gruposPorClasse.keys()));
      classesOrd.forEach(cl => {
        const ts = gruposPorClasse.get(cl) || [];
        if (ts.length === 0) return;
        const turmaIds = new Set(ts.map(t => t.id));
        const alunosClasse = alunos.filter(a => turmaIds.has(a.turmaId));
        const discMap = new Map<string, Disciplina>();
        ts.forEach(t => {
          resolverDisciplinasTurma(t).forEach(d => {
            const k = normDisc(d.nome) || d.id;
            if (!discMap.has(k)) discMap.set(k, d);
          });
        });
        const discsClasse = Array.from(discMap.values()).sort((a, b) =>
          a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' })
        );

        list.push({
          id: `classe::${cl}`,
          label: `${cl} Classe — Consolidada (${ts.length} turma${ts.length > 1 ? 's' : ''}: ${ts.map(t => t.nome).join(', ')})`,
          sublabel: `${alunosClasse.length} aluno(s) · ${discsClasse.length} disciplina(s)`,
          turma: ts[0],
          turmasDaClasse: ts,
          classeConsolidada: cl,
          disciplinas: discsClasse,
          alunos: alunosClasse,
          regraVigente: obterRegra(ts[0])
        });
      });
      return list;
    }

    turmasOrdenadas.forEach(turma => {
      const alunosTurma = alunos.filter(a => a.turmaId === turma.id);
      const discsTurma = resolverDisciplinasTurma(turma);
      const regra = obterRegra(turma);

      if (modo === 'disciplina') {
        const ehCoordenadorTurma = Boolean(currentUser && turma.coordenadorId === currentUser.id);
        const discsElegiveis = isProfessor && currentUser && !ehCoordenadorTurma
          ? getDisciplinasPermitidasProfessor(
              disciplinasEfetivas,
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
        const resumoDiscs = discsTurma.length > 0
          ? discsTurma.slice(0, 4).map(d => d.sigla || d.nome.slice(0, 4)).join(', ') + (discsTurma.length > 4 ? ` +${discsTurma.length - 4}` : '')
          : 'Sem disciplinas';
        list.push({
          id: turma.id,
          label: `${turma.classe} • Turma ${turma.nome}`,
          sublabel: `${alunosTurma.length} aluno(s) · ${discsTurma.length} disc. (${resumoDiscs}) · Turno: ${turma.turno || '—'}`,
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
    disciplinasEfetivas,
    avaliacoes,
    trimestre,
    resolverDisciplinasTurma,
    obterRegra
  ]);

  const classesDisponiveis = useMemo(() => {
    const unicas = Array.from(
      new Set(itensDisponiveis.map(it => normalizarClasse(it.classeConsolidada || it.turma.classe || '')).filter(Boolean))
    );
    return ordenarClassesMED(unicas);
  }, [itensDisponiveis]);

  const itensFiltrados = useMemo(() => {
    if (classeFiltro === 'TODAS') return itensDisponiveis;
    return itensDisponiveis.filter(it => normalizarClasse(it.classeConsolidada || it.turma.classe || '') === classeFiltro);
  }, [itensDisponiveis, classeFiltro]);

  // Todas as disciplinas disponíveis para seleção no modo consolidada_classe
  const disciplinasDisponiveisConsolidada = useMemo(() => {
    if (modo !== 'consolidada_classe') return [];
    const map = new Map<string, Disciplina>();
    itensFiltrados.forEach(it => {
      if (!selectedIds.has(it.id) && selectedIds.size > 0) return;
      it.disciplinas.forEach(d => {
        const k = normDisc(d.nome) || d.id;
        if (!map.has(k)) map.set(k, d);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
  }, [modo, itensFiltrados, selectedIds]);

  // Selecionar automaticamente todas as pautas filtradas ao abrir ou trocar de modo/filtro
  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds(new Set(itensFiltrados.map(i => i.id)));
  }, [isOpen, modo, classeFiltro, itensDisponiveis.length]);

  // Pré-selecionar todas as disciplinas quando entrar no modo consolidada_classe
  useEffect(() => {
    if (!isOpen || modo !== 'consolidada_classe') return;
    const allKeys = new Set<string>();
    itensFiltrados.forEach(it => it.disciplinas.forEach(d => allKeys.add(normDisc(d.nome) || d.id)));
    setSelectedDiscIds(allKeys);
  }, [isOpen, modo, classeFiltro, itensDisponiveis.length]);

  if (!isOpen) return null;

  const itensSelecionadosBase = itensFiltrados.filter(it => selectedIds.has(it.id));
  const itensSelecionados: PautaBatchItem[] = modo === 'consolidada_classe'
    ? itensSelecionadosBase.map(it => {
        const filtradas = it.disciplinas.filter(d => selectedDiscIds.has(normDisc(d.nome) || d.id));
        return {
          ...it,
          disciplinas: filtradas.length > 0 ? filtradas : it.disciplinas
        };
      })
    : itensSelecionadosBase;

  const todosSelecionados = itensFiltrados.length > 0 && itensSelecionadosBase.length === itensFiltrados.length;
  const semDisciplinaNoConsolidado = modo === 'consolidada_classe' && selectedDiscIds.size === 0;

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

  const toggleDisciplina = (discKey: string) => {
    setSelectedDiscIds(prev => {
      const next = new Set(prev);
      if (next.has(discKey)) next.delete(discKey);
      else next.add(discKey);
      return next;
    });
  };

  const handleExportarExcel = () => {
    if (itensSelecionados.length === 0 || semDisciplinaNoConsolidado) return;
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

  const handleExportarPdf = async () => {
    if (itensSelecionados.length === 0 || semDisciplinaNoConsolidado) return;
    setIsExporting('pdf');
    setFeedback(null);
    try {
      const funcs = dbService.getFuncionarios ? dbService.getFuncionarios(escola.id) : [];
      const nomeDiretor = obterNomeDiretorGeral(escola, funcs);
      const nomeSubdiretor = obterNomeSubdiretorPedagogico(escola, funcs);
      const res = await exportarPautasLotePdf({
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
              Com insígnia oficial, nomes das disciplinas, continuação limpa e estatística consolidada por disciplina.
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
                  const val = e.target.value as ModoPautaLote;
                  setModo(val);
                  if (val === 'trimestral' && trimestre === 'anual') setTrimestre('1');
                  if (val === 'consolidada_classe') setTrimestre('anual');
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-900 dark:text-slate-100"
              >
                {podeExportarPautaGeral && (
                  <>
                    <option value="geral_final">Pauta Geral / Final (por Turma)</option>
                    <option value="trimestral">Pauta Trimestral Oficial (por Turma)</option>
                    <option value="consolidada_classe">Consolidada por Classe (Várias Disciplinas)</option>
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
                  {(modo === 'disciplina' || modo === 'consolidada_classe') && (
                    <option value="anual">Anual Completo</option>
                  )}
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

          {/* Seleção explícita de disciplinas para Pauta Consolidada por Classe */}
          {modo === 'consolidada_classe' && disciplinasDisponiveisConsolidada.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                  Disciplinas incluídas na mesma pauta ({selectedDiscIds.size}/{disciplinasDisponiveisConsolidada.length})
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedDiscIds(new Set(disciplinasDisponiveisConsolidada.map(d => normDisc(d.nome) || d.id)))}
                    className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Selecionar todas
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDiscIds(new Set())}
                    className="font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                {disciplinasDisponiveisConsolidada.map(disc => {
                  const key = normDisc(disc.nome) || disc.id;
                  const active = selectedDiscIds.has(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleDisciplina(key)}
                      className={`px-2 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {active ? <CheckSquare className="h-3 w-3" /> : <Square className="h-3 w-3" />}
                      <span>{disc.sigla ? `${disc.sigla.toUpperCase()} — ` : ''}{disc.nome}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Lista de pautas */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1.5 min-h-[160px]">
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
              disabled={itensSelecionados.length === 0 || semDisciplinaNoConsolidado || isExporting !== null}
              className="px-4 py-2 text-xs font-black text-emerald-950 bg-emerald-100 hover:bg-emerald-200 border border-emerald-400 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isExporting === 'excel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 text-emerald-800" />}
              <span>Baixar Excel Único ({itensSelecionados.length} folhas)</span>
            </button>
            <button
              type="button"
              onClick={handleExportarPdf}
              disabled={itensSelecionados.length === 0 || semDisciplinaNoConsolidado || isExporting !== null}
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
