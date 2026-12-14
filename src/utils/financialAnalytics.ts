import {
  Aluno,
  ConfiguracaoFinanceiraEscola,
  DespesaEscolar,
  ItemEmolumentoConfig,
  ReciboPagamento,
  TransacaoFinanceira,
  Turma
} from '../types';

export interface MovimentoReceitaNormalizado {
  id: string;
  numeroRecibo: string;
  alunoId: string;
  tipo: string;
  mesReferencia?: string;
  anoLectivo?: string;
  valorKz: number;
  dataHora?: string;
  atualizadoEm?: string;
}

export interface PontoEvolucaoFinanceira {
  chave: string; // YYYY-MM
  mes: string; // Ex: Set/25
  mesCompleto: string;
  Receitas: number;
  Despesas: number;
  Saldo: number;
  SaldoAcumulado: number;
}

export interface CategoriaReceitaReal {
  name: string;
  valorKz: number;
  quantidade: number;
  value: number; // % real
  color: string;
}

const MESES_PT_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES_PT_LONGOS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const MES_MAPA: Record<string, number> = {
  janeiro: 0, jan: 0,
  fevereiro: 1, fev: 1,
  marco: 2, mar: 2,
  abril: 3, abr: 3,
  maio: 4, mai: 4,
  junho: 5, jun: 5,
  julho: 6, jul: 6,
  agosto: 7, ago: 7,
  setembro: 8, set: 8,
  outubro: 9, out: 9,
  novembro: 10, nov: 10,
  dezembro: 11, dez: 11
};

const CORES_CATEGORIAS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#0ea5e9', '#64748b'];

function removerAcentos(str: string): string {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function extrairAnosAnoLectivo(anoLectivo?: string): { inicio?: number; fim?: number } {
  const txt = (anoLectivo || '').trim();
  const matches = txt.match(/\d{4}/g);
  if (!matches || matches.length === 0) return {};
  const inicio = Number(matches[0]);
  const fim = matches[1] ? Number(matches[1]) : inicio;
  return {
    inicio: inicio >= 2000 && inicio <= 2100 ? inicio : undefined,
    fim: fim >= 2000 && fim <= 2100 ? fim : undefined
  };
}

export function parseDataMovimento(
  dataHora?: string,
  atualizadoEm?: string,
  mesReferencia?: string,
  anoLectivo?: string
): { year: number; monthIndex: number; key: string } | null {
  const tentarStringData = (raw?: string): { year: number; monthIndex: number } | null => {
    const s = (raw || '').trim();
    if (!s) return null;

    // 1. ISO: YYYY-MM-DD...
    const isoMatch = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/);
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const month = Number(isoMatch[2]) - 1;
      if (year >= 2000 && year <= 2100 && month >= 0 && month <= 11) {
        return { year, monthIndex: month };
      }
    }

    // 2. Angolano: DD/MM/YYYY ou DD-MM-YYYY
    const aoMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (aoMatch) {
      const month = Number(aoMatch[2]) - 1;
      const year = Number(aoMatch[3]);
      if (year >= 2000 && year <= 2100 && month >= 0 && month <= 11) {
        return { year, monthIndex: month };
      }
    }

    // 3. Fallback Date.parse apenas se contiver ano explícito
    if (/\d{4}/.test(s)) {
      const parsed = new Date(s);
      if (!Number.isNaN(parsed.getTime())) {
        const year = parsed.getFullYear();
        const monthIndex = parsed.getMonth();
        if (year >= 2000 && year <= 2100) {
          return { year, monthIndex };
        }
      }
    }

    return null;
  };

  // Preferir dataHora quando for data real do lançamento; caso contrário usar atualizadoEm ou mesReferencia
  const dt = tentarStringData(dataHora) || tentarStringData(atualizadoEm);
  if (dt) {
    return {
      ...dt,
      key: `${dt.year}-${String(dt.monthIndex + 1).padStart(2, '0')}`
    };
  }

  // Fallback por mesReferencia ("Março (2025/2026)" ou "Outubro 2025")
  const refNorm = removerAcentos(mesReferencia || '');
  if (refNorm) {
    let mesFound: number | undefined;
    for (const [k, mIdx] of Object.entries(MES_MAPA)) {
      if (refNorm.includes(k)) {
        mesFound = mIdx;
        break;
      }
    }
    if (mesFound !== undefined) {
      const anos = extrairAnosAnoLectivo(mesReferencia) ;
      const anosLect = anos.inicio ? anos : extrairAnosAnoLectivo(anoLectivo);
      let year = anosLect.inicio || new Date().getFullYear();
      if (anosLect.inicio && anosLect.fim && anosLect.fim > anosLect.inicio) {
        // Set-Dez pertence ao ano de início; Jan-Ago ao ano seguinte
        year = mesFound >= 8 ? anosLect.inicio : anosLect.fim;
      }
      return {
        year,
        monthIndex: mesFound,
        key: `${year}-${String(mesFound + 1).padStart(2, '0')}`
      };
    }
  }

  return null;
}

export function normalizarMovimentosReceita(
  transacoes: TransacaoFinanceira[] = [],
  recibos: ReciboPagamento[] = []
): MovimentoReceitaNormalizado[] {
  const vistosIds = new Set<string>();
  const vistosRecibos = new Set<string>();
  const lista: MovimentoReceitaNormalizado[] = [];

  transacoes.forEach(t => {
    if (!t || t.status === 'Anulado') return;
    if (t.status && t.status !== 'Confirmado') return;
    const valor = Number(t.valorTotalKz ?? t.valorKz ?? 0);
    if (!Number.isFinite(valor) || valor <= 0) return;
    if (t.id) vistosIds.add(t.id);
    if (t.numeroRecibo) vistosRecibos.add(t.numeroRecibo.trim().toLowerCase());
    lista.push({
      id: t.id,
      numeroRecibo: t.numeroRecibo || '',
      alunoId: t.alunoId,
      tipo: (t.tipo || 'Outros').toString().trim(),
      mesReferencia: t.mesReferencia,
      anoLectivo: t.anoLectivo,
      valorKz: valor,
      dataHora: t.dataHora,
      atualizadoEm: t.atualizadoEm
    });
  });

  recibos.forEach(r => {
    if (!r) return;
    const recKey = (r.numeroRecibo || '').trim().toLowerCase();
    if ((r.id && vistosIds.has(r.id)) || (recKey && vistosRecibos.has(recKey))) return;
    const valor = Number(r.valorPagoKz ?? 0);
    if (!Number.isFinite(valor) || valor <= 0) return;
    if (r.id) vistosIds.add(r.id);
    if (recKey) vistosRecibos.add(recKey);
    lista.push({
      id: r.id,
      numeroRecibo: r.numeroRecibo || '',
      alunoId: r.alunoId,
      tipo: r.mesReferencia ? 'Propina Mensal' : 'Recibo Escolar',
      mesReferencia: r.mesReferencia,
      anoLectivo: r.anoLectivo,
      valorKz: valor,
      dataHora: r.dataHora,
      atualizadoEm: r.atualizadoEm
    });
  });

  return lista;
}

export function calcularEvolucaoFinanceiraMensal(params: {
  transacoes: TransacaoFinanceira[];
  recibos?: ReciboPagamento[];
  despesas: DespesaEscolar[];
  anoLectivo?: string;
}): PontoEvolucaoFinanceira[] {
  const { transacoes, recibos = [], despesas, anoLectivo } = params;
  const receitasNorm = normalizarMovimentosReceita(transacoes, recibos);
  const despesasValidas = (despesas || []).filter(d => Number(d?.valorKz) > 0);

  if (receitasNorm.length === 0 && despesasValidas.length === 0) {
    return [];
  }

  const map = new Map<string, { year: number; monthIndex: number; receitas: number; despesas: number }>();

  receitasNorm.forEach(r => {
    const parsed = parseDataMovimento(r.dataHora, r.atualizadoEm, r.mesReferencia, r.anoLectivo || anoLectivo);
    const key = parsed?.key || 'sem-data';
    const cur = map.get(key) || {
      year: parsed?.year ?? new Date().getFullYear(),
      monthIndex: parsed?.monthIndex ?? new Date().getMonth(),
      receitas: 0,
      despesas: 0
    };
    cur.receitas += r.valorKz;
    map.set(key, cur);
  });

  despesasValidas.forEach(d => {
    const parsed = parseDataMovimento(d.dataHora, d.atualizadoEm, undefined, d.anoLectivo || anoLectivo);
    const key = parsed?.key || 'sem-data';
    const cur = map.get(key) || {
      year: parsed?.year ?? new Date().getFullYear(),
      monthIndex: parsed?.monthIndex ?? new Date().getMonth(),
      receitas: 0,
      despesas: 0
    };
    cur.despesas += Number(d.valorKz || 0);
    map.set(key, cur);
  });

  // Preencher meses cronológicos contínuos entre o primeiro e o último mês registado (máx 12 meses)
  const chavesOrdenadas = Array.from(map.keys()).filter(k => k !== 'sem-data').sort();
  if (chavesOrdenadas.length >= 2) {
    const first = map.get(chavesOrdenadas[0])!;
    const last = map.get(chavesOrdenadas[chavesOrdenadas.length - 1])!;
    const totalMeses = (last.year - first.year) * 12 + (last.monthIndex - first.monthIndex) + 1;
    if (totalMeses > 1 && totalMeses <= 12) {
      let y = first.year;
      let m = first.monthIndex;
      for (let i = 0; i < totalMeses; i++) {
        const k = `${y}-${String(m + 1).padStart(2, '0')}`;
        if (!map.has(k)) {
          map.set(k, { year: y, monthIndex: m, receitas: 0, despesas: 0 });
        }
        m++;
        if (m > 11) {
          m = 0;
          y++;
        }
      }
    }
  }

  const chavesFinais = Array.from(map.keys()).sort((a, b) => {
    if (a === 'sem-data') return 1;
    if (b === 'sem-data') return -1;
    return a.localeCompare(b);
  });

  let acumulado = 0;
  return chavesFinais.map(key => {
    const item = map.get(key)!;
    const receitas = Math.round(item.receitas);
    const desp = Math.round(item.despesas);
    const saldo = receitas - desp;
    acumulado += saldo;
    const mesCurto = key === 'sem-data'
      ? 'Atual'
      : `${MESES_PT_CURTOS[item.monthIndex]}/${String(item.year).slice(-2)}`;
    const mesCompleto = key === 'sem-data'
      ? 'Movimentos sem data'
      : `${MESES_PT_LONGOS[item.monthIndex]} ${item.year}`;

    return {
      chave: key,
      mes: mesCurto,
      mesCompleto,
      Receitas: receitas,
      Despesas: desp,
      Saldo: saldo,
      SaldoAcumulado: acumulado
    };
  });
}

export interface PontoComparativoFinanceiroDetalhado {
  chave: string;
  periodo: string;
  periodoCompleto: string;
  Propinas: number;
  Emolumentos: number;
  Receitas: number;
  Salarios: number;
  OutrasDespesas: number;
  Despesas: number;
  Saldo: number;
  SaldoAcumulado: number;
}

export function calcularComparativoFinanceiroDetalhado(params: {
  transacoes: TransacaoFinanceira[];
  recibos?: ReciboPagamento[];
  despesas: DespesaEscolar[];
  salarios?: Array<{
    id: string;
    mesReferencia: string;
    anoLectivo?: string;
    liquidoKz: number;
    statusPagamento?: string;
    dataPagamento?: string;
  }>;
  anoLectivo?: string;
  perspetiva: 'mensal' | 'anual';
}): PontoComparativoFinanceiroDetalhado[] {
  const { transacoes, recibos = [], despesas, salarios = [], anoLectivo, perspetiva } = params;
  const receitasNorm = normalizarMovimentosReceita(transacoes, recibos);
  const despesasValidas = (despesas || []).filter(d => Number(d?.valorKz) > 0);
  const salariosPagos = (salarios || []).filter(
    s => s && s.statusPagamento === 'Pago' && Number(s.liquidoKz) > 0
  );

  // Evitar dupla contagem de salários já lançados em Despesas Escolares
  const salariosIdsEmDespesa = new Set<string>();
  despesasValidas.forEach(d => {
    const m = (d.observacao || '').match(/\[([^\]]+)\]/);
    if (m && m[1]) salariosIdsEmDespesa.add(m[1]);
  });

  if (receitasNorm.length === 0 && despesasValidas.length === 0 && salariosPagos.length === 0) {
    return [];
  }

  type Bucket = {
    year: number;
    monthIndex: number;
    labelAnual: string;
    propinas: number;
    emolumentos: number;
    salarios: number;
    outrasDespesas: number;
  };
  const map = new Map<string, Bucket>();

  const obterChave = (
    dataHora?: string,
    atualizadoEm?: string,
    mesRef?: string,
    anoRef?: string
  ): { key: string; year: number; monthIndex: number; labelAnual: string } => {
    const parsed = parseDataMovimento(dataHora, atualizadoEm, mesRef, anoRef || anoLectivo);
    const year = parsed?.year ?? new Date().getFullYear();
    const monthIndex = parsed?.monthIndex ?? new Date().getMonth();
    if (perspetiva === 'anual') {
      const anoLabel = (anoRef || '').trim() || String(year);
      return { key: anoLabel, year, monthIndex: 0, labelAnual: anoLabel };
    }
    const key = parsed?.key || 'sem-data';
    return { key, year, monthIndex, labelAnual: String(year) };
  };

  const ensureBucket = (info: { key: string; year: number; monthIndex: number; labelAnual: string }): Bucket => {
    const cur = map.get(info.key);
    if (cur) return cur;
    const novo: Bucket = {
      year: info.year,
      monthIndex: info.monthIndex,
      labelAnual: info.labelAnual,
      propinas: 0,
      emolumentos: 0,
      salarios: 0,
      outrasDespesas: 0
    };
    map.set(info.key, novo);
    return novo;
  };

  receitasNorm.forEach(r => {
    const info = obterChave(r.dataHora, r.atualizadoEm, r.mesReferencia, r.anoLectivo);
    const b = ensureBucket(info);
    const normTipo = removerAcentos(r.tipo);
    if (normTipo.includes('propina') || normTipo.includes('mensalidade')) {
      b.propinas += r.valorKz;
    } else {
      b.emolumentos += r.valorKz;
    }
  });

  despesasValidas.forEach(d => {
    const info = obterChave(d.dataHora, d.atualizadoEm, undefined, d.anoLectivo);
    const b = ensureBucket(info);
    const val = Number(d.valorKz || 0);
    const catNorm = removerAcentos(String(d.categoria || '') + ' ' + String(d.descricao || ''));
    if (catNorm.includes('salario') || catNorm.includes('folha salarial') || catNorm.includes('subsidio')) {
      b.salarios += val;
    } else {
      b.outrasDespesas += val;
    }
  });

  salariosPagos.forEach(s => {
    if (salariosIdsEmDespesa.has(s.id)) return;
    const info = obterChave(s.dataPagamento || s.mesReferencia, undefined, s.mesReferencia, s.anoLectivo);
    const b = ensureBucket(info);
    b.salarios += Number(s.liquidoKz || 0);
  });

  if (perspetiva === 'mensal') {
    const chavesOrdenadas = Array.from(map.keys()).filter(k => k !== 'sem-data').sort();
    if (chavesOrdenadas.length >= 2) {
      const first = map.get(chavesOrdenadas[0])!;
      const last = map.get(chavesOrdenadas[chavesOrdenadas.length - 1])!;
      const totalMeses = (last.year - first.year) * 12 + (last.monthIndex - first.monthIndex) + 1;
      if (totalMeses > 1 && totalMeses <= 12) {
        let y = first.year;
        let m = first.monthIndex;
        for (let i = 0; i < totalMeses; i++) {
          const k = `${y}-${String(m + 1).padStart(2, '0')}`;
          if (!map.has(k)) {
            map.set(k, {
              year: y,
              monthIndex: m,
              labelAnual: String(y),
              propinas: 0,
              emolumentos: 0,
              salarios: 0,
              outrasDespesas: 0
            });
          }
          m++;
          if (m > 11) {
            m = 0;
            y++;
          }
        }
      }
    }
  }

  const chavesFinais = Array.from(map.keys()).sort((a, b) => {
    if (a === 'sem-data') return 1;
    if (b === 'sem-data') return -1;
    return a.localeCompare(b);
  });

  let acumulado = 0;
  return chavesFinais.map(key => {
    const b = map.get(key)!;
    const propinas = Math.round(b.propinas);
    const emolumentos = Math.round(b.emolumentos);
    const receitas = propinas + emolumentos;
    const salariosVal = Math.round(b.salarios);
    const outrasDespesas = Math.round(b.outrasDespesas);
    const desp = salariosVal + outrasDespesas;
    const saldo = receitas - desp;
    acumulado += saldo;

    const periodo = perspetiva === 'anual'
      ? b.labelAnual
      : key === 'sem-data'
        ? 'Atual'
        : `${MESES_PT_CURTOS[b.monthIndex]}/${String(b.year).slice(-2)}`;

    const periodoCompleto = perspetiva === 'anual'
      ? `Ano ${b.labelAnual}`
      : key === 'sem-data'
        ? 'Movimentos sem data'
        : `${MESES_PT_LONGOS[b.monthIndex]} ${b.year}`;

    return {
      chave: key,
      periodo,
      periodoCompleto,
      Propinas: propinas,
      Emolumentos: emolumentos,
      Receitas: receitas,
      Salarios: salariosVal,
      OutrasDespesas: outrasDespesas,
      Despesas: desp,
      Saldo: saldo,
      SaldoAcumulado: acumulado
    };
  });
}

function normalizarCategoriaReceita(tipo: string): string {
  const norm = removerAcentos(tipo);
  if (norm.includes('propina') || norm.includes('mensalidade')) return 'Propinas Mensais';
  if (norm.includes('matricula') || norm.includes('confirmacao')) return 'Matrículas & Confirmações';
  if (norm.includes('declaracao') || norm.includes('certificado') || norm.includes('diploma')) return 'Declarações & Certificados';
  if (norm.includes('recurso') || norm.includes('exame')) return 'Exames & Recursos';
  if (norm.includes('cartao')) return 'Cartões de Estudante';
  return tipo.trim() || 'Outros Emolumentos';
}

export function calcularDistribuicaoReceitasPorCategoria(params: {
  transacoes: TransacaoFinanceira[];
  recibos?: ReciboPagamento[];
}): CategoriaReceitaReal[] {
  const receitasNorm = normalizarMovimentosReceita(params.transacoes, params.recibos || []);
  const total = receitasNorm.reduce((acc, r) => acc + r.valorKz, 0);
  if (total <= 0) return [];

  const agrupado = new Map<string, { valorKz: number; quantidade: number }>();
  receitasNorm.forEach(r => {
    const cat = normalizarCategoriaReceita(r.tipo);
    const cur = agrupado.get(cat) || { valorKz: 0, quantidade: 0 };
    cur.valorKz += r.valorKz;
    cur.quantidade += 1;
    agrupado.set(cat, cur);
  });

  const ordenadas = Array.from(agrupado.entries()).sort((a, b) => b[1].valorKz - a[1].valorKz);
  const principais = ordenadas.slice(0, 5);
  const extras = ordenadas.slice(5);
  if (extras.length > 0) {
    const extraSum = extras.reduce(
      (acc, [, d]) => ({ valorKz: acc.valorKz + d.valorKz, quantidade: acc.quantidade + d.quantidade }),
      { valorKz: 0, quantidade: 0 }
    );
    principais.push(['Outros Emolumentos', extraSum]);
  }

  return principais.map(([name, d], idx) => ({
    name,
    valorKz: Math.round(d.valorKz),
    quantidade: d.quantidade,
    value: Number(((d.valorKz / total) * 100).toFixed(1)),
    color: CORES_CATEGORIAS[idx % CORES_CATEGORIAS.length]
  }));
}

export function calcularDividaRealPropinas(params: {
  alunos: Aluno[];
  turmas: Turma[];
  transacoes: TransacaoFinanceira[];
  recibos?: ReciboPagamento[];
  configFinanceira?: ConfiguracaoFinanceiraEscola | null;
  emolumentosPersonalizados?: ItemEmolumentoConfig[];
}): {
  alunosDevedores: Aluno[];
  totalEmDividaKz: number;
  taxaAdimplencia: number;
  totalElegiveis: number;
} {
  const { alunos, turmas, transacoes, recibos = [], configFinanceira, emolumentosPersonalizados = [] } = params;
  const elegiveis = alunos.filter(a => a.estado !== 'Desistente' && a.estado !== 'Transferido');
  const naoIsentos = elegiveis.filter(a => a.propinaStatus !== 'Isento');
  if (elegiveis.length === 0) {
    return { alunosDevedores: [], totalEmDividaKz: 0, taxaAdimplencia: 0, totalElegiveis: 0 };
  }

  const receitasNorm = normalizarMovimentosReceita(transacoes, recibos);
  const mesesAtivos = (configFinanceira?.mesesPropinasAtivos && configFinanceira.mesesPropinasAtivos.length > 0)
    ? configFinanceira.mesesPropinasAtivos
    : ['Setembro', 'Outubro', 'Novembro', 'Dezembro', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho'];

  const propinaConfigMensal = emolumentosPersonalizados.find(
    e => e.ativo !== false && e.periodicidade === 'Mensal' && removerAcentos(e.nome).includes('propina')
  );

  const obterMensalidadeClasse = (classeStr?: string): number => {
    const cls = (classeStr || '').trim();
    if (cls && configFinanceira?.propinasPorClasse?.[cls] && configFinanceira.propinasPorClasse[cls] > 0) {
      return Number(configFinanceira.propinasPorClasse[cls]);
    }
    if (cls && propinaConfigMensal?.valoresPorClasse?.[cls]) {
      return Number(propinaConfigMensal.valoresPorClasse[cls]);
    }
    if (propinaConfigMensal?.valorPadraoKz) {
      return Number(propinaConfigMensal.valorPadraoKz);
    }
    const valoresTabela = Object.values(configFinanceira?.propinasPorClasse || {}).filter(v => Number(v) > 0);
    return valoresTabela.length > 0 ? Number(valoresTabela[0]) : 0;
  };

  let totalEmDividaKz = 0;
  const devedores: Aluno[] = [];

  naoIsentos.forEach(aluno => {
    const turma = turmas.find(t => t.id === aluno.turmaId);
    const classe = aluno.classeId || turma?.classe || '';
    const mensalidade = obterMensalidadeClasse(classe);
    const pagamentosPropinaAluno = receitasNorm
      .filter(r => r.alunoId === aluno.id && removerAcentos(r.tipo).includes('propina'))
      .reduce((s, r) => s + r.valorKz, 0);

    const totalEsperadoAnual = mensalidade > 0 ? mensalidade * mesesAtivos.length : 0;
    const saldoRestante = Math.max(0, totalEsperadoAnual - pagamentosPropinaAluno);

    if (aluno.propinaStatus === 'Pendente' || (totalEsperadoAnual > 0 && saldoRestante > 0.01 && pagamentosPropinaAluno < totalEsperadoAnual)) {
      devedores.push(aluno);
      if (mensalidade > 0) {
        totalEmDividaKz += Math.min(mensalidade, saldoRestante > 0 ? saldoRestante : mensalidade);
      }
    }
  });

  const emDia = Math.max(0, elegiveis.length - devedores.length);
  const taxaAdimplencia = Math.round((emDia / elegiveis.length) * 100);

  return {
    alunosDevedores: devedores,
    totalEmDividaKz: Math.round(totalEmDividaKz),
    taxaAdimplencia,
    totalElegiveis: elegiveis.length
  };
}
