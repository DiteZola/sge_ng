import {
  Aluno,
  AtribuicaoDocente,
  AvaliacaoCriada,
  Escola,
  Funcionario,
  HorarioProvaItem,
  NotaEstudante,
  NotaTrimestralConsolidada,
  RegraCalculoMAC,
  Turma
} from '../types';

export interface CalcularProgressoDocenteParams {
  professor: Funcionario;
  escola: Escola;
  atribuicoes: AtribuicaoDocente[];
  alunos: Aluno[];
  turmas: Turma[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes: AvaliacaoCriada[];
  notasEstudantes: NotaEstudante[];
  regrasMAC?: RegraCalculoMAC[];
  horariosProvas?: HorarioProvaItem[];
}

export interface ProgressoLancamentoDocente {
  status: 'Concluído' | 'Em Andamento' | 'Pendente';
  atribuicoesCount: number;
  geralPct: number;
  macPct: number;
  nppAtivo: boolean;
  nppPct: number | null;
  nptPct: number;
  examePct: number | null;
}

function normalizarTrimestreNum(val?: string | number): '1' | '2' | '3' {
  const num = String(val ?? '1').replace(/[^0-9]/g, '');
  if (num === '2' || num === '3') return num;
  return '1';
}

function isClasseTerminalExame(classe?: string): boolean {
  const limpa = String(classe || '').replace(/[^0-9]/g, '');
  return limpa === '6' || limpa === '9' || limpa === '12' || limpa === '13';
}

function classificarTipoAvaliacao(av: AvaliacaoCriada): 'NPP' | 'NPT' | 'EXAME' | 'MAC' {
  const texto = `${av.tipoNome || ''} ${av.titulo || ''} ${av.tipoId || ''}`.toLowerCase();
  if (texto.includes('exame')) return 'EXAME';
  if (texto.includes('npt') || texto.includes('trimestral')) return 'NPT';
  if (texto.includes('npp') || texto.includes('prova do professor')) return 'NPP';
  return 'MAC';
}

export function calcularProgressoLancamentoDocente(
  params: CalcularProgressoDocenteParams
): ProgressoLancamentoDocente {
  const {
    professor,
    escola,
    atribuicoes,
    alunos,
    turmas,
    notasConsolidadas,
    avaliacoes,
    notasEstudantes,
    horariosProvas = []
  } = params;

  const anoAtivo = (escola.anoLectivoActivo || '').trim();
  const trimestreAtivo = normalizarTrimestreNum(escola.trimestreActivo);
  const nppAtivo = escola.nppAtivo !== false;

  const atribuicoesProf = (atribuicoes || []).filter((a) => {
    if (a.professorId !== professor.id) return false;
    if (anoAtivo && a.anoLectivo && a.anoLectivo.trim() !== anoAtivo) return false;
    return true;
  });

  // Deduplicar pares (turmaId + disciplinaId)
  const paresMap = new Map<string, AtribuicaoDocente>();
  for (const atr of atribuicoesProf) {
    const chave = `${atr.turmaId}::${atr.disciplinaId}`;
    if (!paresMap.has(chave)) {
      paresMap.set(chave, atr);
    }
  }
  const pares = Array.from(paresMap.values());
  const atribuicoesCount = pares.length;

  if (atribuicoesCount === 0) {
    return {
      status: 'Pendente',
      atribuicoesCount: 0,
      geralPct: 0,
      macPct: 0,
      nppAtivo,
      nppPct: nppAtivo ? 0 : null,
      nptPct: 0,
      examePct: null
    };
  }

  // Indexar alunos ativos por turma
  const alunosPorTurma = new Map<string, Aluno[]>();
  for (const al of alunos || []) {
    if (al.estado !== 'Ativo') continue;
    const lista = alunosPorTurma.get(al.turmaId) || [];
    lista.push(al);
    alunosPorTurma.set(al.turmaId, lista);
  }

  // Indexar turmas
  const turmasById = new Map<string, Turma>();
  for (const t of turmas || []) {
    turmasById.set(t.id, t);
  }

  // Indexar notas individuais por avaliacaoId -> Set de alunoId
  const alunosComNotaPorAvaliacao = new Map<string, Set<string>>();
  for (const ne of notasEstudantes || []) {
    if (ne.valorNota === undefined || ne.valorNota === null) continue;
    const set = alunosComNotaPorAvaliacao.get(ne.avaliacaoId) || new Set<string>();
    set.add(ne.alunoId);
    alunosComNotaPorAvaliacao.set(ne.avaliacaoId, set);
  }

  let esperadoMAC = 0;
  let lancadoMAC = 0;
  let esperadoNPP = 0;
  let lancadoNPP = 0;
  let esperadoNPT = 0;
  let lancadoNPT = 0;
  let esperadoExame = 0;
  let lancadoExame = 0;

  for (const par of pares) {
    const alunosTurma = alunosPorTurma.get(par.turmaId) || [];
    const totalAlunos = alunosTurma.length;
    if (totalAlunos === 0) continue;

    const turmaObj = turmasById.get(par.turmaId);
    const notasPar = (notasConsolidadas || []).filter(
      (n) =>
        n.turmaId === par.turmaId &&
        n.disciplinaId === par.disciplinaId &&
        normalizarTrimestreNum(n.trimestre) === trimestreAtivo &&
        (!anoAtivo || !n.anoLectivo || n.anoLectivo.trim() === anoAtivo)
    );

    const notaPorAluno = new Map<string, NotaTrimestralConsolidada>();
    for (const nc of notasPar) {
      notaPorAluno.set(nc.alunoId, nc);
    }

    const avalsPar = (avaliacoes || []).filter(
      (av) =>
        av.turmaId === par.turmaId &&
        av.disciplinaId === par.disciplinaId &&
        normalizarTrimestreNum(av.trimestre) === trimestreAtivo &&
        (!anoAtivo || !av.anoLectivo || av.anoLectivo.trim() === anoAtivo)
    );

    const alunosAvalMAC = new Set<string>();
    const alunosAvalNPP = new Set<string>();
    const alunosAvalNPT = new Set<string>();
    const alunosAvalExame = new Set<string>();

    for (const av of avalsPar) {
      const cat = classificarTipoAvaliacao(av);
      const setAlunos = alunosComNotaPorAvaliacao.get(av.id);
      if (!setAlunos) continue;
      setAlunos.forEach((aid) => {
        if (cat === 'NPP') alunosAvalNPP.add(aid);
        else if (cat === 'NPT') alunosAvalNPT.add(aid);
        else if (cat === 'EXAME') alunosAvalExame.add(aid);
        else alunosAvalMAC.add(aid);
      });
    }

    const temExameHorario = (horariosProvas || []).some(
      (h) =>
        h.turmaId === par.turmaId &&
        h.disciplinaId === par.disciplinaId &&
        String(h.tipoProva || '').toLowerCase().includes('exame')
    );

    const requerExame =
      (trimestreAtivo === '3' && isClasseTerminalExame(turmaObj?.classe || par.classe)) ||
      temExameHorario ||
      alunosAvalExame.size > 0 ||
      notasPar.some((n) => n.notaExame !== undefined && n.notaExame !== null && n.notaExame > 0);

    esperadoMAC += totalAlunos;
    if (nppAtivo) esperadoNPP += totalAlunos;
    esperadoNPT += totalAlunos;
    if (requerExame) esperadoExame += totalAlunos;

    for (const aluno of alunosTurma) {
      const nc = notaPorAluno.get(aluno.id);
      const macLancado = Boolean(
        alunosAvalMAC.has(aluno.id) || (nc && (nc.mac > 0 || nc.validadaPelaDirecao))
      );
      if (macLancado) lancadoMAC += 1;

      if (nppAtivo) {
        const nppLancado = Boolean(
          alunosAvalNPP.has(aluno.id) ||
            (nc && nc.npp !== undefined && nc.npp !== null && nc.npp > 0)
        );
        if (nppLancado) lancadoNPP += 1;
      }

      const nptVal = nc ? (nc.npt ?? nc.provaTrimestral ?? 0) : 0;
      const nptLancado = Boolean(alunosAvalNPT.has(aluno.id) || nptVal > 0);
      if (nptLancado) lancadoNPT += 1;

      if (requerExame) {
        const exLancado = Boolean(
          alunosAvalExame.has(aluno.id) ||
            (nc && nc.notaExame !== undefined && nc.notaExame !== null && nc.notaExame > 0)
        );
        if (exLancado) lancadoExame += 1;
      }
    }
  }

  const macPct = esperadoMAC > 0 ? Math.min(100, Math.round((lancadoMAC / esperadoMAC) * 100)) : 0;
  const nppPct = nppAtivo
    ? esperadoNPP > 0
      ? Math.min(100, Math.round((lancadoNPP / esperadoNPP) * 100))
      : 0
    : null;
  const nptPct = esperadoNPT > 0 ? Math.min(100, Math.round((lancadoNPT / esperadoNPT) * 100)) : 0;
  const examePct =
    esperadoExame > 0 ? Math.min(100, Math.round((lancadoExame / esperadoExame) * 100)) : null;

  const componentes = [macPct, nptPct];
  if (nppAtivo && nppPct !== null) componentes.push(nppPct);
  if (examePct !== null) componentes.push(examePct);

  const geralPct =
    componentes.length > 0
      ? Math.round(componentes.reduce((acc, v) => acc + v, 0) / componentes.length)
      : 0;

  const status: ProgressoLancamentoDocente['status'] =
    geralPct >= 100 ? 'Concluído' : geralPct > 0 ? 'Em Andamento' : 'Pendente';

  return {
    status,
    atribuicoesCount,
    geralPct,
    macPct,
    nppAtivo,
    nppPct,
    nptPct,
    examePct
  };
}
