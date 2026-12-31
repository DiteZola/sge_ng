import * as XLSX from 'xlsx';
import {
  Aluno,
  AvaliacaoCriada,
  Disciplina,
  Escola,
  NotaEstudante,
  NotaTrimestralConsolidada,
  RegraCalculoMAC,
  Turma
} from '../types';
import {
  calcularMACEstudante,
  calcularMediaFinal3Trimestre,
  calcularNotaTrimestralDinamica,
  classificarTipoAvaliacao,
  converterComportamentoParaConceito,
  extrairNptCanonico,
  isClasseFinal,
  mesclarRegistrosPeriodo,
  obterInformacaoEscala,
  obterObservacaoPautaGeral,
  toNotaNumber
} from '../services/macEngine';
import { isSegundoCiclo } from '../services/academicHierarchyService';

function normDiscNameExcel(nome?: string): string {
  if (!nome) return '';
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.\-_()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function notaCorrespondeDiscExcel(
  n: NotaTrimestralConsolidada,
  d?: Pick<Disciplina, 'id' | 'nome'> | null
): boolean {
  if (!d) return true;
  if (d.id && n.disciplinaId === d.id) return true;
  const target = normDiscNameExcel(d.nome);
  const src = normDiscNameExcel(n.disciplinaNome);
  if (!target || !src) return false;
  return src === target || (src.length >= 6 && target.length >= 6 && (src.includes(target) || target.includes(src)));
}

function normTrimestreExcel(tri?: string | number | null): '1' | '2' | '3' | '' {
  if (tri === undefined || tri === null) return '';
  const s = String(tri).toUpperCase().trim();
  if (!s) return '';
  if (s.includes('3') || s.includes('III')) return '3';
  if (s.includes('2') || s.includes('II')) return '2';
  if (s.includes('1') || s.includes('I')) return '1';
  return '';
}

function extrairNptExcel(rec?: NotaTrimestralConsolidada | null): number | undefined {
  return extrairNptCanonico(rec);
}

function calcularMacAoVivoExcel(
  alunoId: string,
  d: Pick<Disciplina, 'id' | 'nome'>,
  triStr: '1' | '2' | '3',
  turmaId: string | undefined,
  avaliacoes: AvaliacaoCriada[] | undefined,
  notasAvaliacoes: NotaEstudante[] | undefined,
  regraVigente: RegraCalculoMAC | undefined,
  nivelEnsino: Turma['nivelEnsino'] | undefined,
  classe: string | undefined
): number | undefined {
  if (!avaliacoes?.length || !notasAvaliacoes?.length) return undefined;
  const targetNome = normDiscNameExcel(d.nome);
  const avs = avaliacoes.filter((av) => {
    if (classificarTipoAvaliacao(av) !== 'MAC') return false;
    if (turmaId && av.turmaId && av.turmaId !== turmaId) return false;
    if (normTrimestreExcel(av.trimestre) !== triStr) return false;
    if (d.id && av.disciplinaId === d.id) return true;
    const avNome = normDiscNameExcel(av.disciplinaNome);
    return Boolean(targetNome && avNome && (avNome === targetNome || (avNome.length >= 6 && targetNome.length >= 6 && (avNome.includes(targetNome) || targetNome.includes(avNome)))));
  });
  if (avs.length === 0) return undefined;
  const res = calcularMACEstudante(
    alunoId,
    avs,
    notasAvaliacoes,
    regraVigente as RegraCalculoMAC,
    nivelEnsino || 'ICiclo',
    classe || '7ª'
  );
  return res.totalAvaliacoesUtilizadas > 0 ? res.macCalculada : undefined;
}

function resolverValorPautaGeralExcel(
  notas: NotaTrimestralConsolidada[],
  alunoId: string,
  d: Disciplina,
  pautaSubTipo: 'geral_final' | 'trimestral',
  pautaTrimestre: string,
  ehFinal: boolean,
  regraVigente?: RegraCalculoMAC,
  classe?: string,
  provaProfessorAtiva: boolean = true,
  turma?: Turma,
  avaliacoes?: AvaliacaoCriada[],
  notasAvaliacoes?: NotaEstudante[]
): number | undefined {
  const normTri = normTrimestreExcel(pautaTrimestre);
  const matching = notas.filter((nc) => nc.alunoId === alunoId && notaCorrespondeDiscExcel(nc, d));

  const obterMtRegisto = (triStr: '1' | '2' | '3', nc?: NotaTrimestralConsolidada | null): number | undefined => {
    const macAoVivo = calcularMacAoVivoExcel(
      alunoId,
      d,
      triStr,
      turma?.id,
      avaliacoes,
      notasAvaliacoes,
      regraVigente,
      turma?.nivelEnsino,
      classe || turma?.classe
    );
    const ehDirecao = Boolean(
      nc?.validadaPelaDirecao ||
      nc?.origemNota === 'Direcao' ||
      nc?.origemNota === 'Administrativa'
    );
    const macNc = toNotaNumber(nc?.mac);
    const macNum = macAoVivo !== undefined && (macNc === undefined || !ehDirecao) ? macAoVivo : (macNc ?? macAoVivo);
    const nppNum = provaProfessorAtiva ? toNotaNumber(nc?.npp) : undefined;
    const nptNum = extrairNptExcel(nc);

    if (macNum !== undefined || nppNum !== undefined || nptNum !== undefined) {
      return calcularNotaTrimestralDinamica(
        macNum ?? 0,
        nppNum,
        nptNum,
        regraVigente,
        Number(triStr),
        classe || turma?.classe,
        provaProfessorAtiva
      ).mediaTrimestral;
    }
    if (!nc) return undefined;
    return toNotaNumber(nc.mediaTrimestral) ?? toNotaNumber(nc.notaFinal);
  };

  if (pautaSubTipo === 'trimestral') {
    const triTarget = (normTri || '1') as '1' | '2' | '3';
    const recsTri = matching.filter((nc) => normTrimestreExcel(nc.trimestre) === triTarget);
    const ncTri = recsTri.length > 0 ? mesclarRegistrosPeriodo(recsTri) : null;
    return obterMtRegisto(triTarget, ncTri);
  }

  const r1s = matching.filter((n) => normTrimestreExcel(n.trimestre) === '1');
  const r2s = matching.filter((n) => normTrimestreExcel(n.trimestre) === '2');
  const r3s = matching.filter((n) => normTrimestreExcel(n.trimestre) === '3');
  const n1 = r1s.length > 0 ? mesclarRegistrosPeriodo(r1s) : null;
  const n2 = r2s.length > 0 ? mesclarRegistrosPeriodo(r2s) : null;
  const n3 = r3s.length > 0 ? mesclarRegistrosPeriodo(r3s) : null;
  const mt1Raw = obterMtRegisto('1', n1);
  const mt2Raw = obterMtRegisto('2', n2);
  const mt3Raw = obterMtRegisto('3', n3);
  const mtsDisponiveis = [mt1Raw, mt2Raw, mt3Raw].filter(
    (v): v is number => typeof v === 'number' && !Number.isNaN(v)
  );
  if (mtsDisponiveis.length === 0) return undefined;

  const exame = ehFinal ? (toNotaNumber(n3?.notaExame) ?? matching.map((m) => toNotaNumber(m.notaExame)).find((v) => v !== undefined)) : undefined;
  const rec = toNotaNumber(n3?.notaRecurso) ?? matching.map((m) => toNotaNumber(m.notaRecurso)).find((v) => v !== undefined);
  const esp = toNotaNumber(n3?.notaExameEspecial) ?? matching.map((m) => toNotaNumber(m.notaExameEspecial)).find((v) => v !== undefined);

  return calcularMediaFinal3Trimestre(mt1Raw ?? null, mt2Raw ?? null, mt3Raw ?? null, exame, regraVigente, classe, rec, { notaExameEspecial: esp }).mediaFinal;
}

function colLetter(colIdx0: number): string {
  let n = colIdx0;
  let letter = '';
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

function setCell(
  ws: XLSX.WorkSheet,
  r0: number,
  c0: number,
  cell: XLSX.CellObject
) {
  const addr = XLSX.utils.encode_cell({ r: r0, c: c0 });
  ws[addr] = cell;
}

function strCell(val: string): XLSX.CellObject {
  return { t: 's', v: val ?? '' };
}

function numCell(val: number, z?: string): XLSX.CellObject {
  const obj: XLSX.CellObject = { t: 'n', v: Number.isFinite(val) ? val : 0 };
  if (z) obj.z = z;
  return obj;
}

function formulaNumCell(formula: string, fallback: number, z: string = '0.0'): XLSX.CellObject {
  return {
    t: 'n',
    v: Number.isFinite(fallback) ? fallback : 0,
    f: formula.replace(/^=/, ''),
    z
  };
}

function percentFormulaCell(formula: string, fallbackRatio: number): XLSX.CellObject {
  return {
    t: 'n',
    v: Number.isFinite(fallbackRatio) ? fallbackRatio : 0,
    f: formula.replace(/^=/, ''),
    z: '0.0%'
  };
}

function formulaStrCell(formula: string, fallback: string): XLSX.CellObject {
  return {
    t: 's',
    v: fallback,
    f: formula.replace(/^=/, '')
  };
}

function finalizeSheetRange(
  ws: XLSX.WorkSheet,
  totalRows: number,
  totalCols: number,
  colWidths: number[],
  merges: XLSX.Range[]
) {
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: Math.max(0, totalRows - 1), c: Math.max(0, totalCols - 1) }
  });
  ws['!cols'] = colWidths.map((wch) => ({ wch }));
  if (merges.length > 0) {
    ws['!merges'] = merges;
  }
}

function buildInstitutionalBanner(
  ws: XLSX.WorkSheet,
  escola: Escola,
  tituloDocumento: string,
  subtituloLinha: string,
  totalCols: number
): { nextRow0: number; merges: XLSX.Range[] } {
  const lastCol = Math.max(0, totalCols - 1);
  const merges: XLSX.Range[] = [];

  const linhas = [
    'REPÚBLICA DE ANGOLA',
    escola.governoProvincial || `GOVERNO PROVINCIAL DE ${(escola.provincia || 'ANGOLA').toUpperCase()}`,
    escola.gabineteEducacao || 'GABINETE PROVINCIAL / DIRECÇÃO MUNICIPAL DA EDUCAÇÃO',
    (escola.nomeOficial || escola.nome || 'INSTITUIÇÃO DE ENSINO').toUpperCase(),
    tituloDocumento.toUpperCase(),
    subtituloLinha
  ];

  linhas.forEach((texto, idx) => {
    setCell(ws, idx, 0, strCell(texto));
    if (lastCol > 0) {
      merges.push({ s: { r: idx, c: 0 }, e: { r: idx, c: lastCol } });
    }
  });

  // Linha 6 em branco antes do cabeçalho da tabela
  return { nextRow0: linhas.length + 1, merges };
}

function sanitizeFilenamePart(val: string): string {
  return (val || 'Documento')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Documento';
}

export function sanitizeExcelSheetName(raw: string, usedNames: Set<string>): string {
  const cleaned = (raw || 'Pauta')
    .replace(/[:\\/?*\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31) || 'Pauta';
  let candidate = cleaned;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = `_${counter}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

export interface PautaGeralExcelParams {
  escola: Escola;
  turma: Turma;
  alunos: Aluno[];
  disciplinas: Disciplina[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notasAvaliacoes?: NotaEstudante[];
  pautaSubTipo: 'geral_final' | 'trimestral';
  pautaTrimestre?: string;
  anoLectivo: string;
  regraVigente?: RegraCalculoMAC;
  provaProfessorAtiva?: boolean;
}

/**
 * Exporta a Pauta Geral Final ou Trimestral em Excel (.xlsx) com fórmulas reais para
 * Disciplinas Positivas/Negativas, Média Individual, Observação (Aprovado/Recurso/Reprovado)
 * e Sumário Estatístico da Turma (Aprovados, % Aprovação, Insucesso, Média da Turma).
 */
export function buildPautaGeralWorksheet(params: PautaGeralExcelParams): {
  ws: XLSX.WorkSheet;
  sheetName: string;
  stats: {
    matriculados: number;
    avaliados: number;
    aprovados: number;
    recurso: number;
    reprovados: number;
    mediaTurma: number;
  };
} {
  const {
    escola,
    turma,
    alunos,
    disciplinas,
    notasConsolidadas,
    avaliacoes,
    notasAvaliacoes,
    pautaSubTipo,
    pautaTrimestre = '1',
    anoLectivo,
    regraVigente,
    provaProfessorAtiva = true
  } = params;

  const escalaInfo = obterInformacaoEscala(turma?.classe, turma?.nivelEnsino);
  const notaAprov = escalaInfo.notaAprovacao;
  const ehIniciacao = (turma?.classe || '').toLowerCase().includes('inicia');

  const discs = disciplinas.length > 0 ? disciplinas : [{ id: 'geral', nome: 'Média Geral', sigla: 'GER' } as Disciplina];
  const fixedLeftHeaders = ['Nº', 'Proc. Nº', 'Nome Completo do Estudante', 'Gênero'];
  const discHeaders = discs.map((d) => d.nome);
  const rightHeaders = ['Pos.', 'Neg.', 'Média', 'Comportamento', 'Observação / Resultado'];
  const headers = [...fixedLeftHeaders, ...discHeaders, ...rightHeaders];

  const totalCols = headers.length;
  const firstDiscCol0 = fixedLeftHeaders.length;
  const lastDiscCol0 = firstDiscCol0 + discs.length - 1;
  const posCol0 = lastDiscCol0 + 1;
  const negCol0 = lastDiscCol0 + 2;
  const medCol0 = lastDiscCol0 + 3;
  const compCol0 = lastDiscCol0 + 4;
  const obsCol0 = lastDiscCol0 + 5;

  const firstDiscL = colLetter(firstDiscCol0);
  const lastDiscL = colLetter(lastDiscCol0);
  const genL = colLetter(3);
  const posL = colLetter(posCol0);
  const negL = colLetter(negCol0);
  const medL = colLetter(medCol0);
  const obsL = colLetter(obsCol0);

  const ws: XLSX.WorkSheet = {};
  const titulo =
    pautaSubTipo === 'trimestral'
      ? `PAUTA OFICIAL DO ${pautaTrimestre}º TRIMESTRE — ${turma.classe} (${turma.nome})`
      : `PAUTA GERAL FINAL — ${turma.classe} (${turma.nome})`;
  const subtitulo = `Ano Lectivo: ${anoLectivo} | Turma: ${turma.nome} | Turno: ${turma.turno || '—'} | Sala: ${turma.sala || '—'} | Escala: 0–${escalaInfo.escalaMaxima} (Aprovação >= ${notaAprov})`;

  const { nextRow0: afterBanner0, merges } = buildInstitutionalBanner(ws, escola, titulo, subtitulo, totalCols);
  const discLegendRow0 = afterBanner0 - 1;
  const listaDiscsTexto = discs.map((d) => `${d.sigla ? `${d.sigla.toUpperCase()} - ` : ''}${d.nome}`).join(' | ');
  setCell(ws, discLegendRow0, 0, strCell(`Disciplinas (${discs.length}): ${listaDiscsTexto}`));
  if (totalCols > 1) {
    merges.push({ s: { r: discLegendRow0, c: 0 }, e: { r: discLegendRow0, c: totalCols - 1 } });
  }
  const headerRow0 = discLegendRow0 + 2;
  headers.forEach((h, c0) => setCell(ws, headerRow0, c0, strCell(h)));

  const dataStartRow0 = headerRow0 + 1;
  const firstExcelR = dataStartRow0 + 1;

  let curRow0 = dataStartRow0;
  let totalAvaliadosFallback = 0;
  let aprovadosFallback = 0;
  let recursoFallback = 0;
  let reprovadosFallback = 0;
  let somaMediasTurma = 0;

  const alunosOrdenados = [...alunos].sort((a, b) =>
    (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
  );

  alunosOrdenados.forEach((aluno, idx) => {
    const excelR = curRow0 + 1;
    setCell(ws, curRow0, 0, numCell(idx + 1, '0'));
    setCell(ws, curRow0, 1, strCell(aluno.numeroProcesso || aluno.codigoMatricula || '—'));
    setCell(ws, curRow0, 2, strCell(aluno.nomeCompleto));
    setCell(ws, curRow0, 3, strCell(aluno.genero === 'F' ? 'F' : 'M'));

    let somaAluno = 0;
    let countAluno = 0;
    let posAluno = 0;
    let negAluno = 0;
    const mediasAluno: Array<number | null> = [];

    discs.forEach((d, dIdx) => {
      const c0 = firstDiscCol0 + dIdx;
      const valorRaw = resolverValorPautaGeralExcel(
        notasConsolidadas,
        aluno.id,
        d,
        pautaSubTipo,
        pautaTrimestre,
        isClasseFinal(turma.classe, regraVigente),
        regraVigente,
        turma.classe,
        provaProfessorAtiva,
        turma,
        avaliacoes,
        notasAvaliacoes
      );

      if (valorRaw !== undefined && valorRaw !== null && !Number.isNaN(Number(valorRaw))) {
        const notaArred =
          pautaSubTipo === 'geral_final'
            ? Math.round(Number(valorRaw))
            : Math.round(Number(valorRaw) * 10) / 10;
        setCell(ws, curRow0, c0, numCell(notaArred, pautaSubTipo === 'geral_final' ? '0' : '0.0'));
        somaAluno += notaArred;
        countAluno++;
        mediasAluno.push(notaArred);
        if (notaArred >= notaAprov) posAluno++;
        else negAluno++;
      } else {
        mediasAluno.push(null);
      }
    });

    const mediaAluno = countAluno > 0 ? Math.round(somaAluno / countAluno) : 0;
    if (countAluno > 0) {
      totalAvaliadosFallback++;
      somaMediasTurma += mediaAluno;
    }

    // Fórmula Excel Positivas & Negativas
    setCell(
      ws,
      curRow0,
      posCol0,
      formulaNumCell(`COUNTIF(${firstDiscL}${excelR}:${lastDiscL}${excelR},">="&${notaAprov})`, posAluno, '0')
    );
    setCell(
      ws,
      curRow0,
      negCol0,
      formulaNumCell(`COUNTIF(${firstDiscL}${excelR}:${lastDiscL}${excelR},"<"&${notaAprov})`, negAluno, '0')
    );

    // Fórmula Excel Média do Aluno (sempre arredondada a inteiro)
    setCell(
      ws,
      curRow0,
      medCol0,
      formulaNumCell(
        `IF(COUNT(${firstDiscL}${excelR}:${lastDiscL}${excelR})>0,ROUND(AVERAGE(${firstDiscL}${excelR}:${lastDiscL}${excelR}),0),0)`,
        mediaAluno,
        '0'
      )
    );

    // Comportamento
    const notasComp = notasConsolidadas
      .filter((n) => n.alunoId === aluno.id && typeof n.comportamentoNota === 'number' && n.comportamentoNota > 0)
      .map((n) => n.comportamentoNota as number);
    const compTexto =
      notasComp.length > 0
        ? converterComportamentoParaConceito(
            notasComp.reduce((a, b) => a + b, 0) / notasComp.length,
            escalaInfo.escalaMaxima
          )
        : (aluno.comportamentoConceito || '—');
    setCell(ws, curRow0, compCol0, strCell(compTexto));

    // Observação com fórmula real (respeitando Desistente/Transferido)
    const obsCalc = obterObservacaoPautaGeral(
      mediasAluno,
      turma.classe,
      aluno.estado,
      regraVigente
    );
    const obsFallback = obsCalc.texto;
    if (obsCalc.categoria === 'Aprovado') aprovadosFallback++;
    else if (obsCalc.categoria === 'Recurso') recursoFallback++;
    else if (obsCalc.categoria === 'Reprovado') reprovadosFallback++;

    const statusFixo = aluno.estado === 'Desistente' || aluno.estado === 'Transferido';
    const obsFormula = statusFixo
      ? `"${obsFallback}"`
      : ehIniciacao
        ? `IF(COUNT(${firstDiscL}${excelR}:${lastDiscL}${excelR})=0,"Sem Notas","Avaliação Qualitativa")`
        : `IF(COUNT(${firstDiscL}${excelR}:${lastDiscL}${excelR})=0,"Sem Notas",IF(${negL}${excelR}=0,IF(${genL}${excelR}="F","Aprovada","Aprovado"),IF(${negL}${excelR}<=2,"Apto Recurso",IF(${genL}${excelR}="F","Reprovada","Reprovado"))))`;

    setCell(ws, curRow0, obsCol0, formulaStrCell(obsFormula, obsFallback));
    curRow0++;
  });

  const lastExcelR = Math.max(firstExcelR, curRow0);

  // Linha de Médias por Disciplina
  if (alunos.length > 0) {
    const mediaRow0 = curRow0;
    const mediaExcelR = mediaRow0 + 1;
    setCell(ws, mediaRow0, 2, strCell('MÉDIA GERAL POR DISCIPLINA / TURMA'));
    discs.forEach((d, dIdx) => {
      const c0 = firstDiscCol0 + dIdx;
      const colL = colLetter(c0);
      const vals = alunos
        .map((a) =>
          resolverValorPautaGeralExcel(
            notasConsolidadas,
            a.id,
            d,
            pautaSubTipo,
            pautaTrimestre,
            isClasseFinal(turma.classe, regraVigente),
            regraVigente,
            turma.classe,
            provaProfessorAtiva,
            turma,
            avaliacoes,
            notasAvaliacoes
          )
        )
        .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
      const mediaDiscFallback = vals.length > 0
        ? (pautaSubTipo === 'geral_final'
            ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
            : Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10)
        : 0;
      const decDisc = pautaSubTipo === 'geral_final' ? 0 : 1;
      setCell(
        ws,
        mediaRow0,
        c0,
        formulaNumCell(`IFERROR(ROUND(AVERAGE(${colL}${firstExcelR}:${colL}${lastExcelR}),${decDisc}),0)`, mediaDiscFallback, decDisc === 0 ? '0' : '0.0')
      );
    });

    const mediaGeralTurma = totalAvaliadosFallback > 0 ? Math.round(somaMediasTurma / totalAvaliadosFallback) : 0;
    setCell(
      ws,
      mediaRow0,
      medCol0,
      formulaNumCell(`IFERROR(ROUND(AVERAGE(${medL}${firstExcelR}:${medL}${lastExcelR}),0),0)`, mediaGeralTurma, '0')
    );
    setCell(ws, mediaRow0, posCol0, formulaNumCell(`SUM(${posL}${firstExcelR}:${posL}${lastExcelR})`, 0, '0'));
    setCell(ws, mediaRow0, negCol0, formulaNumCell(`SUM(${negL}${firstExcelR}:${negL}${lastExcelR})`, 0, '0'));
    setCell(ws, mediaRow0, obsCol0, strCell(`Média Turma (Excel Row ${mediaExcelR})`));
    curRow0++;
  }

  // Bloco Resumo Estatístico da Turma (Fórmulas Reais)
  curRow0++; // linha vazia
  const summaryHeaderRow0 = curRow0;
  setCell(ws, summaryHeaderRow0, 0, strCell('RESUMO ESTATÍSTICO DA PAUTA (CÁLCULOS AUTOMÁTICOS)'));
  if (totalCols > 1) {
    merges.push({ s: { r: summaryHeaderRow0, c: 0 }, e: { r: summaryHeaderRow0, c: 3 } });
  }
  curRow0++;

  const rowMatriculados0 = curRow0++;
  const rowAvaliados0 = curRow0++;
  const rowAprovados0 = curRow0++;
  const rowPercAprov0 = curRow0++;
  const rowRecurso0 = curRow0++;
  const rowReprovados0 = curRow0++;
  const rowPercReprov0 = curRow0++;
  const rowMediaGeral0 = curRow0++;

  const rMat = rowMatriculados0 + 1;
  const rAval = rowAvaliados0 + 1;
  const rApr = rowAprovados0 + 1;
  const rRec = rowRecurso0 + 1;
  const rRep = rowReprovados0 + 1;

  const valCol = 2; // coluna C
  const valL = colLetter(valCol);

  setCell(ws, rowMatriculados0, 0, strCell('Total de Estudantes Matriculados'));
  merges.push({ s: { r: rowMatriculados0, c: 0 }, e: { r: rowMatriculados0, c: 1 } });
  setCell(ws, rowMatriculados0, valCol, formulaNumCell(`COUNTA(C${firstExcelR}:C${lastExcelR})`, alunos.length, '0'));

  setCell(ws, rowAvaliados0, 0, strCell('Estudantes Avaliados Efectivos'));
  merges.push({ s: { r: rowAvaliados0, c: 0 }, e: { r: rowAvaliados0, c: 1 } });
  setCell(ws, rowAvaliados0, valCol, formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"<>Sem Notas")`, totalAvaliadosFallback, '0'));

  setCell(ws, rowAprovados0, 0, strCell('Aprovados (Transitam)'));
  merges.push({ s: { r: rowAprovados0, c: 0 }, e: { r: rowAprovados0, c: 1 } });
  setCell(ws, rowAprovados0, valCol, formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"Aprovad*")`, aprovadosFallback, '0'));

  setCell(ws, rowPercAprov0, 0, strCell('Percentagem de Aprovação (%)'));
  merges.push({ s: { r: rowPercAprov0, c: 0 }, e: { r: rowPercAprov0, c: 1 } });
  const percAprovRatio = totalAvaliadosFallback > 0 ? aprovadosFallback / totalAvaliadosFallback : 0;
  setCell(ws, rowPercAprov0, valCol, percentFormulaCell(`IF(${valL}${rAval}>0,${valL}${rApr}/${valL}${rAval},0)`, percAprovRatio));

  setCell(ws, rowRecurso0, 0, strCell('Aptos para Exame de Recurso'));
  merges.push({ s: { r: rowRecurso0, c: 0 }, e: { r: rowRecurso0, c: 1 } });
  setCell(ws, rowRecurso0, valCol, formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"*Recurso*")`, recursoFallback, '0'));

  setCell(ws, rowReprovados0, 0, strCell('Não Transitam / Reprovados'));
  merges.push({ s: { r: rowReprovados0, c: 0 }, e: { r: rowReprovados0, c: 1 } });
  setCell(ws, rowReprovados0, valCol, formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"Reprovad*")`, reprovadosFallback, '0'));

  setCell(ws, rowPercReprov0, 0, strCell('Percentagem de Insucesso / Reprovação (%)'));
  merges.push({ s: { r: rowPercReprov0, c: 0 }, e: { r: rowPercReprov0, c: 1 } });
  const percReprovRatio = totalAvaliadosFallback > 0 ? (recursoFallback + reprovadosFallback) / totalAvaliadosFallback : 0;
  setCell(ws, rowPercReprov0, valCol, percentFormulaCell(`IF(${valL}${rAval}>0,(${valL}${rRec}+${valL}${rRep})/${valL}${rAval},0)`, percReprovRatio));

  setCell(ws, rowMediaGeral0, 0, strCell('Média Geral da Turma'));
  merges.push({ s: { r: rowMediaGeral0, c: 0 }, e: { r: rowMediaGeral0, c: 1 } });
  const mediaGeralTurma = totalAvaliadosFallback > 0 ? Math.round(somaMediasTurma / totalAvaliadosFallback) : 0;
  setCell(ws, rowMediaGeral0, valCol, formulaNumCell(`IFERROR(ROUND(AVERAGE(${medL}${firstExcelR}:${medL}${lastExcelR}),0),0)`, mediaGeralTurma, '0'));

  // Quadro de Estatística Consolidada por Disciplina (Fórmulas Excel reais)
  curRow0 = appendDisciplineStatsWorksheetBlock(ws, merges, curRow0, totalCols, discs, firstDiscCol0, firstExcelR, lastExcelR, notaAprov, alunosOrdenados.map((aluno) =>
    discs.map((d) => {
      const v = resolverValorPautaGeralExcel(
        notasConsolidadas,
        aluno.id,
        d,
        pautaSubTipo,
        pautaTrimestre,
        isClasseFinal(turma.classe, regraVigente),
        regraVigente,
        turma.classe,
        provaProfessorAtiva,
        turma,
        avaliacoes,
        notasAvaliacoes
      );
      if (v === undefined || v === null || Number.isNaN(Number(v))) return null;
      return pautaSubTipo === 'geral_final' ? Math.round(Number(v)) : Math.round(Number(v) * 10) / 10;
    })
  ));

  const colWidths = [
    6, // Nº
    16, // Proc
    34, // Nome
    9, // Gênero
    ...discs.map((d) => Math.max(14, Math.min(28, d.nome.length + 3))),
    8, // Pos
    8, // Neg
    10, // Média
    16, // Comportamento
    20 // Observação
  ];

  finalizeSheetRange(ws, curRow0, totalCols, colWidths, merges);

  const sheetName = pautaSubTipo === 'trimestral' ? `Pauta_${pautaTrimestre}T` : 'Pauta_Geral';
  return {
    ws,
    sheetName,
    stats: {
      matriculados: alunos.length,
      avaliados: totalAvaliadosFallback,
      aprovados: aprovadosFallback,
      recurso: recursoFallback,
      reprovados: reprovadosFallback,
      mediaTurma: mediaGeralTurma
    }
  };
}

/**
 * Exporta a Pauta Geral Final ou Trimestral em Excel (.xlsx) com fórmulas reais.
 */
export function exportarPautaGeralExcel(params: PautaGeralExcelParams): void {
  const { ws, sheetName } = buildPautaGeralWorksheet(params);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const { turma, pautaSubTipo, pautaTrimestre = '1', anoLectivo } = params;
  const fname = `Pauta_${pautaSubTipo === 'trimestral' ? `${pautaTrimestre}Trim_` : 'Geral_'}${sanitizeFilenamePart(turma.classe)}_${sanitizeFilenamePart(turma.nome)}_${sanitizeFilenamePart(anoLectivo)}.xlsx`;
  XLSX.writeFile(wb, fname);
}

export interface PautaDisciplinaExcelParams {
  escola: Escola;
  turma: Turma;
  disciplina?: Disciplina;
  alunos: Aluno[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notasAvaliacoes?: NotaEstudante[];
  anoLectivo: string;
  provaProfessorAtiva: boolean;
  regraVigente?: RegraCalculoMAC;
}

/**
 * Exporta a Pauta Anual da Disciplina (MAC, [NPP], NPT, MT1, MT2, MT3, Exame, MFD e Observação) em Excel (.xlsx)
 * com fórmulas dinâmicas de Média Final, Observação por Género e Sumário de Percentagens.
 */
export function buildPautaDisciplinaAnualWorksheet(params: PautaDisciplinaExcelParams): {
  ws: XLSX.WorkSheet;
  sheetName: string;
  stats: {
    matriculados: number;
    avaliados: number;
    aprovados: number;
    recurso: number;
    reprovados: number;
    mediaTurma: number;
  };
} {
  const {
    escola,
    turma,
    disciplina,
    alunos,
    notasConsolidadas,
    avaliacoes,
    notasAvaliacoes,
    anoLectivo,
    provaProfessorAtiva,
    regraVigente
  } = params;

  const escalaInfo = obterInformacaoEscala(turma?.classe, turma?.nivelEnsino);
  const notaAprov = escalaInfo.notaAprovacao;
  const ehFinal = isClasseFinal(turma?.classe, regraVigente);
  const ehIniciacao = (turma?.classe || '').toLowerCase().includes('inicia');

  const headers: string[] = [
    'Nº',
    'Proc. Nº',
    'Nome Completo do Estudante',
    'Gênero',
    'MAC',
    ...(provaProfessorAtiva ? ['NPP'] : []),
    'NPT',
    'MT1',
    'MT2',
    'MT3',
    ...(ehFinal ? ['Exame'] : []),
    'MFD',
    'Comportamento',
    'Observação / Resultado'
  ];

  const totalCols = headers.length;
  const genCol0 = 3;
  const nppCol0 = provaProfessorAtiva ? 5 : -1;
  const nptCol0 = provaProfessorAtiva ? 6 : 5;
  const mt1Col0 = nptCol0 + 1;
  const mt2Col0 = mt1Col0 + 1;
  const mt3Col0 = mt1Col0 + 2;
  const exCol0 = ehFinal ? mt3Col0 + 1 : -1;
  const mfdCol0 = ehFinal ? mt3Col0 + 2 : mt3Col0 + 1;
  const compCol0 = mfdCol0 + 1;
  const obsCol0 = mfdCol0 + 2;

  const genL = colLetter(genCol0);
  const mt1L = colLetter(mt1Col0);
  const mt2L = colLetter(mt2Col0);
  const mt3L = colLetter(mt3Col0);
  const exL = exCol0 >= 0 ? colLetter(exCol0) : '';
  const mfdL = colLetter(mfdCol0);
  const obsL = colLetter(obsCol0);

  const ws: XLSX.WorkSheet = {};
  const titulo = `PAUTA DA DISCIPLINA DE ${(disciplina?.nome || 'DISCIPLINA').toUpperCase()} — ${turma.classe} (${turma.nome})`;
  const subtitulo = `Ano Lectivo: ${anoLectivo} | Turno: ${turma.turno || '—'} | Sala: ${turma.sala || '—'} | Escala: 0–${escalaInfo.escalaMaxima} (Aprovação >= ${notaAprov})`;

  const { nextRow0: headerRow0, merges } = buildInstitutionalBanner(ws, escola, titulo, subtitulo, totalCols);
  headers.forEach((h, c0) => setCell(ws, headerRow0, c0, strCell(h)));

  const firstDataRow0 = headerRow0 + 1;
  const firstExcelR = firstDataRow0 + 1;
  let curRow0 = firstDataRow0;

  let totalAvaliados = 0;
  let aprovados = 0;
  let recurso = 0;
  let reprovados = 0;
  let somaMfd = 0;

  const pesoNE = regraVigente?.pesoNEClassesFinais || (regraVigente?.pesoExameFinal ? (regraVigente.pesoExameFinal > 1 ? regraVigente.pesoExameFinal : regraVigente.pesoExameFinal * 100) : 60);
  const pesoMDF = regraVigente?.pesoMDFClassesFinais || (regraVigente?.pesoMediasTrimestrais ? (regraVigente.pesoMediasTrimestrais > 1 ? regraVigente.pesoMediasTrimestrais : regraVigente.pesoMediasTrimestrais * 100) : 40);
  const totalPesos = pesoNE + pesoMDF || 100;

  const alunosOrdenados = [...alunos].sort((a, b) =>
    (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
  );

  alunosOrdenados.forEach((aluno, idx) => {
    const excelR = curRow0 + 1;
    const notasAl = notasConsolidadas.filter(
      (n) => n.alunoId === aluno.id && notaCorrespondeDiscExcel(n, disciplina)
    );
    const resolverTri = (triStr: '1' | '2' | '3') => {
      const nc = notasAl.find((n) => normTrimestreExcel(n.trimestre) === triStr);
      const macVivo = disciplina
        ? calcularMacAoVivoExcel(
            aluno.id,
            disciplina,
            triStr,
            turma.id,
            avaliacoes,
            notasAvaliacoes,
            regraVigente,
            turma.nivelEnsino,
            turma.classe
          )
        : undefined;
      const mac = macVivo !== undefined ? macVivo : (typeof nc?.mac === 'number' ? nc.mac : undefined);
      const npp = provaProfessorAtiva && typeof nc?.npp === 'number' ? nc.npp : undefined;
      const npt = extrairNptExcel(nc);
      const mt = (mac !== undefined || npp !== undefined || npt !== undefined)
        ? calcularNotaTrimestralDinamica(mac ?? 0, npp, npt, regraVigente, Number(triStr), turma.classe, provaProfessorAtiva).mediaTrimestral
        : (nc?.mediaTrimestral ?? nc?.notaFinal);
      return { nc, mac, npp, npt, mt };
    };

    const r1 = resolverTri('1');
    const r2 = resolverTri('2');
    const r3 = resolverTri('3');

    const macList = [r1.mac, r2.mac, r3.mac].filter((x): x is number => typeof x === 'number');
    const nppList = [r1.npp, r2.npp, r3.npp].filter((x): x is number => typeof x === 'number');
    const nptList = [r1.npt, r2.npt, r3.npt].filter((x): x is number => typeof x === 'number');
    const mac = macList.length > 0 ? Math.round((macList.reduce((a, b) => a + b, 0) / macList.length) * 10) / 10 : undefined;
    const npp = nppList.length > 0 ? Math.round((nppList.reduce((a, b) => a + b, 0) / nppList.length) * 10) / 10 : undefined;
    const npt = nptList.length > 0 ? Math.round((nptList.reduce((a, b) => a + b, 0) / nptList.length) * 10) / 10 : undefined;
    const mt1 = r1.mt;
    const mt2 = r2.mt;
    const mt3 = r3.mt;
    const exame = ehFinal ? (r3.nc?.notaExame ?? r2.nc?.notaExame ?? r1.nc?.notaExame) : undefined;

    setCell(ws, curRow0, 0, numCell(aluno.numeroOrdem || idx + 1, '0'));
    setCell(ws, curRow0, 1, strCell(aluno.numeroProcesso || aluno.codigoMatricula || '—'));
    setCell(ws, curRow0, 2, strCell(aluno.nomeCompleto));
    setCell(ws, curRow0, genCol0, strCell(aluno.genero === 'F' ? 'F' : 'M'));
    if (typeof mac === 'number') setCell(ws, curRow0, 4, numCell(mac, '0.0'));
    if (provaProfessorAtiva && nppCol0 >= 0 && typeof npp === 'number') {
      setCell(ws, curRow0, nppCol0, numCell(npp, '0.0'));
    }
    if (typeof npt === 'number') setCell(ws, curRow0, nptCol0, numCell(npt, '0.0'));
    if (typeof mt1 === 'number') setCell(ws, curRow0, mt1Col0, numCell(mt1, '0.0'));
    if (typeof mt2 === 'number') setCell(ws, curRow0, mt2Col0, numCell(mt2, '0.0'));
    if (typeof mt3 === 'number') setCell(ws, curRow0, mt3Col0, numCell(mt3, '0.0'));
    if (ehFinal && typeof exame === 'number') {
      setCell(ws, curRow0, exCol0, numCell(exame, '0.0'));
    }

    const mtsValidos = [mt1, mt2, mt3].filter((x): x is number => typeof x === 'number' && !Number.isNaN(x));
    let mfdFallback = 0;
    if (mtsValidos.length > 0) {
      mfdFallback = calcularMediaFinal3Trimestre(
        typeof mt1 === 'number' ? mt1 : null,
        typeof mt2 === 'number' ? mt2 : null,
        typeof mt3 === 'number' ? mt3 : null,
        ehFinal ? exame : undefined,
        regraVigente,
        turma.classe
      ).mediaFinal;
      totalAvaliados++;
      somaMfd += mfdFallback;
    }

    const mdfExprExcel = `(SUM(${mt1L}${excelR}:${mt3L}${excelR})/IF(ISNUMBER(${mt3L}${excelR}),3,IF(ISNUMBER(${mt2L}${excelR}),2,1)))`;
    const mfdFormula = ehFinal
      ? `IF(COUNT(${mt1L}${excelR}:${mt3L}${excelR})=0,0,IF(ISNUMBER(${exL}${excelR}),ROUND(((${mdfExprExcel}*${pesoMDF})+(${exL}${excelR}*${pesoNE}))/${totalPesos},0),ROUND(${mdfExprExcel},0)))`
      : `IF(COUNT(${mt1L}${excelR}:${mt3L}${excelR})=0,0,ROUND(${mdfExprExcel},0))`;

    setCell(ws, curRow0, mfdCol0, formulaNumCell(mfdFormula, Math.round(mfdFallback), '0'));
    setCell(ws, curRow0, compCol0, strCell(aluno.comportamentoConceito || '—'));

    let obsFallback = 'Sem Notas';
    if (mtsValidos.length > 0) {
      if (ehIniciacao) {
        obsFallback = 'Avaliação Qualitativa';
      } else if (mfdFallback >= notaAprov) {
        obsFallback = aluno.genero === 'F' ? 'Aprovada' : 'Aprovado';
        aprovados++;
      } else if (!escalaInfo.ehPrimario && mfdFallback >= 7) {
        obsFallback = 'Recurso';
        recurso++;
      } else {
        obsFallback = aluno.genero === 'F' ? 'Reprovada' : 'Reprovado';
        reprovados++;
      }
    }

    const obsFormula = ehIniciacao
      ? `IF(COUNT(${mt1L}${excelR}:${mt3L}${excelR})=0,"Sem Notas","Avaliação Qualitativa")`
      : escalaInfo.ehPrimario
        ? `IF(COUNT(${mt1L}${excelR}:${mt3L}${excelR})=0,"Sem Notas",IF(${mfdL}${excelR}>=${notaAprov},IF(${genL}${excelR}="F","Aprovada","Aprovado"),IF(${genL}${excelR}="F","Reprovada","Reprovado")))`
        : `IF(COUNT(${mt1L}${excelR}:${mt3L}${excelR})=0,"Sem Notas",IF(${mfdL}${excelR}>=${notaAprov},IF(${genL}${excelR}="F","Aprovada","Aprovado"),IF(${mfdL}${excelR}>=7,"Recurso",IF(${genL}${excelR}="F","Reprovada","Reprovado"))))`;

    setCell(ws, curRow0, obsCol0, formulaStrCell(obsFormula, obsFallback));
    curRow0++;
  });

  const lastExcelR = Math.max(firstExcelR, curRow0);
  curRow0++; // linha em branco

  const sumHeaderRow0 = curRow0++;
  setCell(ws, sumHeaderRow0, 0, strCell('ESTATÍSTICA DA DISCIPLINA (FÓRMULAS EXCEL)'));
  merges.push({ s: { r: sumHeaderRow0, c: 0 }, e: { r: sumHeaderRow0, c: 3 } });

  const rMat0 = curRow0++;
  const rAval0 = curRow0++;
  const rApr0 = curRow0++;
  const rPercApr0 = curRow0++;
  const rRep0 = curRow0++;
  const rPercRep0 = curRow0++;
  const rMed0 = curRow0++;

  const valC0 = 2;
  const valL = colLetter(valC0);
  const rAvalE = rAval0 + 1;
  const rAprE = rApr0 + 1;
  const rRepE = rRep0 + 1;

  setCell(ws, rMat0, 0, strCell('Total Matriculados'));
  merges.push({ s: { r: rMat0, c: 0 }, e: { r: rMat0, c: 1 } });
  setCell(ws, rMat0, valC0, formulaNumCell(`COUNTA(C${firstExcelR}:C${lastExcelR})`, alunos.length, '0'));

  setCell(ws, rAval0, 0, strCell('Avaliados'));
  merges.push({ s: { r: rAval0, c: 0 }, e: { r: rAval0, c: 1 } });
  setCell(ws, rAval0, valC0, formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"<>Sem Notas")`, totalAvaliados, '0'));

  setCell(ws, rApr0, 0, strCell('Aprovados'));
  merges.push({ s: { r: rApr0, c: 0 }, e: { r: rApr0, c: 1 } });
  setCell(ws, rApr0, valC0, formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"Aprovad*")`, aprovados, '0'));

  setCell(ws, rPercApr0, 0, strCell('% Aprovação'));
  merges.push({ s: { r: rPercApr0, c: 0 }, e: { r: rPercApr0, c: 1 } });
  setCell(ws, rPercApr0, valC0, percentFormulaCell(`IF(${valL}${rAvalE}>0,${valL}${rAprE}/${valL}${rAvalE},0)`, totalAvaliados > 0 ? aprovados / totalAvaliados : 0));

  setCell(ws, rRep0, 0, strCell('Reprovados / Recurso'));
  merges.push({ s: { r: rRep0, c: 0 }, e: { r: rRep0, c: 1 } });
  setCell(ws, rRep0, valC0, formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"Reprovad*")+COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"Recurso")`, reprovados + recurso, '0'));

  setCell(ws, rPercRep0, 0, strCell('% Insucesso'));
  merges.push({ s: { r: rPercRep0, c: 0 }, e: { r: rPercRep0, c: 1 } });
  setCell(ws, rPercRep0, valC0, percentFormulaCell(`IF(${valL}${rAvalE}>0,${valL}${rRepE}/${valL}${rAvalE},0)`, totalAvaliados > 0 ? (reprovados + recurso) / totalAvaliados : 0));

  setCell(ws, rMed0, 0, strCell('Média da Turma na Disciplina'));
  merges.push({ s: { r: rMed0, c: 0 }, e: { r: rMed0, c: 1 } });
  const medDisciplina = totalAvaliados > 0 ? Math.round(somaMfd / totalAvaliados) : 0;
  setCell(ws, rMed0, valC0, formulaNumCell(`IFERROR(ROUND(AVERAGE(${mfdL}${firstExcelR}:${mfdL}${lastExcelR}),0),0)`, medDisciplina, '0'));

  const colWidths = [
    6, 16, 34, 8, 9,
    ...(provaProfessorAtiva ? [9] : []),
    9, // NPT
    9, 9, 9,
    ...(ehFinal ? [9] : []),
    10, 15, 18
  ];

  finalizeSheetRange(ws, curRow0, totalCols, colWidths, merges);

  return {
    ws,
    sheetName: 'Pauta_Disciplina',
    stats: {
      matriculados: alunos.length,
      avaliados: totalAvaliados,
      aprovados,
      recurso,
      reprovados,
      mediaTurma: medDisciplina
    }
  };
}

/**
 * Exporta a Pauta Anual da Disciplina em Excel (.xlsx) com fórmulas reais.
 */
export function exportarPautaDisciplinaAnualExcel(params: PautaDisciplinaExcelParams): void {
  const { ws, sheetName } = buildPautaDisciplinaAnualWorksheet(params);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const { disciplina, turma, anoLectivo } = params;
  const fname = `Pauta_Disciplina_${sanitizeFilenamePart(disciplina?.nome || 'Disciplina')}_${sanitizeFilenamePart(turma.nome)}_${sanitizeFilenamePart(anoLectivo)}.xlsx`;
  XLSX.writeFile(wb, fname);
}

export interface PautaTrimestralAvaliacaoExcelParams {
  escola: Escola;
  turma: Turma;
  disciplina?: Disciplina;
  alunos: Aluno[];
  avaliacoesDaTurma: AvaliacaoCriada[];
  notasAvaliacoes: NotaEstudante[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  trimestre: 1 | 2 | 3;
  regraVigente?: RegraCalculoMAC;
  provaProfessorAtiva: boolean;
  anoLectivo: string;
}

/**
 * Exporta a Pauta Trimestral / Folha de Lançamento de MAC + NPP + PT + MT (+ Exame + MF)
 * em Excel (.xlsx) com fórmulas reais para cada avaliação, MAC, Média Trimestral, Média Final e Observação.
 */
export function buildPautaTrimestralComFormulasWorksheet(params: PautaTrimestralAvaliacaoExcelParams): {
  ws: XLSX.WorkSheet;
  sheetName: string;
  stats: {
    matriculados: number;
    avaliados: number;
    aprovados: number;
    recurso: number;
    reprovados: number;
    mediaTurma: number;
  };
} {
  const {
    escola,
    turma,
    disciplina,
    alunos,
    avaliacoesDaTurma,
    notasAvaliacoes,
    notasConsolidadas,
    trimestre,
    regraVigente,
    provaProfessorAtiva,
    anoLectivo
  } = params;

  const escalaInfo = obterInformacaoEscala(turma?.classe, turma?.nivelEnsino);
  const notaAprov = escalaInfo.notaAprovacao;
  const ehFinal = isClasseFinal(turma?.classe, regraVigente);
  const ehTrim3 = Number(trimestre) === 3;
  const ehIniciacao = (turma?.classe || '').toLowerCase().includes('inicia');

  const avTitles = avaliacoesDaTurma.map((a, idx) => a.titulo || `Av${idx + 1}`);
  const headers: string[] = [
    'Nº',
    'Nº Matrícula',
    'Nome Completo do Estudante',
    'Gênero',
    ...avTitles,
    'MAC',
    ...(provaProfessorAtiva ? ['NPP'] : []),
    'PT',
    ehTrim3 ? 'MT3' : `MT${trimestre}`,
    ...(ehTrim3 && ehFinal ? ['Exame'] : []),
    ...(ehTrim3 ? ['MF'] : []),
    'Comportamento',
    'Observação / Resultado'
  ];

  const totalCols = headers.length;
  const genCol0 = 3;
  const firstAvCol0 = 4;
  const lastAvCol0 = firstAvCol0 + avTitles.length - 1;
  const macCol0 = firstAvCol0 + avTitles.length;
  const nppCol0 = provaProfessorAtiva ? macCol0 + 1 : -1;
  const ptCol0 = provaProfessorAtiva ? macCol0 + 2 : macCol0 + 1;
  const mtCol0 = ptCol0 + 1;
  const exameCol0 = ehTrim3 && ehFinal ? mtCol0 + 1 : -1;
  const mfCol0 = ehTrim3 ? (exameCol0 >= 0 ? exameCol0 + 1 : mtCol0 + 1) : -1;
  const finalGradeCol0 = ehTrim3 ? mfCol0 : mtCol0;
  const compCol0 = finalGradeCol0 + 1;
  const obsCol0 = finalGradeCol0 + 2;

  const genL = colLetter(genCol0);
  const macL = colLetter(macCol0);
  const nppL = nppCol0 >= 0 ? colLetter(nppCol0) : '';
  const ptL = colLetter(ptCol0);
  const mtL = colLetter(mtCol0);
  const exL = exameCol0 >= 0 ? colLetter(exameCol0) : '';
  const finalL = colLetter(finalGradeCol0);
  const obsL = colLetter(obsCol0);

  const pesosTrim =
    trimestre === 3
      ? (regraVigente?.pesosTerceiroTrimestre || regraVigente?.pesosTrimestre)
      : (regraVigente?.pesosPrimeirosTrimestres || regraVigente?.pesosTrimestre);
  const pesoNE = regraVigente?.pesoNEClassesFinais || (regraVigente?.pesoExameFinal ? (regraVigente.pesoExameFinal > 1 ? regraVigente.pesoExameFinal : regraVigente.pesoExameFinal * 100) : 60);
  const pesoMDF = regraVigente?.pesoMDFClassesFinais || (regraVigente?.pesoMediasTrimestrais ? (regraVigente.pesoMediasTrimestrais > 1 ? regraVigente.pesoMediasTrimestrais : regraVigente.pesoMediasTrimestrais * 100) : 40);
  const totalPesosExame = pesoNE + pesoMDF || 100;

  const ws: XLSX.WorkSheet = {};
  const titulo = `PAUTA DE APROVEITAMENTO — ${trimestre}º TRIMESTRE • ${(disciplina?.nome || 'DISCIPLINA').toUpperCase()}`;
  const subtitulo = `Ano Lectivo: ${anoLectivo} | Classe: ${turma.classe} | Turma: ${turma.nome} | Turno: ${turma.turno || '—'} | Escala: 0–${escalaInfo.escalaMaxima} (Mínimo Aprovação: ${notaAprov})`;

  const { nextRow0: headerRow0, merges } = buildInstitutionalBanner(ws, escola, titulo, subtitulo, totalCols);
  headers.forEach((h, c0) => setCell(ws, headerRow0, c0, strCell(h)));

  const firstDataRow0 = headerRow0 + 1;
  const firstExcelR = firstDataRow0 + 1;
  let curRow0 = firstDataRow0;

  let aprovados = 0;
  let reprovados = 0;
  let somaFinais = 0;
  let countAvaliados = 0;

  const alunosOrdenados = [...alunos].sort((a, b) =>
    (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
  );

  alunosOrdenados.forEach((aluno, idx) => {
    const excelR = curRow0 + 1;
    const resMAC = calcularMACEstudante(
      aluno.id,
      avaliacoesDaTurma,
      notasAvaliacoes,
      regraVigente as RegraCalculoMAC,
      turma.nivelEnsino || 'ICiclo',
      turma.classe || '7ª'
    );
    const notaCons = notasConsolidadas.find(
      (c) =>
        c.alunoId === aluno.id &&
        notaCorrespondeDiscExcel(c, disciplina) &&
        normTrimestreExcel(c.trimestre) === String(trimestre)
    );

    const macVal = resMAC.totalAvaliacoesUtilizadas > 0
      ? resMAC.macCalculada
      : (typeof notaCons?.mac === 'number' ? notaCons.mac : 0);
    const nppVal = provaProfessorAtiva ? notaCons?.npp : undefined;
    const ptVal = extrairNptExcel(notaCons);
    const exameVal = ehFinal ? notaCons?.notaExame : undefined;

    const calcTrim = calcularNotaTrimestralDinamica(
      macVal,
      nppVal,
      ptVal,
      regraVigente,
      Number(trimestre),
      turma.classe,
      provaProfessorAtiva
    );
    const temInputsLive =
      resMAC.totalAvaliacoesUtilizadas > 0 ||
      typeof notaCons?.mac === 'number' ||
      typeof nppVal === 'number' ||
      typeof ptVal === 'number';
    const mediaTrim = temInputsLive ? calcTrim.mediaTrimestral : (notaCons?.mediaTrimestral ?? calcTrim.mediaTrimestral);
    const calcMtOutroExcel = (triNum: 1 | 2 | 3) => {
      const recsT = notasConsolidadas.filter(
        (c) => c.alunoId === aluno.id && notaCorrespondeDiscExcel(c, disciplina) && normTrimestreExcel(c.trimestre) === String(triNum)
      );
      const nAl = recsT.length > 0 ? mesclarRegistrosPeriodo(recsT) : null;
      if (!nAl) return null;
      const ptAl = extrairNptExcel(nAl);
      if (typeof nAl.mac === 'number' || typeof ptAl === 'number' || (provaProfessorAtiva && typeof nAl.npp === 'number')) {
        return calcularNotaTrimestralDinamica(
          typeof nAl.mac === 'number' ? nAl.mac : 0,
          provaProfessorAtiva ? nAl.npp : undefined,
          ptAl,
          regraVigente,
          triNum,
          turma.classe,
          provaProfessorAtiva
        ).mediaTrimestral;
      }
      return toNotaNumber(nAl.mediaTrimestral) ?? null;
    };
    const mt1RealExcel = Number(trimestre) === 1 ? mediaTrim : calcMtOutroExcel(1);
    const mt2RealExcel = Number(trimestre) === 2 ? mediaTrim : calcMtOutroExcel(2);
    const mt3RealExcel = Number(trimestre) === 3 ? mediaTrim : calcMtOutroExcel(3);
    const calcMF = ehTrim3
      ? calcularMediaFinal3Trimestre(
          mt1RealExcel,
          mt2RealExcel,
          mt3RealExcel,
          ehFinal ? exameVal : undefined,
          regraVigente,
          turma.classe,
          toNotaNumber(notaCons?.notaRecurso),
          {
            trimestresEsperados: [1, 2, 3],
            exameEsperado: ehFinal && typeof exameVal === 'number',
            notaExameEspecial: toNotaNumber(notaCons?.notaExameEspecial)
          }
        )
      : { mediaFinal: mediaTrim };

    const finalNum = ehTrim3 ? calcMF.mediaFinal : mediaTrim;

    setCell(ws, curRow0, 0, numCell(aluno.numeroOrdem || idx + 1, '0'));
    setCell(ws, curRow0, 1, strCell(aluno.numeroProcesso || aluno.codigoMatricula || '—'));
    setCell(ws, curRow0, 2, strCell(aluno.nomeCompleto));
    setCell(ws, curRow0, genCol0, strCell(aluno.genero === 'F' ? 'F' : 'M'));

    let temAlgumaNota = typeof nppVal === 'number' || typeof ptVal === 'number';
    avaliacoesDaTurma.forEach((av, avIdx) => {
      const nObj = notasAvaliacoes.find((n) => n.avaliacaoId === av.id && n.alunoId === aluno.id);
      if (nObj && typeof nObj.valorNota === 'number') {
        setCell(ws, curRow0, firstAvCol0 + avIdx, numCell(nObj.valorNota, '0.0'));
        temAlgumaNota = true;
      }
    });

    // MAC: se há colunas de avaliação e regra aritmética simples, usa fórmula =AVERAGE(...)
    if (avTitles.length > 0 && regraVigente?.formulaTipo !== 'PONDERADA_POR_TIPO' && !regraVigente?.descartarMenorNota) {
      const fAvL = colLetter(firstAvCol0);
      const lAvL = colLetter(lastAvCol0);
      setCell(
        ws,
        curRow0,
        macCol0,
        formulaNumCell(`IF(COUNT(${fAvL}${excelR}:${lAvL}${excelR})>0,ROUND(AVERAGE(${fAvL}${excelR}:${lAvL}${excelR}),1),0)`, macVal, '0.0')
      );
    } else {
      setCell(ws, curRow0, macCol0, numCell(macVal, '0.0'));
    }

    if (provaProfessorAtiva && nppCol0 >= 0 && typeof nppVal === 'number') {
      setCell(ws, curRow0, nppCol0, numCell(nppVal, '0.0'));
    }
    if (typeof ptVal === 'number') {
      setCell(ws, curRow0, ptCol0, numCell(ptVal, '0.0'));
    }

    // Fórmula da Média Trimestral (MT)
    let mtFormula: string;
    if (!provaProfessorAtiva) {
      mtFormula = `IF(ISNUMBER(${ptL}${excelR}),ROUND((${macL}${excelR}+${ptL}${excelR})/2,1),${macL}${excelR})`;
    } else if (pesosTrim) {
      const wM = Number(pesosTrim.mac) || 1;
      const wN = Number(pesosTrim.npp) || 1;
      const wP = Number(pesosTrim.npt) || 1;
      mtFormula = `IF(AND(ISNUMBER(${nppL}${excelR}),ISNUMBER(${ptL}${excelR})),ROUND((${macL}${excelR}*${wM}+${nppL}${excelR}*${wN}+${ptL}${excelR}*${wP})/${wM + wN + wP},1),IF(ISNUMBER(${nppL}${excelR}),ROUND((${macL}${excelR}*${wM}+${nppL}${excelR}*${wN})/${wM + wN},1),IF(ISNUMBER(${ptL}${excelR}),ROUND((${macL}${excelR}*${wM}+${ptL}${excelR}*${wP})/${wM + wP},1),${macL}${excelR})))`;
    } else {
      mtFormula = `IF(AND(ISNUMBER(${nppL}${excelR}),ISNUMBER(${ptL}${excelR})),ROUND((${macL}${excelR}+${nppL}${excelR}+${ptL}${excelR})/3,1),IF(ISNUMBER(${nppL}${excelR}),ROUND((${macL}${excelR}+${nppL}${excelR})/2,1),IF(ISNUMBER(${ptL}${excelR}),ROUND((${macL}${excelR}+${ptL}${excelR})/2,1),${macL}${excelR})))`;
    }
    setCell(ws, curRow0, mtCol0, formulaNumCell(mtFormula, mediaTrim, '0.0'));

    if (ehTrim3 && ehFinal && exameCol0 >= 0) {
      setCell(ws, curRow0, exameCol0, typeof exameVal === 'number' ? numCell(exameVal, '0.0') : strCell(''));
    }

    if (ehTrim3 && mfCol0 >= 0) {
      const mfFormula =
        ehFinal && exL
          ? `IF(ISNUMBER(${exL}${excelR}),ROUND((${mtL}${excelR}*${pesoMDF}+${exL}${excelR}*${pesoNE})/${totalPesosExame},0),ROUND(${mtL}${excelR},0))`
          : `ROUND(${mtL}${excelR},0)`;
      setCell(ws, curRow0, mfCol0, formulaNumCell(mfFormula, Math.round(finalNum), '0'));
    }

    const compStr =
      notaCons?.comportamentoConceito ||
      (notaCons?.comportamentoNota
        ? converterComportamentoParaConceito(notaCons.comportamentoNota, escalaInfo.escalaMaxima)
        : '—');
    setCell(ws, curRow0, compCol0, strCell(compStr));

    if (temAlgumaNota || macVal > 0) {
      countAvaliados++;
      somaFinais += finalNum;
      if (finalNum >= notaAprov || ehIniciacao) aprovados++;
      else reprovados++;
    }

    const obsFallback = ehIniciacao
      ? resMAC.conceitoIniciacao || 'Avaliação Qualitativa'
      : finalNum >= notaAprov
        ? (aluno.genero === 'F' ? 'Aprovada' : 'Aprovado')
        : (aluno.genero === 'F' ? 'Reprovada' : 'Reprovado');

    const obsFormula = ehIniciacao
      ? `IF(${finalL}${excelR}>=8,"Muito Bom",IF(${finalL}${excelR}>=6,"Bom",IF(${finalL}${excelR}>=5,"Suficiente","Insuficiente")))`
      : `IF(${finalL}${excelR}>=${notaAprov},IF(${genL}${excelR}="F","Aprovada","Aprovado"),IF(${genL}${excelR}="F","Reprovada","Reprovado"))`;

    setCell(ws, curRow0, obsCol0, formulaStrCell(obsFormula, obsFallback));
    curRow0++;
  });

  const lastExcelR = Math.max(firstExcelR, curRow0);
  curRow0++; // linha vazia

  // Resumo Estatístico da Turma
  const sumHRow0 = curRow0++;
  setCell(ws, sumHRow0, 0, strCell('RESUMO ESTATÍSTICO (FÓRMULAS EXCEL)'));
  merges.push({ s: { r: sumHRow0, c: 0 }, e: { r: sumHRow0, c: 3 } });

  const rTot0 = curRow0++;
  const rApr0 = curRow0++;
  const rPercApr0 = curRow0++;
  const rRep0 = curRow0++;
  const rPercRep0 = curRow0++;
  const rMed0 = curRow0++;

  const valC0 = 2;
  const valL = colLetter(valC0);
  const rTotE = rTot0 + 1;
  const rAprE = rApr0 + 1;
  const rRepE = rRep0 + 1;

  setCell(ws, rTot0, 0, strCell('Total de Estudantes'));
  merges.push({ s: { r: rTot0, c: 0 }, e: { r: rTot0, c: 1 } });
  setCell(ws, rTot0, valC0, formulaNumCell(`COUNTA(C${firstExcelR}:C${lastExcelR})`, alunos.length, '0'));

  setCell(ws, rApr0, 0, strCell('Aprovados'));
  merges.push({ s: { r: rApr0, c: 0 }, e: { r: rApr0, c: 1 } });
  setCell(ws, rApr0, valC0, formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"Aprovad*")`, aprovados, '0'));

  setCell(ws, rPercApr0, 0, strCell('% Aprovação'));
  merges.push({ s: { r: rPercApr0, c: 0 }, e: { r: rPercApr0, c: 1 } });
  setCell(ws, rPercApr0, valC0, percentFormulaCell(`IF(${valL}${rTotE}>0,${valL}${rAprE}/${valL}${rTotE},0)`, alunos.length > 0 ? aprovados / alunos.length : 0));

  setCell(ws, rRep0, 0, strCell('Reprovados'));
  merges.push({ s: { r: rRep0, c: 0 }, e: { r: rRep0, c: 1 } });
  setCell(ws, rRep0, valC0, formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"Reprovad*")`, reprovados, '0'));

  setCell(ws, rPercRep0, 0, strCell('% Reprovação'));
  merges.push({ s: { r: rPercRep0, c: 0 }, e: { r: rPercRep0, c: 1 } });
  setCell(ws, rPercRep0, valC0, percentFormulaCell(`IF(${valL}${rTotE}>0,${valL}${rRepE}/${valL}${rTotE},0)`, alunos.length > 0 ? reprovados / alunos.length : 0));

  setCell(ws, rMed0, 0, strCell('Média Geral da Turma'));
  merges.push({ s: { r: rMed0, c: 0 }, e: { r: rMed0, c: 1 } });
  const medTurma = countAvaliados > 0 ? Math.round(somaFinais / countAvaliados) : 0;
  setCell(ws, rMed0, valC0, formulaNumCell(`IFERROR(ROUND(AVERAGE(${finalL}${firstExcelR}:${finalL}${lastExcelR}),0),0)`, medTurma, '0'));

  const colWidths = [
    6,
    16,
    34,
    8,
    ...avTitles.map(() => 10),
    9,
    ...(provaProfessorAtiva ? [9] : []),
    9,
    10,
    ...(ehTrim3 && ehFinal ? [9] : []),
    ...(ehTrim3 ? [10] : []),
    15,
    18
  ];

  finalizeSheetRange(ws, curRow0, totalCols, colWidths, merges);

  return {
    ws,
    sheetName: `Pauta_${trimestre}T`,
    stats: {
      matriculados: alunos.length,
      avaliados: countAvaliados,
      aprovados,
      recurso: 0,
      reprovados,
      mediaTurma: medTurma
    }
  };
}

/**
 * Exporta a Pauta Trimestral em Excel (.xlsx) com fórmulas reais.
 */
export function exportarPautaTrimestralComFormulasExcel(params: PautaTrimestralAvaliacaoExcelParams): void {
  const { ws, sheetName } = buildPautaTrimestralComFormulasWorksheet(params);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const { turma, disciplina, trimestre, anoLectivo } = params;
  const fname = `Pauta_Oficial_${sanitizeFilenamePart(turma.nome)}_${sanitizeFilenamePart(disciplina?.nome || 'Disciplina')}_${trimestre}T_${sanitizeFilenamePart(anoLectivo)}.xlsx`;
  XLSX.writeFile(wb, fname);
}

export interface PautaConsolidadaClasseExcelParams {
  escola: Escola;
  classe: string;
  turmas: Turma[];
  alunos: Aluno[];
  disciplinas: Disciplina[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notasAvaliacoes?: NotaEstudante[];
  periodo: '1' | '2' | '3' | 'anual';
  anoLectivo: string;
  regraVigente?: RegraCalculoMAC;
  provaProfessorAtiva?: boolean;
}

function appendDisciplineStatsWorksheetBlock(
  ws: XLSX.WorkSheet,
  merges: XLSX.Range[],
  startRow0: number,
  totalCols: number,
  discs: Disciplina[],
  firstDiscCol0: number,
  firstExcelR: number,
  lastExcelR: number,
  notaAprov: number,
  matrizNotasPorAluno: Array<Array<number | null>>
): number {
  let r0 = startRow0 + 1;
  setCell(ws, r0, 0, strCell('ESTATÍSTICA CONSOLIDADA POR DISCIPLINA (TODAS AS DISCIPLINAS DA PAUTA)'));
  merges.push({ s: { r: r0, c: 0 }, e: { r: r0, c: Math.min(Math.max(8, totalCols - 1), totalCols - 1) } });
  r0++;

  const statsHeaders = [
    'Disciplina',
    'Sigla',
    'Avaliados',
    'Positivas',
    '% Aprov.',
    'Negativas',
    '% Reprov.',
    'Média',
    'Máx.',
    'Mín.'
  ];
  statsHeaders.forEach((h, i) => setCell(ws, r0, i, strCell(h)));
  r0++;

  const firstStatR = r0 + 1;
  let totAval = 0;
  let totPos = 0;
  let totNeg = 0;
  let somaPonderada = 0;
  let globalMax: number | null = null;
  let globalMin: number | null = null;

  discs.forEach((d, dIdx) => {
    const colL = colLetter(firstDiscCol0 + dIdx);
    const excelR = r0 + 1;
    const vals = matrizNotasPorAluno
      .map((row) => row[dIdx])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    const aval = vals.length;
    const pos = vals.filter((v) => v >= notaAprov).length;
    const neg = aval - pos;
    const med = aval > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / aval) * 10) / 10 : 0;
    const maxV = aval > 0 ? Math.max(...vals) : 0;
    const minV = aval > 0 ? Math.min(...vals) : 0;

    totAval += aval;
    totPos += pos;
    totNeg += neg;
    somaPonderada += vals.reduce((a, b) => a + b, 0);
    if (aval > 0) {
      globalMax = globalMax === null ? maxV : Math.max(globalMax, maxV);
      globalMin = globalMin === null ? minV : Math.min(globalMin, minV);
    }

    setCell(ws, r0, 0, strCell(d.nome));
    setCell(ws, r0, 1, strCell((d.sigla || d.nome.slice(0, 4)).toUpperCase()));
    setCell(ws, r0, 2, formulaNumCell(`COUNT(${colL}${firstExcelR}:${colL}${lastExcelR})`, aval, '0'));
    setCell(ws, r0, 3, formulaNumCell(`COUNTIF(${colL}${firstExcelR}:${colL}${lastExcelR},">="&${notaAprov})`, pos, '0'));
    setCell(ws, r0, 4, percentFormulaCell(`IF(C${excelR}>0,D${excelR}/C${excelR},0)`, aval > 0 ? pos / aval : 0));
    setCell(ws, r0, 5, formulaNumCell(`COUNTIF(${colL}${firstExcelR}:${colL}${lastExcelR},"<"&${notaAprov})`, neg, '0'));
    setCell(ws, r0, 6, percentFormulaCell(`IF(C${excelR}>0,F${excelR}/C${excelR},0)`, aval > 0 ? neg / aval : 0));
    setCell(ws, r0, 7, formulaNumCell(`IFERROR(ROUND(AVERAGE(${colL}${firstExcelR}:${colL}${lastExcelR}),1),0)`, med, '0.0'));
    setCell(ws, r0, 8, formulaNumCell(`IF(C${excelR}>0,MAX(${colL}${firstExcelR}:${colL}${lastExcelR}),0)`, maxV, '0.0'));
    setCell(ws, r0, 9, formulaNumCell(`IF(C${excelR}>0,MIN(${colL}${firstExcelR}:${colL}${lastExcelR}),0)`, minV, '0.0'));
    r0++;
  });

  if (discs.length > 0) {
    const lastStatR = r0;
    const totalR = r0 + 1;
    const medGlobal = totAval > 0 ? Math.round((somaPonderada / totAval) * 10) / 10 : 0;
    setCell(ws, r0, 0, strCell('CONSOLIDADO GLOBAL'));
    setCell(ws, r0, 1, strCell(`${discs.length} DISC.`));
    setCell(ws, r0, 2, formulaNumCell(`SUM(C${firstStatR}:C${lastStatR})`, totAval, '0'));
    setCell(ws, r0, 3, formulaNumCell(`SUM(D${firstStatR}:D${lastStatR})`, totPos, '0'));
    setCell(ws, r0, 4, percentFormulaCell(`IF(C${totalR}>0,D${totalR}/C${totalR},0)`, totAval > 0 ? totPos / totAval : 0));
    setCell(ws, r0, 5, formulaNumCell(`SUM(F${firstStatR}:F${lastStatR})`, totNeg, '0'));
    setCell(ws, r0, 6, percentFormulaCell(`IF(C${totalR}>0,F${totalR}/C${totalR},0)`, totAval > 0 ? totNeg / totAval : 0));
    setCell(ws, r0, 7, formulaNumCell(`IFERROR(ROUND(SUMPRODUCT(C${firstStatR}:C${lastStatR},H${firstStatR}:H${lastStatR})/SUM(C${firstStatR}:C${lastStatR}),1),0)`, medGlobal, '0.0'));
    setCell(ws, r0, 8, formulaNumCell(`IF(C${totalR}>0,MAX(I${firstStatR}:I${lastStatR}),0)`, globalMax ?? 0, '0.0'));
    setCell(ws, r0, 9, formulaNumCell(`IF(C${totalR}>0,MIN(J${firstStatR}:J${lastStatR}),0)`, globalMin ?? 0, '0.0'));
    r0++;
  }

  return r0;
}

/**
 * Constrói uma única folha Excel consolidando várias turmas e várias disciplinas
 * da mesma classe numa só pauta, com fórmulas reais e estatística consolidada de todas as disciplinas.
 */
export function buildPautaConsolidadaClasseWorksheet(params: PautaConsolidadaClasseExcelParams): {
  ws: XLSX.WorkSheet;
  sheetName: string;
  stats: {
    matriculados: number;
    avaliados: number;
    aprovados: number;
    recurso: number;
    reprovados: number;
    mediaTurma: number;
  };
} {
  const {
    escola,
    classe,
    turmas,
    alunos,
    disciplinas,
    notasConsolidadas,
    avaliacoes,
    notasAvaliacoes,
    periodo,
    anoLectivo,
    regraVigente,
    provaProfessorAtiva = true
  } = params;

  const turmaRef = turmas[0];
  const escalaInfo = obterInformacaoEscala(classe, turmaRef?.nivelEnsino);
  const notaAprov = escalaInfo.notaAprovacao;
  const ehIniciacao = (classe || '').toLowerCase().includes('inicia');
  const ehAnual = periodo === 'anual';
  const subTipo: 'geral_final' | 'trimestral' = ehAnual ? 'geral_final' : 'trimestral';
  const triStr = ehAnual ? '1' : periodo;

  const turmaById = new Map<string, Turma>();
  turmas.forEach((t) => turmaById.set(t.id, t));

  const discs = disciplinas.length > 0 ? disciplinas : [{ id: 'geral', nome: 'Média Geral', sigla: 'GER' } as Disciplina];
  const fixedLeftHeaders = ['Nº', 'Proc. Nº', 'Nome Completo do Estudante', 'Turma', 'Gênero'];
  const discHeaders = discs.map((d) => d.nome);
  const rightHeaders = ['Pos.', 'Neg.', 'Média', 'Comportamento', 'Observação / Resultado'];
  const headers = [...fixedLeftHeaders, ...discHeaders, ...rightHeaders];
  const totalCols = Math.max(headers.length, 10);

  const firstDiscCol0 = fixedLeftHeaders.length;
  const lastDiscCol0 = firstDiscCol0 + discs.length - 1;
  const posCol0 = lastDiscCol0 + 1;
  const negCol0 = lastDiscCol0 + 2;
  const medCol0 = lastDiscCol0 + 3;
  const compCol0 = lastDiscCol0 + 4;
  const obsCol0 = lastDiscCol0 + 5;

  const firstDiscL = colLetter(firstDiscCol0);
  const lastDiscL = colLetter(lastDiscCol0);
  const genL = colLetter(4);
  const posL = colLetter(posCol0);
  const negL = colLetter(negCol0);
  const medL = colLetter(medCol0);
  const obsL = colLetter(obsCol0);

  const ws: XLSX.WorkSheet = {};
  const turmasDesc = turmas.map((t) => t.nome).join(', ') || '—';
  const periodoDesc = ehAnual ? 'ANUAL CONSOLIDADA' : `${periodo}º TRIMESTRE`;
  const titulo = `PAUTA CONSOLIDADA DA ${classe.toUpperCase()} CLASSE (${periodoDesc})`;
  const subtitulo = `Ano Lectivo: ${anoLectivo} | Turmas: ${turmasDesc} | Escala: 0–${escalaInfo.escalaMaxima} (Aprovação >= ${notaAprov})`;

  const { nextRow0: afterBanner0, merges } = buildInstitutionalBanner(ws, escola, titulo, subtitulo, totalCols);
  const discLegendRow0 = afterBanner0 - 1;
  const listaDiscsTexto = discs.map((d) => `${d.sigla ? `${d.sigla.toUpperCase()} - ` : ''}${d.nome}`).join(' | ');
  setCell(ws, discLegendRow0, 0, strCell(`Disciplinas Incluídas (${discs.length}): ${listaDiscsTexto}`));
  merges.push({ s: { r: discLegendRow0, c: 0 }, e: { r: discLegendRow0, c: totalCols - 1 } });

  const headerRow0 = discLegendRow0 + 2;
  headers.forEach((h, c0) => setCell(ws, headerRow0, c0, strCell(h)));

  const dataStartRow0 = headerRow0 + 1;
  const firstExcelR = dataStartRow0 + 1;
  let curRow0 = dataStartRow0;

  const alunosOrdenados = [...alunos].sort((a, b) => {
    const tA = turmaById.get(a.turmaId)?.nome || '';
    const tB = turmaById.get(b.turmaId)?.nome || '';
    if (tA !== tB) return tA.localeCompare(tB, 'pt', { numeric: true });
    return (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' });
  });

  let totalAvaliados = 0;
  let aprovados = 0;
  let recurso = 0;
  let reprovados = 0;
  let somaMedias = 0;
  const matrizNotas: Array<Array<number | null>> = [];

  alunosOrdenados.forEach((aluno, idx) => {
    const excelR = curRow0 + 1;
    const tAluno = turmaById.get(aluno.turmaId) || turmaRef;
    setCell(ws, curRow0, 0, numCell(idx + 1, '0'));
    setCell(ws, curRow0, 1, strCell(aluno.numeroProcesso || aluno.codigoMatricula || '—'));
    setCell(ws, curRow0, 2, strCell(aluno.nomeCompleto));
    setCell(ws, curRow0, 3, strCell(tAluno?.nome || '—'));
    setCell(ws, curRow0, 4, strCell(aluno.genero === 'F' ? 'F' : 'M'));

    let somaAluno = 0;
    let countAluno = 0;
    let posAluno = 0;
    let negAluno = 0;
    const mediasAluno: Array<number | null> = [];

    discs.forEach((d, dIdx) => {
      const c0 = firstDiscCol0 + dIdx;
      const valorRaw = resolverValorPautaGeralExcel(
        notasConsolidadas,
        aluno.id,
        d,
        subTipo,
        triStr,
        isClasseFinal(tAluno?.classe || classe, regraVigente),
        regraVigente,
        tAluno?.classe || classe,
        provaProfessorAtiva,
        tAluno,
        avaliacoes,
        notasAvaliacoes
      );

      if (valorRaw !== undefined && valorRaw !== null && !Number.isNaN(Number(valorRaw))) {
        const notaArred = ehAnual ? Math.round(Number(valorRaw)) : Math.round(Number(valorRaw) * 10) / 10;
        setCell(ws, curRow0, c0, numCell(notaArred, ehAnual ? '0' : '0.0'));
        somaAluno += notaArred;
        countAluno++;
        mediasAluno.push(notaArred);
        if (notaArred >= notaAprov) posAluno++;
        else negAluno++;
      } else {
        mediasAluno.push(null);
      }
    });
    matrizNotas.push(mediasAluno);

    const mediaAluno = countAluno > 0 ? Math.round(somaAluno / countAluno) : 0;
    if (countAluno > 0) {
      totalAvaliados++;
      somaMedias += mediaAluno;
    }

    setCell(ws, curRow0, posCol0, formulaNumCell(`COUNTIF(${firstDiscL}${excelR}:${lastDiscL}${excelR},">="&${notaAprov})`, posAluno, '0'));
    setCell(ws, curRow0, negCol0, formulaNumCell(`COUNTIF(${firstDiscL}${excelR}:${lastDiscL}${excelR},"<"&${notaAprov})`, negAluno, '0'));
    setCell(
      ws,
      curRow0,
      medCol0,
      formulaNumCell(`IF(COUNT(${firstDiscL}${excelR}:${lastDiscL}${excelR})>0,ROUND(AVERAGE(${firstDiscL}${excelR}:${lastDiscL}${excelR}),0),0)`, mediaAluno, '0')
    );

    const notasComp = notasConsolidadas
      .filter((n) => n.alunoId === aluno.id && typeof n.comportamentoNota === 'number' && n.comportamentoNota > 0)
      .map((n) => n.comportamentoNota as number);
    const compTexto = notasComp.length > 0
      ? converterComportamentoParaConceito(notasComp.reduce((a, b) => a + b, 0) / notasComp.length, escalaInfo.escalaMaxima)
      : (aluno.comportamentoConceito || '—');
    setCell(ws, curRow0, compCol0, strCell(compTexto));

    const obsCalc = obterObservacaoPautaGeral(mediasAluno, tAluno?.classe || classe, aluno.estado, regraVigente);
    if (obsCalc.categoria === 'Aprovado') aprovados++;
    else if (obsCalc.categoria === 'Recurso') recurso++;
    else if (obsCalc.categoria === 'Reprovado') reprovados++;

    const statusFixo = aluno.estado === 'Desistente' || aluno.estado === 'Transferido';
    const obsFormula = statusFixo
      ? `"${obsCalc.texto}"`
      : ehIniciacao
        ? `IF(COUNT(${firstDiscL}${excelR}:${lastDiscL}${excelR})=0,"Sem Notas","Avaliação Qualitativa")`
        : `IF(COUNT(${firstDiscL}${excelR}:${lastDiscL}${excelR})=0,"Sem Notas",IF(${negL}${excelR}=0,IF(${genL}${excelR}="F","Aprovada","Aprovado"),IF(${negL}${excelR}<=2,"Apto Recurso",IF(${genL}${excelR}="F","Reprovada","Reprovado"))))`;
    setCell(ws, curRow0, obsCol0, formulaStrCell(obsFormula, obsCalc.texto));
    curRow0++;
  });

  const lastExcelR = Math.max(firstExcelR, curRow0);

  if (alunosOrdenados.length > 0) {
    const mediaRow0 = curRow0;
    setCell(ws, mediaRow0, 2, strCell('MÉDIA GERAL POR DISCIPLINA / CLASSE'));
    discs.forEach((_, dIdx) => {
      const c0 = firstDiscCol0 + dIdx;
      const colL = colLetter(c0);
      const decDisc = ehAnual ? 0 : 1;
      const vals = matrizNotas.map((r) => r[dIdx]).filter((v): v is number => typeof v === 'number');
      const medDisc = vals.length > 0
        ? (ehAnual ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10)
        : 0;
      setCell(
        ws,
        mediaRow0,
        c0,
        formulaNumCell(`IFERROR(ROUND(AVERAGE(${colL}${firstExcelR}:${colL}${lastExcelR}),${decDisc}),0)`, medDisc, decDisc === 0 ? '0' : '0.0')
      );
    });
    const medClasse = totalAvaliados > 0 ? Math.round(somaMedias / totalAvaliados) : 0;
    setCell(ws, mediaRow0, medCol0, formulaNumCell(`IFERROR(ROUND(AVERAGE(${medL}${firstExcelR}:${medL}${lastExcelR}),0),0)`, medClasse, '0'));
    setCell(ws, mediaRow0, posCol0, formulaNumCell(`SUM(${posL}${firstExcelR}:${posL}${lastExcelR})`, 0, '0'));
    setCell(ws, mediaRow0, negCol0, formulaNumCell(`SUM(${negL}${firstExcelR}:${negL}${lastExcelR})`, 0, '0'));
    curRow0++;
  }

  // Resumo Global da Classe
  curRow0++;
  setCell(ws, curRow0, 0, strCell('RESUMO GLOBAL DA CLASSE (FÓRMULAS EXCEL)'));
  merges.push({ s: { r: curRow0, c: 0 }, e: { r: curRow0, c: 3 } });
  curRow0++;

  const valC = 2;
  const valL = colLetter(valC);
  const rMat0 = curRow0++;
  const rAval0 = curRow0++;
  const rApr0 = curRow0++;
  const rPApr0 = curRow0++;
  const rRec0 = curRow0++;
  const rRep0 = curRow0++;
  const rPRep0 = curRow0++;
  const rMed0 = curRow0++;

  const addResumo = (r: number, label: string, cell: XLSX.CellObject) => {
    setCell(ws, r, 0, strCell(label));
    merges.push({ s: { r, c: 0 }, e: { r, c: 1 } });
    setCell(ws, r, valC, cell);
  };

  addResumo(rMat0, 'Total de Estudantes Matriculados', formulaNumCell(`COUNTA(C${firstExcelR}:C${lastExcelR})`, alunosOrdenados.length, '0'));
  addResumo(rAval0, 'Estudantes Avaliados Efectivos', formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"<>Sem Notas")`, totalAvaliados, '0'));
  addResumo(rApr0, 'Aprovados (Transitam)', formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"Aprovad*")`, aprovados, '0'));
  addResumo(rPApr0, '% de Aprovação da Classe', percentFormulaCell(`IF(${valL}${rAval0 + 1}>0,${valL}${rApr0 + 1}/${valL}${rAval0 + 1},0)`, totalAvaliados > 0 ? aprovados / totalAvaliados : 0));
  addResumo(rRec0, 'Aptos para Recurso', formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"*Recurso*")`, recurso, '0'));
  addResumo(rRep0, 'Não Transitam / Reprovados', formulaNumCell(`COUNTIF(${obsL}${firstExcelR}:${obsL}${lastExcelR},"Reprovad*")`, reprovados, '0'));
  addResumo(rPRep0, '% de Insucesso / Reprovação', percentFormulaCell(`IF(${valL}${rAval0 + 1}>0,(${valL}${rRec0 + 1}+${valL}${rRep0 + 1})/${valL}${rAval0 + 1},0)`, totalAvaliados > 0 ? (recurso + reprovados) / totalAvaliados : 0));
  const mediaGeralClasse = totalAvaliados > 0 ? Math.round(somaMedias / totalAvaliados) : 0;
  addResumo(rMed0, 'Média Geral da Classe', formulaNumCell(`IFERROR(ROUND(AVERAGE(${medL}${firstExcelR}:${medL}${lastExcelR}),0),0)`, mediaGeralClasse, '0'));

  // Estatística Consolidada por Disciplina
  curRow0 = appendDisciplineStatsWorksheetBlock(ws, merges, curRow0, totalCols, discs, firstDiscCol0, firstExcelR, lastExcelR, notaAprov, matrizNotas);

  const colWidths = [
    6,
    16,
    34,
    14,
    9,
    ...discs.map((d) => Math.max(14, Math.min(28, d.nome.length + 3))),
    8,
    8,
    10,
    16,
    20
  ];
  finalizeSheetRange(ws, curRow0, totalCols, colWidths, merges);

  return {
    ws,
    sheetName: `Consol_${classe}`,
    stats: {
      matriculados: alunosOrdenados.length,
      avaliados: totalAvaliados,
      aprovados,
      recurso,
      reprovados,
      mediaTurma: mediaGeralClasse
    }
  };
}

export interface PautaBatchItem {
  id: string;
  label: string;
  sublabel?: string;
  turma: Turma;
  turmasDaClasse?: Turma[];
  classeConsolidada?: string;
  disciplina?: Disciplina;
  disciplinas: Disciplina[];
  alunos: Aluno[];
  avaliacoesDaTurma?: AvaliacaoCriada[];
  regraVigente?: RegraCalculoMAC;
}

export interface PautasLoteExcelParams {
  escola: Escola;
  anoLectivo: string;
  modo: 'geral_final' | 'trimestral' | 'disciplina' | 'consolidada_classe';
  trimestre?: '1' | '2' | '3' | 'anual';
  provaProfessorAtiva: boolean;
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notasAvaliacoes?: NotaEstudante[];
  itens: PautaBatchItem[];
  nomeArquivoBase?: string;
}

/**
 * Exporta várias pautas (por turma ou por turma+disciplina) num ÚNICO ficheiro Excel (.xlsx),
 * com uma folha de índice/resumo ("Resumo_Lote") e uma folha independente com fórmulas reais para cada pauta.
 */
export function exportarPautasLoteExcel(params: PautasLoteExcelParams): { totalFolhas: number; nomeFicheiro: string } {
  const {
    escola,
    anoLectivo,
    modo,
    trimestre = '1',
    provaProfessorAtiva,
    notasConsolidadas,
    avaliacoes = [],
    notasAvaliacoes = [],
    itens,
    nomeArquivoBase
  } = params;

  const wb = XLSX.utils.book_new();
  const usedSheetNames = new Set<string>(['resumo_lote']);

  const resumoRows: Array<{
    ordem: number;
    sheetName: string;
    classe: string;
    turma: string;
    disciplina: string;
    turno: string;
    matriculados: number;
    avaliados: number;
    aprovados: number;
    recurso: number;
    reprovados: number;
    mediaTurma: number;
  }> = [];

  const builtSheets: Array<{ sheetName: string; ws: XLSX.WorkSheet }> = [];

  itens.forEach((item, idx) => {
    const anoItem = item.turma.anoLectivo || anoLectivo || escola.anoLectivoActivo || '';
    let built: ReturnType<typeof buildPautaGeralWorksheet>;
    let rawTabName = '';

    if (modo === 'disciplina') {
      const discSigla = item.disciplina?.sigla || (item.disciplina?.nome || 'Disc').slice(0, 10);
      rawTabName = `${item.turma.classe} ${item.turma.nome} ${discSigla}`;
      if (trimestre !== 'anual') {
        const triNum = (Number(trimestre) || 1) as 1 | 2 | 3;
        built = buildPautaTrimestralComFormulasWorksheet({
          escola,
          turma: item.turma,
          disciplina: item.disciplina,
          alunos: item.alunos,
          avaliacoesDaTurma: item.avaliacoesDaTurma || [],
          notasAvaliacoes,
          notasConsolidadas,
          trimestre: triNum,
          regraVigente: item.regraVigente,
          provaProfessorAtiva,
          anoLectivo: anoItem
        });
      } else {
        built = buildPautaDisciplinaAnualWorksheet({
          escola,
          turma: item.turma,
          disciplina: item.disciplina,
          alunos: item.alunos,
          notasConsolidadas,
          avaliacoes,
          notasAvaliacoes,
          anoLectivo: anoItem,
          provaProfessorAtiva,
          regraVigente: item.regraVigente
        });
      }
    } else if (modo === 'consolidada_classe') {
      const clLabel = item.classeConsolidada || item.turma.classe || 'Classe';
      rawTabName = `Consol ${clLabel} ${trimestre === 'anual' ? 'Anual' : `${trimestre}T`}`;
      built = buildPautaConsolidadaClasseWorksheet({
        escola,
        classe: clLabel,
        turmas: item.turmasDaClasse && item.turmasDaClasse.length > 0 ? item.turmasDaClasse : [item.turma],
        alunos: item.alunos,
        disciplinas: item.disciplinas,
        notasConsolidadas,
        avaliacoes,
        notasAvaliacoes,
        periodo: trimestre,
        anoLectivo: anoItem,
        regraVigente: item.regraVigente,
        provaProfessorAtiva
      });
    } else {
      rawTabName =
        modo === 'trimestral'
          ? `${item.turma.classe} ${item.turma.nome} ${trimestre}T`
          : `${item.turma.classe} ${item.turma.nome}`;
      built = buildPautaGeralWorksheet({
        escola,
        turma: item.turma,
        alunos: item.alunos,
        disciplinas: item.disciplinas,
        notasConsolidadas,
        avaliacoes,
        notasAvaliacoes,
        pautaSubTipo: modo === 'trimestral' ? 'trimestral' : 'geral_final',
        pautaTrimestre: trimestre === 'anual' ? '1' : trimestre,
        anoLectivo: anoItem,
        regraVigente: item.regraVigente,
        provaProfessorAtiva
      });
    }

    const sheetName = sanitizeExcelSheetName(rawTabName, usedSheetNames);
    builtSheets.push({ sheetName, ws: built.ws });
    const discListaResumo =
      modo === 'disciplina'
        ? (item.disciplina?.nome || 'Disciplina')
        : item.disciplinas.length > 0
          ? item.disciplinas.map((d) => d.nome).join(', ')
          : 'Sem disciplinas configuradas';
    resumoRows.push({
      ordem: idx + 1,
      sheetName,
      classe: item.classeConsolidada || item.turma.classe || '—',
      turma:
        modo === 'consolidada_classe' && item.turmasDaClasse && item.turmasDaClasse.length > 0
          ? item.turmasDaClasse.map((t) => t.nome).join(', ')
          : (item.turma.nome || '—'),
      disciplina: discListaResumo,
      turno:
        modo === 'consolidada_classe' && item.turmasDaClasse && item.turmasDaClasse.length > 1
          ? Array.from(new Set(item.turmasDaClasse.map((t) => t.turno).filter(Boolean))).join('/') || '—'
          : (item.turma.turno || '—'),
      matriculados: built.stats.matriculados,
      avaliados: built.stats.avaliados,
      aprovados: built.stats.aprovados,
      recurso: built.stats.recurso,
      reprovados: built.stats.reprovados,
      mediaTurma: built.stats.mediaTurma
    });
  });

  // Folha executiva inicial com o índice de todas as pautas incluídas no ficheiro
  const wsResumo: XLSX.WorkSheet = {};
  const headersResumo = [
    'Nº',
    'Folha (Aba)',
    'Classe',
    'Turma(s)',
    'Disciplina(s)',
    'Turno',
    'Matriculados',
    'Avaliados',
    'Aprovados',
    '% Aprov.',
    'Recurso',
    'Reprovados',
    'Média'
  ];
  const modoDesc =
    modo === 'geral_final'
      ? 'PAUTAS GERAIS FINAIS CONSOLIDADAS'
      : modo === 'trimestral'
        ? `PAUTAS TRIMESTRAIS (${trimestre}º TRIMESTRE)`
        : modo === 'consolidada_classe'
          ? `PAUTAS CONSOLIDADAS POR CLASSE (${trimestre === 'anual' ? 'ANUAL' : `${trimestre}º TRIMESTRE`})`
          : trimestre === 'anual'
            ? 'PAUTAS ANUAIS POR DISCIPLINA'
            : `PAUTAS POR DISCIPLINA (${trimestre}º TRIMESTRE)`;

  const { nextRow0: headerRow0, merges } = buildInstitutionalBanner(
    wsResumo,
    escola,
    `ÍNDICE E RESUMO DO LOTE — ${modoDesc}`,
    `Ano Lectivo: ${anoLectivo || escola.anoLectivoActivo || '—'} | Total de Pautas: ${resumoRows.length} | Data: ${new Date().toLocaleDateString('pt-AO')}`,
    headersResumo.length
  );
  headersResumo.forEach((h, c0) => setCell(wsResumo, headerRow0, c0, strCell(h)));

  const firstR = headerRow0 + 2;
  let r0 = headerRow0 + 1;
  let totMat = 0;
  let totAval = 0;
  let totApr = 0;
  let totRec = 0;
  let totRep = 0;
  resumoRows.forEach((row) => {
    const excelR = r0 + 1;
    totMat += row.matriculados;
    totAval += row.avaliados;
    totApr += row.aprovados;
    totRec += row.recurso;
    totRep += row.reprovados;
    setCell(wsResumo, r0, 0, numCell(row.ordem, '0'));
    setCell(wsResumo, r0, 1, strCell(row.sheetName));
    setCell(wsResumo, r0, 2, strCell(row.classe));
    setCell(wsResumo, r0, 3, strCell(row.turma));
    setCell(wsResumo, r0, 4, strCell(row.disciplina));
    setCell(wsResumo, r0, 5, strCell(row.turno));
    setCell(wsResumo, r0, 6, numCell(row.matriculados, '0'));
    setCell(wsResumo, r0, 7, numCell(row.avaliados, '0'));
    setCell(wsResumo, r0, 8, numCell(row.aprovados, '0'));
    setCell(
      wsResumo,
      r0,
      9,
      percentFormulaCell(`IF(H${excelR}>0,I${excelR}/H${excelR},0)`, row.avaliados > 0 ? row.aprovados / row.avaliados : 0)
    );
    setCell(wsResumo, r0, 10, numCell(row.recurso, '0'));
    setCell(wsResumo, r0, 11, numCell(row.reprovados, '0'));
    setCell(wsResumo, r0, 12, numCell(row.mediaTurma, '0'));
    r0++;
  });

  if (resumoRows.length > 0) {
    const lastR = r0;
    const totalR = r0 + 1;
    setCell(wsResumo, r0, 1, strCell('TOTAIS DO LOTE'));
    setCell(wsResumo, r0, 6, formulaNumCell(`SUM(G${firstR}:G${lastR})`, totMat, '0'));
    setCell(wsResumo, r0, 7, formulaNumCell(`SUM(H${firstR}:H${lastR})`, totAval, '0'));
    setCell(wsResumo, r0, 8, formulaNumCell(`SUM(I${firstR}:I${lastR})`, totApr, '0'));
    setCell(
      wsResumo,
      r0,
      9,
      percentFormulaCell(`IF(H${totalR}>0,I${totalR}/H${totalR},0)`, totAval > 0 ? totApr / totAval : 0)
    );
    setCell(wsResumo, r0, 10, formulaNumCell(`SUM(K${firstR}:K${lastR})`, totRec, '0'));
    setCell(wsResumo, r0, 11, formulaNumCell(`SUM(L${firstR}:L${lastR})`, totRep, '0'));
    setCell(wsResumo, r0, 12, formulaNumCell(`IFERROR(ROUND(AVERAGE(M${firstR}:M${lastR}),0),0)`, 0, '0'));
    r0++;
  }

  finalizeSheetRange(
    wsResumo,
    r0,
    headersResumo.length,
    [5, 24, 12, 18, 42, 12, 13, 11, 11, 10, 10, 12, 9],
    merges
  );
  XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo_Lote');

  for (const s of builtSheets) {
    XLSX.utils.book_append_sheet(wb, s.ws, s.sheetName);
  }

  const sufixoModo =
    modo === 'geral_final'
      ? 'Geral_Final'
      : modo === 'trimestral'
        ? `${trimestre}Trimestre`
        : modo === 'consolidada_classe'
          ? `Consolidada_Classe_${trimestre === 'anual' ? 'Anual' : `${trimestre}T`}`
          : trimestre === 'anual'
            ? 'Disciplinas_Anual'
            : `Disciplinas_${trimestre}T`;
  const baseName = nomeArquivoBase || `Pautas_Lote_${sufixoModo}_${sanitizeFilenamePart(escola.sigla || escola.nomeOficial || 'Escola')}_${sanitizeFilenamePart(anoLectivo)}`;
  const nomeFicheiro = baseName.endsWith('.xlsx') ? baseName : `${baseName}.xlsx`;
  XLSX.writeFile(wb, nomeFicheiro);
  return { totalFolhas: builtSheets.length, nomeFicheiro };
}

export interface PautaJuriExcelItem {
  aluno: Aluno;
  turma?: Turma;
  mediaGeral: number;
  disciplinasPositivas: number;
  disciplinasNegativas: number;
  totalDisciplinas: number;
  decisaoFinal: string;
}

/**
 * Exporta a Pauta Geral do Conselho / Comissão de Júri com fórmulas Excel para Situação Preliminar,
 * Totalizadores de Aprovados/Recurso/Reprovados e Percentagens.
 */
export function exportarPautaJuriExcel(params: {
  escola: Escola;
  classe?: string;
  anoLectivo?: string;
  itens: PautaJuriExcelItem[];
}): void {
  const { escola, classe = 'Geral', anoLectivo = '', itens } = params;
  const escalaInfo = obterInformacaoEscala(classe);
  const notaAprov = escalaInfo.notaAprovacao;

  const headers = [
    'Nº',
    'Nº Processo',
    'Nome Completo',
    'Gênero',
    'Classe',
    'Turma',
    'Curso',
    'Disc. Positivas',
    'Disc. Negativas',
    'Média Geral',
    'Situação Preliminar',
    'Deliberação Final do Júri'
  ];

  const totalCols = headers.length;
  const ws: XLSX.WorkSheet = {};
  const titulo = `PAUTA GERAL DE HOMOLOGAÇÃO DA COMISSÃO DE JÚRI — ${classe}`;
  const subtitulo = `Ano Lectivo: ${anoLectivo || escola.anoLectivoActivo || '—'} | Escala: 0–${escalaInfo.escalaMaxima} (Nota Mínima de Aprovação: ${notaAprov})`;

  const { nextRow0: headerRow0, merges } = buildInstitutionalBanner(ws, escola, titulo, subtitulo, totalCols);
  headers.forEach((h, c0) => setCell(ws, headerRow0, c0, strCell(h)));

  const firstDataRow0 = headerRow0 + 1;
  const firstExcelR = firstDataRow0 + 1;
  let curRow0 = firstDataRow0;

  let aprovDiretos = 0;
  let recursos = 0;
  let reprovados = 0;
  let somaMed = 0;

  itens.forEach((it, idx) => {
    const excelR = curRow0 + 1;
    const escAluno = obterInformacaoEscala(it.turma?.classe || classe, it.turma?.nivelEnsino);
    const ehAprovDireto = it.disciplinasNegativas === 0 && it.mediaGeral >= escAluno.notaAprovacao && it.totalDisciplinas > 0;
    const sitFallback = it.totalDisciplinas === 0
      ? 'Sem Notas'
      : ehAprovDireto
        ? 'Aprovado Directo'
        : it.disciplinasNegativas <= 2
          ? 'Apto Recurso / Deliberação'
          : 'Não Aprovado';

    if (it.totalDisciplinas > 0) {
      somaMed += it.mediaGeral;
      if (ehAprovDireto) aprovDiretos++;
      else if (it.disciplinasNegativas <= 2) recursos++;
      else reprovados++;
    }

    setCell(ws, curRow0, 0, numCell(idx + 1, '0'));
    setCell(ws, curRow0, 1, strCell(it.aluno.numeroProcesso || it.aluno.codigoMatricula || '—'));
    setCell(ws, curRow0, 2, strCell(it.aluno.nomeCompleto));
    setCell(ws, curRow0, 3, strCell(it.aluno.genero === 'F' ? 'F' : 'M'));
    setCell(ws, curRow0, 4, strCell(it.turma?.classe || classe));
    setCell(ws, curRow0, 5, strCell(it.turma?.nome || '—'));
    setCell(ws, curRow0, 6, strCell(isSegundoCiclo(it.turma?.classe || classe) ? (it.turma?.curso || 'Geral') : '—'));
    setCell(ws, curRow0, 7, numCell(it.disciplinasPositivas, '0'));
    setCell(ws, curRow0, 8, numCell(it.disciplinasNegativas, '0'));
    setCell(ws, curRow0, 9, numCell(Math.round(it.mediaGeral), '0'));
    setCell(
      ws,
      curRow0,
      10,
      formulaStrCell(
        `IF(H${excelR}+I${excelR}=0,"Sem Notas",IF(AND(I${excelR}=0,J${excelR}>=${escAluno.notaAprovacao}),"Aprovado Directo",IF(I${excelR}<=2,"Apto Recurso / Deliberação","Não Aprovado")))`,
        sitFallback
      )
    );
    setCell(ws, curRow0, 11, strCell(it.decisaoFinal));
    curRow0++;
  });

  const lastExcelR = Math.max(firstExcelR, curRow0);
  curRow0++;

  const sumH0 = curRow0++;
  setCell(ws, sumH0, 0, strCell('RESUMO DA SESSÃO DE JÚRI'));
  merges.push({ s: { r: sumH0, c: 0 }, e: { r: sumH0, c: 3 } });

  const rTot0 = curRow0++;
  const rApr0 = curRow0++;
  const rPercApr0 = curRow0++;
  const rRec0 = curRow0++;
  const rRep0 = curRow0++;
  const rMed0 = curRow0++;

  const rTotE = rTot0 + 1;
  const rAprE = rApr0 + 1;

  setCell(ws, rTot0, 0, strCell('Total de Alunos Analisados'));
  merges.push({ s: { r: rTot0, c: 0 }, e: { r: rTot0, c: 1 } });
  setCell(ws, rTot0, 2, formulaNumCell(`COUNTA(C${firstExcelR}:C${lastExcelR})`, itens.length, '0'));

  setCell(ws, rApr0, 0, strCell('Aprovados Directos'));
  merges.push({ s: { r: rApr0, c: 0 }, e: { r: rApr0, c: 1 } });
  setCell(ws, rApr0, 2, formulaNumCell(`COUNTIF(K${firstExcelR}:K${lastExcelR},"Aprovado Directo")`, aprovDiretos, '0'));

  setCell(ws, rPercApr0, 0, strCell('% Aprovação Directa'));
  merges.push({ s: { r: rPercApr0, c: 0 }, e: { r: rPercApr0, c: 1 } });
  setCell(ws, rPercApr0, 2, percentFormulaCell(`IF(C${rTotE}>0,C${rAprE}/C${rTotE},0)`, itens.length > 0 ? aprovDiretos / itens.length : 0));

  setCell(ws, rRec0, 0, strCell('Elegíveis a Recurso / Deliberação'));
  merges.push({ s: { r: rRec0, c: 0 }, e: { r: rRec0, c: 1 } });
  setCell(ws, rRec0, 2, formulaNumCell(`COUNTIF(K${firstExcelR}:K${lastExcelR},"*Recurso*")`, recursos, '0'));

  setCell(ws, rRep0, 0, strCell('Não Aprovados'));
  merges.push({ s: { r: rRep0, c: 0 }, e: { r: rRep0, c: 1 } });
  setCell(ws, rRep0, 2, formulaNumCell(`COUNTIF(K${firstExcelR}:K${lastExcelR},"Não Aprovado")`, reprovados, '0'));

  setCell(ws, rMed0, 0, strCell('Média Geral da Pauta'));
  merges.push({ s: { r: rMed0, c: 0 }, e: { r: rMed0, c: 1 } });
  const medTurma = itens.length > 0 ? Math.round(somaMed / itens.length) : 0;
  setCell(ws, rMed0, 2, formulaNumCell(`IFERROR(ROUND(AVERAGE(J${firstExcelR}:J${lastExcelR}),0),0)`, medTurma, '0'));

  finalizeSheetRange(ws, curRow0, totalCols, [6, 16, 32, 8, 10, 12, 18, 14, 14, 12, 26, 24], merges);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Pauta_Geral_Juri');
  XLSX.writeFile(wb, `Pauta_Geral_Juri_${sanitizeFilenamePart(classe)}_${sanitizeFilenamePart(escola.sigla || 'Escola')}.xlsx`);
}

/**
 * Exporta o Boletim Oficial de Aproveitamento Individual com fórmulas Excel para
 * Média Trimestral, Classificação por Disciplina e Média Geral.
 */
export function exportarBoletimAlunoExcel(params: {
  escola: Escola;
  aluno: Aluno;
  turma?: Turma;
  linhas: Array<{
    disciplinaNome: string;
    mac?: number;
    npp?: number;
    npt?: number;
    mediaTrimestral?: number;
  }>;
  trimestreLabel?: string;
}): void {
  const { escola, aluno, turma, linhas, trimestreLabel = 'Trimestre' } = params;
  const escalaInfo = obterInformacaoEscala(turma?.classe || aluno.classeId);
  const notaAprov = escalaInfo.notaAprovacao;

  const headers = ['Nº', 'Disciplina', 'MAC', 'NPP', 'NPT', 'Média Trimestral', 'Classificação / Observação'];
  const ws: XLSX.WorkSheet = {};
  const titulo = `BOLETIM DE APROVEITAMENTO INDIVIDUAL — ${trimestreLabel.toUpperCase()}`;
  const subtitulo = `Estudante: ${aluno.nomeCompleto} | Proc./Matrícula: ${aluno.codigoMatricula} | Classe: ${turma?.classe || aluno.classeId} | Turma: ${turma?.nome || '—'}`;

  const { nextRow0: headerRow0, merges } = buildInstitutionalBanner(ws, escola, titulo, subtitulo, headers.length);
  headers.forEach((h, c0) => setCell(ws, headerRow0, c0, strCell(h)));

  const firstDataRow0 = headerRow0 + 1;
  const firstExcelR = firstDataRow0 + 1;
  let curRow0 = firstDataRow0;

  let somaMts = 0;
  let countMts = 0;
  let pos = 0;

  linhas.forEach((item, idx) => {
    const excelR = curRow0 + 1;
    setCell(ws, curRow0, 0, numCell(idx + 1, '0'));
    setCell(ws, curRow0, 1, strCell(item.disciplinaNome));
    setCell(ws, curRow0, 2, typeof item.mac === 'number' ? numCell(item.mac, '0.0') : strCell(''));
    setCell(ws, curRow0, 3, typeof item.npp === 'number' ? numCell(item.npp, '0.0') : strCell(''));
    setCell(ws, curRow0, 4, typeof item.npt === 'number' ? numCell(item.npt, '0.0') : strCell(''));

    const mtVal = typeof item.mediaTrimestral === 'number' ? Math.round(item.mediaTrimestral * 10) / 10 : 0;
    const comps = [item.mac, item.npp, item.npt].filter((x): x is number => typeof x === 'number');
    const calcFallback = comps.length > 0 ? Math.round((comps.reduce((a, b) => a + b, 0) / comps.length) * 10) / 10 : mtVal;

    if (comps.length > 0 || mtVal > 0) {
      countMts++;
      somaMts += mtVal || calcFallback;
      if ((mtVal || calcFallback) >= notaAprov) pos++;
    }

    setCell(
      ws,
      curRow0,
      5,
      formulaNumCell(
        `IF(COUNT(C${excelR}:E${excelR})>0,ROUND(AVERAGE(C${excelR}:E${excelR}),1),0)`,
        mtVal || calcFallback,
        '0.0'
      )
    );

    const obsFallback = comps.length === 0 && mtVal === 0 ? 'Sem Notas' : (mtVal || calcFallback) >= notaAprov ? (aluno.genero === 'F' ? 'Aprovada' : 'Aprovado') : 'Não Transita';
    setCell(
      ws,
      curRow0,
      6,
      formulaStrCell(
        `IF(F${excelR}=0,"Sem Notas",IF(F${excelR}>=${notaAprov},"${aluno.genero === 'F' ? 'Aprovada' : 'Aprovado'}","Não Transita"))`,
        obsFallback
      )
    );
    curRow0++;
  });

  const lastExcelR = Math.max(firstExcelR, curRow0);
  curRow0++;

  const rMed0 = curRow0++;
  const rPos0 = curRow0++;
  const rPerc0 = curRow0++;

  setCell(ws, rMed0, 1, strCell('Média Geral do Estudante'));
  setCell(ws, rMed0, 5, formulaNumCell(`IFERROR(ROUND(AVERAGE(F${firstExcelR}:F${lastExcelR}),0),0)`, countMts > 0 ? Math.round(somaMts / countMts) : 0, '0'));

  setCell(ws, rPos0, 1, strCell('Disciplinas Positivas'));
  setCell(ws, rPos0, 5, formulaNumCell(`COUNTIF(F${firstExcelR}:F${lastExcelR},">="&${notaAprov})`, pos, '0'));

  setCell(ws, rPerc0, 1, strCell('Taxa de Aproveitamento (%)'));
  setCell(ws, rPerc0, 5, percentFormulaCell(`IF(COUNTA(B${firstExcelR}:B${lastExcelR})>0,F${rPos0 + 1}/COUNTA(B${firstExcelR}:B${lastExcelR}),0)`, linhas.length > 0 ? pos / linhas.length : 0));

  finalizeSheetRange(ws, curRow0, headers.length, [6, 30, 10, 10, 10, 16, 22], merges);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Boletim_Notas');
  XLSX.writeFile(wb, `Boletim_${sanitizeFilenamePart(aluno.codigoMatricula || aluno.nomeCompleto)}.xlsx`);
}
