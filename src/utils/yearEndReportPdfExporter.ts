import jsPDF from 'jspdf';
import { RelatorioEncerramentoAno, RelatorioEncerramentoSecao } from '../types';

export type ChaveSecaoEncerramento =
  | 'diretorGeral'
  | 'subdiretorPedagogico'
  | 'subdiretorAdministrativo'
  | 'secretaria'
  | 'completo';

function drawTwoPassHeader(
  pdf: jsPDF,
  xStart: number,
  y: number,
  rowH: number,
  colWidths: number[],
  labels: string[]
) {
  let cx = xStart;
  pdf.setFillColor(30, 41, 59);
  pdf.setDrawColor(51, 65, 85);
  pdf.setLineWidth(0.2);
  colWidths.forEach((w) => {
    pdf.rect(cx, y, w, rowH, 'FD');
    cx += w;
  });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.setTextColor(255, 255, 255);
  cx = xStart;
  colWidths.forEach((w, idx) => {
    pdf.text(labels[idx] || '', cx + 2, y + rowH / 2 + 1.2);
    cx += w;
  });

  pdf.setTextColor(15, 23, 42);
}

export function exportarRelatorioEncerramentoPdf(
  relatorio: RelatorioEncerramentoAno,
  secaoChave: ChaveSecaoEncerramento,
  insigniaUrl?: string
): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const marginX = 14;
  const usableW = pageW - marginX * 2;
  const bottomLimit = pageH - 18;
  let y = 14;

  const drawContinuation = (tituloAtual: string) => {
    pdf.setFillColor(241, 245, 249);
    pdf.rect(marginX, 8, usableW, 6.5, 'F');
    pdf.setDrawColor(203, 213, 225);
    pdf.rect(marginX, 8, usableW, 6.5, 'S');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7);
    pdf.setTextColor(30, 41, 59);
    pdf.text(
      `Continuação — ${tituloAtual} | ${relatorio.escolaNome} | Ano Lectivo ${relatorio.anoLectivo}`,
      marginX + 2.5,
      12.3
    );
    y = 18;
  };

  const ensureSpace = (needed: number, tituloAtual: string) => {
    if (y + needed > bottomLimit) {
      pdf.addPage();
      drawContinuation(tituloAtual);
    }
  };

  const renderSecao = (secao: RelatorioEncerramentoSecao, primeiraDaPagina: boolean) => {
    if (!primeiraDaPagina) {
      pdf.addPage();
      y = 14;
    }

    if (insigniaUrl && insigniaUrl.startsWith('data:image')) {
      try {
        const fmt = insigniaUrl.includes('image/png') ? 'PNG' : 'JPEG';
        pdf.addImage(insigniaUrl, fmt, pageW / 2 - 7, y - 1, 14, 14);
        y += 14.5;
      } catch {}
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text('REPÚBLICA DE ANGOLA', pageW / 2, y, { align: 'center' });
    y += 3.8;
    pdf.setFontSize(8);
    pdf.text('MINISTÉRIO DA EDUCAÇÃO', pageW / 2, y, { align: 'center' });
    y += 4.2;
    pdf.setFontSize(10);
    pdf.text((relatorio.escolaNome || 'ESCOLA').toUpperCase(), pageW / 2, y, { align: 'center' });
    y += 5;

    pdf.setFillColor(15, 23, 42);
    pdf.rect(marginX, y, usableW, 8, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(9.5);
    pdf.text(secao.titulo.toUpperCase(), pageW / 2, y + 5.2, { align: 'center' });
    pdf.setTextColor(15, 23, 42);
    y += 11.5;

    // Metadata line
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(203, 213, 225);
    pdf.rect(marginX, y, usableW, 8.5, 'FD');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.6);
    pdf.text(`Ano Lectivo Encerrado: ${relatorio.anoLectivo}`, marginX + 3, y + 5.3);
    pdf.text(
      `Encerrado por: ${relatorio.encerradoPorNome}  |  ${new Date(relatorio.dataEncerramento).toLocaleDateString('pt-AO')}`,
      pageW - marginX - 3,
      y + 5.3,
      { align: 'right' }
    );
    y += 12.5;

    // Resumo Executivo
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.2);
    pdf.text('1. RESUMO EXECUTIVO', marginX, y);
    y += 4.2;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    const resumoLines = pdf.splitTextToSize(secao.resumoExecutivo, usableW);
    pdf.text(resumoLines, marginX, y);
    y += resumoLines.length * 4 + 4;

    // Indicadores KPI (grade 3x2)
    ensureSpace(32, secao.titulo);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.2);
    pdf.text('2. INDICADORES PRINCIPAIS', marginX, y);
    y += 3.5;

    const cols = 3;
    const gap = 3;
    const cardW = (usableW - gap * (cols - 1)) / cols;
    const cardH = 12.5;
    secao.indicadores.forEach((ind, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const kx = marginX + col * (cardW + gap);
      const ky = y + row * (cardH + gap);
      pdf.setFillColor(241, 245, 249);
      pdf.setDrawColor(203, 213, 225);
      pdf.rect(kx, ky, cardW, cardH, 'FD');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.4);
      pdf.setTextColor(71, 85, 105);
      pdf.text(ind.label.toUpperCase(), kx + cardW / 2, ky + 4.3, { align: 'center' });
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text(ind.valor, kx + cardW / 2, ky + 9.8, { align: 'center' });
    });
    const numRows = Math.ceil(secao.indicadores.length / cols);
    y += numRows * (cardH + gap) + 4;

    // Tabelas
    (secao.tabelas || []).forEach((tab, tIdx) => {
      ensureSpace(20, secao.titulo);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.2);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${3 + tIdx}. ${tab.titulo.toUpperCase()}`, marginX, y);
      y += 3.5;

      const colCount = Math.max(1, tab.colunas.length);
      const firstW = usableW * 0.34;
      const restW = colCount > 1 ? (usableW - firstW) / (colCount - 1) : 0;
      const colWidths = tab.colunas.map((_, i) => (i === 0 ? firstW : restW));

      drawTwoPassHeader(pdf, marginX, y, 7, colWidths, tab.colunas);
      y += 7;

      tab.linhas.forEach((linha, rIdx) => {
        ensureSpace(6.2, secao.titulo);
        if (y === 18) {
          drawTwoPassHeader(pdf, marginX, y, 7, colWidths, tab.colunas);
          y += 7;
        }
        if (rIdx % 2 === 1) {
          pdf.setFillColor(248, 250, 252);
          pdf.rect(marginX, y, usableW, 5.8, 'F');
        }
        pdf.setDrawColor(226, 232, 240);
        pdf.rect(marginX, y, usableW, 5.8, 'S');
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.9);
        pdf.setTextColor(15, 23, 42);
        let cx = marginX;
        colWidths.forEach((w, cIdx) => {
          pdf.text(String(linha[cIdx] ?? '—').slice(0, 32), cx + 2, y + 3.9);
          cx += w;
        });
        y += 5.8;
      });
      y += 5;
    });

    // Observações e Recomendações
    ensureSpace(22, secao.titulo);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.2);
    pdf.setTextColor(15, 23, 42);
    pdf.text('OBSERVAÇÕES FINAIS', marginX, y);
    y += 4;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.6);
    secao.observacoes.forEach((obs) => {
      const lines = pdf.splitTextToSize(`• ${obs}`, usableW - 2);
      ensureSpace(lines.length * 3.8 + 2, secao.titulo);
      pdf.text(lines, marginX + 1.5, y);
      y += lines.length * 3.8 + 1;
    });

    y += 3;
    ensureSpace(18, secao.titulo);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.2);
    pdf.text('RECOMENDAÇÕES PARA O PRÓXIMO ANO LECTIVO', marginX, y);
    y += 4;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.6);
    secao.recomendacoes.forEach((rec) => {
      const lines = pdf.splitTextToSize(`• ${rec}`, usableW - 2);
      ensureSpace(lines.length * 3.8 + 2, secao.titulo);
      pdf.text(lines, marginX + 1.5, y);
      y += lines.length * 3.8 + 1;
    });

    // Assinatura
    ensureSpace(26, secao.titulo);
    y += 10;
    const cargoLabel =
      secao.responsavelCargo === 'DiretorGeral'
        ? 'O(A) Diretor(a) Geral da Escola'
        : secao.responsavelCargo === 'SubdiretorPedagogico'
          ? 'O(A) Subdiretor(a) Pedagógico(a)'
          : secao.responsavelCargo === 'SubdiretorAdministrativo'
            ? 'O(A) Subdiretor(a) Administrativo(a)'
            : 'O(A) Chefe de Secretaria';
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.8);
    pdf.text(cargoLabel, pageW / 2, y, { align: 'center' });
    pdf.setDrawColor(51, 65, 85);
    pdf.line(pageW / 2 - 42, y + 10, pageW / 2 + 42, y + 10);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.text(`${relatorio.escolaNome} — Ano Lectivo ${relatorio.anoLectivo}`, pageW / 2, y + 14.5, { align: 'center' });
  };

  if (secaoChave === 'completo') {
    renderSecao(relatorio.secoes.diretorGeral, true);
    renderSecao(relatorio.secoes.subdiretorPedagogico, false);
    renderSecao(relatorio.secoes.subdiretorAdministrativo, false);
    renderSecao(relatorio.secoes.secretaria, false);
  } else {
    renderSecao(relatorio.secoes[secaoChave], true);
  }

  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`${(relatorio.escolaNome || 'ESCOLA').toUpperCase()} • Relatório Oficial de Encerramento do Ano Lectivo ${relatorio.anoLectivo}`, marginX, pageH - 8);
    pdf.text(`Página ${p} de ${totalPages}`, pageW - marginX, pageH - 8, { align: 'right' });
  }

  const safeAno = relatorio.anoLectivo.replace(/[^a-zA-Z0-9_-]+/g, '_');
  pdf.save(`Relatorio_Encerramento_${safeAno}_${secaoChave}.pdf`);
}
