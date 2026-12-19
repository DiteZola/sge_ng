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
  macMedia: number | null;
  nppMedia: number | null;
  nptMedia: number | null;
  exameMedia: number | null;
  maiorNota: number | null;
  menorNota: number | null;
  mediaGeral: number | null;
  escalaMaxima: number;
  maiorComponente: { label: string; pct: number; cor: string } | null;
  menorComponente: { label: string; pct: number; cor: string } | null;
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

function isClasseEscala10(classe?: string): boolean {
  const norm = String(classe || '').trim().toLowerCase();
  if (norm.includes('inicia')) return true;
  const num = parseInt(norm.replace(/[^0-9]/g, ''), 10);
  return !Number.isNaN(num) && num >= 1 && num <= 6;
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
      examePct: null,
      macMedia: null,
      nppMedia: null,
      nptMedia: null,
      exameMedia: null,
      maiorNota: null,
      menorNota: null,
      mediaGeral: null,
      escalaMaxima: 20,
      maiorComponente: null,
      menorComponente: null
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

  // Indexar notas individuais por avaliacaoId -> Map de alunoId -> number[]
  const notasPorAvaliacao = new Map<string, Map<string, number[]>>();
  for (const ne of notasEstudantes || []) {
    if (ne.valorNota === undefined || ne.valorNota === null) continue;
    const mapAl = notasPorAvaliacao.get(ne.avaliacaoId) || new Map<string, number[]>();
    const arr = mapAl.get(ne.alunoId) || [];
    arr.push(Number(ne.valorNota));
    mapAl.set(ne.alunoId, arr);
    notasPorAvaliacao.set(ne.avaliacaoId, mapAl);
  }

  let esperadoMAC = 0;
  let lancadoMAC = 0;
  let esperadoNPP = 0;
  let lancadoNPP = 0;
  let esperadoNPT = 0;
  let lancadoNPT = 0;
  let esperadoExame = 0;
  let lancadoExame = 0;

  const scoresMAC: number[] = [];
  const scoresNPP: number[] = [];
  const scoresNPT: number[] = [];
  const scoresExame: number[] = [];
  const todasNotasValidas: number[] = [];
  let temAlgumaEscala20 = false;

  for (const par of pares) {
    const turmaObj = turmasById.get(par.turmaId);
    if (!isClasseEscala10(turmaObj?.classe || par.classe)) {
      temAlgumaEscala20 = true;
    }

    const alunosTurma = alunosPorTurma.get(par.turmaId) || [];
    const totalAlunos = alunosTurma.length;
    if (totalAlunos === 0) continue;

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

    const valsAvalMAC = new Map<string, number[]>();
    const valsAvalNPP = new Map<string, number[]>();
    const valsAvalNPT = new Map<string, number[]>();
    const valsAvalExame = new Map<string, number[]>();

    for (const av of avalsPar) {
      const cat = classificarTipoAvaliacao(av);
      const mapAlunos = notasPorAvaliacao.get(av.id);
      if (!mapAlunos) continue;
      const target =
        cat === 'NPP'
          ? valsAvalNPP
          : cat === 'NPT'
            ? valsAvalNPT
            : cat === 'EXAME'
              ? valsAvalExame
              : valsAvalMAC;
      mapAlunos.forEach((vals, aid) => {
        const cur = target.get(aid) || [];
        target.set(aid, cur.concat(vals));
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
      valsAvalExame.size > 0 ||
      notasPar.some((n) => n.notaExame !== undefined && n.notaExame !== null && n.notaExame > 0);

    esperadoMAC += totalAlunos;
    if (nppAtivo) esperadoNPP += totalAlunos;
    esperadoNPT += totalAlunos;
    if (requerExame) esperadoExame += totalAlunos;

    for (const aluno of alunosTurma) {
      const nc = notaPorAluno.get(aluno.id);
      const macVals = valsAvalMAC.get(aluno.id) || [];
      const macLancado = Boolean(
        macVals.length > 0 || (nc && (nc.mac > 0 || nc.validadaPelaDirecao))
      );
      if (macLancado) {
        lancadoMAC += 1;
        const v =
          nc && nc.mac > 0
            ? Number(nc.mac)
            : macVals.length > 0
              ? macVals.reduce((s, x) => s + x, 0) / macVals.length
              : 0;
        if (v > 0) {
          scoresMAC.push(v);
          todasNotasValidas.push(v);
        }
      }

      if (nppAtivo) {
        const nppVals = valsAvalNPP.get(aluno.id) || [];
        const nppLancado = Boolean(
          nppVals.length > 0 ||
            (nc && nc.npp !== undefined && nc.npp !== null && nc.npp > 0)
        );
        if (nppLancado) {
          lancadoNPP += 1;
          const v =
            nc && nc.npp !== undefined && nc.npp !== null && nc.npp > 0
              ? Number(nc.npp)
              : nppVals.length > 0
                ? nppVals.reduce((s, x) => s + x, 0) / nppVals.length
                : 0;
          if (v > 0) {
            scoresNPP.push(v);
            todasNotasValidas.push(v);
          }
        }
      }

      const nptVals = valsAvalNPT.get(aluno.id) || [];
      const nptVal = nc ? Number(nc.npt ?? nc.provaTrimestral ?? 0) : 0;
      const nptLancado = Boolean(nptVals.length > 0 || nptVal > 0);
      if (nptLancado) {
        lancadoNPT += 1;
        const v =
          nptVal > 0
            ? nptVal
            : nptVals.length > 0
              ? nptVals.reduce((s, x) => s + x, 0) / nptVals.length
              : 0;
        if (v > 0) {
          scoresNPT.push(v);
          todasNotasValidas.push(v);
        }
      }

      if (requerExame) {
        const exVals = valsAvalExame.get(aluno.id) || [];
        const exLancado = Boolean(
          exVals.length > 0 ||
            (nc && nc.notaExame !== undefined && nc.notaExame !== null && nc.notaExame > 0)
        );
        if (exLancado) {
          lancadoExame += 1;
          const v =
            nc && nc.notaExame !== undefined && nc.notaExame !== null && nc.notaExame > 0
              ? Number(nc.notaExame)
              : exVals.length > 0
                ? exVals.reduce((s, x) => s + x, 0) / exVals.length
                : 0;
          if (v > 0) {
            scoresExame.push(v);
            todasNotasValidas.push(v);
          }
        }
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

  const itensComp: Array<{ label: string; pct: number; cor: string }> = [
    { label: 'MAC', pct: macPct, cor: '#10b981' }
  ];
  if (nppAtivo && nppPct !== null) {
    itensComp.push({ label: 'NPP', pct: nppPct, cor: '#0ea5e9' });
  }
  itensComp.push({ label: 'NPT', pct: nptPct, cor: '#8b5cf6' });
  if (examePct !== null) {
    itensComp.push({ label: 'Exame', pct: examePct, cor: '#f59e0b' });
  }

  const geralPct =
    itensComp.length > 0
      ? Math.round(itensComp.reduce((acc, v) => acc + v.pct, 0) / itensComp.length)
      : 0;

  const calcMedia = (arr: number[]): number | null =>
    arr.length > 0 ? Number((arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(1)) : null;

  const macMedia = calcMedia(scoresMAC);
  const nppMedia = nppAtivo ? calcMedia(scoresNPP) : null;
  const nptMedia = calcMedia(scoresNPT);
  const exameMedia = examePct !== null ? calcMedia(scoresExame) : null;
  const mediaGeral = calcMedia(todasNotasValidas);
  const maiorNota =
    todasNotasValidas.length > 0 ? Number(Math.max(...todasNotasValidas).toFixed(1)) : null;
  const menorNota =
    todasNotasValidas.length > 0 ? Number(Math.min(...todasNotasValidas).toFixed(1)) : null;

  const ordenados = [...itensComp].sort((a, b) => b.pct - a.pct);
  const maiorComponente = ordenados[0] || null;
  const menorComponente = ordenados[ordenados.length - 1] || null;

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
    examePct,
    macMedia,
    nppMedia,
    nptMedia,
    exameMedia,
    maiorNota,
    menorNota,
    mediaGeral,
    escalaMaxima: temAlgumaEscala20 ? 20 : 10,
    maiorComponente,
    menorComponente
  };
}
