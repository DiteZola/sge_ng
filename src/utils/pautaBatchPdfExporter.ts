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
  classificarTipoAvaliacao,
  converterComportamentoParaConceito,
  extrairNptCanonico,
  isClasseFinal,
  mesclarRegistrosPeriodo,
  obterInformacaoEscala,
  obterObservacaoPautaGeral,
  toNotaNumber
} from '../services/macEngine';
import {
  DEFAULT_INSIGNIA_SVG_DATA_URL,
  obterInsigniaGlobalAdminGeral
} from '../constants/insignia';
import { PautaBatchItem } from './pautaExcelExporter';

export interface PautasLotePdfParams {
  escola: Escola;
  anoLectivo: string;
  modo: 'geral_final' | 'trimestral' | 'disciplina' | 'consolidada_classe';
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

function extrairNpt(rec?: NotaTrimestralConsolidada | null): number | undefined {
  return extrairNptCanonico(rec);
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
    if (classificarTipoAvaliacao(av) !== 'MAC') return false;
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

let cachedInsigniaPng: { src: string; dataUrl: string } | null = null;

function rasterizeImageToPng(src: string, size = 128, timeoutMs = 2000): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    let settled = false;
    const done = (val: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return done(null);
        const ratio = Math.min(size / (img.naturalWidth || size), size / (img.naturalHeight || size));
        const dw = (img.naturalWidth || size) * ratio;
        const dh = (img.naturalHeight || size) * ratio;
        ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
        done(canvas.toDataURL('image/png'));
      } catch {
        done(null);
      }
    };
    img.onerror = () => done(null);
    img.src = src;
  });
}

async function carregarInsigniaPngDataUrl(): Promise<string | null> {
  const customSrc = obterInsigniaGlobalAdminGeral();
  const preferredSrc = customSrc || DEFAULT_INSIGNIA_SVG_DATA_URL;
  if (cachedInsigniaPng && cachedInsigniaPng.src === preferredSrc) {
    return cachedInsigniaPng.dataUrl;
  }
  let png = await rasterizeImageToPng(preferredSrc, 128, 2000);
  if (!png && preferredSrc !== DEFAULT_INSIGNIA_SVG_DATA_URL) {
    png = await rasterizeImageToPng(DEFAULT_INSIGNIA_SVG_DATA_URL, 128, 1500);
  }
  if (png) {
    cachedInsigniaPng = { src: preferredSrc, dataUrl: png };
  }
  return png;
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

interface DisciplinaConsolidatedStat {
  sigla: string;
  nome: string;
  avaliados: number;
  positivas: number;
  negativas: number;
  pctAprov: number;
  pctReprov: number;
  media: number;
  max: number | null;
  min: number | null;
}

interface PautaComputedTable {
  titulo: string;
  subtitulo: string;
  disciplinaLegenda?: string;
  columns: TableColumnDef[];
  rows: string[][];
  stats: PautaComputedStats;
  statsDisciplinas?: DisciplinaConsolidatedStat[];
  notaAprovacao: number;
}

function drawBanner(
  pdf: jsPDF,
  escola: Escola,
  titulo: string,
  subtitulo: string,
  pageW: number,
  marginX: number,
  insigniaPng?: string | null,
  disciplinaLegenda?: string
): number {
  let y = 7;

  if (insigniaPng) {
    const imgSize = 11;
    try {
      pdf.addImage(insigniaPng, 'PNG', pageW / 2 - imgSize / 2, y, imgSize, imgSize);
      y += imgSize + 3.2;
    } catch {
      y += 2;
    }
  } else {
    y = 10;
  }

  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.2);
  pdf.text('REPUBLICA DE ANGOLA', pageW / 2, y, { align: 'center' });
  y += 3.5;
  pdf.setFontSize(7.2);
  pdf.setFont('helvetica', 'normal');
  const gov = escola.governoProvincial || `GOVERNO PROVINCIAL DE ${(escola.provincia || 'ANGOLA').toUpperCase()}`;
  pdf.text(pdfSafe(gov).toUpperCase(), pageW / 2, y, { align: 'center' });
  y += 3.4;
  const nomeEscola = (escola.nomeOficial || escola.nome || 'INSTITUICAO DE ENSINO').toUpperCase();
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.2);
  pdf.text(pdfSafe(nomeEscola), pageW / 2, y, { align: 'center' });
  y += 4.3;

  // Faixa de título da pauta
  pdf.setFillColor(241, 245, 249);
  pdf.setDrawColor(148, 163, 184);
  pdf.setLineWidth(0.25);
  pdf.rect(marginX, y - 3.1, pageW - marginX * 2, 9.8, 'FD');
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.8);
  pdf.text(truncText(pdf, titulo, pageW - marginX * 2 - 4), pageW / 2, y + 0.5, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.0);
  pdf.setTextColor(51, 65, 85);
  pdf.text(truncText(pdf, subtitulo, pageW - marginX * 2 - 4), pageW / 2, y + 4.6, { align: 'center' });

  let nextY = y + 8.3;

  // Legenda explícita das disciplinas (sigla + nome completo) apenas na 1.ª folha da pauta
  if (disciplinaLegenda && disciplinaLegenda.trim().length > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.2);
    const maxW = pageW - marginX * 2 - 4;
    const linhas = pdf.splitTextToSize(pdfSafe(disciplinaLegenda), maxW) as string[];
    const boxH = Math.max(4.8, linhas.length * 2.9 + 2.2);
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.18);
    pdf.rect(marginX, nextY - 0.6, pageW - marginX * 2, boxH, 'FD');
    pdf.setTextColor(30, 41, 59);
    linhas.forEach((ln, i) => {
      pdf.text(ln, marginX + 2, nextY + 2.2 + i * 2.9);
    });
    nextY += boxH + 0.8;
  }

  return nextY;
}

/**
 * Barra discreta de continuação para páginas seguintes da MESMA pauta.
 * Não repete a insígnia nem o cabeçalho institucional do documento.
 */
function drawContinuationBar(
  pdf: jsPDF,
  tituloCurto: string,
  pageW: number,
  marginX: number
): number {
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.0);
  pdf.setTextColor(71, 85, 105);
  pdf.text(truncText(pdf, `Continuacao - ${tituloCurto}`, pageW - marginX * 2), marginX, 9.5);
  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.2);
  pdf.line(marginX, 11, pageW - marginX, 11);
  return 12.8;
}

function drawTableHeader(
  pdf: jsPDF,
  columns: TableColumnDef[],
  startX: number,
  y: number,
  rowH: number,
  fontSize: number
) {
  // Pass 1: desenhar todos os retângulos de fundo escuros e bordas primeiro
  // (em PDF, setTextColor(255,255,255) altera o mesmo slot gráfico "g/rg" do fillColor,
  //  então intercalar rect() e text() fazia as colunas 2..N ficarem brancas com texto branco)
  pdf.setFillColor(30, 41, 59);
  pdf.setDrawColor(71, 85, 105);
  pdf.setLineWidth(0.18);
  let xBg = startX;
  for (const col of columns) {
    pdf.rect(xBg, y, col.width, rowH, 'FD');
    xBg += col.width;
  }

  // Pass 2: desenhar todos os títulos em branco negrito por cima dos fundos escuros
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(fontSize);
  pdf.setTextColor(255, 255, 255);
  let xTxt = startX;
  for (const col of columns) {
    const tx = col.align === 'left' ? xTxt + 1.2 : col.align === 'right' ? xTxt + col.width - 1.2 : xTxt + col.width / 2;
    const align = col.align || 'center';
    pdf.text(truncText(pdf, col.label, Math.max(2, col.width - 1.2)), tx, y + rowH * 0.65, { align });
    xTxt += col.width;
  }

  // Restaurar cor escura de texto padrão após o cabeçalho
  pdf.setTextColor(15, 23, 42);
}

function computeDisciplineStats(
  discs: Disciplina[],
  matrizNotas: Array<Array<number | null>>,
  notaAprov: number
): DisciplinaConsolidatedStat[] {
  return discs.map((d, dIdx) => {
    const vals = matrizNotas
      .map((row) => row[dIdx])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    const avaliados = vals.length;
    const positivas = vals.filter((v) => v >= notaAprov).length;
    const negativas = avaliados - positivas;
    const media = avaliados > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / avaliados) * 10) / 10 : 0;
    const max = avaliados > 0 ? Math.max(...vals) : null;
    const min = avaliados > 0 ? Math.min(...vals) : null;
    return {
      sigla: shortDiscHeader(d),
      nome: d.nome || 'Disciplina',
      avaliados,
      positivas,
      negativas,
      pctAprov: avaliados > 0 ? Math.round((positivas / avaliados) * 100) : 0,
      pctReprov: avaliados > 0 ? Math.round((negativas / avaliados) * 100) : 0,
      media,
      max,
      min
    };
  });
}

function formatarLegendaDisciplinas(discs: Disciplina[]): string {
  if (!discs.length) return '';
  return `Disciplinas (${discs.length}): ` + discs.map((d) => `${shortDiscHeader(d)} - ${pdfSafe(d.nome)}`).join('  |  ');
}

function drawDisciplineStatsTable(
  pdf: jsPDF,
  statsDisciplinas: DisciplinaConsolidatedStat[],
  tituloPauta: string,
  marginX: number,
  usableW: number,
  pageW: number,
  bottomLimit: number,
  startY: number
): number {
  let y = startY;
  const cols: TableColumnDef[] = [
    { label: 'Sigla', width: 18 },
    { label: 'Disciplina', width: usableW - (18 + 20 + 22 + 22 + 22 + 22 + 22 + 20 + 20), align: 'left' },
    { label: 'Aval.', width: 20 },
    { label: 'Positivas', width: 22 },
    { label: '% Aprov.', width: 22 },
    { label: 'Negativas', width: 22 },
    { label: '% Reprov.', width: 22 },
    { label: 'Media', width: 22 },
    { label: 'Max.', width: 20 },
    { label: 'Min.', width: 20 }
  ];
  const headerH = 5.6;
  const rowH = 5.0;

  if (y + 16 + headerH + rowH * Math.min(3, statsDisciplinas.length + 1) > bottomLimit) {
    pdf.addPage();
    y = drawContinuationBar(pdf, `${tituloPauta} (Estatistica Consolidada)`, pageW, marginX);
  } else {
    y += 4;
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.setTextColor(15, 23, 42);
  pdf.text('QUADRO DE ESTATISTICA CONSOLIDADA POR DISCIPLINA', marginX, y + 3);
  y += 4.6;

  drawTableHeader(pdf, cols, marginX, y, headerH, 6.4);
  y += headerH;

  let tAval = 0;
  let tPos = 0;
  let tNeg = 0;
  let somaPonderada = 0;
  let gMax = Number.NEGATIVE_INFINITY;
  let gMin = Number.POSITIVE_INFINITY;

  statsDisciplinas.forEach((st, idx) => {
    if (y + rowH > bottomLimit) {
      pdf.addPage();
      y = drawContinuationBar(pdf, `${tituloPauta} (Estatistica Consolidada)`, pageW, marginX);
      drawTableHeader(pdf, cols, marginX, y, headerH, 6.4);
      y += headerH;
    }
    tAval += st.avaliados;
    tPos += st.positivas;
    tNeg += st.negativas;
    somaPonderada += st.media * st.avaliados;
    if (st.max !== null && st.max > gMax) gMax = st.max;
    if (st.min !== null && st.min < gMin) gMin = st.min;

    const vals = [
      st.sigla,
      st.nome,
      String(st.avaliados),
      String(st.positivas),
      `${st.pctAprov}%`,
      String(st.negativas),
      `${st.pctReprov}%`,
      st.avaliados > 0 ? st.media.toFixed(1) : '-',
      st.max !== null ? st.max.toFixed(1) : '-',
      st.min !== null ? st.min.toFixed(1) : '-'
    ];
    if (idx % 2 === 1) {
      pdf.setFillColor(248, 250, 252);
      pdf.rect(marginX, y, usableW, rowH, 'F');
    }
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.14);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.5);
    let x = marginX;
    cols.forEach((col, cIdx) => {
      pdf.rect(x, y, col.width, rowH, 'S');
      if (cIdx === 4) pdf.setTextColor(4, 120, 87);
      else if (cIdx === 6) pdf.setTextColor(190, 18, 60);
      else pdf.setTextColor(15, 23, 42);
      const tx = col.align === 'left' ? x + 1.2 : x + col.width / 2;
      pdf.text(truncText(pdf, vals[cIdx], col.width - 1.6), tx, y + rowH * 0.68, { align: col.align || 'center' });
      x += col.width;
    });
    y += rowH;
  });

  // Linha de CONSOLIDADO GLOBAL
  if (y + rowH > bottomLimit) {
    pdf.addPage();
    y = drawContinuationBar(pdf, `${tituloPauta} (Estatistica Consolidada)`, pageW, marginX);
  }
  const pctAprG = tAval > 0 ? `${Math.round((tPos / tAval) * 100)}%` : '0%';
  const pctRepG = tAval > 0 ? `${Math.round((tNeg / tAval) * 100)}%` : '0%';
  const medGlobal = tAval > 0 ? (somaPonderada / tAval).toFixed(1) : '-';
  const gVals = [
    `${statsDisciplinas.length} DISC.`,
    'CONSOLIDADO GLOBAL (TODAS AS DISCIPLINAS)',
    String(tAval),
    String(tPos),
    pctAprG,
    String(tNeg),
    pctRepG,
    medGlobal,
    Number.isFinite(gMax) ? gMax.toFixed(1) : '-',
    Number.isFinite(gMin) ? gMin.toFixed(1) : '-'
  ];
  pdf.setFillColor(226, 232, 240);
  pdf.rect(marginX, y, usableW, rowH + 0.4, 'FD');
  pdf.setDrawColor(148, 163, 184);
  pdf.setLineWidth(0.18);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(6.5);
  pdf.setTextColor(15, 23, 42);
  let x = marginX;
  cols.forEach((col, cIdx) => {
    pdf.rect(x, y, col.width, rowH + 0.4, 'S');
    const tx = col.align === 'left' ? x + 1.2 : x + col.width / 2;
    pdf.text(truncText(pdf, gVals[cIdx], col.width - 1.6), tx, y + (rowH + 0.4) * 0.68, { align: col.align || 'center' });
    x += col.width;
  });
  return y + rowH + 0.4;
}

function computePautaTable(
  item: PautaBatchItem,
  params: PautasLotePdfParams,
  usableW: number
): PautaComputedTable {
  const { escola, modo, trimestre = '1', provaProfessorAtiva, notasConsolidadas, avaliacoes = [], notasAvaliacoes = [] } = params;
  const turma = item.turma;
  const anoItem = turma.anoLectivo || params.anoLectivo || escola.anoLectivoActivo || '';
  const escalaInfo = obterInformacaoEscala(item.classeConsolidada || turma.classe, turma.nivelEnsino);
  const notaAprov = escalaInfo.notaAprovacao;
  const ehFinal = isClasseFinal(item.classeConsolidada || turma.classe, item.regraVigente);
  const ehIniciacao = (item.classeConsolidada || turma.classe || '').toLowerCase().includes('inicia');

  if (modo === 'disciplina') {
    const disc = item.disciplina;
    const ehAnual = trimestre === 'anual';
    const triStr = (ehAnual ? '1' : trimestre) as '1' | '2' | '3';
    const triNum = Number(triStr);
    const alunosOrdenados: Aluno[] = [...item.alunos].sort((a, b) =>
      (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
    );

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
        const recsT = notasAl.filter(n => normTri(n.trimestre) === tStr);
        const nc = recsT.length > 0 ? mesclarRegistrosPeriodo(recsT) : null;
        const mv = disc ? macAoVivo(aluno.id, disc, tStr, turma, avaliacoes, notasAvaliacoes, item.regraVigente) : undefined;
        const ehDir = Boolean(
          nc?.validadaPelaDirecao ||
          nc?.origemNota === 'Direcao' ||
          nc?.origemNota === 'Administrativa'
        );
        const macNc = toNotaNumber(nc?.mac);
        const mac = mv !== undefined && (macNc === undefined || !ehDir) ? mv : (macNc ?? mv);
        const npp = provaProfessorAtiva ? toNotaNumber(nc?.npp) : undefined;
        const npt = extrairNpt(nc);
        const mt = (mac !== undefined || npp !== undefined || npt !== undefined)
          ? calcularNotaTrimestralDinamica(mac ?? 0, npp, npt, item.regraVigente, Number(tStr), turma.classe, provaProfessorAtiva).mediaTrimestral
          : (toNotaNumber(nc?.mediaTrimestral) ?? toNotaNumber(nc?.notaFinal));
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
        const exame = ehFinal ? (toNotaNumber(r3.nc?.notaExame) ?? toNotaNumber(r2.nc?.notaExame) ?? toNotaNumber(r1.nc?.notaExame) ?? notasAl.map(m => toNotaNumber(m.notaExame)).find(v => v !== undefined)) : undefined;
        const rec = toNotaNumber(r3.nc?.notaRecurso) ?? notasAl.map(m => toNotaNumber(m.notaRecurso)).find(v => v !== undefined);
        const esp = toNotaNumber(r3.nc?.notaExameEspecial) ?? notasAl.map(m => toNotaNumber(m.notaExameEspecial)).find(v => v !== undefined);
        const mtsVal = [r1.mt, r2.mt, r3.mt].filter((x): x is number => typeof x === 'number' && !Number.isNaN(x));
        let mfd = 0;
        let obs = 'Sem Notas';
        if (mtsVal.length > 0) {
          mfd = Math.round(calcularMediaFinal3Trimestre(r1.mt ?? null, r2.mt ?? null, r3.mt ?? null, exame, item.regraVigente, turma.classe, rec, { notaExameEspecial: esp }).mediaFinal);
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
      subtitulo: `Disciplina: ${disc?.nome || 'Disciplina'} | Ano Lectivo: ${anoItem} | Turno: ${turma.turno || '-'} | Sala: ${turma.sala || '-'} | Escala: 0-${escalaInfo.escalaMaxima} (Aprov. >= ${notaAprov})`,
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

  // Modo geral_final, trimestral ou consolidada_classe
  const ehConsolidada = modo === 'consolidada_classe';
  const turmasLista = ehConsolidada && item.turmasDaClasse && item.turmasDaClasse.length > 0 ? item.turmasDaClasse : [turma];
  const turmaById = new Map<string, Turma>();
  turmasLista.forEach((t) => turmaById.set(t.id, t));

  const alunosOrdenados: Aluno[] = [...item.alunos].sort((a, b) => {
    if (ehConsolidada) {
      const tA = turmaById.get(a.turmaId)?.nome || '';
      const tB = turmaById.get(b.turmaId)?.nome || '';
      if (tA !== tB) return tA.localeCompare(tB, 'pt', { numeric: true });
    }
    return (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' });
  });

  const discs = item.disciplinas.length > 0 ? item.disciplinas : [{ id: 'geral', nome: 'Media Geral', sigla: 'MED' } as Disciplina];
  const fixedNo = 8;
  const fixedProc = 18;
  const fixedTurma = ehConsolidada ? 16 : 0;
  const fixedNome = Math.max(42, Math.min(66, 92 - discs.length * 2 - (ehConsolidada ? 6 : 0)));
  const fixedGen = 7.5;
  const fixedPos = 8.5;
  const fixedNeg = 8.5;
  const fixedMed = 10;
  const fixedObs = 22;
  const fixedSum = fixedNo + fixedProc + fixedTurma + fixedNome + fixedGen + fixedPos + fixedNeg + fixedMed + fixedObs;
  const discColW = Math.max(8, (usableW - fixedSum) / discs.length);
  const rawTotal = fixedSum + discColW * discs.length;
  const k = usableW / rawTotal;

  const columns: TableColumnDef[] = [
    { label: 'No', width: fixedNo * k },
    { label: 'Proc.', width: fixedProc * k },
    ...(ehConsolidada ? [{ label: 'Turma', width: fixedTurma * k }] : []),
    { label: 'Nome Completo do Estudante', width: fixedNome * k, align: 'left' as const },
    { label: 'G', width: fixedGen * k },
    ...discs.map(d => ({ label: shortDiscHeader(d), width: discColW * k })),
    { label: 'Pos', width: fixedPos * k },
    { label: 'Neg', width: fixedNeg * k },
    { label: 'Med', width: fixedMed * k },
    { label: 'Observacao', width: fixedObs * k }
  ];

  const isTri = modo === 'trimestral' || (ehConsolidada && trimestre !== 'anual');
  const triTarget = (isTri && trimestre !== 'anual' ? trimestre : '1') as '1' | '2' | '3';

  let avaliados = 0;
  let aprovados = 0;
  let recurso = 0;
  let reprovados = 0;
  let somaMed = 0;
  const matrizNotas: Array<Array<number | null>> = [];

  const rows = alunosOrdenados.map((aluno, idx) => {
    const tAluno = turmaById.get(aluno.turmaId) || turma;
    const vals: Array<number | null> = [];
    let somaAluno = 0;
    let countAluno = 0;
    let pos = 0;
    let neg = 0;

    discs.forEach(d => {
      const matching = notasConsolidadas.filter(nc => nc.alunoId === aluno.id && matchDisc(nc, d));
      const obterMt = (tStr: '1' | '2' | '3', nc?: NotaTrimestralConsolidada | null): number | undefined => {
        const mv = macAoVivo(aluno.id, d, tStr, tAluno, avaliacoes, notasAvaliacoes, item.regraVigente);
        const ehDir = Boolean(
          nc?.validadaPelaDirecao ||
          nc?.origemNota === 'Direcao' ||
          nc?.origemNota === 'Administrativa'
        );
        const macNc = toNotaNumber(nc?.mac);
        const macNum = mv !== undefined && (macNc === undefined || !ehDir) ? mv : (macNc ?? mv);
        const nppNum = provaProfessorAtiva ? toNotaNumber(nc?.npp) : undefined;
        const nptNum = extrairNpt(nc);
        if (macNum !== undefined || nppNum !== undefined || nptNum !== undefined) {
          return calcularNotaTrimestralDinamica(macNum ?? 0, nppNum, nptNum, item.regraVigente, Number(tStr), tAluno.classe, provaProfessorAtiva).mediaTrimestral;
        }
        return nc ? (toNotaNumber(nc.mediaTrimestral) ?? toNotaNumber(nc.notaFinal)) : undefined;
      };

      let valor: number | undefined;
      if (isTri) {
        const recsT = matching.filter(nc => normTri(nc.trimestre) === triTarget);
        const ncT = recsT.length > 0 ? mesclarRegistrosPeriodo(recsT) : null;
        valor = obterMt(triTarget, ncT);
      } else {
        const r1s = matching.filter(n => normTri(n.trimestre) === '1');
        const r2s = matching.filter(n => normTri(n.trimestre) === '2');
        const r3s = matching.filter(n => normTri(n.trimestre) === '3');
        const n1 = r1s.length > 0 ? mesclarRegistrosPeriodo(r1s) : null;
        const n2 = r2s.length > 0 ? mesclarRegistrosPeriodo(r2s) : null;
        const n3 = r3s.length > 0 ? mesclarRegistrosPeriodo(r3s) : null;
        const m1 = obterMt('1', n1);
        const m2 = obterMt('2', n2);
        const m3 = obterMt('3', n3);
        const avail = [m1, m2, m3].filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
        if (avail.length > 0) {
          const ex = ehFinal ? (toNotaNumber(n3?.notaExame) ?? matching.map(m => toNotaNumber(m.notaExame)).find(v => v !== undefined)) : undefined;
          const rec = toNotaNumber(n3?.notaRecurso) ?? matching.map(m => toNotaNumber(m.notaRecurso)).find(v => v !== undefined);
          const esp = toNotaNumber(n3?.notaExameEspecial) ?? matching.map(m => toNotaNumber(m.notaExameEspecial)).find(v => v !== undefined);
          valor = calcularMediaFinal3Trimestre(m1 ?? null, m2 ?? null, m3 ?? null, ex, item.regraVigente, tAluno.classe, rec, { notaExameEspecial: esp }).mediaFinal;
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

    matrizNotas.push(vals);
    const medAluno = countAluno > 0 ? Math.round(somaAluno / countAluno) : 0;
    if (countAluno > 0) {
      avaliados++;
      somaMed += medAluno;
    }
    const obsCalc = obterObservacaoPautaGeral(vals, tAluno.classe, aluno.estado, item.regraVigente);
    if (obsCalc.categoria === 'Aprovado') aprovados++;
    else if (obsCalc.categoria === 'Recurso') recurso++;
    else if (obsCalc.categoria === 'Reprovado') reprovados++;

    return [
      String(idx + 1),
      aluno.numeroProcesso || aluno.codigoMatricula || '-',
      ...(ehConsolidada ? [tAluno.nome || '-'] : []),
      aluno.nomeCompleto,
      aluno.genero === 'F' ? 'F' : 'M',
      ...vals.map(v => (v === null ? '-' : (isTri ? v.toFixed(1) : String(v)))),
      String(pos),
      String(neg),
      countAluno > 0 ? String(medAluno) : '-',
      obsCalc.texto
    ];
  });

  const turmasDesc = turmasLista.map(t => t.nome).join(', ');
  const clLabel = item.classeConsolidada || turma.classe || '';
  const titulo = ehConsolidada
    ? `PAUTA CONSOLIDADA DA ${clLabel.toUpperCase()} CLASSE - ${isTri ? `${triTarget}o TRIMESTRE` : 'ANUAL'}`
    : isTri
      ? `PAUTA OFICIAL DO ${triTarget}o TRIMESTRE - ${turma.classe} (${turma.nome})`
      : `PAUTA GERAL FINAL HOMOLOGADA - ${turma.classe} (${turma.nome})`;

  const subtitulo = ehConsolidada
    ? `Ano Lectivo: ${anoItem} | Turmas: ${turmasDesc} | Disciplinas: ${discs.length} | Escala: 0-${escalaInfo.escalaMaxima} (Aprov. >= ${notaAprov})`
    : `Ano Lectivo: ${anoItem} | Turno: ${turma.turno || '-'} | Sala: ${turma.sala || '-'} | Disciplinas: ${discs.length} | Escala: 0-${escalaInfo.escalaMaxima} (Aprov. >= ${notaAprov})`;

  return {
    titulo,
    subtitulo,
    disciplinaLegenda: formatarLegendaDisciplinas(discs),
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
    statsDisciplinas: computeDisciplineStats(discs, matrizNotas, notaAprov),
    notaAprovacao: notaAprov
  };
}

/**
 * Gera e descarrega um ÚNICO ficheiro PDF (A4 Paisagem, vetorial e rápido)
 * com insígnia oficial, legenda completa das disciplinas, sem repetir cabeçalho
 * em folhas de continuação e com quadro de estatística consolidada por disciplina.
 */
export async function exportarPautasLotePdf(
  params: PautasLotePdfParams
): Promise<{ totalPautas: number; totalPaginas: number; nomeFicheiro: string }> {
  const { escola, anoLectivo, modo, trimestre = '1', itens, nomeDiretor, nomeSubdiretor, nomeArquivoBase } = params;
  const insigniaPng = await carregarInsigniaPngDataUrl();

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
          : modo === 'consolidada_classe'
            ? `PAUTAS CONSOLIDADAS POR CLASSE (${trimestre === 'anual' ? 'ANUAL' : `${trimestre}o TRIMESTRE`})`
            : trimestre === 'anual'
              ? 'PAUTAS ANUAIS POR DISCIPLINA'
              : `PAUTAS POR DISCIPLINA (${trimestre}o TRIMESTRE)`;

    let y = drawBanner(
      pdf,
      escola,
      `INDICE CONSOLIDADO - ${modoLabel}`,
      `Ano Lectivo: ${anoLectivo || escola.anoLectivoActivo || '-'} | Total de Pautas: ${computedTables.length} | Data: ${new Date().toLocaleDateString('pt-AO')}`,
      pageW,
      marginX,
      insigniaPng
    );

    const idxCols: TableColumnDef[] = [
      { label: 'No', width: 9 },
      { label: 'Classe', width: 18 },
      { label: 'Turma(s)', width: 28 },
      { label: 'Disciplina(s)', width: 82, align: 'left' },
      { label: 'Turno', width: 20 },
      { label: 'Matr.', width: 16 },
      { label: 'Aval.', width: 16 },
      { label: 'Aprov.', width: 16 },
      { label: '% Aprov.', width: 20 },
      { label: 'Rec.', width: 15 },
      { label: 'Repr.', width: 16 },
      { label: 'Media', width: usableW - (9 + 18 + 28 + 82 + 20 + 16 + 16 + 16 + 20 + 15 + 16) }
    ];

    const rowH = 6.2;
    drawTableHeader(pdf, idxCols, marginX, y, rowH, 7.0);
    y += rowH;

    let tMat = 0, tAval = 0, tApr = 0, tRec = 0, tRep = 0;
    computedTables.forEach(({ item, table }, idx) => {
      if (y + rowH > bottomLimit) {
        pdf.addPage();
        y = drawContinuationBar(pdf, `INDICE CONSOLIDADO - ${modoLabel}`, pageW, marginX);
        drawTableHeader(pdf, idxCols, marginX, y, rowH, 7.0);
        y += rowH;
      }
      const s = table.stats;
      tMat += s.matriculados;
      tAval += s.avaliados;
      tApr += s.aprovados;
      tRec += s.recurso;
      tRep += s.reprovados;
      const pct = s.avaliados > 0 ? `${Math.round((s.aprovados / s.avaliados) * 100)}%` : '0%';
      const discTexto =
        modo === 'disciplina'
          ? (item.disciplina?.nome || 'Disciplina')
          : item.disciplinas.length > 0
            ? `${item.disciplinas.length}: ${item.disciplinas.map(d => shortDiscHeader(d) + ' (' + d.nome + ')').join(', ')}`
            : 'Sem disciplinas';
      const turmaTexto =
        modo === 'consolidada_classe' && item.turmasDaClasse && item.turmasDaClasse.length > 0
          ? item.turmasDaClasse.map(t => t.nome).join(', ')
          : (item.turma.nome || '-');
      const vals = [
        String(idx + 1),
        item.classeConsolidada || item.turma.classe || '-',
        turmaTexto,
        discTexto,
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
      pdf.setFontSize(6.6);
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
    pdf.setFontSize(7.0);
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
    const headerFont = isDense ? 5.6 : 6.7;
    const bodyFont = isDense ? 5.8 : 6.7;
    const headerH = isDense ? 6.0 : 6.5;
    const rowH = isDense ? 5.0 : 5.6;

    // Cabeçalho completo com insígnia e legenda das disciplinas apenas na 1.ª folha da pauta
    let y = drawBanner(
      pdf,
      escola,
      table.titulo,
      table.subtitulo,
      pageW,
      marginX,
      insigniaPng,
      table.disciplinaLegenda
    );
    drawTableHeader(pdf, table.columns, marginX, y, headerH, headerFont);
    y += headerH;

    if (table.rows.length === 0) {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text('Sem estudantes matriculados nesta selecao.', pageW / 2, y + 8, { align: 'center' });
      y += 14;
    } else {
      table.rows.forEach((rowVals, rIdx) => {
        if (y + rowH > bottomLimit) {
          // Folha de continuação: SEM repetir cabeçalho institucional nem insígnia
          pdf.addPage();
          y = drawContinuationBar(pdf, table.titulo, pageW, marginX);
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

    // Bloco resumo estatístico global
    const s = table.stats;
    if (y + 13 > bottomLimit) {
      pdf.addPage();
      y = drawContinuationBar(pdf, `${table.titulo} (Resumo)`, pageW, marginX);
    }
    y += 3.2;
    const pctApr = s.avaliados > 0 ? Math.round((s.aprovados / s.avaliados) * 100) : 0;
    const pctRep = s.avaliados > 0 ? Math.round(((s.reprovados + s.recurso) / s.avaliados) * 100) : 0;
    pdf.setFillColor(241, 245, 249);
    pdf.setDrawColor(148, 163, 184);
    pdf.setLineWidth(0.2);
    pdf.rect(marginX, y, usableW, 6.8, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.0);
    pdf.setTextColor(15, 23, 42);
    pdf.text(
      `Resumo Geral: Matriculados: ${s.matriculados}  |  Avaliados: ${s.avaliados}  |  Aprovados: ${s.aprovados} (${pctApr}%)  |  Recurso: ${s.recurso}  |  Reprovados: ${s.reprovados} (${pctRep}%)  |  Media Geral: ${s.mediaTurma}`,
      pageW / 2,
      y + 4.5,
      { align: 'center' }
    );
    y += 7.2;

    // Quadro de Estatística Consolidada por Disciplina (pautas gerais, trimestrais e consolidadas por classe)
    if (table.statsDisciplinas && table.statsDisciplinas.length > 0) {
      y = drawDisciplineStatsTable(
        pdf,
        table.statsDisciplinas,
        table.titulo,
        marginX,
        usableW,
        pageW,
        bottomLimit,
        y
      );
    }

    // Linhas de assinatura
    if (y + 18 > bottomLimit) {
      pdf.addPage();
      y = drawContinuationBar(pdf, `${table.titulo} (Assinaturas)`, pageW, marginX);
    }
    y += 12;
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
        : modo === 'consolidada_classe'
          ? `Consolidada_Classe_${trimestre === 'anual' ? 'Anual' : `${trimestre}T`}`
          : trimestre === 'anual'
            ? 'Disciplinas_Anual'
            : `Disciplinas_${trimestre}T`;
  const baseName = nomeArquivoBase || `Pautas_Lote_${sufixoModo}_${sanitizeFilename(escola.sigla || escola.nomeOficial || 'Escola')}_${sanitizeFilename(anoLectivo)}`;
  const nomeFicheiro = baseName.endsWith('.pdf') ? baseName : `${baseName}.pdf`;
  pdf.save(nomeFicheiro);

  return { totalPautas: computedTables.length, totalPaginas, nomeFicheiro };
}
