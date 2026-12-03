export type ModoValidadePasseFuncionario = 'anos_letivos' | 'anos_civis' | 'manual';

export interface ResultadoValidadePasse {
  dataValidadeISO: string;
  dataValidadeFormatada: string;
  dataEmissaoFormatada: string;
  rotuloTarja: string;
  rotuloResumo: string;
  anosValidade: number;
}

export function formatarDataPassPt(isoOuTexto?: string): string {
  const s = (isoOuTexto || '').trim();
  if (!s) return '—';
  const matchIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (matchIso) {
    return `${matchIso[3]}/${matchIso[2]}/${matchIso[1]}`;
  }
  return s;
}

export function calcularValidadePasseFuncionario(params: {
  dataEmissaoISO?: string;
  anoLectivoActivo?: string;
  dataFimAnoAtivo?: string;
  validadeAnos?: 1 | 2 | 3 | 4 | 5;
  modoValidade?: ModoValidadePasseFuncionario;
  dataValidadeManual?: string;
}): ResultadoValidadePasse {
  const anosRaw = Number(params.validadeAnos ?? 2);
  const anosValidade = Math.min(5, Math.max(1, Number.isFinite(anosRaw) ? anosRaw : 2));
  const modo = params.modoValidade || 'anos_letivos';

  const hojeIso = new Date().toISOString().split('T')[0];
  const emissaoIso = (params.dataEmissaoISO || hojeIso).trim();
  const emissaoParts = emissaoIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const anoEmissao = emissaoParts ? Number(emissaoParts[1]) : new Date().getFullYear();
  const mesEmissao = emissaoParts ? Number(emissaoParts[2]) : new Date().getMonth() + 1;
  const diaEmissao = emissaoParts ? Number(emissaoParts[3]) : new Date().getDate();

  const pad2 = (n: number) => String(n).padStart(2, '0');

  if (modo === 'manual' && params.dataValidadeManual) {
    const manual = params.dataValidadeManual.trim();
    return {
      dataValidadeISO: manual,
      dataValidadeFormatada: formatarDataPassPt(manual),
      dataEmissaoFormatada: formatarDataPassPt(emissaoIso),
      rotuloTarja: `Válido até ${formatarDataPassPt(manual)}`,
      rotuloResumo: `Personalizada (até ${formatarDataPassPt(manual)})`,
      anosValidade
    };
  }

  if (modo === 'anos_civis') {
    const anoDestino = anoEmissao + anosValidade;
    const ultimoDiaMes = new Date(anoDestino, mesEmissao, 0).getDate();
    const diaSeguro = Math.min(diaEmissao, ultimoDiaMes);
    const valIso = `${anoDestino}-${pad2(mesEmissao)}-${pad2(diaSeguro)}`;
    return {
      dataValidadeISO: valIso,
      dataValidadeFormatada: formatarDataPassPt(valIso),
      dataEmissaoFormatada: formatarDataPassPt(emissaoIso),
      rotuloTarja: `${anosValidade} ${anosValidade === 1 ? 'Ano' : 'Anos'} (${anoEmissao}–${anoDestino})`,
      rotuloResumo: `${anosValidade} ${anosValidade === 1 ? 'Ano Civil' : 'Anos Civis'} • Até ${formatarDataPassPt(valIso)}`,
      anosValidade
    };
  }

  // Modo: anos_letivos (1 a 5 anos letivos)
  const anoLectivoLimpo = (params.anoLectivoActivo || String(anoEmissao)).trim();
  const fimAnoParts = (params.dataFimAnoAtivo || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  const mesFimPadrao = fimAnoParts ? Number(fimAnoParts[2]) : 7;
  const diaFimPadrao = fimAnoParts ? Number(fimAnoParts[3]) : 31;

  const barraMatch = anoLectivoLimpo.match(/^(\d{4})\s*\/\s*(\d{4})/);
  if (barraMatch) {
    const inicioA = Number(barraMatch[1]);
    const inicioB = Number(barraMatch[2]);
    const fimA = inicioA + (anosValidade - 1);
    const fimB = inicioB + (anosValidade - 1);
    const valIso = `${fimB}-${pad2(mesFimPadrao)}-${pad2(diaFimPadrao)}`;
    const span = anosValidade === 1 ? `${inicioA}/${inicioB}` : `${inicioA}/${inicioB} a ${fimA}/${fimB}`;
    return {
      dataValidadeISO: valIso,
      dataValidadeFormatada: formatarDataPassPt(valIso),
      dataEmissaoFormatada: formatarDataPassPt(emissaoIso),
      rotuloTarja: anosValidade === 1 ? `${inicioA}/${inicioB}` : `${span} (${anosValidade} Anos)`,
      rotuloResumo:
        anosValidade === 1
          ? `1 Ano Letivo (${span})`
          : `${anosValidade} Anos Letivos (${span})`,
      anosValidade
    };
  }

  const singleYearMatch = anoLectivoLimpo.match(/(\d{4})/);
  const anoBase = singleYearMatch ? Number(singleYearMatch[1]) : anoEmissao;
  const anoFinal = anoBase + (anosValidade - 1);
  const valIso = `${anoFinal}-${pad2(fimAnoParts ? mesFimPadrao : 12)}-${pad2(fimAnoParts ? diaFimPadrao : 18)}`;
  const span = anosValidade === 1 ? `${anoBase}` : `${anoBase}–${anoFinal}`;

  return {
    dataValidadeISO: valIso,
    dataValidadeFormatada: formatarDataPassPt(valIso),
    dataEmissaoFormatada: formatarDataPassPt(emissaoIso),
    rotuloTarja: anosValidade === 1 ? `${anoBase}` : `${span} (${anosValidade} Anos)`,
    rotuloResumo:
      anosValidade === 1
        ? `1 Ano Letivo (${span})`
        : `${anosValidade} Anos Letivos (${span})`,
    anosValidade
  };
}
