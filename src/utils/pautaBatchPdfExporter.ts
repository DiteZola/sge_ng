import { jsPDF } from 'jspdf';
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
  converterComportamentoParaConceito,
  isClasseFinal,
  obterInformacaoEscala,
  obterObservacaoPautaGeral
} from '../services/macEngine';
import { PautaBatchItem } from './pautaExcelExporter';

export interface PautasLotePdfParams {
  escola: Escola;
  anoLectivo: string;
  modo: 'geral_final' | 'trimestral' | 'disciplina';
  trimestre?: '1' | '2' | '3' | 'anual';
  provaProfessorAtiva: boolean;
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notasAvaliacoes?: NotaEstudante[];
  itens: PautaBatchItem[];
  nomeDiretor?: string;
  nomeSubdiretor?: string;
  nomeArquivoBase?: string;
}

function pdfSafe(val?: string | number | null): string {
  if (val === undefined || val === null) return '';
  return String(val)
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .trim();
}

function truncText(pdf: jsPDF, text: string, maxWidth: number): string {
  const safe = pdfSafe(text);
  if (!safe) return '';
  if (pdf.getTextWidth(safe) <= maxWidth) return safe;
  let cur = safe;
  while (cur.length > 1 && pdf.getTextWidth(`${cur}...`) > maxWidth) {
    cur = cur.slice(0, -1);
  }
  return `${cur}...`;
}

function sanitizeFilename(val: string): string {
  return (val || 'Pautas')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Pautas';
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

function matchDisc(n: NotaTrimestralConsolidada, d?: Pick<Disciplina, 'id' | 'nome'> | null): boolean {
  if (!d) return true;
  if (d.id && n.disciplinaId === d.id) return true;
  const target = normDisc(d.nome);
  const src = normDisc(n.disciplinaNome);
  if (!target || !src) return false;
  return src === target || (src.length >= 6 && target.length >= 6 && (src.includes(target) || target.includes(src)));
}

function normTri(tri?: string | number | null): '1' | '2' | '3' | '' {
  if (tri === undefined || tri === null) return '';
  const s = String(tri).toUpperCase().trim();
  if (s.includes('3') || s.includes('III')) return '3';
  if (s.includes('2') || s.includes('II')) return '2';
  if (s.includes('1') || s.includes('I')) return '1';
  return '';
}

function extrairNpt(rec?: NotaTrimestralConsolidada): number | undefined {
  if (!rec) return undefined;
  if (typeof rec.npt === 'number' && !Number.isNaN(rec.npt)) return rec.npt;
  if ('npt' in rec && rec.npt === undefined && rec.provaTrimestral === 0) return undefined;
  if (typeof rec.provaTrimestral === 'number' && !Number.isNaN(rec.provaTrimestral)) return rec.provaTrimestral;
  return undefined;
}

function macAoVivo(
  alunoId: string,
  d: Pick<Disciplina, 'id' | 'nome'>,
  triStr: '1' | '2' | '3',
  turma: Turma,
  avaliacoes: AvaliacaoCriada[],
  notasAv: NotaEstudante[],
  regraVigente?: RegraCalculoMAC
): number | undefined {
  if (!avaliacoes.length || !notasAv.length) return undefined;
  const targetNome = normDisc(d.nome);
  const avs = avaliacoes.filter((av) => {
    if (turma.id && av.turmaId && av.turmaId !== turma.id) return false;
    if (normTri(av.trimestre) !== triStr) return false;
    if (d.id && av.disciplinaId === d.id) return true;
    const avNome = normDisc(av.disciplinaNome);
    return Boolean(targetNome && avNome && (avNome === targetNome || (avNome.length >= 6 && targetNome.length >= 6 && (avNome.includes(targetNome) || targetNome.includes(avNome)))));
  });
  if (!avs.length) return undefined;
  const res = calcularMACEstudante(
    alunoId,
    avs,
    notasAv,
    regraVigente as RegraCalculoMAC,
    turma.nivelEnsino || 'ICiclo',
    turma.classe || '7ª'
  );
  return res.totalAvaliacoesUtilizadas > 0 ? res.macCalculada : undefined;
}

function shortDiscHeader(d: Disciplina): string {
  if (d.sigla && d.sigla.trim().length <= 6) return d.sigla.trim().toUpperCase();
  const palavras = (d.nome || 'DISC').trim().split(/\s+/).filter(p => p.length > 2 || d.nome.length <= 6);
  if (palavras.length >= 2) {
    return palavras.slice(0, 3).map(p => p[0]).join('').toUpperCase();
  }
  return (d.nome || 'DISC').slice(0, 5).toUpperCase();
}

interface TableColumnDef {
  label: string;
  width: number;
  align?: 'left' | 'center' | 'right';
}

interface PautaComputedStats {
  matriculados: number;
  avaliados: number;
  aprovados: number;
  recurso: number;
  reprovados: number;
  mediaTurma: number;
}

interface PautaComputedTable {
  titulo: string;
  subtitulo: string;
  columns: TableColumnDef[];
  rows: string[][];
  stats: PautaComputedStats;
  notaAprovacao: number;
}

function drawBanner(pdf: jsPDF, escola: Escola, titulo: string, subtitulo: string, pageW: number, marginX: number): number {
  let y = 10;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text('REPUBLICA DE ANGOLA', pageW / 2, y, { align: 'center' });
  y += 3.8;
  pdf.setFontSize(7.5);
  pdf.setFont('helvetica', 'normal');
  const gov = escola.governoProvincial || `GOVERNO PROVINCIAL DE ${(escola.provincia || 'ANGOLA').toUpperCase()}`;
  pdf.text(pdfSafe(gov).toUpperCase(), pageW / 2, y, { align: 'center' });
  y += 3.6;
  const nomeEscola = (escola.nomeOficial || escola.nome || 'INSTITUICAO DE ENSINO').toUpperCase();
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.text(pdfSafe(nomeEscola), pageW / 2, y, { align: 'center' });
  y += 4.6;

  // Faixa de título da pauta
  pdf.setFillColor(241, 245, 249);
  pdf.setDrawColor(148, 163, 184);
  pdf.setLineWidth(0.25);
  pdf.rect(marginX, y - 3.3, pageW - marginX * 2, 10.2, 'FD');
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.text(truncText(pdf, titulo, pageW - marginX * 2 - 4), pageW / 2, y + 0.5, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.setTextColor(51, 65, 85);
  pdf.text(truncText(pdf, subtitulo, pageW - marginX * 2 - 4), pageW / 2, y + 4.8, { align: 'center' });

  return y + 9.2;
}

function drawTableHeader(
  pdf: jsPDF,
  columns: TableColumnDef[],
  startX: number,
  y: number,
  rowH: number,
  fontSize: number
) {
  pdf.setFillColor(30, 41, 59);
  pdf.setDrawColor(30, 41, 59);
  pdf.setLineWidth(0.18);
  let x = startX;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(fontSize);
  pdf.setTextColor(255, 255, 255);
  for (const col of columns) {
    pdf.rect(x, y, col.width, rowH, 'FD');
    const tx = col.align === 'left' ? x + 1.2 : col.align === 'right' ? x + col.width - 1.2 : x + col.width / 2;
    const align = col.align || 'center';
    pdf.text(truncText(pdf, col.label, col.width - 1.6), tx, y + rowH * 0.65, { align });
    x += col.width;
  }
}

function computePautaTable(
  item: PautaBatchItem,
  params: PautasLotePdfParams,
  usableW: number
): PautaComputedTable {
  const { escola, modo, trimestre = '1', provaProfessorAtiva, notasConsolidadas, avaliacoes = [], notasAvaliacoes = [] } = params;
  const turma = item.turma;
  const anoItem = turma.anoLectivo || params.anoLectivo || escola.anoLectivoActivo || '';
  const escalaInfo = obterInformacaoEscala(turma.classe, turma.nivelEnsino);
  const notaAprov = escalaInfo.notaAprovacao;
  const ehFinal = isClasseFinal(turma.classe, item.regraVigente);
  const ehIniciacao = (turma.classe || '').toLowerCase().includes('inicia');
  const alunosOrdenados: Aluno[] = [...item.alunos].sort((a, b) =>
    (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
  );

  if (modo === 'disciplina') {
    const disc = item.disciplina;
    const ehAnual = trimestre === 'anual';
    const triStr = (ehAnual ? '1' : trimestre) as '1' | '2' | '3';
    const triNum = Number(triStr);

    const headers: Array<{ label: string; w: number; align?: 'left' | 'center' }> = ehAnual
      ? [
          { label: 'No', w: 9 },
          { label: 'Proc.', w: 22 },
          { label: 'Nome Completo do Estudante', w: 82, align: 'left' },
          { label: 'Gen', w: 10 },
          { label: 'MAC', w: 14 },
          ...(provaProfessorAtiva ? [{ label: 'NPP', w: 14 }] : []),
          { label: 'NPT', w: 14 },
          { label: 'MT1', w: 14 },
          { label: 'MT2', w: 14 },
          { label: 'MT3', w: 14 },
          ...(ehFinal ? [{ label: 'Exame', w: 15 }] : []),
          { label: 'MFD', w: 14 },
          { label: 'Comp.', w: 24 },
          { label: 'Observacao', w: 28 }
        ]
      : [
          { label: 'No', w: 10 },
          { label: 'Proc.', w: 24 },
          { label: 'Nome Completo do Estudante', w: 96, align: 'left' },
          { label: 'Gen', w: 12 },
          { label: 'MAC', w: 18 },
          ...(provaProfessorAtiva ? [{ label: 'NPP', w: 18 }] : []),
          { label: 'NPT', w: 18 },
          { label: `MT${triNum}`, w: 18 },
          { label: 'Comportamento', w: 30 },
          { label: 'Observacao / Resultado', w: 37 }
        ];

    const sumW = headers.reduce((acc, h) => acc + h.w, 0);
    const scale = usableW / sumW;
    const columns: TableColumnDef[] = headers.map(h => ({ label: h.label, width: h.w * scale, align: h.align || 'center' }));

    let avaliados = 0;
    let aprovados = 0;
    let recurso = 0;
    let reprovados = 0;
    let somaMed = 0;

    const rows = alunosOrdenados.map((aluno, idx) => {
      const notasAl = notasConsolidadas.filter(n => n.alunoId === aluno.id && matchDisc(n, disc));
      const calcTri = (tStr: '1' | '2' | '3') => {
        const nc = notasAl.find(n => normTri(n.trimestre) === tStr);
        const mv = disc ? macAoVivo(aluno.id, disc, tStr, turma, avaliacoes, notasAvaliacoes, item.regraVigente) : undefined;
        const mac = mv !== undefined ? mv : (typeof nc?.mac === 'number' ? nc.mac : undefined);
        const npp = provaProfessorAtiva && typeof nc?.npp === 'number' ? nc.npp : undefined;
        const npt = extrairNpt(nc);
        const mt = (mac !== undefined || npp !== undefined || npt !== undefined)
          ? calcularNotaTrimestralDinamica(mac ?? 0, npp, npt, item.regraVigente, Number(tStr), turma.classe, provaProfessorAtiva).mediaTrimestral
          : (nc?.mediaTrimestral ?? nc?.notaFinal);
        return { nc, mac, npp, npt, mt };
      };

      if (ehAnual) {
        const r1 = calcTri('1');
        const r2 = calcTri('2');
        const r3 = calcTri('3');
        const macList = [r1.mac, r2.mac, r3.mac].filter((x): x is number => typeof x === 'number');
        const nppList = [r1.npp, r2.npp, r3.npp].filter((x): x is number => typeof x === 'number');
        const nptList = [r1.npt, r2.npt, r3.npt].filter((x): x is number => typeof x === 'number');
        const mac = macList.length ? (macList.reduce((a, b) => a + b, 0) / macList.length) : undefined;
        const npp = nppList.length ? (nppList.reduce((a, b) => a + b, 0) / nppList.length) : undefined;
        const npt = nptList.length ? (nptList.reduce((a, b) => a + b, 0) / nptList.length) : undefined;
        const exame = ehFinal ? (r3.nc?.notaExame ?? r2.nc?.notaExame ?? r1.nc?.notaExame) : undefined;
        const mtsVal = [r1.mt, r2.mt, r3.mt].filter((x): x is number => typeof x === 'number' && !Number.isNaN(x));
        let mfd = 0;
        let obs = 'Sem Notas';
        if (mtsVal.length > 0) {
          mfd = Math.round(calcularMediaFinal3Trimestre(r1.mt ?? null, r2.mt ?? null, r3.mt ?? null, exame, item.regraVigente, turma.classe).mediaFinal);
          avaliados++;
          somaMed += mfd;
          if (ehIniciacao) {
            obs = 'Aval. Qualitativa';
          } else if (mfd >= notaAprov) {
            obs = aluno.genero === 'F' ? 'Aprovada' : 'Aprovado';
            aprovados++;
          } else if (!escalaInfo.ehPrimario && mfd >= 7) {
            obs = 'Recurso';
            recurso++;
          } else {
            obs = aluno.genero === 'F' ? 'Reprovada' : 'Reprovado';
            reprovados++;
          }
        }
        return [
          String(idx + 1),
          aluno.numeroProcesso || aluno.codigoMatricula || '-',
          aluno.nomeCompleto,
          aluno.genero === 'F' ? 'F' : 'M',
          mac !== undefined ? mac.toFixed(1) : '-',
          ...(provaProfessorAtiva ? [npp !== undefined ? npp.toFixed(1) : '-'] : []),
          npt !== undefined ? npt.toFixed(1) : '-',
          r1.mt !== undefined ? r1.mt.toFixed(1) : '-',
          r2.mt !== undefined ? r2.mt.toFixed(1) : '-',
          r3.mt !== undefined ? r3.mt.toFixed(1) : '-',
          ...(ehFinal ? [typeof exame === 'number' ? exame.toFixed(1) : '-'] : []),
          mtsVal.length > 0 ? String(mfd) : '-',
          aluno.comportamentoConceito || '-',
          obs
        ];
      }

      const rt = calcTri(triStr);
      const temNota = rt.mac !== undefined || rt.npp !== undefined || rt.npt !== undefined || rt.mt !== undefined;
      let obs = 'Sem Notas';
      if (temNota && typeof rt.mt === 'number') {
        avaliados++;
        somaMed += rt.mt;
        if (ehIniciacao) {
          obs = 'Aval. Qualitativa';
        } else if (rt.mt >= notaAprov) {
          obs = aluno.genero === 'F' ? 'Aprovada' : 'Aprovado';
          aprovados++;
        } else {
          obs = aluno.genero === 'F' ? 'Reprovada' : 'Reprovado';
          reprovados++;
        }
      }
      const comp = rt.nc?.comportamentoConceito || (rt.nc?.comportamentoNota ? converterComportamentoParaConceito(rt.nc.comportamentoNota, escalaInfo.escalaMaxima) : '-');
      return [
        String(idx + 1),
        aluno.numeroProcesso || aluno.codigoMatricula || '-',
        aluno.nomeCompleto,
        aluno.genero === 'F' ? 'F' : 'M',
        rt.mac !== undefined ? rt.mac.toFixed(1) : '-',
        ...(provaProfessorAtiva ? [rt.npp !== undefined ? rt.npp.toFixed(1) : '-'] : []),
        rt.npt !== undefined ? rt.npt.toFixed(1) : '-',
        typeof rt.mt === 'number' ? rt.mt.toFixed(1) : '-',
        comp,
        obs
      ];
    });

    return {
      titulo: `PAUTA DE ${(disc?.nome || 'DISCIPLINA').toUpperCase()} - ${ehAnual ? 'ANUAL' : `${triNum}o TRIMESTRE`} (${turma.classe} ${turma.nome})`,
      subtitulo: `Ano Lectivo: ${anoItem} | Turno: ${turma.turno || '-'} | Sala: ${turma.sala || '-'} | Escala: 0-${escalaInfo.escalaMaxima} (Aprov. >= ${notaAprov})`,
      columns,
      rows,
      stats: {
        matriculados: alunosOrdenados.length,
        avaliados,
        aprovados,
        recurso,
        reprovados,
        mediaTurma: avaliados > 0 ? Math.round(somaMed / avaliados) : 0
      },
      notaAprovacao: notaAprov
    };
  }

  // Modo geral_final ou trimestral
  const discs = item.disciplinas.length > 0 ? item.disciplinas : [{ id: 'geral', nome: 'Media', sigla: 'MED' } as Disciplina];
  const fixedNo = 8;
  const fixedProc = 19;
  const fixedNome = Math.max(46, Math.min(70, 96 - discs.length * 2));
  const fixedGen = 8;
  const fixedPos = 9;
  const fixedNeg = 9;
  const fixedMed = 11;
  const fixedObs = 24;
  const fixedSum = fixedNo + fixedProc + fixedNome + fixedGen + fixedPos + fixedNeg + fixedMed + fixedObs;
  const discColW = Math.max(8, (usableW - fixedSum) / discs.length);
  const rawTotal = fixedSum + discColW * discs.length;
  const k = usableW / rawTotal;

  const columns: TableColumnDef[] = [
    { label: 'No', width: fixedNo * k },
    { label: 'Proc.', width: fixedProc * k },
    { label: 'Nome Completo do Estudante', width: fixedNome * k, align: 'left' },
    { label: 'G', width: fixedGen * k },
    ...discs.map(d => ({ label: shortDiscHeader(d), width: discColW * k })),
    { label: 'Pos', width: fixedPos * k },
    { label: 'Neg', width: fixedNeg * k },
    { label: 'Med', width: fixedMed * k },
    { label: 'Observacao', width: fixedObs * k }
  ];

  const isTri = modo === 'trimestral';
  const triTarget = (isTri && trimestre !== 'anual' ? trimestre : '1') as '1' | '2' | '3';

  let avaliados = 0;
  let aprovados = 0;
  let recurso = 0;
  let reprovados = 0;
  let somaMed = 0;

  const rows = alunosOrdenados.map((aluno, idx) => {
    const vals: Array<number | null> = [];
    let somaAluno = 0;
    let countAluno = 0;
    let pos = 0;
    let neg = 0;

    discs.forEach(d => {
      const matching = notasConsolidadas.filter(nc => nc.alunoId === aluno.id && matchDisc(nc, d));
      const obterMt = (tStr: '1' | '2' | '3', nc?: NotaTrimestralConsolidada): number | undefined => {
        const mv = macAoVivo(aluno.id, d, tStr, turma, avaliacoes, notasAvaliacoes, item.regraVigente);
        const macNum = mv !== undefined ? mv : (typeof nc?.mac === 'number' ? nc.mac : undefined);
        const nppNum = provaProfessorAtiva && typeof nc?.npp === 'number' ? nc.npp : undefined;
        const nptNum = extrairNpt(nc);
        if (macNum !== undefined || nppNum !== undefined || nptNum !== undefined) {
          return calcularNotaTrimestralDinamica(macNum ?? 0, nppNum, nptNum, item.regraVigente, Number(tStr), turma.classe, provaProfessorAtiva).mediaTrimestral;
        }
        return nc ? (typeof nc.mediaTrimestral === 'number' ? nc.mediaTrimestral : nc.notaFinal) : undefined;
      };

      let valor: number | undefined;
      if (isTri) {
        const ncT = matching.find(nc => normTri(nc.trimestre) === triTarget);
        valor = obterMt(triTarget, ncT);
      } else {
        const n1 = matching.find(n => normTri(n.trimestre) === '1');
        const n2 = matching.find(n => normTri(n.trimestre) === '2');
        const n3 = matching.find(n => normTri(n.trimestre) === '3');
        const m1 = obterMt('1', n1);
        const m2 = obterMt('2', n2);
        const m3 = obterMt('3', n3);
        const avail = [m1, m2, m3].filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
        if (avail.length > 0) {
          const ex = ehFinal ? (n3?.notaExame ?? matching.find(m => typeof m.notaExame === 'number')?.notaExame) : undefined;
          valor = calcularMediaFinal3Trimestre(m1 ?? null, m2 ?? null, m3 ?? null, ex, item.regraVigente, turma.classe).mediaFinal;
        }
      }

      if (typeof valor === 'number' && !Number.isNaN(valor)) {
        const arred = isTri ? Math.round(valor * 10) / 10 : Math.round(valor);
        vals.push(arred);
        somaAluno += arred;
        countAluno++;
        if (arred >= notaAprov) pos++;
        else neg++;
      } else {
        vals.push(null);
      }
    });

    const medAluno = countAluno > 0 ? Math.round(somaAluno / countAluno) : 0;
    if (countAluno > 0) {
      avaliados++;
      somaMed += medAluno;
    }
    const obsCalc = obterObservacaoPautaGeral(vals, turma.classe, aluno.estado, item.regraVigente);
    if (obsCalc.categoria === 'Aprovado') aprovados++;
    else if (obsCalc.categoria === 'Recurso') recurso++;
    else if (obsCalc.categoria === 'Reprovado') reprovados++;

    return [
      String(idx + 1),
      aluno.numeroProcesso || aluno.codigoMatricula || '-',
      aluno.nomeCompleto,
      aluno.genero === 'F' ? 'F' : 'M',
      ...vals.map(v => (v === null ? '-' : (isTri ? v.toFixed(1) : String(v)))),
      String(pos),
      String(neg),
      countAluno > 0 ? String(medAluno) : '-',
      obsCalc.texto
    ];
  });

  return {
    titulo: isTri
      ? `PAUTA OFICIAL DO ${triTarget}o TRIMESTRE - ${turma.classe} (${turma.nome})`
      : `PAUTA GERAL FINAL HOMOLOGADA - ${turma.classe} (${turma.nome})`,
    subtitulo: `Ano Lectivo: ${anoItem} | Turno: ${turma.turno || '-'} | Sala: ${turma.sala || '-'} | Escala: 0-${escalaInfo.escalaMaxima} (Aprov. >= ${notaAprov})`,
    columns,
    rows,
    stats: {
      matriculados: alunosOrdenados.length,
      avaliados,
      aprovados,
      recurso,
      reprovados,
      mediaTurma: avaliados > 0 ? Math.round(somaMed / avaliados) : 0
    },
    notaAprovacao: notaAprov
  };
}

/**
 * Gera e descarrega um ÚNICO ficheiro PDF (A4 Paisagem, vetorial e rápido)
 * contendo todas as pautas selecionadas com capa de resumo quando há múltiplas pautas.
 */
export function exportarPautasLotePdf(params: PautasLotePdfParams): { totalPautas: number; totalPaginas: number; nomeFicheiro: string } {
  const { escola, anoLectivo, modo, trimestre = '1', itens, nomeDiretor, nomeSubdiretor, nomeArquivoBase } = params;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const marginX = 8;
  const usableW = pageW - marginX * 2;
  const bottomLimit = pageH - 12;

  const computedTables = itens.map(item => ({
    item,
    table: computePautaTable(item, params, usableW)
  }));

  // Capa / Índice executivo quando há 2 ou mais pautas
  if (computedTables.length > 1) {
    const modoLabel =
      modo === 'geral_final'
        ? 'PAUTAS GERAIS FINAIS'
        : modo === 'trimestral'
          ? `PAUTAS DO ${trimestre}o TRIMESTRE`
          : trimestre === 'anual'
            ? 'PAUTAS ANUAIS POR DISCIPLINA'
            : `PAUTAS POR DISCIPLINA (${trimestre}o TRIMESTRE)`;

    let y = drawBanner(
      pdf,
      escola,
      `INDICE CONSOLIDADO - ${modoLabel}`,
      `Ano Lectivo: ${anoLectivo || escola.anoLectivoActivo || '-'} | Total de Pautas: ${computedTables.length} | Emitido em: ${new Date().toLocaleDateString('pt-AO')}`,
      pageW,
      marginX
    );

    const idxCols: TableColumnDef[] = [
      { label: 'No', width: 10 },
      { label: 'Classe', width: 22 },
      { label: 'Turma', width: 28 },
      { label: 'Disciplina', width: 70, align: 'left' },
      { label: 'Turno', width: 24 },
      { label: 'Matr.', width: 18 },
      { label: 'Aval.', width: 18 },
      { label: 'Aprov.', width: 18 },
      { label: '% Aprov.', width: 22 },
      { label: 'Rec.', width: 16 },
      { label: 'Repr.', width: 17 },
      { label: 'Media', width: usableW - (10 + 22 + 28 + 70 + 24 + 18 + 18 + 18 + 22 + 16 + 17) }
    ];

    const rowH = 6.2;
    drawTableHeader(pdf, idxCols, marginX, y, rowH, 7.2);
    y += rowH;

    let tMat = 0, tAval = 0, tApr = 0, tRec = 0, tRep = 0;
    computedTables.forEach(({ item, table }, idx) => {
      if (y + rowH > bottomLimit) {
        pdf.addPage();
        y = drawBanner(pdf, escola, `INDICE CONSOLIDADO (CONT.) - ${modoLabel}`, `Ano Lectivo: ${anoLectivo}`, pageW, marginX);
        drawTableHeader(pdf, idxCols, marginX, y, rowH, 7.2);
        y += rowH;
      }
      const s = table.stats;
      tMat += s.matriculados;
      tAval += s.avaliados;
      tApr += s.aprovados;
      tRec += s.recurso;
      tRep += s.reprovados;
      const pct = s.avaliados > 0 ? `${Math.round((s.aprovados / s.avaliados) * 100)}%` : '0%';
      const vals = [
        String(idx + 1),
        item.turma.classe || '-',
        item.turma.nome || '-',
        modo === 'disciplina' ? (item.disciplina?.nome || 'Disciplina') : 'Todas (Pauta Geral)',
        item.turma.turno || '-',
        String(s.matriculados),
        String(s.avaliados),
        String(s.aprovados),
        pct,
        String(s.recurso),
        String(s.reprovados),
        String(s.mediaTurma)
      ];
      if (idx % 2 === 1) {
        pdf.setFillColor(248, 250, 252);
        pdf.rect(marginX, y, usableW, rowH, 'F');
      }
      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.15);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.2);
      pdf.setTextColor(15, 23, 42);
      let x = marginX;
      idxCols.forEach((col, cIdx) => {
        pdf.rect(x, y, col.width, rowH, 'S');
        const tx = col.align === 'left' ? x + 1.4 : x + col.width / 2;
        pdf.text(truncText(pdf, vals[cIdx], col.width - 2), tx, y + rowH * 0.66, { align: col.align || 'center' });
        x += col.width;
      });
      y += rowH;
    });

    // Linha de Totais
    const pctTot = tAval > 0 ? `${Math.round((tApr / tAval) * 100)}%` : '0%';
    const totVals = ['', '', '', 'TOTAIS DO LOTE', '', String(tMat), String(tAval), String(tApr), pctTot, String(tRec), String(tRep), '-'];
    pdf.setFillColor(226, 232, 240);
    pdf.rect(marginX, y, usableW, rowH, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.2);
    let x = marginX;
    idxCols.forEach((col, cIdx) => {
      pdf.rect(x, y, col.width, rowH, 'S');
      const tx = col.align === 'left' ? x + 1.4 : x + col.width / 2;
      pdf.text(totVals[cIdx], tx, y + rowH * 0.66, { align: col.align || 'center' });
      x += col.width;
    });

    pdf.addPage();
  }

  // Renderizar cada pauta sequencialmente
  computedTables.forEach(({ table }, pautaIdx) => {
    if (pautaIdx > 0) pdf.addPage();
    const isDense = table.columns.length > 14;
    const headerFont = isDense ? 5.6 : 6.8;
    const bodyFont = isDense ? 5.8 : 6.8;
    const headerH = isDense ? 6.0 : 6.6;
    const rowH = isDense ? 5.1 : 5.7;

    let y = drawBanner(pdf, escola, table.titulo, table.subtitulo, pageW, marginX);
    drawTableHeader(pdf, table.columns, marginX, y, headerH, headerFont);
    y += headerH;

    if (table.rows.length === 0) {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text('Sem estudantes matriculados nesta turma.', pageW / 2, y + 8, { align: 'center' });
      y += 14;
    } else {
      table.rows.forEach((rowVals, rIdx) => {
        if (y + rowH > bottomLimit) {
          pdf.addPage();
          y = drawBanner(pdf, escola, `${table.titulo} (CONT.)`, table.subtitulo, pageW, marginX);
          drawTableHeader(pdf, table.columns, marginX, y, headerH, headerFont);
          y += headerH;
        }
        if (rIdx % 2 === 1) {
          pdf.setFillColor(248, 250, 252);
          pdf.rect(marginX, y, usableW, rowH, 'F');
        }
        pdf.setDrawColor(203, 213, 225);
        pdf.setLineWidth(0.14);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(bodyFont);
        let x = marginX;
        table.columns.forEach((col, cIdx) => {
          pdf.rect(x, y, col.width, rowH, 'S');
          const txt = rowVals[cIdx] ?? '';
          // Destaque sutil para negativas/aprovados
          if (cIdx === table.columns.length - 1) {
            const low = txt.toLowerCase();
            if (low.includes('aprovad')) pdf.setTextColor(4, 120, 87);
            else if (low.includes('reprovad')) pdf.setTextColor(190, 18, 60);
            else if (low.includes('recurso')) pdf.setTextColor(180, 83, 9);
            else pdf.setTextColor(51, 65, 85);
          } else {
            pdf.setTextColor(15, 23, 42);
          }
          const tx = col.align === 'left' ? x + 1.1 : x + col.width / 2;
          pdf.text(truncText(pdf, txt, col.width - 1.4), tx, y + rowH * 0.68, { align: col.align || 'center' });
          x += col.width;
        });
        y += rowH;
      });
    }

    // Bloco resumo estatístico + linhas de assinatura
    const s = table.stats;
    if (y + 24 > bottomLimit) {
      pdf.addPage();
      y = drawBanner(pdf, escola, `${table.titulo} - RESUMO`, table.subtitulo, pageW, marginX);
    }
    y += 3.5;
    const pctApr = s.avaliados > 0 ? Math.round((s.aprovados / s.avaliados) * 100) : 0;
    const pctRep = s.avaliados > 0 ? Math.round(((s.reprovados + s.recurso) / s.avaliados) * 100) : 0;
    pdf.setFillColor(241, 245, 249);
    pdf.setDrawColor(148, 163, 184);
    pdf.setLineWidth(0.2);
    pdf.rect(marginX, y, usableW, 7.2, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.1);
    pdf.setTextColor(15, 23, 42);
    pdf.text(
      `Resumo: Matriculados: ${s.matriculados}  |  Avaliados: ${s.avaliados}  |  Aprovados: ${s.aprovados} (${pctApr}%)  |  Recurso: ${s.recurso}  |  Reprovados: ${s.reprovados} (${pctRep}%)  |  Media da Turma: ${s.mediaTurma}`,
      pageW / 2,
      y + 4.8,
      { align: 'center' }
    );

    y += 15;
    pdf.setDrawColor(71, 85, 105);
    pdf.setLineWidth(0.25);
    const sigW = 62;
    const leftSigX = marginX + 14;
    const midSigX = pageW / 2 - sigW / 2;
    const rightSigX = pageW - marginX - 14 - sigW;
    pdf.line(leftSigX, y, leftSigX + sigW, y);
    pdf.line(midSigX, y, midSigX + sigW, y);
    pdf.line(rightSigX, y, rightSigX + sigW, y);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.6);
    pdf.setTextColor(51, 65, 85);
    pdf.text('O Docente / Coordenador de Turma', leftSigX + sigW / 2, y + 3.4, { align: 'center' });
    pdf.text(
      pdfSafe(nomeSubdiretor ? `O Subdirector Pedagogico (${nomeSubdiretor})` : 'O Subdirector Pedagogico'),
      midSigX + sigW / 2,
      y + 3.4,
      { align: 'center' }
    );
    pdf.text(
      pdfSafe(nomeDiretor ? `O Director Geral (${nomeDiretor})` : 'O Director Geral'),
      rightSigX + sigW / 2,
      y + 3.4,
      { align: 'center' }
    );
  });

  // Numeração de páginas no rodapé
  const totalPaginas = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPaginas; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(
      `${pdfSafe(escola.nomeOficial || escola.nome)} - Documento Oficial (${anoLectivo || escola.anoLectivoActivo || ''})`,
      marginX,
      pageH - 5
    );
    pdf.text(`Pagina ${p} de ${totalPaginas}`, pageW - marginX, pageH - 5, { align: 'right' });
  }

  const sufixoModo =
    modo === 'geral_final'
      ? 'Geral_Final'
      : modo === 'trimestral'
        ? `${trimestre}Trimestre`
        : trimestre === 'anual'
          ? 'Disciplinas_Anual'
          : `Disciplinas_${trimestre}T`;
  const baseName = nomeArquivoBase || `Pautas_Lote_${sufixoModo}_${sanitizeFilename(escola.sigla || escola.nomeOficial || 'Escola')}_${sanitizeFilename(anoLectivo)}`;
  const nomeFicheiro = baseName.endsWith('.pdf') ? baseName : `${baseName}.pdf`;
  pdf.save(nomeFicheiro);

  return { totalPautas: computedTables.length, totalPaginas, nomeFicheiro };
}
