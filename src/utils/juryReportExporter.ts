import jsPDF from 'jspdf';
import { ComissaoJuri, Escola, AcaoJuriLog } from '../types';
import { AnaliseAlunoJuri } from '../services/juryEngine';

export type ModoRelatorioJuri = 'sintese' | 'detalhado';

export interface ExportarRelatorioJuriOptions {
  comissao: ComissaoJuri;
  escola: Escola;
  analises: AnaliseAlunoJuri[];
  modo: ModoRelatorioJuri;
  insigniaUrl?: string;
}

/**
 * Desenha cabeçalho de tabela em DUAS PASSAGENS no jsPDF para evitar que
 * setTextColor(255,255,255) (que emite `1. g`) sobrescreva a cor de preenchimento `rg`
 * das células seguintes.
 */
function drawTwoPassTableHeader(
  pdf: jsPDF,
  xStart: number,
  y: number,
  rowH: number,
  cols: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }>
) {
  let cx = xStart;
  pdf.setFillColor(30, 41, 59); // #1e293b
  pdf.setDrawColor(51, 65, 85); // #334155
  pdf.setLineWidth(0.2);
  cols.forEach((col) => {
    pdf.rect(cx, y, col.width, rowH, 'FD');
    cx += col.width;
  });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.setTextColor(255, 255, 255);
  cx = xStart;
  cols.forEach((col) => {
    const tx =
      col.align === 'center'
        ? cx + col.width / 2
        : col.align === 'right'
          ? cx + col.width - 1.8
          : cx + 1.8;
    pdf.text(col.label, tx, y + rowH / 2 + 1.2, { align: col.align || 'left' });
    cx += col.width;
  });

  pdf.setTextColor(15, 23, 42);
}

export function exportarRelatorioJuriPdf(opts: ExportarRelatorioJuriOptions): void {
  const { comissao, escola, analises, modo, insigniaUrl } = opts;
  const pdf = new jsPDF({
    orientation: modo === 'detalhado' ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const marginX = 12;
  const usableW = pageW - marginX * 2;
  const bottomLimit = pageH - 16;
  let y = 14;

  const tituloModo = modo === 'sintese' ? 'RELATÓRIO SÍNTESE DE JÚRI' : 'RELATÓRIO DETALHADO DE AÇÕES E DELIBERAÇÕES DO JÚRI';
  const dataHoje = new Date().toLocaleString('pt-AO');

  const drawContinuationBar = () => {
    pdf.setFillColor(241, 245, 249);
    pdf.rect(marginX, 8, usableW, 6.5, 'F');
    pdf.setDrawColor(203, 213, 225);
    pdf.rect(marginX, 8, usableW, 6.5, 'S');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.2);
    pdf.setTextColor(30, 41, 59);
    pdf.text(
      `Continuação — ${tituloModo} | ${comissao.nomeJuri} | ${comissao.classe} ${comissao.curso ? `• ${comissao.curso}` : ''} | Ano ${comissao.anoLectivo}`,
      marginX + 2.5,
      12.3
    );
    y = 18;
  };

  const ensureSpace = (needed: number, onNewPage?: () => void) => {
    if (y + needed > bottomLimit) {
      pdf.addPage();
      drawContinuationBar();
      if (onNewPage) onNewPage();
    }
  };

  // Cabeçalho Oficial (somente na página 1)
  if (insigniaUrl && insigniaUrl.startsWith('data:image')) {
    try {
      const fmt = insigniaUrl.includes('image/png') ? 'PNG' : 'JPEG';
      pdf.addImage(insigniaUrl, fmt, pageW / 2 - 7, y - 2, 14, 14);
      y += 14;
    } catch {
      // ignora se imagem inválida
    }
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text('REPÚBLICA DE ANGOLA', pageW / 2, y, { align: 'center' });
  y += 4;
  pdf.setFontSize(8);
  pdf.text('MINISTÉRIO DA EDUCAÇÃO', pageW / 2, y, { align: 'center' });
  y += 4.2;
  pdf.setFontSize(10);
  pdf.text((escola.nomeOficial || 'ESCOLA').toUpperCase(), pageW / 2, y, { align: 'center' });
  y += 5;

  pdf.setFillColor(15, 23, 42);
  pdf.rect(marginX, y, usableW, 7.5, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(9.2);
  pdf.text(tituloModo, pageW / 2, y + 5, { align: 'center' });
  pdf.setTextColor(15, 23, 42);
  y += 11;

  // Bloco de identificação do Júri
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(203, 213, 225);
  pdf.rect(marginX, y, usableW, 13, 'FD');
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.6);
  pdf.text(`Comissão: ${comissao.nomeJuri} (${comissao.numeroSessao || 'Sessão Oficial'})`, marginX + 3, y + 4.5);
  pdf.text(`Classe: ${comissao.classe || '—'}   |   Curso: ${comissao.curso || 'Geral'}   |   Ano Lectivo: ${comissao.anoLectivo}`, marginX + 3, y + 9.2);
  pdf.text(`Período: ${comissao.periodo || 'IIIº Trimestre'}   |   Data: ${dataHoje}`, pageW - marginX - 3, y + 4.5, { align: 'right' });
  pdf.text(`Estado: ${comissao.estado || 'Em Análise'}`, pageW - marginX - 3, y + 9.2, { align: 'right' });
  y += 17;

  // KPIs consolidados
  let aprovados = 0;
  let reprovados = 0;
  let recurso = 0;
  let pendentes = 0;
  let totalNotasAjustadas = 0;
  let alunosBeneficiadosRegra = 0;
  let alunosAjusteProporcional = 0;

  analises.forEach((a) => {
    const delib = comissao.deliberacoes?.[a.aluno.id];
    if (delib?.decisao === 'Aprovar') aprovados++;
    else if (delib?.decisao === 'Nao_Aprovar') reprovados++;
    else if (delib?.decisao === 'Recurso' || delib?.decisao === 'Reavaliar') recurso++;
    else pendentes++;
    const nAlts = delib?.notasAlteradas || [];
    totalNotasAjustadas += nAlts.length;
    if (nAlts.some((n) => n.tipoAjuste === 'REGRA_APROVACAO')) alunosBeneficiadosRegra++;
    if (nAlts.some((n) => n.tipoAjuste === 'AJUSTE_PROPORCIONAL_JUSTICA')) alunosAjusteProporcional++;
  });

  const kpis = [
    { label: 'Total Estudantes', value: String(analises.length) },
    { label: 'Aprovados', value: String(aprovados) },
    { label: 'Recurso', value: String(recurso) },
    { label: 'Não Aprovados', value: String(reprovados) },
    { label: 'Benef. Regra', value: String(alunosBeneficiadosRegra) },
    { label: 'Ajuste Proporcional', value: String(alunosAjusteProporcional) }
  ];
  const cardW = (usableW - 5 * 2) / 6;
  kpis.forEach((kpi, idx) => {
    const kx = marginX + idx * (cardW + 2);
    pdf.setFillColor(241, 245, 249);
    pdf.setDrawColor(203, 213, 225);
    pdf.rect(kx, y, cardW, 11.5, 'FD');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.2);
    pdf.setTextColor(71, 85, 105);
    pdf.text(kpi.label.toUpperCase(), kx + cardW / 2, y + 4.2, { align: 'center' });
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(kpi.value, kx + cardW / 2, y + 9.2, { align: 'center' });
  });
  y += 16;

  // Tabela 1: Regras e Critérios Aplicados
  const historico: AcaoJuriLog[] = Array.isArray(comissao.historicoAcoes) ? comissao.historicoAcoes : [];
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(`1. HISTÓRICO DE AÇÕES & REGRAS APLICADAS (${historico.length} registo(s))`, marginX, y);
  y += 3.5;

  const colsAcoes = modo === 'detalhado'
    ? [
        { label: 'Data / Hora', width: 32 },
        { label: 'Responsável', width: 42 },
        { label: 'Regra / Ação', width: 72 },
        { label: 'Bónus', width: 18, align: 'center' as const },
        { label: 'Prop.', width: 16, align: 'center' as const },
        { label: 'Benef.', width: 16, align: 'center' as const },
        { label: 'Notas Alt.', width: 18, align: 'center' as const },
        { label: 'Resumo', width: usableW - 214 }
      ]
    : [
        { label: 'Data / Hora', width: 28 },
        { label: 'Regra / Ação', width: 58 },
        { label: 'Benef.', width: 16, align: 'center' as const },
        { label: 'Prop.', width: 16, align: 'center' as const },
        { label: 'Notas', width: 16, align: 'center' as const },
        { label: 'Resumo', width: usableW - 134 }
      ];

  drawTwoPassTableHeader(pdf, marginX, y, 7, colsAcoes);
  y += 7;

  if (historico.length === 0) {
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(7.4);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Nenhuma execução em lote de regra registada até ao momento.', marginX + 2, y + 4.8);
    y += 8;
  } else {
    historico.forEach((h, idx) => {
      ensureSpace(7, () => drawTwoPassTableHeader(pdf, marginX, y, 7, colsAcoes));
      if (idx % 2 === 1) {
        pdf.setFillColor(248, 250, 252);
        pdf.rect(marginX, y, usableW, 6.2, 'F');
      }
      pdf.setDrawColor(226, 232, 240);
      pdf.rect(marginX, y, usableW, 6.2, 'S');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.6);
      pdf.setTextColor(15, 23, 42);
      const dt = new Date(h.dataHora).toLocaleString('pt-AO', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
      const vals = modo === 'detalhado'
        ? [
            dt,
            (h.usuarioNome || '—').slice(0, 26),
            `${h.criterioCodigo ? `${h.criterioCodigo}: ` : ''}${h.criterioNome}`.slice(0, 44),
            h.bonusAcimaMinima ? `+${h.bonusAcimaMinima}v` : '0v',
            h.ajusteProporcionalAplicado ? 'Sim' : 'Não',
            String(h.totalAlunosBeneficiadosRegra || 0),
            String(h.totalNotasAlteradas || 0),
            (h.resumo || '—').slice(0, 36)
          ]
        : [
            dt,
            `${h.criterioCodigo ? `${h.criterioCodigo}: ` : ''}${h.criterioNome}`.slice(0, 36),
            String(h.totalAlunosBeneficiadosRegra || 0),
            String(h.totalAlunosAjusteProporcional || 0),
            String(h.totalNotasAlteradas || 0),
            (h.resumo || '—').slice(0, 32)
          ];
      let cx = marginX;
      colsAcoes.forEach((col, cIdx) => {
        const tx = col.align === 'center' ? cx + col.width / 2 : cx + 1.5;
        pdf.text(vals[cIdx], tx, y + 4.1, { align: col.align || 'left' });
        cx += col.width;
      });
      y += 6.2;
    });
  }

  y += 6;

  // Tabela 2: Em modo DETALHADO inclui todas as alterações individuais Antes → Depois
  if (modo === 'detalhado') {
    const todasAlteracoes: Array<{
      alunoNome: string;
      turmaNome: string;
      disciplinaNome: string;
      notaAnterior: number;
      novaNota: number;
      tipo: string;
      criterio: string;
      motivo: string;
    }> = [];

    analises.forEach((a) => {
      const delib = comissao.deliberacoes?.[a.aluno.id];
      (delib?.notasAlteradas || []).forEach((na) => {
        todasAlteracoes.push({
          alunoNome: a.aluno.nomeCompleto,
          turmaNome: a.turma?.nome || '—',
          disciplinaNome: na.disciplinaNome,
          notaAnterior: na.notaAnterior,
          novaNota: na.novaNota,
          tipo:
            na.tipoAjuste === 'AJUSTE_PROPORCIONAL_JUSTICA'
              ? 'Ajuste Proporcional'
              : na.tipoAjuste === 'REGRA_APROVACAO'
                ? 'Regra de Aprovação'
                : 'Manual',
          criterio: na.criterioCodigo || '—',
          motivo: na.motivo || '—'
        });
      });
    });

    ensureSpace(18);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(`2. RELAÇÃO DETALHADA DE ALTERAÇÕES DE NOTAS (ANTES → DEPOIS) — ${todasAlteracoes.length} registo(s)`, marginX, y);
    y += 3.5;

    const colsDet = [
      { label: 'Estudante', width: 56 },
      { label: 'Turma', width: 24 },
      { label: 'Disciplina', width: 40 },
      { label: 'Antes', width: 16, align: 'center' as const },
      { label: 'Depois', width: 16, align: 'center' as const },
      { label: 'Tipo Ajuste', width: 32 },
      { label: 'Regra', width: 16, align: 'center' as const },
      { label: 'Justificativa / Motivo', width: usableW - 200 }
    ];

    drawTwoPassTableHeader(pdf, marginX, y, 7, colsDet);
    y += 7;

    if (todasAlteracoes.length === 0) {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(7.4);
      pdf.setTextColor(100, 116, 139);
      pdf.text('Nenhuma nota foi alterada pelo júri nesta comissão.', marginX + 2, y + 4.8);
      y += 8;
    } else {
      todasAlteracoes.forEach((al, idx) => {
        ensureSpace(6.5, () => {
          drawTwoPassTableHeader(pdf, marginX, y, 7, colsDet);
          y += 7;
        });
        if (idx % 2 === 1) {
          pdf.setFillColor(248, 250, 252);
          pdf.rect(marginX, y, usableW, 5.8, 'F');
        }
        pdf.setDrawColor(226, 232, 240);
        pdf.rect(marginX, y, usableW, 5.8, 'S');
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.5);
        pdf.setTextColor(15, 23, 42);
        const vals = [
          al.alunoNome.slice(0, 34),
          al.turmaNome.slice(0, 14),
          al.disciplinaNome.slice(0, 24),
          `${al.notaAnterior}v`,
          `${al.novaNota}v`,
          al.tipo,
          al.criterio,
          al.motivo.slice(0, 46)
        ];
        let cx = marginX;
        colsDet.forEach((col, cIdx) => {
          const tx = col.align === 'center' ? cx + col.width / 2 : cx + 1.5;
          if (cIdx === 4) pdf.setFont('helvetica', 'bold');
          else pdf.setFont('helvetica', 'normal');
          pdf.text(vals[cIdx], tx, y + 3.9, { align: col.align || 'left' });
          cx += col.width;
        });
        y += 5.8;
      });
    }
    y += 6;
  }

  // Tabela Resumo de Decisões por Estudante
  ensureSpace(18);
  const secNum = modo === 'detalhado' ? '3' : '2';
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(`${secNum}. QUADRO FINAL DE DELIBERAÇÕES (${analises.length} estudantes • ${pendentes} pendente(s))`, marginX, y);
  y += 3.5;

  const colsAl = [
    { label: 'Nº', width: 9, align: 'center' as const },
    { label: 'Estudante', width: modo === 'detalhado' ? 70 : 62 },
    { label: 'Turma', width: 24 },
    { label: 'Média', width: 16, align: 'center' as const },
    { label: 'Pos/Neg', width: 18, align: 'center' as const },
    { label: 'Alt.', width: 12, align: 'center' as const },
    { label: 'Decisão Final', width: usableW - (modo === 'detalhado' ? 149 : 141) }
  ];

  drawTwoPassTableHeader(pdf, marginX, y, 7, colsAl);
  y += 7;

  analises.forEach((a, idx) => {
    ensureSpace(6, () => {
      drawTwoPassTableHeader(pdf, marginX, y, 7, colsAl);
      y += 7;
    });
    if (idx % 2 === 1) {
      pdf.setFillColor(248, 250, 252);
      pdf.rect(marginX, y, usableW, 5.6, 'F');
    }
    pdf.setDrawColor(226, 232, 240);
    pdf.rect(marginX, y, usableW, 5.6, 'S');
    const delib = comissao.deliberacoes?.[a.aluno.id];
    const dec = delib?.decisao === 'Aprovar'
      ? 'Aprovado'
      : delib?.decisao === 'Nao_Aprovar'
        ? 'Não Aprovado'
        : delib?.decisao === 'Recurso'
          ? 'Recurso'
          : delib?.decisao || 'Pendente';
    const vals = [
      String(idx + 1),
      a.aluno.nomeCompleto.slice(0, 38),
      (a.turma?.nome || '—').slice(0, 14),
      `${a.dados.mediaGeral.toFixed(1)}v`,
      `${a.dados.disciplinasPositivas}/${a.dados.disciplinasNegativas}`,
      String(delib?.notasAlteradas?.length || 0),
      dec
    ];
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.6);
    pdf.setTextColor(15, 23, 42);
    let cx = marginX;
    colsAl.forEach((col, cIdx) => {
      const tx = col.align === 'center' ? cx + col.width / 2 : cx + 1.5;
      pdf.text(vals[cIdx], tx, y + 3.8, { align: col.align || 'left' });
      cx += col.width;
    });
    y += 5.6;
  });

  // Assinaturas
  ensureSpace(24);
  y += 12;
  const sigW = usableW / 3 - 6;
  const presidente = comissao.membros?.find((m) => m.funcao === 'Presidente')?.nome || 'Presidente do Júri';
  const secretario = comissao.membros?.find((m) => m.funcao === 'Secretario')?.nome || 'Secretário do Júri';
  const diretor = escola.diretorGeralNome || 'Diretor(a) Geral';

  [
    { cargo: 'O Presidente da Comissão', nome: presidente },
    { cargo: 'O(A) Secretário(a) do Júri', nome: secretario },
    { cargo: 'Homologação — A Direção', nome: diretor }
  ].forEach((s, i) => {
    const sx = marginX + i * (sigW + 9);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.4);
    pdf.setTextColor(15, 23, 42);
    pdf.text(s.cargo, sx + sigW / 2, y, { align: 'center' });
    pdf.setDrawColor(51, 65, 85);
    pdf.line(sx + 4, y + 8, sx + sigW - 4, y + 8);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.text(s.nome, sx + sigW / 2, y + 12, { align: 'center' });
  });

  // Rodapé de paginação
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(
      `${escola.nomeOficial || escola.nome || 'Escola'} • Total de notas ajustadas pelo júri: ${totalNotasAjustadas}`,
      marginX,
      pageH - 7
    );
    pdf.text(`Página ${p} de ${totalPages}`, pageW - marginX, pageH - 7, { align: 'right' });
  }

  const safeName = `${comissao.nomeJuri || 'Juri'}_${comissao.classe || ''}_${modo}`.replace(/[^a-zA-Z0-9_-]+/g, '_');
  pdf.save(`Relatorio_Juri_${safeName}.pdf`);
}

export interface LinhaPautaExamePdf {
  numero: number;
  nomeCompleto: string;
  turmaNome: string;
  mac: string;
  npp: string;
  npt: string;
  mt1: string;
  mt2: string;
  mt3: string;
  mf: string;
  exame: string;
  recurso: string;
  exameEspecial: string;
  cf: string;
  situacao: string;
}

export interface ExportarPautaExamesDisciplinaOptions {
  comissao: ComissaoJuri;
  escola: Escola;
  disciplinaNome: string;
  linhas: LinhaPautaExamePdf[];
  ehClasseFinal: boolean;
  notaMinima: number;
  insigniaUrl?: string;
}

export function exportarPautaExamesDisciplinaPdf(opts: ExportarPautaExamesDisciplinaOptions): void {
  const { comissao, escola, disciplinaNome, linhas, ehClasseFinal, notaMinima, insigniaUrl } = opts;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const marginX = 10;
  const usableW = pageW - marginX * 2; // 277mm
  const bottomLimit = pageH - 18;
  let y = 12;

  const cols: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }> = [
    { label: 'Nº', width: 9, align: 'center' },
    { label: 'Nome Completo do Estudante', width: 68, align: 'left' },
    { label: 'Turma', width: 20, align: 'center' },
    { label: 'MAC', width: 13, align: 'center' },
    { label: 'NPP', width: 13, align: 'center' },
    { label: 'NPT', width: 13, align: 'center' },
    { label: 'MT1', width: 13, align: 'center' },
    { label: 'MT2', width: 13, align: 'center' },
    { label: 'MT3', width: 13, align: 'center' },
    { label: 'MF', width: 14, align: 'center' },
    { label: 'Exame', width: 16, align: 'center' },
    { label: 'Recurso', width: 16, align: 'center' },
    { label: 'Especial', width: 16, align: 'center' },
    { label: 'CF', width: 14, align: 'center' },
    { label: 'Situação', width: usableW - 251, align: 'center' }
  ];

  // Cabeçalho Oficial (somente na página 1)
  if (insigniaUrl && insigniaUrl.startsWith('data:image')) {
    try {
      const fmt = insigniaUrl.includes('image/png') ? 'PNG' : 'JPEG';
      pdf.addImage(insigniaUrl, fmt, pageW / 2 - 6.5, y - 2, 13, 13);
      y += 13;
    } catch {
      // ignora se imagem inválida
    }
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.2);
  pdf.setTextColor(15, 23, 42);
  pdf.text('REPÚBLICA DE ANGOLA • MINISTÉRIO DA EDUCAÇÃO', pageW / 2, y, { align: 'center' });
  y += 4;
  pdf.setFontSize(9.5);
  pdf.text((escola.nomeOficial || 'ESCOLA').toUpperCase(), pageW / 2, y, { align: 'center' });
  y += 5;

  pdf.setFillColor(15, 23, 42);
  pdf.rect(marginX, y, usableW, 7.5, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(255, 255, 255);
  pdf.text(
    `PAUTA DE ${ehClasseFinal ? 'EXAMES, RECURSO E EXAME ESPECIAL' : 'DISCIPLINA (COMISSÃO DE JÚRI)'} — ${disciplinaNome.toUpperCase()}`,
    pageW / 2,
    y + 5.1,
    { align: 'center' }
  );
  y += 10;

  pdf.setTextColor(51, 65, 85);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.text(
    `Comissão: ${comissao.nomeJuri}   |   Classe: ${comissao.classe}${comissao.curso ? ` • ${comissao.curso}` : ''}   |   Ano Lectivo: ${comissao.anoLectivo}   |   Nota Mínima: ${notaMinima}`,
    marginX,
    y
  );
  pdf.text(`Data: ${new Date().toLocaleDateString('pt-AO')}`, pageW - marginX, y, { align: 'right' });
  y += 4;

  const drawCont = () => {
    pdf.setFillColor(241, 245, 249);
    pdf.rect(marginX, 8, usableW, 6.2, 'F');
    pdf.setDrawColor(203, 213, 225);
    pdf.rect(marginX, 8, usableW, 6.2, 'S');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.2);
    pdf.setTextColor(30, 41, 59);
    pdf.text(
      `Continuação — Pauta de Exames: ${disciplinaNome} | ${comissao.classe} | Ano ${comissao.anoLectivo}`,
      marginX + 2.5,
      12.1
    );
    y = 16;
    drawTwoPassTableHeader(pdf, marginX, y, 7, cols);
    y += 7;
  };

  drawTwoPassTableHeader(pdf, marginX, y, 7, cols);
  y += 7;

  const rowH = 6.2;
  linhas.forEach((l, idx) => {
    if (y + rowH > bottomLimit) {
      pdf.addPage();
      drawCont();
    }
    const vals = [
      String(l.numero),
      l.nomeCompleto,
      l.turmaNome,
      l.mac,
      l.npp,
      l.npt,
      l.mt1,
      l.mt2,
      l.mt3,
      l.mf,
      l.exame,
      l.recurso,
      l.exameEspecial,
      l.cf,
      l.situacao
    ];

    pdf.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.15);
    let cx = marginX;
    cols.forEach((c) => {
      pdf.rect(cx, y, c.width, rowH, 'FD');
      cx += c.width;
    });

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.9);
    cx = marginX;
    cols.forEach((c, ci) => {
      const txt = String(vals[ci] ?? '—');
      if (ci === 14) {
        if (txt === 'Aprovado') pdf.setTextColor(5, 150, 105);
        else if (txt === 'Recurso' || txt === 'Especial') pdf.setTextColor(217, 119, 6);
        else pdf.setTextColor(225, 29, 72);
        pdf.setFont('helvetica', 'bold');
      } else if (ci === 13 || ci === 10 || ci === 11 || ci === 12) {
        pdf.setTextColor(15, 23, 42);
        pdf.setFont('helvetica', 'bold');
      } else {
        pdf.setTextColor(30, 41, 59);
        pdf.setFont('helvetica', 'normal');
      }
      const tx =
        c.align === 'center'
          ? cx + c.width / 2
          : c.align === 'right'
            ? cx + c.width - 1.5
            : cx + 1.5;
      const clipped = ci === 1 ? txt.slice(0, 39) : txt;
      pdf.text(clipped, tx, y + rowH / 2 + 1.1, { align: c.align || 'left' });
      cx += c.width;
    });

    y += rowH;
  });

  // Assinaturas
  if (y + 20 > pageH - 10) {
    pdf.addPage();
    y = 20;
  } else {
    y += 10;
  }
  const sigW = usableW / 3;
  const sigs = [
    { cargo: 'O Secretário da Comissão', nome: comissao.membros?.find(m => m.funcao === 'Secretario')?.nome || '______________________' },
    { cargo: 'O Presidente do Júri', nome: comissao.membros?.find(m => m.funcao === 'Presidente')?.nome || '______________________' },
    { cargo: 'O Director Geral', nome: escola.diretorGeralNome || '______________________' }
  ];
  sigs.forEach((s, i) => {
    const sx = marginX + i * sigW;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.2);
    pdf.setTextColor(30, 41, 59);
    pdf.text(s.cargo, sx + sigW / 2, y, { align: 'center' });
    pdf.setDrawColor(71, 85, 105);
    pdf.line(sx + 10, y + 8, sx + sigW - 10, y + 8);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.text(s.nome, sx + sigW / 2, y + 12, { align: 'center' });
  });

  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`${escola.nomeOficial || escola.nome || 'Escola'} • Pauta Oficial de Exames — ${disciplinaNome}`, marginX, pageH - 7);
    pdf.text(`Página ${p} de ${totalPages}`, pageW - marginX, pageH - 7, { align: 'right' });
  }

  const safeDisc = disciplinaNome.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeCls = (comissao.classe || '').replace(/[^a-zA-Z0-9_-]+/g, '_');
  pdf.save(`Pauta_Exames_${safeCls}_${safeDisc}.pdf`);
}

