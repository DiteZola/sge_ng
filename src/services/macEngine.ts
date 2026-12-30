import { 
  NivelEnsino, 
  ConceitoQualitativoIniciacao, 
  RegraCalculoMAC, 
  AvaliacaoCriada, 
  NotaEstudante, 
  NotaTrimestralConsolidada,
  ComissaoJuri,
  Turma,
  Aluno,
  Disciplina,
  PeriodoLetivoConfig,
  RegimePeriodosLetivos,
  AtribuicaoDocente,
  Funcionario,
  PresencaFuncionario
} from '../types';

/**
 * Motor de Cálculo Dinâmico de Avaliações e MAC (Média de Avaliação Contínua)
 * Compatível com os regulamentos do Ministério da Educação de Angola (MED)
 */

export interface ResultadoCalculoMAC {
  macCalculada: number;
  escalaMaxima: 10 | 20;
  statusAprovacao: 'Aprovado' | 'Reprovado' | 'Recurso' | 'Avaliação Qualitativa';
  conceitoIniciacao?: ConceitoQualitativoIniciacao;
  totalAvaliacoesUtilizadas: number;
  cumpriuMinimoExigido: boolean;
  minimoExigido: number;
  detalheCalculo: string;
}

/**
 * Converte valor numérico de comportamento em conceito qualitativo oficial (de Medíocre a Excelente)
 * - Ensino Primário: Avaliado de 0 a 10 valores
 * - I e II Ciclos do Secundário: Avaliado de 0 a 20 valores
 */
export function converterComportamentoParaConceito(nota: number, escalaMaxima: 10 | 20 = 20): string {
  if (escalaMaxima === 10) {
    if (nota >= 9.5) return 'Excelente';
    if (nota >= 8.5) return 'Muito Bom';
    if (nota >= 7) return 'Bom';
    if (nota >= 5) return 'Suficiente';
    if (nota >= 3.5) return 'Mau';
    return 'Medíocre';
  }

  // Escala de 0 a 20 valores (Ensino Secundário)
  if (nota >= 18.5) return 'Excelente';
  if (nota >= 16) return 'Muito Bom';
  if (nota >= 14) return 'Bom';
  if (nota >= 10) return 'Suficiente';
  if (nota >= 7) return 'Mau';
  return 'Medíocre';
}

/**
 * Ajusta concordância de gênero nos textos oficiais do Ministério da Educação de Angola
 */
export function formatarTextoPorGenero(genero: 'M' | 'F') {
  const isM = genero === 'M';
  return {
    alunoOuAluna: isM ? 'O Aluno' : 'A Aluna',
    alunoMinusculo: isM ? 'o aluno' : 'a aluna',
    artigo: isM ? 'O' : 'A',
    artigoDefinido: isM ? 'O' : 'A',
    aprovadoOuAprovada: isM ? 'Aprovado' : 'Aprovada',
    reprovadoOuReprovada: isM ? 'Reprovado' : 'Reprovada',
    matriculadoOuMatriculada: isM ? 'Matriculado' : 'Matriculada',
    transferidoOuTransferida: isM ? 'Transferido' : 'Transferida',
    filhoOuFilha: isM ? 'filho de' : 'filha de',
    portadorOuPortadora: isM ? 'portador' : 'portadora',
    candidatoOuCandidata: isM ? 'Candidato' : 'Candidata',
    consideradoOuConsiderada: isM ? 'considerado' : 'considerada',
  };
}

export interface EscalaNotaInfo {
  escalaMaxima: 10 | 20;
  notaAprovacao: 5 | 10;
  rotuloEscala: string;
  ehPrimario: boolean;
}

/**
 * Determina escala máxima pelo nível de ensino ou classe
 * Ensino Primário (Iniciação à 6ª classe): 0 a 10 valores (aprovação >= 5)
 * Iº e IIº Ciclos (7ª à 13ª classe): 0 a 20 valores (aprovação >= 10)
 */
export function obterEscalaMaximaPorNivel(nivel?: NivelEnsino, classe?: string): 10 | 20 {
  const cl = (classe || '').trim().toLowerCase();
  if (nivel === 'Primario' || nivel === 'Iniciacao') return 10;
  if (
    cl.includes('inicia') || 
    cl.includes('1ª') || 
    cl.includes('2ª') || 
    cl.includes('3ª') || 
    cl.includes('4ª') || 
    cl.includes('5ª') || 
    cl.includes('6ª')
  ) {
    return 10;
  }
  return 20;
}

/**
 * Fornece metadados completos da escala de avaliação (0-10 vs 0-20)
 */
export function obterInformacaoEscala(classe?: string, nivel?: NivelEnsino): EscalaNotaInfo {
  const escala = obterEscalaMaximaPorNivel(nivel, classe);
  if (escala === 10) {
    return {
      escalaMaxima: 10,
      notaAprovacao: 5,
      rotuloEscala: '0 a 10 Valores (Ensino Primário)',
      ehPrimario: true
    };
  }
  return {
    escalaMaxima: 20,
    notaAprovacao: 10,
    rotuloEscala: '0 a 20 Valores (Iº e IIº Ciclos)',
    ehPrimario: false
  };
}

/**
 * Converte valor em conceito qualitativo para Iniciação (escala 0-10)
 */
export function calcularConceitoIniciacao(valor: number): ConceitoQualitativoIniciacao {
  if (valor >= 8) return 'Muito Bom';
  if (valor >= 6) return 'Bom';
  if (valor >= 5) return 'Suficiente';
  return 'Insuficiente';
}

/**
 * Avalia a Média de Avaliação Contínua (MAC) segundo regras da Direção e avaliações do professor
 */
export function calcularMACEstudante(
  alunoId: string,
  avaliacoes: AvaliacaoCriada[],
  notas: NotaEstudante[],
  regra: RegraCalculoMAC,
  nivel: NivelEnsino,
  classe: string
): ResultadoCalculoMAC {
  const escala = obterEscalaMaximaPorNivel(nivel, classe);
  const minExigido = regra?.minAvaliacoesExigidas || 2;

  // Avaliações que já têm pelo menos 1 nota lançada na turma são avaliadas para todos os alunos:
  // quem não tiver nota nessas avaliações recebe 0 automaticamente.
  const avaliacoesAtivas = avaliacoes.filter(av =>
    notas.some(n => n.avaliacaoId === av.id && typeof n.valorNota === 'number' && !isNaN(n.valorNota))
  );

  const avaliacoesConsideradas: { avaliacao: AvaliacaoCriada; nota: number; emFalta: boolean }[] = [];
  let notasEfetivamenteLancadas = 0;

  for (const av of avaliacoesAtivas) {
    const notaAluno = notas.find(n => n.avaliacaoId === av.id && n.alunoId === alunoId);
    if (notaAluno !== undefined && typeof notaAluno.valorNota === 'number' && !isNaN(notaAluno.valorNota)) {
      avaliacoesConsideradas.push({
        avaliacao: av,
        nota: Math.min(escala, Math.max(0, notaAluno.valorNota)),
        emFalta: false
      });
      notasEfetivamenteLancadas++;
    } else {
      avaliacoesConsideradas.push({
        avaliacao: av,
        nota: 0,
        emFalta: true
      });
    }
  }

  const totalConsideradas = avaliacoesConsideradas.length;
  const cumpriuMinimo = notasEfetivamenteLancadas >= minExigido;

  if (totalConsideradas === 0) {
    return {
      macCalculada: 0,
      escalaMaxima: escala,
      statusAprovacao: 'Reprovado',
      conceitoIniciacao: classe === 'Iniciação' ? 'Insuficiente' : undefined,
      totalAvaliacoesUtilizadas: 0,
      cumpriuMinimoExigido: false,
      minimoExigido: minExigido,
      detalheCalculo: 'Nenhuma avaliação lançada pelo professor nesta turma/disciplina.'
    };
  }

  let notasParaCalculo = [...avaliacoesConsideradas];

  // Caso esteja configurado para descartar a menor nota (e tenha mais que o mínimo)
  if (regra?.descartarMenorNota && totalConsideradas > minExigido) {
    let menorIdx = 0;
    for (let i = 1; i < notasParaCalculo.length; i++) {
      if (notasParaCalculo[i].nota < notasParaCalculo[menorIdx].nota) {
        menorIdx = i;
      }
    }
    notasParaCalculo.splice(menorIdx, 1);
  }

  let macFinal = 0;
  let detalhe = '';

  // 1. PONDERADA POR TIPO DE AVALIAÇÃO
  if (regra?.formulaTipo === 'PONDERADA_POR_TIPO' && regra.pesosPorTipo) {
    let somaPesos = 0;
    let somaPonderada = 0;

    // Agrupa por tipo de avaliação (incluindo 0 para avaliações em falta)
    const gruposPorTipo: Record<string, number[]> = {};
    for (const item of notasParaCalculo) {
      const tipo = item.avaliacao.tipoId || item.avaliacao.tipoNome;
      if (!gruposPorTipo[tipo]) gruposPorTipo[tipo] = [];
      gruposPorTipo[tipo].push(item.nota);
    }

    for (const tipo in gruposPorTipo) {
      const notasDoTipo = gruposPorTipo[tipo];
      const mediaDoTipo = notasDoTipo.reduce((acc, curr) => acc + curr, 0) / notasDoTipo.length;
      const peso = regra.pesosPorTipo[tipo] || 1;
      somaPonderada += mediaDoTipo * peso;
      somaPesos += peso;
    }

    macFinal = somaPesos > 0 ? somaPonderada / somaPesos : 0;
    detalhe = `Média ponderada por ${Object.keys(gruposPorTipo).length} tipos configurados (notas ausentes = 0).`;
  }
  // 2. FÓRMULA CUSTOMIZADA OU ARITMÉTICA SIMPLES (DEFAULT)
  else {
    const soma = notasParaCalculo.reduce((acc, curr) => acc + curr.nota, 0);
    macFinal = soma / notasParaCalculo.length;
    const faltantes = notasParaCalculo.filter(n => n.emFalta).length;
    detalhe = `Média aritmética de ${notasParaCalculo.length} avaliações: (${notasParaCalculo.map(n => n.emFalta ? '0*' : n.nota).join(' + ')}) / ${notasParaCalculo.length}${faltantes > 0 ? ' (*ausentes = 0)' : ''}.`;
  }

  // Arredonda a 1 casa decimal conforme prática escolar angolana
  macFinal = Math.round(macFinal * 10) / 10;

  // Determinar aprovação
  let status: 'Aprovado' | 'Reprovado' | 'Recurso' | 'Avaliação Qualitativa' = 'Aprovado';
  let conceito: ConceitoQualitativoIniciacao | undefined = undefined;

  if (classe === 'Iniciação') {
    status = 'Avaliação Qualitativa';
    conceito = calcularConceitoIniciacao(macFinal);
  } else if (escala === 10) {
    status = macFinal >= 5 ? 'Aprovado' : 'Reprovado';
  } else {
    if (macFinal >= 10) status = 'Aprovado';
    else if (macFinal >= 7) status = 'Recurso';
    else status = 'Reprovado';
  }

  return {
    macCalculada: macFinal,
    escalaMaxima: escala,
    statusAprovacao: status,
    conceitoIniciacao: conceito,
    totalAvaliacoesUtilizadas: notasParaCalculo.length,
    cumpriuMinimoExigido: cumpriuMinimo,
    minimoExigido: minExigido,
    detalheCalculo: detalhe
  };
}

/**
 * Converte número ou string numérica ("14", "14,5", "14.5") em nota válida >= 0.
 */
export function toNotaNumber(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  if (typeof val === 'number') {
    return Number.isFinite(val) && !Number.isNaN(val) && val >= 0 ? val : undefined;
  }
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(/,/g, '.');
    if (!cleaned) return undefined;
    const num = Number(cleaned);
    return Number.isFinite(num) && !Number.isNaN(num) && num >= 0 ? num : undefined;
  }
  return undefined;
}

/**
 * Extrai a Prova Trimestral (NPT / PT) de forma canónica e segura.
 */
export function extrairNptCanonico(rec?: Partial<NotaTrimestralConsolidada> | null): number | undefined {
  if (!rec) return undefined;
  const nptNum = toNotaNumber(rec.npt);
  if (nptNum !== undefined) return nptNum;
  if ('npt' in rec && rec.npt === undefined && rec.provaTrimestral === 0) return undefined;
  return toNotaNumber(rec.provaTrimestral);
}

/**
 * Classifica o tipo real de uma Avaliação criada para impedir que NPP, NPT/PT, Exame,
 * Recurso ou Exame Especial sejam misturados indevidamente na média MAC.
 * Nota: 'tipo-01' / 'Prova do Professor (PP)' padrão do motor MAC continua classificado como 'MAC'.
 */
export function classificarTipoAvaliacao(
  av?: Pick<AvaliacaoCriada, 'tipoId' | 'tipoNome' | 'titulo'> | null
): 'MAC' | 'NPP' | 'NPT' | 'EXAME' | 'RECURSO' | 'ESPECIAL' {
  if (!av) return 'MAC';
  const tipoId = String(av.tipoId || '').trim().toLowerCase();
  const texto = `${av.tipoNome || ''} ${av.titulo || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

  if (tipoId === 'exame_especial' || tipoId === 'especial' || /\bEXAME\s+ESPECIAL\b/.test(texto)) {
    return 'ESPECIAL';
  }
  if (tipoId === 'recurso' || /\bRECURSO\b/.test(texto)) {
    return 'RECURSO';
  }
  if (
    tipoId === 'exame' ||
    tipoId === 'exame_final' ||
    tipoId === 'prova_global' ||
    ((/\bEXAME\b|\bPROVA\s+GLOBAL\b|\bNEE\b/.test(texto)) && !/PROVA\s+DO\s+PROFESSOR/.test(texto))
  ) {
    return 'EXAME';
  }
  if (
    tipoId === 'npt' ||
    tipoId === 'pt' ||
    tipoId === 'prova_trimestral' ||
    /\bNPT\b|\bPROVA\s+TRIMESTRAL\b|\bAVALIACAO\s+TRIMESTRAL\b|\bPT\b/.test(texto)
  ) {
    return 'NPT';
  }
  if (tipoId === 'npp' || /\bNPP\b/.test(texto)) {
    return 'NPP';
  }
  return 'MAC';
}

/**
 * Extrai pesos de MAC / NPP / NPT a partir dos campos estruturados da regra OU
 * directamente da expressão configurada pela Direção (ex: "(MAC * 0.4) + (NPP * 0.3) + (NPT * 0.3)").
 */
export function obterPesosTrimestreDaRegra(
  regra: RegraCalculoMAC | undefined,
  periodoNum: number,
  nppAtivo: boolean
): { wMac: number; wNpp: number; wNpt: number } {
  const parsePeso = (val: unknown, fallback: number): number => {
    if (val === undefined || val === null || val === '') return fallback;
    const num = Number(String(val).replace(/,/g, '.'));
    return Number.isFinite(num) && num >= 0 ? num : fallback;
  };

  const pesosAplicaveis =
    periodoNum === 3
      ? (regra?.pesosTerceiroTrimestre || regra?.pesosTrimestre)
      : (regra?.pesosPrimeirosTrimestres || regra?.pesosTrimestre);

  if (pesosAplicaveis && regra?.formulaTipo !== 'ARITMETICA_SIMPLES') {
    const wMac = parsePeso(pesosAplicaveis.mac, 1);
    const wNpp = nppAtivo ? parsePeso(pesosAplicaveis.npp, 1) : 0;
    const wNpt = parsePeso(pesosAplicaveis.npt, 1);
    if (wMac + wNpp + wNpt > 0) {
      return { wMac, wNpp, wNpt };
    }
  }

  // Tentar ler pesos multiplicativos directamente da fórmula personalizada da Direção
  const formulaTri =
    periodoNum === 3
      ? (regra?.formula3Trimestre || regra?.formulaTerceiroTrimestre)
      : (periodoNum === 1
          ? (regra?.formula1Trimestre || regra?.formulaPrimeirosTrimestres)
          : (regra?.formula2Trimestre || regra?.formulaPrimeirosTrimestres));
  const formulaTxt = (formulaTri || regra?.formulaTrimestral || regra?.formulaCustom || '').trim();

  if (formulaTxt && regra?.formulaTipo !== 'ARITMETICA_SIMPLES' && !/SUM\s*\(/i.test(formulaTxt)) {
    const norm = formulaTxt.toUpperCase().replace(/^[A-Z0-9_]+\s*=\s*/, '').replace(/,/g, '.');
    const extrairCoef = (vars: string[]): number | undefined => {
      for (const v of vars) {
        const reAfter = new RegExp(`\\b${v}\\b\\s*\\*\\s*([0-9]+(?:\\.[0-9]+)?)`);
        const reBefore = new RegExp(`([0-9]+(?:\\.[0-9]+)?)\\s*\\*\\s*\\b${v}\\b`);
        const m = norm.match(reAfter) || norm.match(reBefore);
        if (m) {
          const n = Number(m[1]);
          if (Number.isFinite(n) && n >= 0) return n;
        }
        if (new RegExp(`\\b${v}\\b`).test(norm)) return 1;
      }
      return undefined;
    };
    const cMac = extrairCoef(['MAC', 'PA']);
    const cNpp = nppAtivo ? extrairCoef(['NPP']) : 0;
    const cNpt = extrairCoef(['NPT', 'PT']);
    if (cMac !== undefined || (nppAtivo && cNpp !== undefined) || cNpt !== undefined) {
      const wMac = cMac ?? 0;
      const wNpp = nppAtivo ? (cNpp ?? 0) : 0;
      const wNpt = cNpt ?? 0;
      if (wMac + wNpp + wNpt > 0) {
        return { wMac, wNpp, wNpt };
      }
    }
  }

  return { wMac: 1, wNpp: nppAtivo ? 1 : 0, wNpt: 1 };
}

/**
 * Funde múltiplos registos (ex.: consolidado + avaliação contínua ou duplicados de sincronização)
 * para o mesmo (aluno, disciplina, período) preservando TODAS as componentes lançadas.
 */
export function mesclarRegistrosPeriodo(
  recsPeriodo: NotaTrimestralConsolidada[]
): NotaTrimestralConsolidada | null {
  if (!recsPeriodo || recsPeriodo.length === 0) return null;
  if (recsPeriodo.length === 1) return recsPeriodo[0];

  const base: NotaTrimestralConsolidada = { ...recsPeriodo[0] };
  let bestMac: number | undefined;
  let bestMacFromRealOrNonZero = false;
  let bestNpp: number | undefined;
  let bestNpt: number | undefined;
  let bestMt: number | undefined;
  let bestNf: number | undefined;
  let bestExame: number | undefined;
  let bestRecurso: number | undefined;
  let bestEspecial: number | undefined;
  let bestValidada = false;

  for (const r of recsPeriodo) {
    const ehReal = !String(r.id || '').startsWith('virtual-mac-');
    const ehDir = r.validadaPelaDirecao || r.origemNota === 'Direcao';
    if (r.validadaPelaDirecao) bestValidada = true;

    const m = toNotaNumber(r.mac);
    if (m !== undefined) {
      const ehMelhor =
        bestMac === undefined ||
        (bestMac === 0 && m > 0 && !bestValidada) ||
        (ehDir && !bestMacFromRealOrNonZero) ||
        (ehReal && !bestMacFromRealOrNonZero && m > 0);
      if (ehMelhor) {
        bestMac = m;
        bestMacFromRealOrNonZero = ehDir || (ehReal && m > 0);
      }
    }

    const npp = toNotaNumber(r.npp);
    if (npp !== undefined && (bestNpp === undefined || ehDir || (ehReal && bestNpp === 0 && npp > 0))) {
      bestNpp = npp;
    }

    const npt = extrairNptCanonico(r);
    if (npt !== undefined && (bestNpt === undefined || ehDir || (ehReal && bestNpt === 0 && npt > 0))) {
      bestNpt = npt;
    }

    const mt = toNotaNumber(r.mediaTrimestral);
    if (mt !== undefined && (bestMt === undefined || (ehReal && String(base.id || '').startsWith('virtual-mac-')))) {
      bestMt = mt;
    }

    const nf = toNotaNumber(r.notaFinal);
    if (nf !== undefined && (bestNf === undefined || (ehReal && String(base.id || '').startsWith('virtual-mac-')))) {
      bestNf = nf;
    }

    const ex = toNotaNumber(r.notaExame);
    if (ex !== undefined) bestExame = bestExame === undefined ? ex : Math.max(bestExame, ex);

    const rec = toNotaNumber(r.notaRecurso);
    if (rec !== undefined) bestRecurso = bestRecurso === undefined ? rec : Math.max(bestRecurso, rec);

    const esp = toNotaNumber(r.notaExameEspecial);
    if (esp !== undefined) bestEspecial = bestEspecial === undefined ? esp : Math.max(bestEspecial, esp);

    if (ehReal && String(base.id || '').startsWith('virtual-mac-')) {
      base.id = r.id;
      base.disciplinaId = r.disciplinaId || base.disciplinaId;
      base.disciplinaNome = r.disciplinaNome || base.disciplinaNome;
      base.turmaId = r.turmaId || base.turmaId;
    }
    if (!base.comportamentoConceito && r.comportamentoConceito) base.comportamentoConceito = r.comportamentoConceito;
    if (base.comportamentoNota === undefined && r.comportamentoNota !== undefined) base.comportamentoNota = r.comportamentoNota;
    if (!base.assiduidadeConceito && r.assiduidadeConceito) base.assiduidadeConceito = r.assiduidadeConceito;
    if ((r.faltas || 0) > (base.faltas || 0)) base.faltas = r.faltas;
  }

  return {
    ...base,
    mac: bestMac ?? 0,
    npp: bestNpp,
    npt: bestNpt,
    provaTrimestral: bestNpt,
    mediaTrimestral: bestMt ?? base.mediaTrimestral,
    notaFinal: bestNf,
    notaExame: bestExame,
    notaRecurso: bestRecurso,
    notaExameEspecial: bestEspecial,
    validadaPelaDirecao: bestValidada
  };
}

/**
 * Avaliador seguro de expressões matemáticas para fórmulas criadas pela Direção
 * Suporta variáveis como MAC, NPP, NPT, PT, MT1, MT2, MT3, MDF, NE, EXAME
 * Aceita prefixo de atribuição (ex: "MT = ...") e vírgulas decimais (ex: "0,4").
 */
export function avaliarExpressaoNota(formula: string, variaveis: Record<string, number>): number | null {
  if (!formula || !formula.trim()) return null;
  try {
    let expressao = formula.trim().toUpperCase();
    // Remover eventual atribuição inicial "MT = ..." ou "MF = ..."
    expressao = expressao.replace(/^[A-Z0-9_]+\s*=\s*/, '');
    // Suportar vírgula decimal
    expressao = expressao.replace(/,/g, '.');

    // Ordenar chaves por comprimento decrescente para evitar substituições parciais
    const keys = Object.keys(variaveis).sort((a, b) => b.length - a.length);
    for (const k of keys) {
      const val = variaveis[k] ?? 0;
      const regex = new RegExp(`\\b${k.toUpperCase()}\\b`, 'g');
      expressao = expressao.replace(regex, `(${val})`);
    }

    // Permitir apenas caracteres matemáticos seguros: números, decimais, parênteses, +, -, *, /, espaços
    if (!/^[0-9+\-*/().\s]+$/.test(expressao)) {
      return null;
    }

    const resultado = new Function(`"use strict"; return (${expressao});`)();
    if (typeof resultado === 'number' && !isNaN(resultado) && isFinite(resultado)) {
      return resultado;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Verifica se uma classe é classe final de ciclo com exame terminal (6ª, 9ª, 12ª, 13ª)
 * Classes de transição (Iniciação, 1ª à 5ª, 7ª, 8ª, 10ª e 11ª) não realizam exame
 */
export function isClasseFinal(classe?: string, regra?: RegraCalculoMAC): boolean {
  if (!classe) return false;
  const classesFinaisPadrao = ['6ª', '9ª', '12ª', '13ª'];
  const classesFinais = regra?.classesFinaisConfiguradas || classesFinaisPadrao;
  const cl = classe.trim().toLowerCase();
  return classesFinais.some(cf => cl.includes(cf.toLowerCase()));
}

/**
 * Calcula a Média Trimestral (MT) aplicando a fórmula configurada para a classe e trimestre
 * Normas MED Angola ou Fórmulas Criadas pelo Director Geral / Administrador
 */
export function calcularNotaTrimestralDinamica(
  mac: number | null | undefined,
  npp: number | undefined,
  npt: number | undefined,
  regra?: RegraCalculoMAC,
  trimestre: number = 1,
  classe: string = '7ª',
  nppAtivo: boolean = true
): { mediaTrimestral: number; formulaAplicada: string } {
  const escala = obterEscalaMaximaPorNivel(regra?.nivelEnsino, classe);
  const macParsed = toNotaNumber(mac);
  const nppParsed = nppAtivo ? toNotaNumber(npp) : undefined;
  const nptParsed = toNotaNumber(npt);
  const temMac = macParsed !== undefined;
  const temNpp = nppAtivo && nppParsed !== undefined;
  const temNpt = nptParsed !== undefined;

  if (!temMac && !temNpp && !temNpt) {
    return {
      mediaTrimestral: 0,
      formulaAplicada: 'Sem componentes lançadas no trimestre (0)'
    };
  }

  // Regra Exata (trimestre fechado): onde devia haver nota e não tiver, considera-se estritamente 0
  const macVal = temMac ? Math.min(escala, Math.max(0, macParsed!)) : 0;
  const nppVal = temNpp ? Math.min(escala, Math.max(0, nppParsed!)) : 0;
  const nptVal = temNpt ? Math.min(escala, Math.max(0, nptParsed!)) : 0;

  const parsePeso = (val: unknown, fallback: number): number => {
    if (val === undefined || val === null || val === '') return fallback;
    const num = Number(String(val).replace(/,/g, '.'));
    return !isNaN(num) && num >= 0 ? num : fallback;
  };

  // 1. Verificar se há fórmula personalizada expressa para o trimestre em questão
  const formulaTrimestreEspecifica =
    trimestre === 3
      ? (regra?.formula3Trimestre || regra?.formulaTerceiroTrimestre)
      : (trimestre === 1
          ? (regra?.formula1Trimestre || regra?.formulaPrimeirosTrimestres)
          : (regra?.formula2Trimestre || regra?.formulaPrimeirosTrimestres));

  const formulaTexto = formulaTrimestreEspecifica || regra?.formulaTrimestral || regra?.formulaCustom;

  if (formulaTexto && (!formulaTexto.toUpperCase().includes('NPP') || nppAtivo)) {
    const res = avaliarExpressaoNota(formulaTexto, {
      MAC: macVal,
      NPP: nppVal,
      NPT: nptVal,
      PT: nptVal,
      PA: macVal
    });
    if (res !== null) {
      const finalVal = Math.min(escala, Math.max(0, Math.round(res * 10) / 10));
      return {
        mediaTrimestral: finalVal,
        formulaAplicada: `Fórmula Direção (${trimestre}º Trim.): ${formulaTexto}`
      };
    }
  }

  // 2. Verificar pesos diferenciados do 3º Trimestre vs 1º/2º Trimestres ou padrão
  const pesosAplicaveis =
    trimestre === 3
      ? (regra?.pesosTerceiroTrimestre || regra?.pesosTrimestre)
      : (regra?.pesosPrimeirosTrimestres || regra?.pesosTrimestre);

  if (pesosAplicaveis && regra?.formulaTipo !== 'ARITMETICA_SIMPLES') {
    const wMac = parsePeso(pesosAplicaveis.mac, 1);
    const wNpp = nppAtivo ? parsePeso(pesosAplicaveis.npp, 1) : 0;
    const wNpt = parsePeso(pesosAplicaveis.npt, 1);
    const totalPesos = wMac + wNpp + wNpt;
    if (totalPesos > 0) {
      const mtPond = ((macVal * wMac) + (nppVal * wNpp) + (nptVal * wNpt)) / totalPesos;
      const finalVal = Math.min(escala, Math.max(0, Math.round(mtPond * 10) / 10));
      return {
        mediaTrimestral: finalVal,
        formulaAplicada: `Ponderação Direção (${trimestre}º Trim.): MAC(${wMac})${nppAtivo ? ` + NPP(${wNpp})` : ''} + PT(${wNpt})`
      };
    }
  }

  // 3. Se a Prova do Professor (NPP) estiver desativada nas configurações escolares:
  // Calcula sobre as 2 componentes obrigatórias (MAC e PT), considerando 0 na que faltar.
  if (!nppAtivo) {
    const mt = (macVal + nptVal) / 2;
    return {
      mediaTrimestral: Math.min(escala, Math.max(0, Math.round(mt * 10) / 10)),
      formulaAplicada: 'Padrão MED (NPP Desativado): (MAC + PT) / 2'
    };
  }

  // 4. Média aritmética rigorosa das 3 componentes obrigatórias (MAC, NPP, PT), considerando 0 nas ausentes
  const mt = (macVal + nppVal + nptVal) / 3;

  return {
    mediaTrimestral: Math.min(escala, Math.max(0, Math.round(mt * 10) / 10)),
    formulaAplicada: 'Padrão MED: (MAC + NPP + PT) / 3'
  };
}

/**
 * Calcula a Média Final (MF) e Média de Frequência (MDF) com suporte a:
 * - Trimestres esperados (missing = 0) com pesos reais
 * - Classes finais com Exame / Prova Global (MDF + Exame)
 * - Exame de Recurso quando aplicável
 */
export function calcularMediaFinal3Trimestre(
  mt1: number | null | undefined,
  mt2: number | null | undefined,
  mt3: number | null | undefined,
  exameFinal?: number,
  regra?: RegraCalculoMAC,
  classe: string = '7ª',
  notaRecurso?: number,
  options?: {
    trimestresEsperados?: Array<1 | 2 | 3>;
    regimePeriodos?: RegimePeriodosLetivos;
    exameEsperado?: boolean;
    notaExameEspecial?: number;
  }
): { mediaFinal: number; mdf: number; status: 'Aprovado' | 'Recurso' | 'Reprovado'; formulaDetalhe: string } {
  const escala = obterEscalaMaximaPorNivel(regra?.nivelEnsino, classe);
  const rawAprov = toNotaNumber(regra?.notaMinimaAprovacao);
  const notaAprovacao =
    rawAprov !== undefined &&
    ((escala === 10 && rawAprov <= 7) || (escala === 20 && rawAprov >= 7))
      ? rawAprov
      : (escala === 10 ? 5 : 10);
  const rawMinRec = toNotaNumber(regra?.notaMinimaExameRecurso);
  const notaMinRecurso =
    rawMinRec !== undefined &&
    ((escala === 10 && rawMinRec < 6) || (escala === 20 && rawMinRec >= 5))
      ? rawMinRec
      : (escala === 10 ? 4 : 7);

  const v1Raw = toNotaNumber(mt1);
  const v2Raw = toNotaNumber(mt2);
  const v3Raw = toNotaNumber(mt3);
  const v1 = v1Raw !== undefined ? Math.min(escala, Math.max(0, v1Raw)) : null;
  const v2 = v2Raw !== undefined ? Math.min(escala, Math.max(0, v2Raw)) : null;
  const v3 = v3Raw !== undefined ? Math.min(escala, Math.max(0, v3Raw)) : null;

  let trimestresEsperados: Array<1 | 2 | 3> = options?.trimestresEsperados && options.trimestresEsperados.length > 0
    ? options.trimestresEsperados
    : [];

  if (trimestresEsperados.length === 0) {
    if (v3 !== null || (typeof exameFinal === 'number' && !isNaN(exameFinal))) {
      trimestresEsperados = options?.regimePeriodos === 'Semestral' ? [1, 2] : [1, 2, 3];
    } else if (v2 !== null) {
      trimestresEsperados = [1, 2];
    } else if (v1 !== null) {
      trimestresEsperados = [1];
    }
  }

  const temAlgumTrimestre = v1 !== null || v2 !== null || v3 !== null;
  if (!temAlgumTrimestre && trimestresEsperados.length === 0) {
    const recVal = typeof notaRecurso === 'number' && !isNaN(notaRecurso) ? Math.min(escala, Math.max(0, Math.round(notaRecurso))) : 0;
    const exVal = typeof exameFinal === 'number' && !isNaN(exameFinal) ? Math.min(escala, Math.max(0, Math.round(exameFinal))) : 0;
    const base = Math.max(recVal, exVal);
    return {
      mediaFinal: base,
      mdf: 0,
      status: classe === 'Iniciação' ? 'Aprovado' : (base >= notaAprovacao ? 'Aprovado' : base >= notaMinRecurso ? 'Recurso' : 'Reprovado'),
      formulaDetalhe: 'Sem médias trimestrais lançadas'
    };
  }

  const parsePesoT = (val: unknown, fallback: number): number => {
    if (val === undefined || val === null || val === '') return fallback;
    const num = Number(val);
    return !isNaN(num) && num >= 0 ? num : fallback;
  };

  const getValPeriodo = (p: 1 | 2 | 3): number => (p === 1 ? (v1 ?? 0) : p === 2 ? (v2 ?? 0) : (v3 ?? 0));

  // Média de Frequência Anual (MDF) considerando 0 para períodos esperados sem nota
  let mtGeral = trimestresEsperados.length > 0
    ? trimestresEsperados.reduce((acc, p) => acc + getValPeriodo(p), 0) / trimestresEsperados.length
    : 0;

  let detalhe = trimestresEsperados.length === 3
    ? 'Média das Médias Trimestrais: (MT1 + MT2 + MT3) / 3 (ausentes = 0)'
    : `Média de Frequência (${trimestresEsperados.length} Período${trimestresEsperados.length > 1 ? 's' : ''} esperados, ausentes = 0)`;

  if (regra?.pesosTrimestresMF && regra?.formulaTipo !== 'ARITMETICA_SIMPLES' && trimestresEsperados.length > 0) {
    const w1 = trimestresEsperados.includes(1) ? parsePesoT(regra.pesosTrimestresMF.t1, 1) : 0;
    const w2 = trimestresEsperados.includes(2) ? parsePesoT(regra.pesosTrimestresMF.t2, 1) : 0;
    const w3 = trimestresEsperados.includes(3) ? parsePesoT(regra.pesosTrimestresMF.t3, 1) : 0;
    const totalW = w1 + w2 + w3;
    if (totalW > 0) {
      mtGeral = ((v1 ?? 0) * w1 + (v2 ?? 0) * w2 + (v3 ?? 0) * w3) / totalW;
      detalhe = `Ponderação Trimestral: T1(${w1}) + T2(${w2}) + T3(${w3})`;
    }
  }

  let mf = mtGeral;

  const classesFinaisPadrao = ['6ª', '9ª', '12ª', '13ª'];
  const classesFinais = regra?.classesFinaisConfiguradas || classesFinaisPadrao;
  const ehClasseFinal = classesFinais.some(cf => classe.toLowerCase().includes(cf.toLowerCase()));
  const exameNum = toNotaNumber(exameFinal);
  const temExameExplicito = ehClasseFinal && exameNum !== undefined;

  // 1. Apenas classes finais (6ª, 9ª, 12ª, 13ª) aplicam ponderação com Exame (NE)
  if (ehClasseFinal && (temExameExplicito || options?.exameEsperado)) {
    const exameUsado = temExameExplicito ? Math.min(escala, Math.max(0, exameNum!)) : 0;
    if (regra?.formulaClassesFinaisExame) {
      const res = avaliarExpressaoNota(regra.formulaClassesFinaisExame, {
        MDF: mtGeral,
        MT1: v1 ?? 0,
        MT2: v2 ?? 0,
        MT3: v3 ?? 0,
        NE: exameUsado,
        EXAME: exameUsado
      });
      if (res !== null) {
        mf = res;
        detalhe = `Classe Final com Exame (Fórmula): ${regra.formulaClassesFinaisExame}`;
      }
    } else {
      const pesoNE = parsePesoT(
        regra?.pesoNEClassesFinais ?? (regra?.pesoExameFinal !== undefined ? (regra.pesoExameFinal > 1 ? regra.pesoExameFinal : regra.pesoExameFinal * 100) : undefined),
        60
      );
      const pesoMDF = parsePesoT(
        regra?.pesoMDFClassesFinais ?? (regra?.pesoMediasTrimestrais !== undefined ? (regra.pesoMediasTrimestrais > 1 ? regra.pesoMediasTrimestrais : regra.pesoMediasTrimestrais * 100) : undefined),
        40
      );
      const somaPesosExame = pesoNE + pesoMDF;
      if (somaPesosExame > 0) {
        const fracNE = pesoNE / somaPesosExame;
        const fracMDF = pesoMDF / somaPesosExame;
        mf = (mtGeral * fracMDF) + (exameUsado * fracNE);
        detalhe = `Classe Final: ${Math.round(fracMDF * 100)}% Frequência (MDF) + ${Math.round(fracNE * 100)}% Exame (NE)`;
      }
    }
  } else if (regra?.formulaMediaGeralClasse && trimestresEsperados.length === 3) {
    const res = avaliarExpressaoNota(regra.formulaMediaGeralClasse, {
      MDF: mtGeral,
      MT1: v1 ?? 0,
      MT2: v2 ?? 0,
      MT3: v3 ?? 0
    });
    if (res !== null) {
      mf = res;
      detalhe = `Classes Não Finais (Fórmula): ${regra.formulaMediaGeralClasse}`;
    }
  }

  const recursoNum = toNotaNumber(notaRecurso);
  if (recursoNum !== undefined && recursoNum > mf) {
    mf = recursoNum;
    detalhe = `${detalhe} • Atualizada por Exame de Recurso (${recursoNum}v)`;
  }

  const especialNum = toNotaNumber(options?.notaExameEspecial);
  if (especialNum !== undefined && especialNum > mf) {
    mf = especialNum;
    detalhe = `${detalhe} • Atualizada por Exame Especial (${especialNum}v)`;
  }

  mf = Math.min(escala, Math.max(0, Math.round(mf)));
  const mdfArred = Math.min(escala, Math.max(0, Math.round(mtGeral * 10) / 10));

  let status: 'Aprovado' | 'Recurso' | 'Reprovado' = 'Aprovado';
  if (classe === 'Iniciação') {
    status = 'Aprovado';
  } else if (mf >= notaAprovacao) {
    status = 'Aprovado';
  } else if (mf >= notaMinRecurso) {
    status = 'Recurso';
  } else {
    status = 'Reprovado';
  }

  return { mediaFinal: mf, mdf: mdfArred, status, formulaDetalhe: detalhe };
}


/**
 * Verifica elegibilidade de emissão de Certificado Oficial do MED Angola
 * Para classes finais: 6ª Classe (Primário), 9ª Classe (Iº Ciclo), 12ª / 13ª Classes (IIº Ciclo / Técnico)
 */
export function verificarElegibilidadeCertificado(aluno: Aluno, classe: string): {
  elegivel: boolean;
  mensagem: string;
  classesPendentes: string[];
} {
  const classesFinais: Record<string, string[]> = {
    '6ª': ['1ª', '2ª', '3ª', '4ª', '5ª'],
    '9ª': ['7ª', '8ª'],
    '12ª': ['10ª', '11ª'],
    '13ª': ['10ª', '11ª', '12ª']
  };

  const anterioresExigidas = classesFinais[classe];
  if (!anterioresExigidas) {
    return {
      elegivel: false,
      mensagem: `A ${classe} Classe não é uma classe de conclusão de ciclo oficial com exigência de certificado terminal.`,
      classesPendentes: []
    };
  }

  const historicoRegistado = aluno.historicoAnterior || [];
  const classesRegistadas = historicoRegistado.map(h => h.classe);
  const pendentes = anterioresExigidas.filter(c => !classesRegistadas.includes(c));

  if (pendentes.length > 0) {
    return {
      elegivel: false,
      mensagem: `Histórico incompleto: Falta o registo de aproveitamento das classes (${pendentes.join(', ')}). Insira os dados no Histórico Inteligente antes de emitir o certificado.`,
      classesPendentes: pendentes
    };
  }

  return {
    elegivel: true,
    mensagem: `Aproveitamento histórico de todas as classes (${anterioresExigidas.join(', ')}) validado com sucesso conforme normas do MED Angola.`,
    classesPendentes: []
  };
}

export function validarElegibilidadeCertificado(aluno: Aluno, classe?: string): {
  elegivel: boolean;
  mensagem: string;
  classesPendentes: string[];
} {
  return verificarElegibilidadeCertificado(aluno, classe || aluno.classeId);
}

/**
 * Observação oficial MED para uma disciplina isolada (Mini-Pauta / Lançamento de Notas),
 * respeitando estado do estudante (Desistente, Transferido), escala da classe e regras da escola.
 */
export function obterObservacaoDisciplina(
  notaFinal: number | undefined | null,
  classe: string = '7ª',
  estadoAluno?: string,
  regra?: RegraCalculoMAC
): {
  texto: string;
  categoria: 'Aprovado' | 'Recurso' | 'Reprovado' | 'Desistente' | 'Transferido' | 'Pendente';
} {
  if (estadoAluno === 'Desistente') {
    return { texto: 'Desistente', categoria: 'Desistente' };
  }
  if (estadoAluno === 'Transferido') {
    return { texto: 'Transferido', categoria: 'Transferido' };
  }
  if (notaFinal === undefined || notaFinal === null || isNaN(notaFinal)) {
    return { texto: 'Pendente', categoria: 'Pendente' };
  }
  const clLower = (classe || '').toLowerCase();
  if (clLower.includes('inicia')) {
    return { texto: 'Aprovado', categoria: 'Aprovado' };
  }

  const escala = obterEscalaMaximaPorNivel(regra?.nivelEnsino, classe);
  const notaAprov = regra?.notaMinimaAprovacao ?? (escala === 10 ? 4.5 : 9.5);
  const notaRec = regra?.notaMinimaExameRecurso ?? (escala === 10 ? 4 : 7);

  if (notaFinal >= notaAprov) {
    return { texto: 'Aprovado', categoria: 'Aprovado' };
  }
  if (notaFinal >= notaRec) {
    return { texto: 'Recurso', categoria: 'Recurso' };
  }
  return { texto: 'Reprovado', categoria: 'Reprovado' };
}

/**
 * Observação oficial MED para a Pauta Geral (conjunto de disciplinas),
 * mantendo 100% de coerência entre cada linha da pauta e o resumo estatístico final.
 */
export function obterObservacaoPautaGeral(
  mediasDisciplinas: Array<number | null | undefined>,
  classe: string = '7ª',
  estadoAluno?: string,
  regra?: RegraCalculoMAC
): {
  texto: string;
  totalNegativas: number;
  categoria: 'Aprovado' | 'Recurso' | 'Reprovado' | 'Desistente' | 'Transferido' | 'Pendente';
} {
  if (estadoAluno === 'Desistente') {
    return { texto: 'Desistente', totalNegativas: 0, categoria: 'Desistente' };
  }
  if (estadoAluno === 'Transferido') {
    return { texto: 'Transferido', totalNegativas: 0, categoria: 'Transferido' };
  }

  const validas = mediasDisciplinas.filter((n): n is number => typeof n === 'number' && !isNaN(n));
  if (validas.length === 0) {
    return { texto: 'Pendente', totalNegativas: 0, categoria: 'Pendente' };
  }

  const clLower = (classe || '').toLowerCase();
  if (clLower.includes('inicia')) {
    return { texto: 'Aprovado', totalNegativas: 0, categoria: 'Aprovado' };
  }

  const escala = obterEscalaMaximaPorNivel(regra?.nivelEnsino, classe);
  const notaAprov = regra?.notaMinimaAprovacao ?? (escala === 10 ? 4.5 : 9.5);
  const totalNegativas = validas.filter(n => n < notaAprov).length;

  if (totalNegativas === 0) {
    return { texto: 'Aprovado', totalNegativas, categoria: 'Aprovado' };
  }
  if (totalNegativas <= 2) {
    return { texto: 'Apto Recurso', totalNegativas, categoria: 'Recurso' };
  }
  return { texto: 'Reprovado', totalNegativas, categoria: 'Reprovado' };
}

export interface ResumoAproveitamentoPautaGeral {
  totalMatriculados: number;
  totalAvaliados: number;
  aprovados: number;
  recurso: number;
  reprovados: number;
  desistentesOuTransferidos: number;
  semNotas: number;
  taxaAprovacao: number;
  taxaInsucesso: number;
  mediaNotas: number;
  // Detalhamento por género (Masculino / Feminino)
  avaliadosM: number;
  avaliadosF: number;
  aprovadosM: number;
  aprovadosF: number;
  recursoM: number;
  recursoF: number;
  reprovadosM: number;
  reprovadosF: number;
  taxaAprovacaoM: number;
  taxaAprovacaoF: number;
  mediaNotasM: number;
  mediaNotasF: number;
}

export interface EstadoComponentesPeriodoTurma {
  mac: boolean;
  npp: boolean;
  npt: boolean;
  fecharTotal: boolean;
}

function normalizarDiscCompacta(nome?: string): string {
  return String(nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.\-_()\/]/g, ' ')
    .replace(/\b(de|da|do|das|dos|e|em|a|o)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function notaConsolidadaTemValorReal(n: NotaTrimestralConsolidada): boolean {
  const campos = [
    toNotaNumber(n.mac),
    toNotaNumber(n.npp),
    extrairNptCanonico(n),
    toNotaNumber(n.mediaTrimestral),
    toNotaNumber(n.notaFinal),
    toNotaNumber(n.notaExame),
    toNotaNumber(n.notaRecurso),
    toNotaNumber(n.notaExameEspecial)
  ];
  return campos.some((v) => v !== undefined);
}

/**
 * Determina se um período letivo foi genuinamente encerrado.
 * Evita que configurações antigas com "1º Aberto, 2º Fechado, 3º Fechado" sem notas no 2º/3º
 * penalizem o ano letivo em curso como se todos os trimestres futuros já tivessem terminado.
 */
export function isPeriodoGenuinamenteFechado(
  periodoNum: 1 | 2 | 3,
  periodosConfig: PeriodoLetivoConfig[] = [],
  notasScope: NotaTrimestralConsolidada[] = [],
  regimePeriodos: RegimePeriodosLetivos = 'Trimestral'
): boolean {
  const cfg = periodosConfig.find(
    (p) => Number(p.numero) === periodoNum || extrairNumeroPeriodo(p.trimestre) === periodoNum
  );
  if (!cfg || cfg.estado !== 'Fechado') return false;
  if (periodoNum === 1) return true;

  const algumAnteriorAberto = periodosConfig.some((p) => {
    const n = Number(p.numero) || extrairNumeroPeriodo(p.trimestre) || 0;
    return n >= 1 && n < periodoNum && p.estado === 'Aberto';
  });
  if (!algumAnteriorAberto) return true;

  return notasScope.some((n) => {
    if (!notaConsolidadaTemValorReal(n)) return false;
    const p = extrairNumeroPeriodo(n.trimestre);
    if (!p) return false;
    const pNorm = regimePeriodos === 'Semestral' && p === 3 ? 2 : p;
    return pNorm >= periodoNum;
  });
}

export function sintetizarNotasComAvaliacoesContinuas(params: {
  alunos: Aluno[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notas?: NotaEstudante[];
  turmasById: Map<string, Turma>;
  regrasMAC: RegraCalculoMAC[];
  disciplinas?: Disciplina[];
  escolaId?: string;
  anoLectivo?: string;
  trimestreFiltro?: '1' | '2' | '3' | 'anual';
  regimePeriodos?: RegimePeriodosLetivos;
}): {
  notasCombinadas: NotaTrimestralConsolidada[];
  macRealPorTurmaDiscTri: Set<string>;
} {
  const {
    alunos,
    notasConsolidadas,
    avaliacoes = [],
    notas = [],
    turmasById,
    regrasMAC,
    disciplinas = [],
    escolaId,
    anoLectivo,
    trimestreFiltro = 'anual',
    regimePeriodos = 'Trimestral'
  } = params;

  const macRealPorTurmaDiscTri = new Set<string>();

  const discById = new Map<string, Disciplina>();
  disciplinas.forEach((d) => { if (d?.id) discById.set(d.id, d); });
  const canonIdByNorm = new Map<string, string>();
  const canonIdByComp = new Map<string, string>();
  disciplinas.forEach((d) => {
    const nn = normalizarNomeDisc(d.nome);
    const nc = normalizarDiscCompacta(d.nome);
    if (nn && !canonIdByNorm.has(nn)) canonIdByNorm.set(nn, d.id);
    if (nc && !canonIdByComp.has(nc)) canonIdByComp.set(nc, d.id);
  });
  const resolverDiscCanonKey = (discId?: string, discNome?: string): { id: string; nome: string; nn: string; nc: string } => {
    const idRaw = (discId || '').trim();
    const byId = idRaw ? discById.get(idRaw) : undefined;
    const nomeRaw = (discNome || byId?.nome || '').trim();
    const nn = normalizarNomeDisc(nomeRaw);
    const nc = normalizarDiscCompacta(nomeRaw);
    const canonId =
      (byId?.id) ||
      (nn ? canonIdByNorm.get(nn) : undefined) ||
      (nc ? canonIdByComp.get(nc) : undefined) ||
      idRaw ||
      nn ||
      nc;
    return { id: canonId, nome: nomeRaw, nn, nc };
  };

  const alunosIdsSetEscopo = alunos.length > 0 ? new Set(alunos.map(a => a.id)) : null;
  const notasBase = notasConsolidadas.filter((n) => {
    if (escolaId && escolaId !== 'todas' && n.escolaId && n.escolaId !== escolaId) return false;
    if (escolaId && escolaId !== 'todas' && alunosIdsSetEscopo && n.alunoId && !alunosIdsSetEscopo.has(n.alunoId)) return false;
    if (anoLectivo && anoLectivo !== 'todos' && n.anoLectivo && n.anoLectivo !== anoLectivo) return false;
    if (trimestreFiltro !== 'anual') {
      const pNum = extrairNumeroPeriodo(n.trimestre);
      if (regimePeriodos === 'Semestral' && Number(trimestreFiltro) === 2) {
        if (pNum !== 2 && pNum !== 3) return false;
      } else if (String(pNum ?? n.trimestre) !== String(trimestreFiltro)) {
        return false;
      }
    }
    return true;
  });

  if (avaliacoes.length === 0 || notas.length === 0) {
    return { notasCombinadas: notasBase, macRealPorTurmaDiscTri };
  }

  const notasPorAvId = new Map<string, NotaEstudante[]>();
  for (const nt of notas) {
    if (alunosIdsSetEscopo && nt?.alunoId && !alunosIdsSetEscopo.has(nt.alunoId)) continue;
    const v = toNotaNumber(nt?.valorNota);
    if (!nt?.avaliacaoId || v === undefined) continue;
    const arr = notasPorAvId.get(nt.avaliacaoId);
    if (arr) arr.push({ ...nt, valorNota: v });
    else notasPorAvId.set(nt.avaliacaoId, [{ ...nt, valorNota: v }]);
  }

  const avsEscopo = avaliacoes.filter((av) => {
    if (!av?.id || !av.turmaId) return false;
    if (escolaId && escolaId !== 'todas' && av.escolaId && av.escolaId !== escolaId) return false;
    if (escolaId && escolaId !== 'todas' && turmasById.size > 0 && !turmasById.has(av.turmaId)) return false;
    if (anoLectivo && anoLectivo !== 'todos' && av.anoLectivo && av.anoLectivo !== anoLectivo) return false;
    if (!notasPorAvId.has(av.id)) return false;
    if (trimestreFiltro !== 'anual') {
      const pNum = extrairNumeroPeriodo(av.trimestre);
      if (regimePeriodos === 'Semestral' && Number(trimestreFiltro) === 2) {
        if (pNum !== 2 && pNum !== 3) return false;
      } else if (String(pNum ?? av.trimestre) !== String(trimestreFiltro)) {
        return false;
      }
    }
    return true;
  });

  if (avsEscopo.length === 0) {
    return { notasCombinadas: notasBase, macRealPorTurmaDiscTri };
  }

  const alunosById = new Map<string, Aluno>();
  const alunosPorTurma = new Map<string, Aluno[]>();
  for (const al of alunos) {
    if (!al?.id) continue;
    alunosById.set(al.id, al);
    if (!al.turmaId || al.estado === 'Desistente' || al.estado === 'Transferido') continue;
    const arr = alunosPorTurma.get(al.turmaId);
    if (arr) arr.push(al);
    else alunosPorTurma.set(al.turmaId, [al]);
  }

  const gruposAv = new Map<string, {
    turmaId: string;
    disciplinaId: string;
    disciplinaNome: string;
    nn: string;
    nc: string;
    tri: 1 | 2 | 3;
    avsMac: AvaliacaoCriada[];
    avsNpp: AvaliacaoCriada[];
    avsNpt: AvaliacaoCriada[];
    avsExame: AvaliacaoCriada[];
    avsRecurso: AvaliacaoCriada[];
    avsEspecial: AvaliacaoCriada[];
    notasGrupo: NotaEstudante[];
    escolaId: string;
    anoLectivo?: string;
  }>();

  for (const av of avsEscopo) {
    const tri = extrairNumeroPeriodo(av.trimestre) || 1;
    const discInfo = resolverDiscCanonKey(av.disciplinaId, av.disciplinaNome);
    if (!discInfo.id) continue;
    const gk = `${av.turmaId}::${discInfo.id}::${tri}`;
    let g = gruposAv.get(gk);
    if (!g) {
      g = {
        turmaId: av.turmaId,
        disciplinaId: discInfo.id,
        disciplinaNome: discInfo.nome,
        nn: discInfo.nn,
        nc: discInfo.nc,
        tri,
        avsMac: [],
        avsNpp: [],
        avsNpt: [],
        avsExame: [],
        avsRecurso: [],
        avsEspecial: [],
        notasGrupo: [],
        escolaId: av.escolaId,
        anoLectivo: av.anoLectivo
      };
      gruposAv.set(gk, g);
    }

    const classeAv = classificarTipoAvaliacao(av);
    if (classeAv === 'NPT') g.avsNpt.push(av);
    else if (classeAv === 'NPP') g.avsNpp.push(av);
    else if (classeAv === 'EXAME') g.avsExame.push(av);
    else if (classeAv === 'RECURSO') g.avsRecurso.push(av);
    else if (classeAv === 'ESPECIAL') g.avsEspecial.push(av);
    else {
      g.avsMac.push(av);
      macRealPorTurmaDiscTri.add(`${av.turmaId}::${av.disciplinaId}::${tri}`);
      macRealPorTurmaDiscTri.add(`${av.turmaId}::${discInfo.id}::${tri}`);
      if (discInfo.nn) macRealPorTurmaDiscTri.add(`${av.turmaId}::${discInfo.nn}::${tri}`);
    }

    const nAv = notasPorAvId.get(av.id) || [];
    for (const item of nAv) g.notasGrupo.push(item);
  }

  const combinadas = [...notasBase];
  const existePorTurmaMap = new Map<string, number>();
  const existePorAlunoDiscMap = new Map<string, number>();
  combinadas.forEach((n, idx) => {
    const alObj = alunosById.get(n.alunoId);
    const tId = (n.turmaId || alObj?.turmaId || '').trim();
    const p = extrairNumeroPeriodo(n.trimestre) || 1;
    const discInfo = resolverDiscCanonKey(n.disciplinaId, n.disciplinaNome);
    if (!n.alunoId) return;
    if (n.disciplinaId) {
      existePorTurmaMap.set(`${n.alunoId}::${tId}::${n.disciplinaId.trim()}::${p}`, idx);
      existePorAlunoDiscMap.set(`${n.alunoId}::${n.disciplinaId.trim()}::${p}`, idx);
    }
    if (discInfo.id) {
      existePorTurmaMap.set(`${n.alunoId}::${tId}::${discInfo.id}::${p}`, idx);
      existePorAlunoDiscMap.set(`${n.alunoId}::${discInfo.id}::${p}`, idx);
    }
    if (discInfo.nn) {
      existePorTurmaMap.set(`${n.alunoId}::${tId}::${discInfo.nn}::${p}`, idx);
      existePorAlunoDiscMap.set(`${n.alunoId}::${discInfo.nn}::${p}`, idx);
    }
    if (discInfo.nc) {
      existePorTurmaMap.set(`${n.alunoId}::${tId}::${discInfo.nc}::${p}`, idx);
      existePorAlunoDiscMap.set(`${n.alunoId}::${discInfo.nc}::${p}`, idx);
    }
  });

  const mediaNotasTipo = (alunoId: string, avsLista: AvaliacaoCriada[], notasLista: NotaEstudante[], escala: 10 | 20): number | undefined => {
    if (avsLista.length === 0) return undefined;
    const ids = new Set(avsLista.map((a) => a.id));
    const vals = notasLista
      .filter((n) => n.alunoId === alunoId && ids.has(n.avaliacaoId))
      .map((n) => toNotaNumber(n.valorNota))
      .filter((v): v is number => v !== undefined)
      .map((v) => Math.min(escala, Math.max(0, v)));
    if (vals.length === 0) return undefined;
    return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
  };

  const obterRegra = (classe?: string, nivel?: NivelEnsino, escId?: string): RegraCalculoMAC | undefined => {
    const clLower = (classe || '').trim().toLowerCase();
    const escInfo = obterInformacaoEscala(classe, nivel);
    const compat = (r: RegraCalculoMAC) => obterEscalaMaximaPorNivel(r.nivelEnsino, r.classe) === escInfo.escalaMaxima;
    return (
      regrasMAC.find((r) => (!escId || r.escolaId === escId) && clLower && (r.classe || '').trim().toLowerCase() === clLower && compat(r)) ||
      regrasMAC.find((r) => (!escId || r.escolaId === escId) && nivel && r.nivelEnsino === nivel && compat(r)) ||
      regrasMAC.find((r) => clLower && (r.classe || '').trim().toLowerCase() === clLower && compat(r)) ||
      regrasMAC.find((r) => compat(r)) ||
      undefined
    );
  };

  gruposAv.forEach((grupo) => {
    const turmaObj = turmasById.get(grupo.turmaId);
    const classeRef = turmaObj?.classe || '7ª';
    const nivelRef = turmaObj?.nivelEnsino || 'ICiclo';
    const escala = obterEscalaMaximaPorNivel(nivelRef, classeRef);
    const regra: RegraCalculoMAC = obterRegra(classeRef, nivelRef, grupo.escolaId || escolaId) || {
      id: 'regra-fallback',
      escolaId: grupo.escolaId || escolaId || '',
      nivelEnsino: nivelRef,
      classe: classeRef,
      formulaTipo: 'ARITMETICA_SIMPLES',
      minAvaliacoesExigidas: 1,
      maxAvaliacoesPermitidas: 10,
      notaMinimaAprovacao: escala === 10 ? 5 : 9.5,
      notaMinimaExameRecurso: escala === 10 ? 4 : 7,
      descartarMenorNota: false,
      versao: 1,
      atualizadoEm: '',
      atualizadoPor: 'sistema'
    };

    let alunosAlvo = alunosPorTurma.get(grupo.turmaId) || [];
    if (alunosAlvo.length === 0) {
      const idsExtras = Array.from(new Set(grupo.notasGrupo.map(n => n.alunoId).filter(Boolean)));
      alunosAlvo = idsExtras
        .map(id => alunosById.get(id))
        .filter((a): a is Aluno => Boolean(a && a.estado !== 'Desistente' && a.estado !== 'Transferido'));
    }

    for (const al of alunosAlvo) {
      const existingIdx =
        existePorTurmaMap.get(`${al.id}::${grupo.turmaId}::${grupo.disciplinaId}::${grupo.tri}`) ??
        (grupo.nn ? existePorTurmaMap.get(`${al.id}::${grupo.turmaId}::${grupo.nn}::${grupo.tri}`) : undefined) ??
        (grupo.nc ? existePorTurmaMap.get(`${al.id}::${grupo.turmaId}::${grupo.nc}::${grupo.tri}`) : undefined) ??
        existePorAlunoDiscMap.get(`${al.id}::${grupo.disciplinaId}::${grupo.tri}`) ??
        (grupo.nn ? existePorAlunoDiscMap.get(`${al.id}::${grupo.nn}::${grupo.tri}`) : undefined) ??
        (grupo.nc ? existePorAlunoDiscMap.get(`${al.id}::${grupo.nc}::${grupo.tri}`) : undefined);

      const resMac = grupo.avsMac.length > 0
        ? calcularMACEstudante(al.id, grupo.avsMac, grupo.notasGrupo, regra, nivelRef, classeRef)
        : null;
      const macVivo = resMac && resMac.totalAvaliacoesUtilizadas > 0 ? resMac.macCalculada : undefined;
      const nppVivo = mediaNotasTipo(al.id, grupo.avsNpp, grupo.notasGrupo, escala);
      const nptVivo = mediaNotasTipo(al.id, grupo.avsNpt, grupo.notasGrupo, escala);
      const exameVivo = mediaNotasTipo(al.id, grupo.avsExame, grupo.notasGrupo, escala);
      const recursoVivo = mediaNotasTipo(al.id, grupo.avsRecurso, grupo.notasGrupo, escala);
      const especialVivo = mediaNotasTipo(al.id, grupo.avsEspecial, grupo.notasGrupo, escala);

      if (macVivo === undefined && nppVivo === undefined && nptVivo === undefined && exameVivo === undefined && recursoVivo === undefined && especialVivo === undefined) {
        continue;
      }

      if (existingIdx !== undefined) {
        const atual = combinadas[existingIdx];
        const macAtual = toNotaNumber(atual.mac);
        const nppAtual = toNotaNumber(atual.npp);
        const nptAtual = extrairNptCanonico(atual);
        const exameAtual = toNotaNumber(atual.notaExame);
        const recAtual = toNotaNumber(atual.notaRecurso);
        const espAtual = toNotaNumber(atual.notaExameEspecial);
        const ehDirecao = atual.validadaPelaDirecao || atual.origemNota === 'Direcao';

        const novoMac =
          macVivo !== undefined && (macAtual === undefined || (macAtual === 0 && !ehDirecao && macVivo > 0))
            ? macVivo
            : (macAtual ?? atual.mac);
        const novoNpp = nppAtual !== undefined ? nppAtual : nppVivo;
        const novoNpt = nptAtual !== undefined ? nptAtual : nptVivo;
        const novoExame = exameAtual !== undefined ? exameAtual : exameVivo;
        const novoRec = recAtual !== undefined ? recAtual : recursoVivo;
        const novoEsp = espAtual !== undefined ? espAtual : especialVivo;

        combinadas[existingIdx] = {
          ...atual,
          mac: novoMac,
          npp: novoNpp,
          npt: novoNpt,
          provaTrimestral: novoNpt,
          notaExame: novoExame,
          notaRecurso: novoRec,
          notaExameEspecial: novoEsp
        };
      } else {
        const newIdx = combinadas.length;
        const novoReg: NotaTrimestralConsolidada = {
          id: `virtual-mac-${grupo.turmaId}-${grupo.disciplinaId}-${grupo.tri}-${al.id}`,
          escolaId: grupo.escolaId || escolaId || '',
          alunoId: al.id,
          turmaId: grupo.turmaId,
          disciplinaId: grupo.disciplinaId,
          disciplinaNome: grupo.disciplinaNome,
          trimestre: String(grupo.tri) as '1' | '2' | '3',
          anoLectivo: grupo.anoLectivo || turmaObj?.anoLectivo || anoLectivo || '',
          mac: macVivo ?? 0,
          npp: nppVivo,
          npt: nptVivo,
          provaTrimestral: nptVivo,
          notaExame: exameVivo,
          notaRecurso: recursoVivo,
          notaExameEspecial: especialVivo,
          mediaTrimestral: macVivo ?? nptVivo ?? nppVivo ?? 0,
          notaFinal: macVivo ?? nptVivo ?? nppVivo ?? 0,
          faltas: 0,
          validadaPelaDirecao: false
        };
        combinadas.push(novoReg);
        existePorTurmaMap.set(`${al.id}::${grupo.turmaId}::${grupo.disciplinaId}::${grupo.tri}`, newIdx);
        existePorAlunoDiscMap.set(`${al.id}::${grupo.disciplinaId}::${grupo.tri}`, newIdx);
        if (grupo.nn) {
          existePorTurmaMap.set(`${al.id}::${grupo.turmaId}::${grupo.nn}::${grupo.tri}`, newIdx);
          existePorAlunoDiscMap.set(`${al.id}::${grupo.nn}::${grupo.tri}`, newIdx);
        }
      }
    }
  });

  return { notasCombinadas: combinadas, macRealPorTurmaDiscTri };
}

/**
 * Motor Canónico de Taxa de Aproveitamento alinhado 100% com as Pautas Gerais:
 * - Consolida as notas por disciplina e trimestre/ano de cada estudante (incluindo avaliações contínuas ainda não fechadas);
 * - Respeita se a Prova do Professor (NPP) está ativa ou desativada;
 * - Em períodos ainda abertos, calcula aproveitamento progressivo sobre as fases já lançadas (penalizando ausentes em avaliações já aplicadas com 0);
 * - Aplica deliberações homologadas da Comissão de Júri quando existentes;
 * - Classifica cada estudante pela regra oficial `obterObservacaoPautaGeral`;
 * - Calcula `% Aprovação = Aprovados / Avaliados Efectivos * 100` (coerente com as Pautas Gerais).
 */
export function calcularAproveitamentoPautaGeralAlunos(params: {
  alunos: Aluno[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notas?: NotaEstudante[];
  turmas?: Turma[];
  disciplinas?: Disciplina[];
  regrasMAC?: RegraCalculoMAC[];
  juris?: ComissaoJuri[];
  trimestreFiltro?: '1' | '2' | '3' | 'anual';
  anoLectivo?: string;
  nppAtivo?: boolean;
  regimePeriodos?: RegimePeriodosLetivos;
  periodosConfig?: PeriodoLetivoConfig[];
  escolaId?: string;
}): ResumoAproveitamentoPautaGeral {
  const {
    alunos,
    notasConsolidadas,
    avaliacoes = [],
    notas = [],
    turmas = [],
    disciplinas = [],
    regrasMAC = [],
    juris = [],
    trimestreFiltro = 'anual',
    anoLectivo,
    nppAtivo = true,
    regimePeriodos = 'Trimestral',
    periodosConfig = [],
    escolaId,
  } = params;

  const turmasById = new Map<string, Turma>();
  for (const t of turmas) {
    if (t?.id) turmasById.set(t.id, t);
  }

  const { notasCombinadas: notasDoEscopo, macRealPorTurmaDiscTri } = sintetizarNotasComAvaliacoesContinuas({
    alunos,
    notasConsolidadas,
    avaliacoes,
    notas,
    turmasById,
    regrasMAC,
    disciplinas,
    escolaId,
    anoLectivo,
    trimestreFiltro,
    regimePeriodos
  });

  const notasPorAluno = new Map<string, NotaTrimestralConsolidada[]>();
  const notasPorTurma = new Map<string, NotaTrimestralConsolidada[]>();
  const alunoTurmaMap = new Map<string, string>();
  alunos.forEach(a => { if (a?.id && a?.turmaId) alunoTurmaMap.set(a.id, a.turmaId); });

  for (const n of notasDoEscopo) {
    if (!n.alunoId) continue;
    const arr = notasPorAluno.get(n.alunoId);
    if (arr) arr.push(n);
    else notasPorAluno.set(n.alunoId, [n]);

    const tId = n.turmaId || alunoTurmaMap.get(n.alunoId) || 'sem-turma';
    const arrT = notasPorTurma.get(tId);
    if (arrT) arrT.push(n);
    else notasPorTurma.set(tId, [n]);
  }

  const obterRegraAluno = (classe?: string, nivel?: NivelEnsino): RegraCalculoMAC | undefined => {
    const clLower = (classe || '').trim().toLowerCase();
    const escInfo = obterInformacaoEscala(classe, nivel);
    const compat = (r: RegraCalculoMAC) => obterEscalaMaximaPorNivel(r.nivelEnsino, r.classe) === escInfo.escalaMaxima;
    return (
      regrasMAC.find((r) => (!escolaId || r.escolaId === escolaId) && clLower && (r.classe || '').trim().toLowerCase() === clLower && compat(r)) ||
      regrasMAC.find((r) => (!escolaId || r.escolaId === escolaId) && nivel && r.nivelEnsino === nivel && compat(r)) ||
      regrasMAC.find((r) => clLower && (r.classe || '').trim().toLowerCase() === clLower && compat(r)) ||
      regrasMAC.find((r) => compat(r)) ||
      undefined
    );
  };

  // Cache de disciplinas esperadas e períodos esperados por turma
  const contextoTurmaCache = new Map<string, {
    temNotasTurma: boolean;
    discKeys: string[];
    discKeysComNotas: string[];
    exigirTodasDisciplinas: boolean;
    discNomesNorm: Map<string, Set<string>>;
    discNomesComp: Map<string, Set<string>>;
    trimestresEsperados: Array<1 | 2 | 3>;
    exameEsperado: boolean;
    componentesPorDiscPeriodo: Map<string, EstadoComponentesPeriodoTurma>;
  }>();

  const obterContextoTurma = (turmaId: string, turmaAl: Turma | undefined, classeAl: string) => {
    const cacheKey = `${turmaId}::${classeAl}`;
    const cached = contextoTurmaCache.get(cacheKey);
    if (cached) return cached;

    const notasTurma = notasPorTurma.get(turmaId) || [];
    const discNomesNorm = new Map<string, Set<string>>();
    const discNomesComp = new Map<string, Set<string>>();
    const discKeysSet = new Set<string>();
    const discKeysComNotasSet = new Set<string>();
    const nomeParaChave = new Map<string, string>();
    const compParaChave = new Map<string, string>();

    if (disciplinas.length > 0 && turmaAl) {
      const obrigatorias = obterDisciplinasDaClasseComCurso(disciplinas, classeAl, [turmaAl]);
      obrigatorias.forEach(d => {
        const key = (d.id || normalizarNomeDisc(d.nome)).trim();
        const nn = normalizarNomeDisc(d.nome);
        const nc = normalizarDiscCompacta(d.nome);
        if (!key) return;
        discKeysSet.add(key);
        discNomesNorm.set(key, new Set(nn ? [nn] : []));
        discNomesComp.set(key, new Set(nc ? [nc] : []));
        if (nn) nomeParaChave.set(nn, key);
        if (nc) compParaChave.set(nc, key);
      });
    }

    const resolverChaveDiscTurma = (discId?: string, discNome?: string): string => {
      const idD = (discId || '').trim();
      const nn = normalizarNomeDisc(discNome);
      const nc = normalizarDiscCompacta(discNome);
      if (idD && discKeysSet.has(idD)) return idD;
      if (nn && nomeParaChave.has(nn)) return nomeParaChave.get(nn)!;
      if (nc && compParaChave.has(nc)) return compParaChave.get(nc)!;
      if (idD) {
        const discAnt = disciplinas.find(d => d.id === idD);
        if (discAnt) {
          const nnAnt = normalizarNomeDisc(discAnt.nome);
          const ncAnt = normalizarDiscCompacta(discAnt.nome);
          if (nnAnt && nomeParaChave.has(nnAnt)) return nomeParaChave.get(nnAnt)!;
          if (ncAnt && compParaChave.has(ncAnt)) return compParaChave.get(ncAnt)!;
        }
      }
      return '';
    };

    const pautaTurmaValidada =
      trimestreFiltro === 'anual' &&
      juris.some(
        (j) =>
          (j.pautaHomologada || j.estado === 'Validada') &&
          (!anoLectivo || anoLectivo === 'todos' || j.anoLectivo === anoLectivo) &&
          (j.turmasIds?.includes(turmaId) || (classeAl && j.classe === classeAl))
      );

    const componentesPorDiscPeriodo = new Map<string, EstadoComponentesPeriodoTurma>();

    notasTurma.forEach(n => {
      const idD = (n.disciplinaId || '').trim();
      const nn = normalizarNomeDisc(n.disciplinaNome);
      const nc = normalizarDiscCompacta(n.disciplinaNome);
      let key = resolverChaveDiscTurma(idD, n.disciplinaNome);
      if (!key) {
        key = idD || nn;
        if (key) {
          discKeysSet.add(key);
          discNomesNorm.set(key, new Set(nn ? [nn] : []));
          discNomesComp.set(key, new Set(nc ? [nc] : []));
          if (nn) nomeParaChave.set(nn, key);
          if (nc) compParaChave.set(nc, key);
        }
      } else {
        if (nn) {
          discNomesNorm.get(key)?.add(nn);
          nomeParaChave.set(nn, key);
        }
        if (nc) {
          discNomesComp.get(key)?.add(nc);
          compParaChave.set(nc, key);
        }
      }

      if (key && notaConsolidadaTemValorReal(n)) {
        discKeysComNotasSet.add(key);
        const pNumRaw = extrairNumeroPeriodo(n.trimestre) || 1;
        const pNorm = (regimePeriodos === 'Semestral' && pNumRaw === 3 ? 2 : pNumRaw) as 1 | 2 | 3;
        const compKey = `${key}::${pNorm}`;
        const cur = componentesPorDiscPeriodo.get(compKey) || { mac: false, npp: false, npt: false, fecharTotal: false };
        const hasNppRec = nppAtivo && toNotaNumber(n.npp) !== undefined;
        const hasNptRec = extrairNptCanonico(n) !== undefined;
        const macNumRec = toNotaNumber(n.mac);
        const macFromAv = macRealPorTurmaDiscTri.has(`${turmaId}::${idD}::${pNumRaw}`) || macRealPorTurmaDiscTri.has(`${turmaId}::${key}::${pNumRaw}`) || (nn && macRealPorTurmaDiscTri.has(`${turmaId}::${nn}::${pNumRaw}`));
        const hasMacRec = Boolean(macFromAv) || (macNumRec !== undefined && (macNumRec > 0 || (!hasNppRec && !hasNptRec)));

        if (hasMacRec) cur.mac = true;
        if (hasNppRec) cur.npp = true;
        if (hasNptRec) cur.npt = true;
        const triFechado = isPeriodoGenuinamenteFechado(pNorm, periodosConfig, notasTurma, regimePeriodos);
        const todasIniciadas = cur.mac && (!nppAtivo || cur.npp) && cur.npt;
        cur.fecharTotal = triFechado || pautaTurmaValidada || todasIniciadas;
        componentesPorDiscPeriodo.set(compKey, cur);
      }
    });

    const temNotasTurma = discKeysComNotasSet.size > 0;

    const maxPeriodoRegime = (regimePeriodos === 'Semestral' ? 2 : 3) as 1 | 2 | 3;
    const periodoFinalFechado = isPeriodoGenuinamenteFechado(maxPeriodoRegime, periodosConfig, notasTurma, regimePeriodos);
    const periodoEspecificoFechado =
      trimestreFiltro !== 'anual' &&
      isPeriodoGenuinamenteFechado(Number(trimestreFiltro) as 1 | 2 | 3, periodosConfig, notasTurma, regimePeriodos);
    const exigirTodasDisciplinas = periodoFinalFechado || periodoEspecificoFechado || pautaTurmaValidada;

    const trimestresEsperados = resolverTrimestresEsperadosScope(
      notasTurma,
      periodosConfig,
      regimePeriodos,
      trimestreFiltro
    );
    const exameEsperado = trimestreFiltro === 'anual' && notasTurma.some(n => typeof n.notaExame === 'number' && !isNaN(n.notaExame));

    const ctx = {
      temNotasTurma,
      discKeys: Array.from(discKeysSet),
      discKeysComNotas: Array.from(discKeysComNotasSet),
      exigirTodasDisciplinas,
      discNomesNorm,
      discNomesComp,
      trimestresEsperados,
      exameEsperado,
      componentesPorDiscPeriodo
    };
    contextoTurmaCache.set(cacheKey, ctx);
    return ctx;
  };

  let aprovados = 0;
  let recurso = 0;
  let reprovados = 0;
  let desistentesOuTransferidos = 0;
  let semNotas = 0;
  let somaMediasAlunos = 0;
  let countMediasAlunos = 0;

  let aprovadosM = 0;
  let aprovadosF = 0;
  let recursoM = 0;
  let recursoF = 0;
  let reprovadosM = 0;
  let reprovadosF = 0;
  let somaMediasM = 0;
  let somaMediasF = 0;
  let countMediasM = 0;
  let countMediasF = 0;

  // Pré-indexação dos júris homologados para evitar busca linear por aluno
  const jurisValidos = juris.filter(
    (j) =>
      (j.pautaHomologada || j.estado === 'Validada') &&
      (!anoLectivo || anoLectivo === 'todos' || j.anoLectivo === anoLectivo) &&
      (!escolaId || escolaId === 'todas' || !j.escolaId || j.escolaId === escolaId)
  );
  const juriPorTurma = new Map<string, ComissaoJuri>();
  const juriPorClasse = new Map<string, ComissaoJuri>();
  for (const j of jurisValidos) {
    if (j.turmasIds) {
      for (const tid of j.turmasIds) {
        if (tid && !juriPorTurma.has(tid)) juriPorTurma.set(tid, j);
      }
    }
    if (j.classe && !juriPorClasse.has(j.classe)) {
      juriPorClasse.set(j.classe, j);
    }
  }

  for (const al of alunos) {
    if (escolaId && escolaId !== 'todas' && al.escolaId && al.escolaId !== escolaId) continue;
    const isFeminino = al.genero === 'F';
    const turmaAl = turmasById.get(al.turmaId);
    const classeAl = turmaAl?.classe || al.classeId || '7ª';
    const nivelAl = turmaAl?.nivelEnsino;
    const regra = obterRegraAluno(classeAl, nivelAl);

    if (al.estado === 'Desistente' || al.estado === 'Transferido') {
      desistentesOuTransferidos++;
      continue;
    }

    const ctxTurma = obterContextoTurma(al.turmaId || 'sem-turma', turmaAl, classeAl);
    const notasAl = notasPorAluno.get(al.id) || [];
    const juriAl = juriPorTurma.get(al.turmaId) || juriPorClasse.get(classeAl);
    const deliberacao = juriAl?.deliberacoes?.[al.id];

    const porDisciplina = new Map<string, NotaTrimestralConsolidada[]>();
    for (const n of notasAl) {
      const idDisc = (n.disciplinaId || '').trim();
      const nn = normalizarNomeDisc(n.disciplinaNome);
      const nc = normalizarDiscCompacta(n.disciplinaNome);
      let key = idDisc && ctxTurma.discNomesNorm.has(idDisc) ? idDisc : '';
      if (!key && nn) {
        for (const [k, setN] of ctxTurma.discNomesNorm.entries()) {
          if (setN.has(nn)) { key = k; break; }
        }
      }
      if (!key && nc) {
        for (const [k, setC] of ctxTurma.discNomesComp.entries()) {
          if (setC.has(nc)) { key = k; break; }
        }
      }
      key = (key || idDisc || nn).trim();
      if (!key) continue;
      const list = porDisciplina.get(key);
      if (list) list.push(n);
      else porDisciplina.set(key, [n]);
    }

    const mediasPorDisc = new Map<string, number>();

    porDisciplina.forEach((recs, discKey) => {
      const componentesPeriodo = new Map<1 | 2 | 3, EstadoComponentesPeriodoTurma>();
      ([1, 2, 3] as Array<1 | 2 | 3>).forEach((p) => {
        const comp = ctxTurma.componentesPorDiscPeriodo.get(`${discKey}::${p}`);
        if (comp) componentesPeriodo.set(p, comp);
      });
      const val = calcularValorDisciplinaPeriodo(
        recs,
        trimestreFiltro,
        classeAl,
        regra,
        nppAtivo,
        regimePeriodos,
        periodosConfig,
        ctxTurma.trimestresEsperados,
        ctxTurma.exameEsperado,
        componentesPeriodo
      );
      if (val !== null && !isNaN(val)) {
        const arred = trimestreFiltro === 'anual' ? Math.round(val) : Math.round(val * 10) / 10;
        mediasPorDisc.set(discKey, arred);
      }
    });

    // Só atribuir 0 para disciplinas obrigatórias sem nota quando o período está efetivamente encerrado/homologado
    if (ctxTurma.exigirTodasDisciplinas && ctxTurma.temNotasTurma && ctxTurma.discKeys.length > 0) {
      ctxTurma.discKeys.forEach((dKey) => {
        if (!mediasPorDisc.has(dKey)) {
          mediasPorDisc.set(dKey, 0);
        }
      });
    }

    if (deliberacao?.notasAlteradas && deliberacao.notasAlteradas.length > 0) {
      deliberacao.notasAlteradas.forEach((alt) => {
        if (typeof alt.novaNota === 'number' && !isNaN(alt.novaNota)) {
          const altId = (alt.disciplinaId || '').trim();
          const altNn = normalizarNomeDisc(alt.disciplinaNome);
          let targetKey = altId && mediasPorDisc.has(altId) ? altId : '';
          if (!targetKey && altNn) {
            for (const [k, setN] of ctxTurma.discNomesNorm.entries()) {
              if (setN.has(altNn)) { targetKey = k; break; }
            }
          }
          const finalKey = targetKey || altId || altNn;
          const arredAlt = trimestreFiltro === 'anual' ? Math.round(alt.novaNota) : Math.round(alt.novaNota * 10) / 10;
          if (finalKey) mediasPorDisc.set(finalKey, arredAlt);
        }
      });
    }

    const mediasDisciplinas = Array.from(mediasPorDisc.values());

    const obs = obterObservacaoPautaGeral(mediasDisciplinas, classeAl, al.estado, regra);
    let categoriaFinal = obs.categoria;

    if (deliberacao?.decisao === 'Aprovar') {
      categoriaFinal = 'Aprovado';
    } else if (deliberacao?.decisao === 'Recurso') {
      categoriaFinal = 'Recurso';
    } else if (deliberacao?.decisao === 'Nao_Aprovar') {
      categoriaFinal = 'Reprovado';
    }

    if (categoriaFinal === 'Pendente') {
      semNotas++;
    } else {
      if (categoriaFinal === 'Aprovado') {
        aprovados++;
        if (isFeminino) aprovadosF++;
        else aprovadosM++;
      } else if (categoriaFinal === 'Recurso') {
        recurso++;
        if (isFeminino) recursoF++;
        else recursoM++;
      } else if (categoriaFinal === 'Reprovado') {
        reprovados++;
        if (isFeminino) reprovadosF++;
        else reprovadosM++;
      }

      if (mediasDisciplinas.length > 0) {
        const mediaAl = mediasDisciplinas.reduce((a, b) => a + b, 0) / mediasDisciplinas.length;
        somaMediasAlunos += mediaAl;
        countMediasAlunos++;
        if (isFeminino) {
          somaMediasF += mediaAl;
          countMediasF++;
        } else {
          somaMediasM += mediaAl;
          countMediasM++;
        }
      }
    }
  }

  const totalAvaliados = aprovados + recurso + reprovados;
  const avaliadosM = aprovadosM + recursoM + reprovadosM;
  const avaliadosF = aprovadosF + recursoF + reprovadosF;
  const taxaAprovacao = totalAvaliados > 0 ? Math.round((aprovados / totalAvaliados) * 100) : 0;
  const taxaInsucesso = totalAvaliados > 0 ? Math.round(((recurso + reprovados) / totalAvaliados) * 100) : 0;
  const mediaNotas = countMediasAlunos > 0 ? Math.round((somaMediasAlunos / countMediasAlunos) * 10) / 10 : 0;
  const taxaAprovacaoM = avaliadosM > 0 ? Math.round((aprovadosM / avaliadosM) * 100) : 0;
  const taxaAprovacaoF = avaliadosF > 0 ? Math.round((aprovadosF / avaliadosF) * 100) : 0;
  const mediaNotasM = countMediasM > 0 ? Math.round((somaMediasM / countMediasM) * 10) / 10 : 0;
  const mediaNotasF = countMediasF > 0 ? Math.round((somaMediasF / countMediasF) * 10) / 10 : 0;

  return {
    totalMatriculados: alunos.length,
    totalAvaliados,
    aprovados,
    recurso,
    reprovados,
    desistentesOuTransferidos,
    semNotas,
    taxaAprovacao,
    taxaInsucesso,
    mediaNotas,
    avaliadosM,
    avaliadosF,
    aprovadosM,
    aprovadosF,
    recursoM,
    recursoF,
    reprovadosM,
    reprovadosF,
    taxaAprovacaoM,
    taxaAprovacaoF,
    mediaNotasM,
    mediaNotasF,
  };
}

export interface MediaDisciplinaClasse {
  disciplinaId: string;
  disciplinaNome: string;
  media: number | null;
  alunosAvaliados: number;
}

export interface ResultadoMediaGeralClasse {
  classe: string;
  mediaGeral: number | null;
  totalDisciplinasNecessarias: number;
  disciplinasComNotas: number;
  disciplinasPendentes: number;
  coberturaPct: number;
  totalAlunosAvaliados: number;
  mediasPorDisciplina: MediaDisciplinaClasse[];
}

function normalizarClasseSimples(cls?: string): string {
  const s = String(cls || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('inicia')) return 'iniciação';
  const m = s.match(/(\d{1,2})/);
  return m ? `${m[1]}ª` : s;
}

export function normalizarNomeDisc(nome?: string): string {
  return String(nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function obterDisciplinasDaClasseComCurso(
  disciplinas: Disciplina[],
  classe: string,
  turmasDaClasse: Turma[]
): Disciplina[] {
  const clsNorm = normalizarClasseSimples(classe);
  if (!clsNorm) return [];

  const cursosTurmas = Array.from(
    new Set(
      turmasDaClasse
        .map((t) => normalizarNomeDisc(t.curso))
        .filter(Boolean)
    )
  );
  const ehSegundoCiclo = ['10ª', '11ª', '12ª', '13ª'].includes(clsNorm);
  const ehPrimeiroCiclo = ['7ª', '8ª', '9ª'].includes(clsNorm);

  const mapPorId = new Map<string, Disciplina>();
  for (const d of disciplinas) {
    if (!d) continue;
    const classesDisc = Array.isArray(d.classes) && d.classes.length > 0
      ? d.classes.map(normalizarClasseSimples)
      : d.classe
        ? [normalizarClasseSimples(d.classe)]
        : [];

    let pertenceClasse = classesDisc.includes(clsNorm);
    if (!pertenceClasse && classesDisc.length === 0 && d.nivelEnsino) {
      if (d.nivelEnsino === 'Iniciacao' && clsNorm === 'iniciação') pertenceClasse = true;
      else if (d.nivelEnsino === 'Primario' && ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª'].includes(clsNorm)) pertenceClasse = true;
      else if (d.nivelEnsino === 'ICiclo' && ehPrimeiroCiclo) pertenceClasse = true;
      else if ((d.nivelEnsino === 'IICiclo' || d.nivelEnsino === 'EnsinoTecnico') && ehSegundoCiclo) pertenceClasse = true;
    }

    if (!pertenceClasse) continue;

    if (ehSegundoCiclo && cursosTurmas.length > 0 && d.componente !== 'Geral') {
      const temCursosArr = Array.isArray(d.cursos) && d.cursos.length > 0 && !d.cursos.includes('TODOS');
      const temCursoStr = Boolean(d.curso && d.curso.trim() && d.curso.trim().toUpperCase() !== 'TODOS');
      if (temCursosArr || temCursoStr) {
        const cursosDisc: string[] = [];
        if (temCursosArr) cursosDisc.push(...d.cursos!.map(normalizarNomeDisc));
        if (temCursoStr) cursosDisc.push(normalizarNomeDisc(d.curso!));
        const casaCurso = cursosTurmas.some((cT) => cursosDisc.some((cD) => cD === cT || cD.includes(cT) || cT.includes(cD)));
        if (!casaCurso) continue;
      }
    }

    const chave = d.id || normalizarNomeDisc(d.nome);
    if (chave && !mapPorId.has(chave)) {
      mapPorId.set(chave, d);
    }
  }
  return Array.from(mapPorId.values());
}

export function extrairNumeroPeriodo(raw: unknown): 1 | 2 | 3 | null {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (s === '1' || s.startsWith('1') || /^i(\b|\s|º|°|-)/.test(s)) return 1;
  if (s === '2' || s.startsWith('2') || /^ii(\b|\s|º|°|-)/.test(s)) return 2;
  if (s === '3' || s.startsWith('3') || /^iii(\b|\s|º|°|-)/.test(s)) return 3;
  return null;
}

export function resolverTrimestresEsperadosScope(
  notasScope: NotaTrimestralConsolidada[],
  periodosConfig: PeriodoLetivoConfig[] = [],
  regimePeriodos: RegimePeriodosLetivos = 'Trimestral',
  trimestreFiltro: '1' | '2' | '3' | 'anual' = 'anual'
): Array<1 | 2 | 3> {
  if (trimestreFiltro !== 'anual') {
    const n = Number(trimestreFiltro);
    return [n === 2 ? 2 : n === 3 ? 3 : 1];
  }
  const maxAllowed = regimePeriodos === 'Semestral' ? 2 : 3;
  let maxPeriodo = 0;

  notasScope.forEach(n => {
    if (!notaConsolidadaTemValorReal(n)) return;
    const p = extrairNumeroPeriodo(n.trimestre);
    if (p) {
      const pNorm = regimePeriodos === 'Semestral' && p === 3 ? 2 : p;
      if (pNorm > maxPeriodo) maxPeriodo = pNorm;
    }
  });

  periodosConfig.forEach(cfg => {
    const p = (Number(cfg.numero) || extrairNumeroPeriodo(cfg.trimestre) || 0) as 1 | 2 | 3;
    if (p >= 1 && p <= maxAllowed && isPeriodoGenuinamenteFechado(p, periodosConfig, notasScope, regimePeriodos)) {
      if (p > maxPeriodo) maxPeriodo = p;
    }
  });

  if (maxPeriodo === 0) return [];
  const res: Array<1 | 2 | 3> = [];
  for (let i = 1; i <= Math.min(maxAllowed, maxPeriodo); i++) {
    res.push(i as 1 | 2 | 3);
  }
  return res;
}

function calcularMediaTrimestralComEstadoComponentes(
  rec: NotaTrimestralConsolidada,
  regra: RegraCalculoMAC | undefined,
  periodoNum: number,
  classe: string,
  nppAtivo: boolean,
  compEstado?: EstadoComponentesPeriodoTurma
): number | null {
  const escala = obterEscalaMaximaPorNivel(regra?.nivelEnsino, classe);
  const macNum = toNotaNumber(rec.mac);
  const nppNum = nppAtivo ? toNotaNumber(rec.npp) : undefined;
  const ptNum = extrairNptCanonico(rec);
  const temMac = macNum !== undefined;
  const temNpp = nppAtivo && nppNum !== undefined;
  const temNpt = ptNum !== undefined;
  const temMacReal = temMac && (macNum! > 0 || compEstado?.mac === true || (!temNpp && !temNpt));
  const temInputs = temMacReal || temNpp || temNpt;

  if (!temInputs) {
    const cand = toNotaNumber(rec.mediaTrimestral) ?? toNotaNumber(rec.notaFinal);
    return cand !== undefined ? Math.min(escala, Math.max(0, cand)) : null;
  }

  // Se período encerrado/homologado OU todas as fases já foram iniciadas na turma, aplica fórmula integral (faltas = 0)
  if (compEstado?.fecharTotal) {
    return calcularNotaTrimestralDinamica(
      temMac ? macNum : undefined,
      temNpp ? nppNum : undefined,
      temNpt ? ptNum : undefined,
      regra,
      periodoNum,
      classe,
      nppAtivo
    ).mediaTrimestral;
  }

  // Em período aberto (ou quando compEstado indica quais componentes foram lançadas),
  // avalia TODAS as componentes efectivamente presentes (MAC, NPP, NPT/PT),
  // sem descartar provas trimestrais nem dividir MAC sozinho por 3.
  const usarMac = Boolean((compEstado ? compEstado.mac : false) || temMacReal);
  const usarNpp = Boolean(nppAtivo && ((compEstado ? compEstado.npp : false) || temNpp));
  const usarNpt = Boolean((compEstado ? compEstado.npt : false) || temNpt);

  if ((usarMac ? 1 : 0) + (usarNpp ? 1 : 0) + (usarNpt ? 1 : 0) === 0) {
    const cand = toNotaNumber(rec.mediaTrimestral) ?? toNotaNumber(rec.notaFinal);
    return cand !== undefined ? Math.min(escala, Math.max(0, cand)) : null;
  }

  // Se todas as componentes obrigatórias estão ativas, usa a fórmula completa configurada
  if (usarMac && (!nppAtivo || usarNpp) && usarNpt) {
    return calcularNotaTrimestralDinamica(
      temMac ? macNum : undefined,
      temNpp ? nppNum : undefined,
      temNpt ? ptNum : undefined,
      regra,
      periodoNum,
      classe,
      nppAtivo
    ).mediaTrimestral;
  }

  const macVal = temMac ? Math.min(escala, Math.max(0, macNum!)) : 0;
  const nppVal = temNpp ? Math.min(escala, Math.max(0, nppNum!)) : 0;
  const nptVal = temNpt ? Math.min(escala, Math.max(0, ptNum!)) : 0;

  const pesos = obterPesosTrimestreDaRegra(regra, periodoNum, nppAtivo);
  const wMac = usarMac ? pesos.wMac : 0;
  const wNpp = usarNpp ? pesos.wNpp : 0;
  const wNpt = usarNpt ? pesos.wNpt : 0;

  const somaPesos = wMac + wNpp + wNpt;
  if (somaPesos <= 0) return 0;

  const somaPond = (usarMac ? macVal * wMac : 0) + (usarNpp ? nppVal * wNpp : 0) + (usarNpt ? nptVal * wNpt : 0);
  const mtProg = somaPond / somaPesos;
  return Math.min(escala, Math.max(0, Math.round(mtProg * 10) / 10));
}

export function calcularValorDisciplinaPeriodo(
  recs: NotaTrimestralConsolidada[],
  trimestreFiltro: '1' | '2' | '3' | 'anual',
  classe: string,
  regra: RegraCalculoMAC | undefined,
  nppAtivo: boolean,
  regimePeriodos: RegimePeriodosLetivos = 'Trimestral',
  periodosConfig: PeriodoLetivoConfig[] = [],
  trimestresEsperadosOverride?: Array<1 | 2 | 3>,
  exameEsperado: boolean = false,
  componentesPeriodoMap?: Map<1 | 2 | 3, EstadoComponentesPeriodoTurma>
): number | null {
  const resolvePeriodo = (periodoNum: 1 | 2 | 3): number | null => {
    const recsPeriodo = recs.filter((r) => extrairNumeroPeriodo(r.trimestre) === periodoNum);
    const rec = mesclarRegistrosPeriodo(recsPeriodo);
    if (!rec) return null;
    const comp = componentesPeriodoMap?.get(periodoNum);
    const triFechadoFallback =
      !comp && periodosConfig.length > 0
        ? isPeriodoGenuinamenteFechado(periodoNum, periodosConfig, recs, regimePeriodos)
        : undefined;
    const compEfetivo: EstadoComponentesPeriodoTurma | undefined = comp
      ? comp
      : triFechadoFallback !== undefined
        ? {
            mac: false,
            npp: false,
            npt: false,
            fecharTotal: triFechadoFallback
          }
        : undefined;
    return calcularMediaTrimestralComEstadoComponentes(
      rec,
      regra,
      periodoNum,
      classe,
      nppAtivo,
      compEfetivo
    );
  };

  if (trimestreFiltro !== 'anual') {
    const num = Number(trimestreFiltro) as 1 | 2 | 3;
    if (regimePeriodos === 'Semestral' && num === 2) {
      const v2 = resolvePeriodo(2);
      if (v2 !== null) return v2;
      return resolvePeriodo(3);
    }
    return resolvePeriodo(num);
  }

  // Cálculo anual segmentado pelos períodos letivos esperados (missing = 0)
  const periodosBase: Array<1 | 2 | 3> = regimePeriodos === 'Semestral' ? [1, 2] : [1, 2, 3];
  const valoresPorPeriodo = periodosBase.map((num) => {
    let val = resolvePeriodo(num);
    if (val === null && regimePeriodos === 'Semestral' && num === 2) {
      val = resolvePeriodo(3);
    }
    const cfg = periodosConfig.find((p) => Number(p.numero) === num || extrairNumeroPeriodo(p.trimestre) === num);
    const peso = typeof cfg?.pesoPercentual === 'number' && cfg.pesoPercentual > 0 ? cfg.pesoPercentual : 1;
    return { num, val, peso };
  });

  const presentes = valoresPorPeriodo.filter((x) => x.val !== null);
  const trimestresEsperados = (trimestresEsperadosOverride && trimestresEsperadosOverride.length > 0)
    ? trimestresEsperadosOverride
    : resolverTrimestresEsperadosScope(recs, periodosConfig, regimePeriodos, 'anual');

  // Extrair Exame, Recurso e Exame Especial em TODOS os registos da disciplina
  let exame: number | undefined;
  let recursoNota: number | undefined;
  let exameEspecialNota: number | undefined;
  for (const r of recs) {
    const ex = toNotaNumber(r.notaExame);
    if (ex !== undefined) exame = exame === undefined ? ex : Math.max(exame, ex);
    const recN = toNotaNumber(r.notaRecurso);
    if (recN !== undefined) recursoNota = recursoNota === undefined ? recN : Math.max(recursoNota, recN);
    const espN = toNotaNumber(r.notaExameEspecial);
    if (espN !== undefined) exameEspecialNota = exameEspecialNota === undefined ? espN : Math.max(exameEspecialNota, espN);
  }

  if (presentes.length === 0 && trimestresEsperados.length === 0) {
    const recFinal = mesclarRegistrosPeriodo(recs);
    const nf = toNotaNumber(recFinal?.notaFinal);
    if (nf !== undefined) return nf;
    if (exameEspecialNota !== undefined) return exameEspecialNota;
    if (recursoNota !== undefined) return recursoNota;
    if (exame !== undefined && isClasseFinal(classe, regra)) return exame;
    return null;
  }

  const temPesosPersonalizados = periodosConfig.some((p) => typeof p.pesoPercentual === 'number' && p.pesoPercentual > 0);
  const ehFinal = isClasseFinal(classe, regra);

  if (regimePeriodos === 'Semestral') {
    const ativos = valoresPorPeriodo.filter(p => trimestresEsperados.includes(p.num) || p.val !== null);
    let somaPonderada = 0;
    let somaPesos = 0;
    ativos.forEach((p) => {
      somaPonderada += (p.val ?? 0) * p.peso;
      somaPesos += p.peso;
    });
    const mdfSem = somaPesos > 0 ? somaPonderada / somaPesos : 0;
    const escala = obterEscalaMaximaPorNivel(regra?.nivelEnsino, classe);
    if (ehFinal && (exame !== undefined || exameEsperado)) {
      const exUsado = exame !== undefined ? exame : 0;
      const pesoNE = regra?.pesoNEClassesFinais ?? 60;
      const pesoMDF = regra?.pesoMDFClassesFinais ?? 40;
      const tot = pesoNE + pesoMDF;
      const mf = tot > 0 ? (mdfSem * pesoMDF + exUsado * pesoNE) / tot : mdfSem;
      const candidatas = [mf, recursoNota, exameEspecialNota].filter((v): v is number => v !== undefined);
      return Math.min(escala, Math.max(0, Math.round(Math.max(...candidatas) * 10) / 10));
    }
    const candidatas = [mdfSem, recursoNota, exameEspecialNota].filter((v): v is number => v !== undefined);
    return Math.min(escala, Math.max(0, Math.round(Math.max(...candidatas) * 10) / 10));
  }

  // Regime Trimestral com pesos configurados nos períodos letivos (sem regra especial de exame)
  if (temPesosPersonalizados && (!regra || regra.formulaTipo === 'ARITMETICA_SIMPLES') && !(ehFinal && (exame !== undefined || exameEsperado)) && recursoNota === undefined && exameEspecialNota === undefined) {
    const ativos = valoresPorPeriodo.filter(p => trimestresEsperados.includes(p.num) || p.val !== null);
    let somaPonderada = 0;
    let somaPesos = 0;
    ativos.forEach((p) => {
      somaPonderada += (p.val ?? 0) * p.peso;
      somaPesos += p.peso;
    });
    if (somaPesos > 0) {
      const escala = obterEscalaMaximaPorNivel(regra?.nivelEnsino, classe);
      const val = somaPonderada / somaPesos;
      return Math.min(escala, Math.max(0, Math.round(val * 10) / 10));
    }
  }

  return calcularMediaFinal3Trimestre(
    valoresPorPeriodo[0]?.val ?? null,
    valoresPorPeriodo[1]?.val ?? null,
    valoresPorPeriodo[2]?.val ?? null,
    ehFinal ? exame : undefined,
    regra,
    classe,
    recursoNota,
    {
      trimestresEsperados,
      regimePeriodos,
      exameEsperado: ehFinal && exameEsperado,
      notaExameEspecial: exameEspecialNota
    }
  ).mediaFinal;
}

/**
 * Calcula a Média Geral de uma Classe tendo em conta TODAS as disciplinas necessárias da classe:
 * 1) Identifica todas as disciplinas curriculares obrigatórias/necessárias da classe (mais quaisquer disciplinas avaliadas).
 * 2) Calcula a média de cada disciplina entre os estudantes ativos da classe (alunos em falta em turmas já avaliadas recebem 0).
 * 3) Calcula a Média Geral da Classe considerando todas as disciplinas necessárias (disciplina necessária ainda sem notas numa classe já em avaliação conta 0).
 */
export function calcularMediaGeralDaClasse(params: {
  classe: string;
  turmasDaClasse: Turma[];
  alunosDaClasse: Aluno[];
  disciplinas: Disciplina[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notas?: NotaEstudante[];
  regrasMAC?: RegraCalculoMAC[];
  juris?: ComissaoJuri[];
  trimestreFiltro?: '1' | '2' | '3' | 'anual';
  anoLectivo?: string;
  nppAtivo?: boolean;
  regimePeriodos?: RegimePeriodosLetivos;
  periodosConfig?: PeriodoLetivoConfig[];
  escolaId?: string;
}): ResultadoMediaGeralClasse {
  const {
    classe,
    turmasDaClasse,
    alunosDaClasse,
    disciplinas,
    notasConsolidadas,
    avaliacoes = [],
    notas = [],
    regrasMAC = [],
    juris = [],
    trimestreFiltro = 'anual',
    anoLectivo,
    nppAtivo = true,
    regimePeriodos = 'Trimestral',
    periodosConfig = [],
    escolaId,
  } = params;

  const alunosAtivos = alunosDaClasse.filter((a) => a.estado !== 'Desistente' && a.estado !== 'Transferido');
  const alunosIds = new Set(alunosAtivos.map((a) => a.id));

  const escInfoCls = obterInformacaoEscala(classe, turmasDaClasse[0]?.nivelEnsino);
  const compatCls = (r: RegraCalculoMAC) => obterEscalaMaximaPorNivel(r.nivelEnsino, r.classe) === escInfoCls.escalaMaxima;
  const regra =
    regrasMAC.find((r) => (!escolaId || r.escolaId === escolaId) && normalizarClasseSimples(r.classe) === normalizarClasseSimples(classe) && compatCls(r)) ||
    regrasMAC.find((r) => (!escolaId || r.escolaId === escolaId) && turmasDaClasse[0]?.nivelEnsino && r.nivelEnsino === turmasDaClasse[0].nivelEnsino && compatCls(r)) ||
    regrasMAC.find((r) => compatCls(r)) ||
    undefined;

  const turmasByIdCls = new Map<string, Turma>(turmasDaClasse.map(t => [t.id, t]));
  const { notasCombinadas, macRealPorTurmaDiscTri } = sintetizarNotasComAvaliacoesContinuas({
    alunos: alunosAtivos,
    notasConsolidadas,
    avaliacoes,
    notas,
    turmasById: turmasByIdCls,
    regrasMAC,
    disciplinas,
    escolaId,
    anoLectivo,
    trimestreFiltro,
    regimePeriodos
  });

  const notasDoEscopo = notasCombinadas.filter((n) => alunosIds.has(n.alunoId) && notaConsolidadaTemValorReal(n));

  const trimestresEsperadosClasse = resolverTrimestresEsperadosScope(
    notasDoEscopo,
    periodosConfig,
    regimePeriodos,
    trimestreFiltro
  );
  const exameEsperadoClasse = trimestreFiltro === 'anual' && notasDoEscopo.some(n => typeof n.notaExame === 'number' && !isNaN(n.notaExame));
  const classeTemNotasNoPeriodo = notasDoEscopo.length > 0;

  // Quais turmas já têm notas no período atual
  const turmasComNotasSet = new Set<string>();
  const alunoToTurma = new Map<string, string>();
  alunosAtivos.forEach(a => { if (a.turmaId) alunoToTurma.set(a.id, a.turmaId); });
  notasDoEscopo.forEach(n => {
    const tId = n.turmaId || alunoToTurma.get(n.alunoId);
    if (tId) turmasComNotasSet.add(tId);
  });

  // 1. Disciplinas obrigatórias configuradas para esta classe/cursos
  const discsConfiguradas = obterDisciplinasDaClasseComCurso(disciplinas, classe, turmasDaClasse);
  const discMap = new Map<string, { id: string; nome: string; nomesNorm: Set<string>; nomesComp: Set<string> }>();

  for (const d of discsConfiguradas) {
    const nomeNorm = normalizarNomeDisc(d.nome);
    const nomeComp = normalizarDiscCompacta(d.nome);
    const key = d.id || nomeNorm;
    if (!key) continue;
    discMap.set(key, {
      id: d.id,
      nome: d.nome,
      nomesNorm: new Set(nomeNorm ? [nomeNorm] : []),
      nomesComp: new Set(nomeComp ? [nomeComp] : [])
    });
  }

  const nomeParaChave = new Map<string, string>();
  const compParaChave = new Map<string, string>();
  discMap.forEach((v, k) => {
    v.nomesNorm.forEach((nn) => nomeParaChave.set(nn, k));
    v.nomesComp.forEach((nc) => compParaChave.set(nc, k));
  });

  for (const n of notasDoEscopo) {
    const idDisc = (n.disciplinaId || '').trim();
    const nomeDisc = (n.disciplinaNome || '').trim();
    const nn = normalizarNomeDisc(nomeDisc);
    const nc = normalizarDiscCompacta(nomeDisc);
    if (idDisc && discMap.has(idDisc)) continue;
    if (nn && nomeParaChave.has(nn)) continue;
    if (nc && compParaChave.has(nc)) continue;

    // Resolver disciplina na escola/classe/curso (priorizando catálogo compatível)
    const discById = idDisc ? disciplinas.find(d => d.id === idDisc) : undefined;
    if (discById) {
      const nnB = normalizarNomeDisc(discById.nome);
      const ncB = normalizarDiscCompacta(discById.nome);
      const equ = (nnB && nomeParaChave.get(nnB)) || (ncB && compParaChave.get(ncB));
      if (equ) {
        if (nn) nomeParaChave.set(nn, equ);
        if (nc) compParaChave.set(nc, equ);
        continue;
      }
    }

    const discGlobal = discById || discsConfiguradas.find((d) => nn && (normalizarNomeDisc(d.nome) === nn || normalizarDiscCompacta(d.nome) === nc));
    const nomeResolvido = discGlobal?.nome || nomeDisc;
    if (!nomeResolvido && !idDisc) continue;
    const chave = discGlobal?.id || idDisc || nn;
    if (!chave) continue;
    const normRes = normalizarNomeDisc(nomeResolvido || chave);
    const compRes = normalizarDiscCompacta(nomeResolvido || chave);
    discMap.set(chave, {
      id: discGlobal?.id || idDisc || chave,
      nome: nomeResolvido || chave,
      nomesNorm: new Set([normRes, ...(nn ? [nn] : [])].filter(Boolean)),
      nomesComp: new Set([compRes, ...(nc ? [nc] : [])].filter(Boolean))
    });
    if (nn) nomeParaChave.set(nn, chave);
    if (nc) compParaChave.set(nc, chave);
  }

  const componentesTurmaDiscPeriodo = new Map<string, EstadoComponentesPeriodoTurma>();
  const pautaHomologadaClasse =
    trimestreFiltro === 'anual' &&
    juris.some(
      (j) =>
        (j.pautaHomologada || j.estado === 'Validada') &&
        (!anoLectivo || anoLectivo === 'todos' || j.anoLectivo === anoLectivo) &&
        normalizarClasseSimples(j.classe) === normalizarClasseSimples(classe)
    );

  const notasPorAlunoDisc = new Map<string, Map<string, NotaTrimestralConsolidada[]>>();
  for (const n of notasDoEscopo) {
    const idDisc = (n.disciplinaId || '').trim();
    const nn = normalizarNomeDisc(n.disciplinaNome);
    const nc = normalizarDiscCompacta(n.disciplinaNome);
    const discAnt = idDisc && !discMap.has(idDisc) ? disciplinas.find(d => d.id === idDisc) : undefined;
    const chave =
      (idDisc && discMap.has(idDisc) ? idDisc : undefined) ||
      (nn ? nomeParaChave.get(nn) : undefined) ||
      (nc ? compParaChave.get(nc) : undefined) ||
      (discAnt ? (nomeParaChave.get(normalizarNomeDisc(discAnt.nome)) || compParaChave.get(normalizarDiscCompacta(discAnt.nome))) : undefined) ||
      idDisc ||
      nn;
    if (!chave) continue;

    const tId = (n.turmaId || alunoToTurma.get(n.alunoId) || 'sem-turma').trim();
    const pNumRaw = extrairNumeroPeriodo(n.trimestre) || 1;
    const pNorm = (regimePeriodos === 'Semestral' && pNumRaw === 3 ? 2 : pNumRaw) as 1 | 2 | 3;
    const compKey = `${tId}::${chave}::${pNorm}`;
    const curComp = componentesTurmaDiscPeriodo.get(compKey) || { mac: false, npp: false, npt: false, fecharTotal: false };
    const hasNppRec = nppAtivo && toNotaNumber(n.npp) !== undefined;
    const hasNptRec = extrairNptCanonico(n) !== undefined;
    const macNumRec = toNotaNumber(n.mac);
    const macFromAv = macRealPorTurmaDiscTri.has(`${tId}::${idDisc}::${pNumRaw}`) || macRealPorTurmaDiscTri.has(`${tId}::${chave}::${pNumRaw}`) || (nn && macRealPorTurmaDiscTri.has(`${tId}::${nn}::${pNumRaw}`));
    const hasMacRec = Boolean(macFromAv) || (macNumRec !== undefined && (macNumRec > 0 || (!hasNppRec && !hasNptRec)));
    if (hasMacRec) curComp.mac = true;
    if (hasNppRec) curComp.npp = true;
    if (hasNptRec) curComp.npt = true;
    const triFechado = isPeriodoGenuinamenteFechado(pNorm, periodosConfig, notasDoEscopo, regimePeriodos);
    curComp.fecharTotal = triFechado || pautaHomologadaClasse || (curComp.mac && (!nppAtivo || curComp.npp) && curComp.npt);
    componentesTurmaDiscPeriodo.set(compKey, curComp);

    let mapaAl = notasPorAlunoDisc.get(n.alunoId);
    if (!mapaAl) {
      mapaAl = new Map();
      notasPorAlunoDisc.set(n.alunoId, mapaAl);
    }
    const lista = mapaAl.get(chave);
    if (lista) lista.push(n);
    else mapaAl.set(chave, [n]);
  }

  // 2. Calcular média REAL por disciplina (só penaliza ausentes com 0 quando o período está efetivamente fechado/homologado)
  const maxPeriodoRegCls = (regimePeriodos === 'Semestral' ? 2 : 3) as 1 | 2 | 3;
  const periodoFinalFechadoCls = isPeriodoGenuinamenteFechado(maxPeriodoRegCls, periodosConfig, notasDoEscopo, regimePeriodos);
  const periodoEspecificoFechadoCls =
    trimestreFiltro !== 'anual' &&
    isPeriodoGenuinamenteFechado(Number(trimestreFiltro) as 1 | 2 | 3, periodosConfig, notasDoEscopo, regimePeriodos);
  const exigirZeroParaAusentesClasse = periodoFinalFechadoCls || periodoEspecificoFechadoCls || pautaHomologadaClasse;

  const alunosAvaliadosGeral = new Set<string>();
  const mediasPorDisciplina: MediaDisciplinaClasse[] = [];
  let disciplinasComNotasReais = 0;

  discMap.forEach((discInfo, discKey) => {
    let somaDisc = 0;
    let qtdDisc = 0;
    let teveNotaRealNestaDisc = false;

    for (const al of alunosAtivos) {
      const mapaAl = notasPorAlunoDisc.get(al.id);
      const recs = mapaAl?.get(discKey) || [];
      const compsAl = new Map<1 | 2 | 3, EstadoComponentesPeriodoTurma>();
      ([1, 2, 3] as Array<1 | 2 | 3>).forEach((p) => {
        const c = componentesTurmaDiscPeriodo.get(`${al.turmaId || 'sem-turma'}::${discKey}::${p}`);
        if (c) compsAl.set(p, c);
      });
      let valor = recs.length > 0
        ? calcularValorDisciplinaPeriodo(
            recs,
            trimestreFiltro,
            classe,
            regra,
            nppAtivo,
            regimePeriodos,
            periodosConfig,
            trimestresEsperadosClasse,
            exameEsperadoClasse,
            compsAl
          )
        : null;

      if (trimestreFiltro === 'anual') {
        const juriAl = juris.find(
          (j) =>
            (j.pautaHomologada || j.estado === 'Validada') &&
            (!anoLectivo || anoLectivo === 'todos' || j.anoLectivo === anoLectivo) &&
            (j.turmasIds?.includes(al.turmaId) || normalizarClasseSimples(j.classe) === normalizarClasseSimples(classe))
        );
        const alt = juriAl?.deliberacoes?.[al.id]?.notasAlteradas?.find(
          (x) => x.disciplinaId === discInfo.id || discInfo.nomesNorm.has(normalizarNomeDisc(x.disciplinaNome))
        );
        if (alt && typeof alt.novaNota === 'number' && !isNaN(alt.novaNota)) {
          valor = alt.novaNota;
        }
      }

      if (valor !== null && !isNaN(valor)) {
        const arred = trimestreFiltro === 'anual' ? Math.round(valor) : Math.round(valor * 10) / 10;
        teveNotaRealNestaDisc = true;
        somaDisc += arred;
        qtdDisc += 1;
        alunosAvaliadosGeral.add(al.id);
      } else if (exigirZeroParaAusentesClasse && turmasComNotasSet.has(al.turmaId)) {
        // Apenas em período encerrado/homologado o aluno ausente recebe 0 na média oficial
        somaDisc += 0;
        qtdDisc += 1;
        alunosAvaliadosGeral.add(al.id);
      }
    }

    if (teveNotaRealNestaDisc) {
      disciplinasComNotasReais += 1;
    }

    mediasPorDisciplina.push({
      disciplinaId: discInfo.id,
      disciplinaNome: discInfo.nome,
      media: qtdDisc > 0 ? Math.round((somaDisc / qtdDisc) * 10) / 10 : null,
      alunosAvaliados: qtdDisc,
    });
  });

  // 3. Média Geral da Classe:
  //    - Período aberto: média realista APENAS das disciplinas que já têm notas lançadas (evita derrubar 14.0 para 2.8!).
  //    - Período encerrado / homologado: média sobre todas as disciplinas obrigatórias (pendentes = 0).
  const totalDisciplinasNecessarias = mediasPorDisciplina.length;
  const disciplinasComNotas = disciplinasComNotasReais;
  const disciplinasPendentes = Math.max(0, totalDisciplinasNecessarias - disciplinasComNotas);
  const coberturaPct = totalDisciplinasNecessarias > 0
    ? Math.round((disciplinasComNotas / totalDisciplinasNecessarias) * 100)
    : 0;

  let mediaGeral: number | null = null;
  if (classeTemNotasNoPeriodo && totalDisciplinasNecessarias > 0) {
    if (exigirZeroParaAusentesClasse) {
      const somaDisciplinas = mediasPorDisciplina.reduce((acc, m) => acc + (m.media ?? 0), 0);
      mediaGeral = Math.round((somaDisciplinas / totalDisciplinasNecessarias) * 10) / 10;
    } else {
      const comMediaReal = mediasPorDisciplina.filter((m) => m.media !== null);
      if (comMediaReal.length > 0) {
        const somaReais = comMediaReal.reduce((acc, m) => acc + (m.media as number), 0);
        mediaGeral = Math.round((somaReais / comMediaReal.length) * 10) / 10;
      }
    }
  }

  return {
    classe,
    mediaGeral,
    totalDisciplinasNecessarias,
    disciplinasComNotas,
    disciplinasPendentes,
    coberturaPct,
    totalAlunosAvaliados: alunosAvaliadosGeral.size,
    mediasPorDisciplina,
  };
}

export interface ResultadoPeriodoSegmentado {
  numero: 1 | 2 | 3;
  nome: string;
  estado: 'Aberto' | 'Fechado';
  pesoPercentual: number;
  mediaGeral: number | null;
  totalAlunosAvaliados: number;
  taxaAprovacao: number;
  disciplinasComNotas: number;
}

export interface ResultadoSegmentadoAnoLetivo {
  regime: RegimePeriodosLetivos;
  periodos: ResultadoPeriodoSegmentado[];
  mediaAnualSegmentada: number | null;
}

/**
 * Calcula médias segmentadas ao longo do ano letivo (por Trimestres ou Semestres configurados),
 * respeitando os pesos percentuais e permitindo análise contínua por período e anual.
 */
export function calcularMediasSegmentadasAnoLetivo(params: {
  regime: RegimePeriodosLetivos;
  periodosConfig: PeriodoLetivoConfig[];
  alunos: Aluno[];
  turmas: Turma[];
  disciplinas: Disciplina[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notas?: NotaEstudante[];
  regrasMAC?: RegraCalculoMAC[];
  juris?: ComissaoJuri[];
  anoLectivo?: string;
  nppAtivo?: boolean;
  escolaId?: string;
  classeFiltro?: string;
}): ResultadoSegmentadoAnoLetivo {
  const {
    regime,
    periodosConfig,
    alunos,
    turmas,
    disciplinas,
    notasConsolidadas,
    avaliacoes = [],
    notas = [],
    regrasMAC = [],
    juris = [],
    anoLectivo,
    nppAtivo = true,
    escolaId,
    classeFiltro,
  } = params;

  const numeros: Array<1 | 2 | 3> = regime === 'Semestral' ? [1, 2] : [1, 2, 3];
  const turmasFiltradas = classeFiltro
    ? turmas.filter((t) => normalizarClasseSimples(t.classe) === normalizarClasseSimples(classeFiltro))
    : turmas;
  const turmaIds = new Set(turmasFiltradas.map((t) => t.id));
  const alunosFiltrados = classeFiltro
    ? alunos.filter((a) => normalizarClasseSimples(a.classeId) === normalizarClasseSimples(classeFiltro) || turmaIds.has(a.turmaId))
    : alunos;

  const resultadosPeriodos: ResultadoPeriodoSegmentado[] = numeros.map((num) => {
    const cfg = periodosConfig.find((p) => Number(p.numero) === num || extrairNumeroPeriodo(p.trimestre) === num);
    const triStr = String(num) as '1' | '2' | '3';
    const peso = typeof cfg?.pesoPercentual === 'number' && cfg.pesoPercentual > 0
      ? cfg.pesoPercentual
      : (regime === 'Semestral' ? 50 : (num === 3 ? 33.4 : 33.3));

    const classesMap = new Map<string, Turma[]>();
    turmasFiltradas.forEach((t) => {
      const c = t.classe || 'Outra';
      const arr = classesMap.get(c);
      if (arr) arr.push(t);
      else classesMap.set(c, [t]);
    });

    let somaMediasNorm = 0;
    let qtdClassesComMedia = 0;
    let totalDiscComNotas = 0;

    if (classeFiltro) {
      const resCls = calcularMediaGeralDaClasse({
        classe: classeFiltro,
        turmasDaClasse: turmasFiltradas,
        alunosDaClasse: alunosFiltrados,
        disciplinas,
        notasConsolidadas,
        avaliacoes,
        notas,
        regrasMAC,
        juris,
        trimestreFiltro: triStr,
        anoLectivo,
        nppAtivo,
        regimePeriodos: regime,
        periodosConfig,
        escolaId,
      });
      if (resCls.mediaGeral !== null) {
        somaMediasNorm = resCls.mediaGeral;
        qtdClassesComMedia = 1;
      }
      totalDiscComNotas = resCls.disciplinasComNotas;
    } else {
      classesMap.forEach((tCls, clsNome) => {
        const tClsIds = new Set(tCls.map((t) => t.id));
        const alCls = alunosFiltrados.filter((a) => tClsIds.has(a.turmaId) || normalizarClasseSimples(a.classeId) === normalizarClasseSimples(clsNome));
        const resCls = calcularMediaGeralDaClasse({
          classe: clsNome,
          turmasDaClasse: tCls,
          alunosDaClasse: alCls,
          disciplinas,
          notasConsolidadas,
          avaliacoes,
          notas,
          regrasMAC,
          juris,
          trimestreFiltro: triStr,
          anoLectivo,
          nppAtivo,
          regimePeriodos: regime,
          periodosConfig,
          escolaId,
        });
        if (resCls.mediaGeral !== null) {
          const escala = obterEscalaMaximaPorNivel(tCls[0]?.nivelEnsino, clsNome);
          somaMediasNorm += escala === 10 ? resCls.mediaGeral * 2 : resCls.mediaGeral;
          qtdClassesComMedia += 1;
        }
        totalDiscComNotas += resCls.disciplinasComNotas;
      });
    }

    const aprovResumo = calcularAproveitamentoPautaGeralAlunos({
      alunos: alunosFiltrados,
      notasConsolidadas,
      avaliacoes,
      notas,
      turmas: turmasFiltradas,
      disciplinas,
      regrasMAC,
      juris,
      trimestreFiltro: triStr,
      anoLectivo,
      nppAtivo,
      regimePeriodos: regime,
      periodosConfig,
      escolaId,
    });

    let mediaPeriodo: number | null = null;
    if (qtdClassesComMedia > 0) {
      const raw = somaMediasNorm / qtdClassesComMedia;
      const ehTodasPrimario = !classeFiltro && turmasFiltradas.length > 0 && turmasFiltradas.every((t) => obterEscalaMaximaPorNivel(t.nivelEnsino, t.classe) === 10);
      mediaPeriodo = Math.round((ehTodasPrimario ? raw / 2 : raw) * 10) / 10;
    }

    return {
      numero: num,
      nome: cfg?.nome || `${num}º ${regime === 'Semestral' ? 'Semestre' : 'Trimestre'}`,
      estado: cfg?.estado || 'Aberto',
      pesoPercentual: peso,
      mediaGeral: mediaPeriodo,
      totalAlunosAvaliados: aprovResumo.totalAvaliados,
      taxaAprovacao: aprovResumo.taxaAprovacao,
      disciplinasComNotas: totalDiscComNotas,
    };
  });

  const periodosComMedia = resultadosPeriodos.filter((p) => p.mediaGeral !== null);
  let mediaAnualSegmentada: number | null = null;
  if (periodosComMedia.length > 0) {
    let somaPond = 0;
    let somaPesos = 0;
    periodosComMedia.forEach((p) => {
      const w = p.pesoPercentual > 0 ? p.pesoPercentual : 1;
      somaPond += (p.mediaGeral as number) * w;
      somaPesos += w;
    });
    mediaAnualSegmentada = somaPesos > 0 ? Math.round((somaPond / somaPesos) * 10) / 10 : null;
  }

  return {
    regime,
    periodos: resultadosPeriodos,
    mediaAnualSegmentada,
  };
}

export interface EstatisticaDisciplinaPauta {
  disciplinaId: string;
  disciplinaNome: string;
  codigo: string;
  ordem: number;
  escalaMaxima: 10 | 20;
  notaAprovacao: number;
  avaliados: number;
  positivas: number;
  negativas: number;
  soma: number;
  media: number | null;
  taxaAprovacao: number;
  // Detalhamento por género (Masculino / Feminino)
  avaliadosM: number;
  avaliadosF: number;
  positivasM: number;
  positivasF: number;
  negativasM: number;
  negativasF: number;
  somaM: number;
  somaF: number;
  mediaM: number | null;
  mediaF: number | null;
  taxaAprovacaoM: number;
  taxaAprovacaoF: number;
}

/**
 * Calcula estatísticas por disciplina com paridade exacta às Pautas Oficiais:
 * - Usa as mesmas avaliações contínuas (MAC) + consolidadas + exames/recursos/especiais + deliberações do Júri.
 * - Usa estado real dos componentes (MAC/NPP/NPT) e trimestres esperados POR (turma, disciplina).
 * - Não conta estudantes sem lançamento como 0 (exibidos como "-" nas Pautas).
 * - Arredonda a nota antes da contagem de Positivas/Negativas e média (inteiro no Anual, 1 casa no Trimestral),
 *   exactamente como em PrintingDocumentsView e pautaBatchPdfExporter.
 */
export function calcularEstatisticasDisciplinaPauta(params: {
  alunos: Aluno[];
  turmas: Turma[];
  disciplinas: Disciplina[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notas?: NotaEstudante[];
  regrasMAC?: RegraCalculoMAC[];
  juris?: ComissaoJuri[];
  trimestreFiltro?: '1' | '2' | '3' | 'anual';
  anoLectivo?: string;
  nppAtivo?: boolean;
  regimePeriodos?: RegimePeriodosLetivos;
  periodosConfig?: PeriodoLetivoConfig[];
  escolaId?: string;
  agruparPorNome?: boolean;
  separarPorEscala?: boolean;
  incluirSemAvaliacoes?: boolean;
  disciplinasAlvo?: Disciplina[];
}): EstatisticaDisciplinaPauta[] {
  const {
    alunos,
    turmas,
    disciplinas,
    notasConsolidadas,
    avaliacoes = [],
    notas = [],
    regrasMAC = [],
    juris = [],
    trimestreFiltro = 'anual',
    anoLectivo,
    nppAtivo = true,
    regimePeriodos = 'Trimestral',
    periodosConfig = [],
    escolaId,
    agruparPorNome = false,
    separarPorEscala = false,
    incluirSemAvaliacoes = false,
    disciplinasAlvo
  } = params;

  const turmasById = new Map<string, Turma>();
  turmas.forEach((t) => turmasById.set(t.id, t));

  const alunosAtivos = alunos.filter((a) => a.estado !== 'Desistente' && a.estado !== 'Transferido');
  const alunosAtivosById = new Map<string, Aluno>();
  alunosAtivos.forEach((a) => alunosAtivosById.set(a.id, a));

  const anoNorm = anoLectivo && anoLectivo !== 'todos' ? anoLectivo.trim() : '';
  const notasNormalizadas = anoNorm
    ? notasConsolidadas.map((n) => (!n.anoLectivo ? { ...n, anoLectivo: anoNorm } : n))
    : notasConsolidadas;

  const { notasCombinadas, macRealPorTurmaDiscTri } = sintetizarNotasComAvaliacoesContinuas({
    alunos: alunosAtivos,
    notasConsolidadas: notasNormalizadas,
    avaliacoes,
    notas,
    turmasById,
    regrasMAC,
    disciplinas,
    escolaId: escolaId && escolaId !== 'todas' ? escolaId : undefined,
    anoLectivo: anoNorm || undefined,
    trimestreFiltro,
    regimePeriodos
  });

  const resolverRegraTurma = (t: Turma | undefined): RegraCalculoMAC | undefined => {
    if (!t) return regrasMAC[0];
    const clLower = (t.classe || '').toLowerCase();
    const escInfo = obterInformacaoEscala(t.classe, t.nivelEnsino);
    const ehCompativel = (r: RegraCalculoMAC) =>
      obterEscalaMaximaPorNivel(r.nivelEnsino, r.classe) === escInfo.escalaMaxima;
    return (
      regrasMAC.find((r) => r.escolaId === t.escolaId && (r.classe || '').toLowerCase() === clLower && ehCompativel(r)) ||
      regrasMAC.find((r) => r.escolaId === t.escolaId && t.nivelEnsino && r.nivelEnsino === t.nivelEnsino && ehCompativel(r)) ||
      regrasMAC.find((r) => (r.classe || '').toLowerCase() === clLower && ehCompativel(r)) ||
      regrasMAC.find((r) => r.escolaId === t.escolaId && ehCompativel(r)) ||
      regrasMAC.find((r) => ehCompativel(r)) ||
      undefined
    );
  };

  // Índices canónicos de disciplinas
  const listaBaseDisc = disciplinasAlvo ?? disciplinas;
  const discById = new Map<string, Disciplina>();
  disciplinas.forEach((d) => discById.set(d.id, d));
  listaBaseDisc.forEach((d) => {
    if (!discById.has(d.id)) discById.set(d.id, d);
  });

  const alvoIds = new Set(listaBaseDisc.map((d) => d.id));
  const normToCanon = new Map<string, Disciplina>();
  const compToCanon = new Map<string, Disciplina>();
  listaBaseDisc.forEach((d) => {
    const nn = normalizarNomeDisc(d.nome);
    const nc = normalizarDiscCompacta(d.nome);
    if (nn && !normToCanon.has(nn)) normToCanon.set(nn, d);
    if (nc && !compToCanon.has(nc)) compToCanon.set(nc, d);
  });

  const resolverDisciplina = (discId?: string, discNome?: string): { id: string; nome: string; codigo: string; ordem: number; matchKey: string } | null => {
    const idTrim = (discId || '').trim();
    const nomeTrim = (discNome || '').trim();
    const rawById = idTrim ? discById.get(idTrim) : undefined;
    const nn = normalizarNomeDisc(nomeTrim || rawById?.nome);
    const nc = normalizarDiscCompacta(nomeTrim || rawById?.nome);

    const canon =
      (idTrim && alvoIds.has(idTrim) ? discById.get(idTrim) : undefined) ||
      (nn ? normToCanon.get(nn) : undefined) ||
      (nc ? compToCanon.get(nc) : undefined) ||
      rawById;

    if (disciplinasAlvo) {
      if (!canon || !alvoIds.has(canon.id)) return null;
    }

    const finalNome = (canon?.nome || nomeTrim || rawById?.nome || '').trim();
    const finalId = (canon?.id || idTrim || nn || nc).trim();
    if (!finalNome && !finalId) return null;

    const matchKey = agruparPorNome
      ? (normalizarDiscCompacta(finalNome) || normalizarNomeDisc(finalNome) || finalId)
      : finalId;

    return {
      id: finalId,
      nome: finalNome || finalId,
      codigo: canon?.codigo || rawById?.codigo || '—',
      ordem: canon?.ordem ?? rawById?.ordem ?? 999,
      matchKey
    };
  };

  interface GrupoAlunoDisc {
    aluno: Aluno;
    turma: Turma;
    discInfo: { id: string; nome: string; codigo: string; ordem: number; matchKey: string };
    recs: NotaTrimestralConsolidada[];
  }

  const notasPorTurma = new Map<string, NotaTrimestralConsolidada[]>();
  const notasPorTurmaDisc = new Map<string, NotaTrimestralConsolidada[]>();
  const gruposAlunoDisc = new Map<string, GrupoAlunoDisc>();
  const discInfoByMatchKey = new Map<string, { id: string; nome: string; codigo: string; ordem: number; matchKey: string }>();

  for (const n of notasCombinadas) {
    const aluno = alunosAtivosById.get(n.alunoId);
    if (!aluno) continue;
    const turmaId = n.turmaId || aluno.turmaId;
    const turma = turmasById.get(turmaId) || turmasById.get(aluno.turmaId);
    if (!turma) continue;
    if (escolaId && escolaId !== 'todas' && turma.escolaId && turma.escolaId !== escolaId) continue;
    if (escolaId && escolaId !== 'todas' && aluno.escolaId && aluno.escolaId !== escolaId) continue;

    const discInfo = resolverDisciplina(n.disciplinaId, n.disciplinaNome);
    if (!discInfo) continue;

    discInfoByMatchKey.set(discInfo.matchKey, discInfoByMatchKey.get(discInfo.matchKey) || discInfo);

    const tList = notasPorTurma.get(turma.id);
    if (tList) tList.push(n);
    else notasPorTurma.set(turma.id, [n]);

    const tdKey = `${turma.id}::${discInfo.matchKey}`;
    const tdList = notasPorTurmaDisc.get(tdKey);
    if (tdList) tdList.push(n);
    else notasPorTurmaDisc.set(tdKey, [n]);

    const adKey = `${aluno.id}::${discInfo.matchKey}`;
    const existing = gruposAlunoDisc.get(adKey);
    if (existing) {
      existing.recs.push(n);
    } else {
      gruposAlunoDisc.set(adKey, { aluno, turma, discInfo, recs: [n] });
    }
  }

  // Deliberações homologadas do Júri (apenas em modo anual)
  const juriOverrideMap = new Map<string, { aluno: Aluno; turma: Turma; discInfo: { id: string; nome: string; codigo: string; ordem: number; matchKey: string }; novaNota: number }>();
  if (trimestreFiltro === 'anual' && juris.length > 0) {
    const jurisValidos = juris.filter(
      (j) =>
        (j.pautaHomologada || j.estado === 'Validada') &&
        (!anoNorm || !j.anoLectivo || j.anoLectivo === anoNorm) &&
        (!escolaId || escolaId === 'todas' || !j.escolaId || j.escolaId === escolaId)
    );
    for (const j of jurisValidos) {
      const delibs = j.deliberacoes || {};
      for (const [alId, delib] of Object.entries(delibs)) {
        const aluno = alunosAtivosById.get(alId);
        if (!aluno) continue;
        const turma = turmasById.get(aluno.turmaId);
        if (!turma) continue;
        const pertenceJuri =
          (Array.isArray(j.turmasIds) && j.turmasIds.includes(turma.id)) ||
          normalizarClasseSimples(j.classe) === normalizarClasseSimples(turma.classe);
        if (!pertenceJuri) continue;
        for (const alt of delib?.notasAlteradas || []) {
          if (typeof alt?.novaNota !== 'number' || isNaN(alt.novaNota)) continue;
          const discInfo = resolverDisciplina(alt.disciplinaId, alt.disciplinaNome);
          if (!discInfo) continue;
          discInfoByMatchKey.set(discInfo.matchKey, discInfoByMatchKey.get(discInfo.matchKey) || discInfo);
          const adKey = `${aluno.id}::${discInfo.matchKey}`;
          juriOverrideMap.set(adKey, { aluno, turma, discInfo, novaNota: alt.novaNota });
          if (!gruposAlunoDisc.has(adKey)) {
            gruposAlunoDisc.set(adKey, { aluno, turma, discInfo, recs: [] });
          }
        }
      }
    }
  }

  // Estado real de componentes (MAC/NPP/NPT) e trimestres esperados POR (turma, disciplina)
  const compMapPorTurmaDisc = new Map<string, Map<1 | 2 | 3, EstadoComponentesPeriodoTurma>>();
  const trimestresEsperadosPorTurmaDisc = new Map<string, Array<1 | 2 | 3>>();
  const exameEsperadoPorTurmaDisc = new Map<string, boolean>();

  notasPorTurmaDisc.forEach((recsTD, tdKey) => {
    const turmaId = tdKey.slice(0, tdKey.indexOf('::'));
    const notasTurma = notasPorTurma.get(turmaId) || recsTD;
    const pautaHomologadaTurma =
      trimestreFiltro === 'anual' &&
      juris.some(
        (j) =>
          (j.pautaHomologada || j.estado === 'Validada') &&
          (!anoNorm || !j.anoLectivo || j.anoLectivo === anoNorm) &&
          (j.turmasIds?.includes(turmaId) || normalizarClasseSimples(j.classe) === normalizarClasseSimples(turmasById.get(turmaId)?.classe))
      );

    const compMap = new Map<1 | 2 | 3, EstadoComponentesPeriodoTurma>();
    for (const rec of recsTD) {
      const pRaw = extrairNumeroPeriodo(rec.trimestre) || 1;
      const pNorm = (regimePeriodos === 'Semestral' && pRaw === 3 ? 2 : pRaw) as 1 | 2 | 3;
      const cur = compMap.get(pNorm) || { mac: false, npp: false, npt: false, fecharTotal: false };
      const hasNpp = nppAtivo && toNotaNumber(rec.npp) !== undefined;
      const hasNpt = extrairNptCanonico(rec) !== undefined;
      const macNumRec = toNotaNumber(rec.mac);
      const idD = (rec.disciplinaId || '').trim();
      const nnD = normalizarNomeDisc(rec.disciplinaNome);
      const discCanonKey = tdKey.slice(tdKey.indexOf('::') + 2);
      const macFromAv =
        macRealPorTurmaDiscTri.has(`${turmaId}::${idD}::${pRaw}`) ||
        macRealPorTurmaDiscTri.has(`${turmaId}::${discCanonKey}::${pRaw}`) ||
        (nnD ? macRealPorTurmaDiscTri.has(`${turmaId}::${nnD}::${pRaw}`) : false);
      const hasMac = macFromAv || (macNumRec !== undefined && (macNumRec > 0 || (!hasNpp && !hasNpt)));
      if (hasMac) cur.mac = true;
      if (hasNpp) cur.npp = true;
      if (hasNpt) cur.npt = true;
      const triFech = isPeriodoGenuinamenteFechado(pNorm, periodosConfig, notasTurma, regimePeriodos);
      cur.fecharTotal = triFech || pautaHomologadaTurma || (cur.mac && (!nppAtivo || cur.npp) && cur.npt);
      compMap.set(pNorm, cur);
    }
    compMapPorTurmaDisc.set(tdKey, compMap);
    trimestresEsperadosPorTurmaDisc.set(
      tdKey,
      resolverTrimestresEsperadosScope(recsTD, periodosConfig, regimePeriodos, trimestreFiltro)
    );
    exameEsperadoPorTurmaDisc.set(
      tdKey,
      trimestreFiltro === 'anual' && recsTD.some((n) => typeof n.notaExame === 'number' && !isNaN(n.notaExame))
    );
  });

  // Agregar resultados arredondados (exactamente como nas Pautas Oficiais) com detalhamento M/F
  const buckets = new Map<string, {
    disciplinaId: string;
    disciplinaNome: string;
    codigo: string;
    ordem: number;
    escalaMaxima: 10 | 20;
    notaAprovacao: number;
    avaliados: number;
    positivas: number;
    negativas: number;
    soma: number;
    avaliadosM: number;
    avaliadosF: number;
    positivasM: number;
    positivasF: number;
    negativasM: number;
    negativasF: number;
    somaM: number;
    somaF: number;
  }>();

  if (incluirSemAvaliacoes) {
    for (const d of listaBaseDisc) {
      const mKey = agruparPorNome
        ? (normalizarDiscCompacta(d.nome) || normalizarNomeDisc(d.nome) || d.id)
        : d.id;
      const escInfo = obterInformacaoEscala(d.classe, d.nivelEnsino);
      const bKey = separarPorEscala ? `${mKey}::${escInfo.escalaMaxima}` : mKey;
      if (!buckets.has(bKey)) {
        buckets.set(bKey, {
          disciplinaId: d.id,
          disciplinaNome: d.nome,
          codigo: d.codigo || '—',
          ordem: d.ordem ?? 999,
          escalaMaxima: escInfo.escalaMaxima,
          notaAprovacao: escInfo.notaAprovacao,
          avaliados: 0,
          positivas: 0,
          negativas: 0,
          soma: 0,
          avaliadosM: 0,
          avaliadosF: 0,
          positivasM: 0,
          positivasF: 0,
          negativasM: 0,
          negativasF: 0,
          somaM: 0,
          somaF: 0
        });
      }
    }
  }

  gruposAlunoDisc.forEach((item, adKey) => {
    const { aluno, turma, discInfo, recs } = item;
    const isFeminino = aluno.genero === 'F';
    const regra = resolverRegraTurma(turma);
    const escInfo = obterInformacaoEscala(turma.classe, turma.nivelEnsino);
    const notaAprov = regra?.notaMinimaAprovacao ?? escInfo.notaAprovacao;
    const tdKey = `${turma.id}::${discInfo.matchKey}`;
    const compMap = compMapPorTurmaDisc.get(tdKey);
    const trisExp = trimestresEsperadosPorTurmaDisc.get(tdKey);
    const exameExp = exameEsperadoPorTurmaDisc.get(tdKey) ?? false;

    let valor: number | null = recs.length > 0
      ? calcularValorDisciplinaPeriodo(
          recs,
          trimestreFiltro,
          turma.classe,
          regra,
          nppAtivo,
          regimePeriodos,
          periodosConfig,
          trisExp,
          exameExp,
          compMap
        )
      : null;

    const override = juriOverrideMap.get(adKey);
    if (override && typeof override.novaNota === 'number' && !isNaN(override.novaNota)) {
      valor = override.novaNota;
    }

    if (valor === null || valor === undefined || isNaN(valor)) return;

    const arred = trimestreFiltro === 'anual'
      ? Math.round(valor)
      : Math.round(valor * 10) / 10;

    const bKey = separarPorEscala ? `${discInfo.matchKey}::${escInfo.escalaMaxima}` : discInfo.matchKey;
    let bucket = buckets.get(bKey);
    if (!bucket) {
      bucket = {
        disciplinaId: discInfo.id,
        disciplinaNome: discInfo.nome,
        codigo: discInfo.codigo,
        ordem: discInfo.ordem,
        escalaMaxima: escInfo.escalaMaxima,
        notaAprovacao: notaAprov,
        avaliados: 0,
        positivas: 0,
        negativas: 0,
        soma: 0,
        avaliadosM: 0,
        avaliadosF: 0,
        positivasM: 0,
        positivasF: 0,
        negativasM: 0,
        negativasF: 0,
        somaM: 0,
        somaF: 0
      };
      buckets.set(bKey, bucket);
    }

    bucket.avaliados += 1;
    bucket.soma += arred;
    if (isFeminino) {
      bucket.avaliadosF += 1;
      bucket.somaF += arred;
    } else {
      bucket.avaliadosM += 1;
      bucket.somaM += arred;
    }
    if (arred >= notaAprov) {
      bucket.positivas += 1;
      if (isFeminino) bucket.positivasF += 1;
      else bucket.positivasM += 1;
    } else {
      bucket.negativas += 1;
      if (isFeminino) bucket.negativasF += 1;
      else bucket.negativasM += 1;
    }
  });

  return Array.from(buckets.values())
    .filter((b) => incluirSemAvaliacoes || b.avaliados > 0)
    .sort((a, b) => a.ordem - b.ordem || a.disciplinaNome.localeCompare(b.disciplinaNome, 'pt-AO'))
    .map((b) => ({
      ...b,
      media: b.avaliados > 0 ? Math.round((b.soma / b.avaliados) * 10) / 10 : null,
      taxaAprovacao: b.avaliados > 0 ? parseFloat(((b.positivas / b.avaliados) * 100).toFixed(1)) : 0,
      mediaM: b.avaliadosM > 0 ? Math.round((b.somaM / b.avaliadosM) * 10) / 10 : null,
      mediaF: b.avaliadosF > 0 ? Math.round((b.somaF / b.avaliadosF) * 10) / 10 : null,
      taxaAprovacaoM: b.avaliadosM > 0 ? parseFloat(((b.positivasM / b.avaliadosM) * 100).toFixed(1)) : 0,
      taxaAprovacaoF: b.avaliadosF > 0 ? parseFloat(((b.positivasF / b.avaliadosF) * 100).toFixed(1)) : 0
    }));
}

export interface AlunoRankingCanonico {
  aluno: Aluno;
  turma?: Turma;
  classeNome: string;
  turmaNome: string;
  cursoNome: string;
  nivelEnsino: string;
  escala: 10 | 20;
  notaAprovacao: number;
  mediaGeral: number;
  mediaPrecisa: number;
  positivas: number;
  negativas: number;
  totalDisciplinasAvaliadas: number;
  temNotas: boolean;
  aprovado: boolean;
  status: 'Aprovado' | 'Apto Recurso' | 'Reprovado' | 'Pendente';
  posicao: number;
  posicaoClasse: number;
  posicaoTurma: number;
}

/**
 * Motor Canónico de Ranking de Alunos (por Escola, Nível, Classe, Turma ou Disciplina).
 * Usa exactamente o mesmo pipeline de notas reais (MAC + NPP + NPT + Exame/Recurso/Especial + Júri)
 * que as Pautas Oficiais, Estatísticas e Painéis de todos os perfis.
 */
export function calcularRankingAlunosCanonico(params: {
  alunos: Aluno[];
  turmas: Turma[];
  disciplinas: Disciplina[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notas?: NotaEstudante[];
  regrasMAC?: RegraCalculoMAC[];
  juris?: ComissaoJuri[];
  trimestreFiltro?: '1' | '2' | '3' | 'anual';
  anoLectivo?: string;
  nppAtivo?: boolean;
  regimePeriodos?: RegimePeriodosLetivos;
  periodosConfig?: PeriodoLetivoConfig[];
  escolaId?: string;
  disciplinaFiltro?: string;
}): AlunoRankingCanonico[] {
  const {
    alunos,
    turmas,
    disciplinas,
    notasConsolidadas,
    avaliacoes = [],
    notas = [],
    regrasMAC = [],
    juris = [],
    trimestreFiltro = 'anual',
    anoLectivo,
    nppAtivo = true,
    regimePeriodos = 'Trimestral',
    periodosConfig = [],
    escolaId,
    disciplinaFiltro
  } = params;

  const turmasById = new Map<string, Turma>();
  turmas.forEach((t) => turmasById.set(t.id, t));

  const alunosAtivos = alunos.filter(
    (a) =>
      a.estado !== 'Desistente' &&
      a.estado !== 'Transferido' &&
      (!escolaId || escolaId === 'todas' || !a.escolaId || a.escolaId === escolaId)
  );
  const alunosById = new Map<string, Aluno>();
  alunosAtivos.forEach((a) => alunosById.set(a.id, a));

  const anoNorm = anoLectivo && anoLectivo !== 'todos' ? anoLectivo.trim() : '';
  const notasNormalizadas = anoNorm
    ? notasConsolidadas.map((n) => (!n.anoLectivo ? { ...n, anoLectivo: anoNorm } : n))
    : notasConsolidadas;

  const { notasCombinadas, macRealPorTurmaDiscTri } = sintetizarNotasComAvaliacoesContinuas({
    alunos: alunosAtivos,
    notasConsolidadas: notasNormalizadas,
    avaliacoes,
    notas,
    turmasById,
    regrasMAC,
    disciplinas,
    escolaId: escolaId && escolaId !== 'todas' ? escolaId : undefined,
    anoLectivo: anoNorm || undefined,
    trimestreFiltro,
    regimePeriodos
  });

  const discById = new Map<string, Disciplina>();
  const normToCanon = new Map<string, Disciplina>();
  const compToCanon = new Map<string, Disciplina>();
  disciplinas.forEach((d) => {
    discById.set(d.id, d);
    const nn = normalizarNomeDisc(d.nome);
    const nc = normalizarDiscCompacta(d.nome);
    if (nn && !normToCanon.has(nn)) normToCanon.set(nn, d);
    if (nc && !compToCanon.has(nc)) compToCanon.set(nc, d);
  });

  const resolverDisc = (discId?: string, discNome?: string): { id: string; matchKey: string; nome: string } | null => {
    const idTrim = (discId || '').trim();
    const rawById = idTrim ? discById.get(idTrim) : undefined;
    const nn = normalizarNomeDisc(discNome || rawById?.nome);
    const nc = normalizarDiscCompacta(discNome || rawById?.nome);
    const canon = rawById || (nn ? normToCanon.get(nn) : undefined) || (nc ? compToCanon.get(nc) : undefined);
    const matchKey = nc || nn || canon?.id || idTrim;
    if (!matchKey) return null;
    return {
      id: canon?.id || idTrim || matchKey,
      matchKey,
      nome: canon?.nome || (discNome || '').trim() || matchKey
    };
  };

  const filtroDiscTrim = (disciplinaFiltro || '').trim();
  const filtroDiscObj =
    filtroDiscTrim && filtroDiscTrim !== 'todas'
      ? resolverDisc(filtroDiscTrim, filtroDiscTrim)
      : null;

  const resolverRegraTurma = (t: Turma | undefined, classeFallback?: string): RegraCalculoMAC | undefined => {
    const cl = (t?.classe || classeFallback || '').toLowerCase();
    const escInfo = obterInformacaoEscala(t?.classe || classeFallback, t?.nivelEnsino);
    const ehCompat = (r: RegraCalculoMAC) =>
      obterEscalaMaximaPorNivel(r.nivelEnsino, r.classe) === escInfo.escalaMaxima;
    return (
      regrasMAC.find((r) => (!escolaId || r.escolaId === (t?.escolaId || escolaId)) && (r.classe || '').toLowerCase() === cl && ehCompat(r)) ||
      regrasMAC.find((r) => (!escolaId || r.escolaId === (t?.escolaId || escolaId)) && t?.nivelEnsino && r.nivelEnsino === t.nivelEnsino && ehCompat(r)) ||
      regrasMAC.find((r) => (r.classe || '').toLowerCase() === cl && ehCompat(r)) ||
      regrasMAC.find((r) => ehCompat(r)) ||
      undefined
    );
  };

  const notasPorTurma = new Map<string, NotaTrimestralConsolidada[]>();
  const notasPorTurmaDisc = new Map<string, NotaTrimestralConsolidada[]>();
  const notasPorAlunoDisc = new Map<string, Map<string, { recs: NotaTrimestralConsolidada[]; discId: string; matchKey: string }>>();

  for (const n of notasCombinadas) {
    const al = alunosById.get(n.alunoId);
    if (!al) continue;
    const tId = n.turmaId || al.turmaId || 'sem-turma';
    const dInfo = resolverDisc(n.disciplinaId, n.disciplinaNome);
    if (!dInfo) continue;

    if (filtroDiscObj && dInfo.matchKey !== filtroDiscObj.matchKey && dInfo.id !== filtroDiscObj.id) {
      continue;
    }

    const tList = notasPorTurma.get(tId);
    if (tList) tList.push(n);
    else notasPorTurma.set(tId, [n]);

    const tdKey = `${tId}::${dInfo.matchKey}`;
    const tdList = notasPorTurmaDisc.get(tdKey);
    if (tdList) tdList.push(n);
    else notasPorTurmaDisc.set(tdKey, [n]);

    let mAl = notasPorAlunoDisc.get(al.id);
    if (!mAl) {
      mAl = new Map();
      notasPorAlunoDisc.set(al.id, mAl);
    }
    const existing = mAl.get(dInfo.matchKey);
    if (existing) existing.recs.push(n);
    else mAl.set(dInfo.matchKey, { recs: [n], discId: dInfo.id, matchKey: dInfo.matchKey });
  }

  const jurisValidos =
    trimestreFiltro === 'anual'
      ? juris.filter(
          (j) =>
            (j.pautaHomologada || j.estado === 'Validada') &&
            (!anoNorm || j.anoLectivo === anoNorm) &&
            (!escolaId || escolaId === 'todas' || !j.escolaId || j.escolaId === escolaId)
        )
      : [];
  const juriPorTurma = new Map<string, ComissaoJuri>();
  const juriPorClasse = new Map<string, ComissaoJuri>();
  for (const j of jurisValidos) {
    if (j.turmasIds) {
      for (const tid of j.turmasIds) {
        if (tid && !juriPorTurma.has(tid)) juriPorTurma.set(tid, j);
      }
    }
    if (j.classe && !juriPorClasse.has(j.classe)) {
      juriPorClasse.set(j.classe, j);
    }
  }

  const compMapPorTurmaDisc = new Map<string, Map<1 | 2 | 3, EstadoComponentesPeriodoTurma>>();
  const trisExpPorTurmaDisc = new Map<string, Array<1 | 2 | 3>>();
  const exameExpPorTurmaDisc = new Map<string, boolean>();

  notasPorTurmaDisc.forEach((recsTD, tdKey) => {
    const sep = tdKey.indexOf('::');
    const tId = tdKey.slice(0, sep);
    const matchKey = tdKey.slice(sep + 2);
    const notasTurma = notasPorTurma.get(tId) || recsTD;
    const turma = turmasById.get(tId);
    const pautaValidada = Boolean(juriPorTurma.get(tId) || (turma?.classe && juriPorClasse.get(turma.classe)));
    const compMap = new Map<1 | 2 | 3, EstadoComponentesPeriodoTurma>();
    for (const rec of recsTD) {
      if (!notaConsolidadaTemValorReal(rec)) continue;
      const pRaw = extrairNumeroPeriodo(rec.trimestre) || 1;
      const pNorm = (regimePeriodos === 'Semestral' && pRaw === 3 ? 2 : pRaw) as 1 | 2 | 3;
      const cur = compMap.get(pNorm) || { mac: false, npp: false, npt: false, fecharTotal: false };
      const hasNpp = nppAtivo && toNotaNumber(rec.npp) !== undefined;
      const hasNpt = extrairNptCanonico(rec) !== undefined;
      const macNum = toNotaNumber(rec.mac);
      const idD = (rec.disciplinaId || '').trim();
      const nnD = normalizarNomeDisc(rec.disciplinaNome);
      const macFromAv =
        macRealPorTurmaDiscTri.has(`${tId}::${idD}::${pRaw}`) ||
        macRealPorTurmaDiscTri.has(`${tId}::${matchKey}::${pRaw}`) ||
        (nnD ? macRealPorTurmaDiscTri.has(`${tId}::${nnD}::${pRaw}`) : false);
      const hasMac = macFromAv || (macNum !== undefined && (macNum > 0 || (!hasNpp && !hasNpt)));
      if (hasMac) cur.mac = true;
      if (hasNpp) cur.npp = true;
      if (hasNpt) cur.npt = true;
      const triFech = isPeriodoGenuinamenteFechado(pNorm, periodosConfig, notasTurma, regimePeriodos);
      cur.fecharTotal = triFech || pautaValidada || (cur.mac && (!nppAtivo || cur.npp) && cur.npt);
      compMap.set(pNorm, cur);
    }
    compMapPorTurmaDisc.set(tdKey, compMap);
    trisExpPorTurmaDisc.set(tdKey, resolverTrimestresEsperadosScope(recsTD, periodosConfig, regimePeriodos, trimestreFiltro));
    exameExpPorTurmaDisc.set(tdKey, trimestreFiltro === 'anual' && recsTD.some((r) => typeof r.notaExame === 'number' && !isNaN(r.notaExame)));
  });

  const resultados: AlunoRankingCanonico[] = alunosAtivos.map((al) => {
    const turma = turmasById.get(al.turmaId);
    const classeNome = turma?.classe || al.classeId || '7ª';
    const turmaNome = turma?.nome || 'S/T';
    const cursoNome = turma?.curso || al.curso || 'Ensino Geral';
    const nivelEnsino = turma?.nivelEnsino || '';
    const escInfo = obterInformacaoEscala(classeNome, turma?.nivelEnsino);
    const regra = resolverRegraTurma(turma, classeNome);
    const notaAprov = regra?.notaMinimaAprovacao ?? escInfo.notaAprovacao;

    const juriAl = juriPorTurma.get(al.turmaId) || juriPorClasse.get(classeNome);
    const deliberacao = juriAl?.deliberacoes?.[al.id];

    const mAl = notasPorAlunoDisc.get(al.id);
    const valoresPorDisc = new Map<string, number>();

    if (mAl) {
      mAl.forEach((info, matchKey) => {
        const tdKey = `${al.turmaId || 'sem-turma'}::${matchKey}`;
        const val = calcularValorDisciplinaPeriodo(
          info.recs,
          trimestreFiltro,
          classeNome,
          regra,
          nppAtivo,
          regimePeriodos,
          periodosConfig,
          trisExpPorTurmaDisc.get(tdKey),
          exameExpPorTurmaDisc.get(tdKey) ?? false,
          compMapPorTurmaDisc.get(tdKey)
        );
        if (val !== null && !isNaN(val)) {
          const arred = trimestreFiltro === 'anual' ? Math.round(val) : Math.round(val * 10) / 10;
          valoresPorDisc.set(matchKey, arred);
        }
      });
    }

    if (deliberacao?.notasAlteradas && deliberacao.notasAlteradas.length > 0) {
      for (const alt of deliberacao.notasAlteradas) {
        if (typeof alt.novaNota !== 'number' || isNaN(alt.novaNota)) continue;
        const dAlt = resolverDisc(alt.disciplinaId, alt.disciplinaNome);
        if (!dAlt) continue;
        if (filtroDiscObj && dAlt.matchKey !== filtroDiscObj.matchKey && dAlt.id !== filtroDiscObj.id) continue;
        const arredAlt = trimestreFiltro === 'anual' ? Math.round(alt.novaNota) : Math.round(alt.novaNota * 10) / 10;
        valoresPorDisc.set(dAlt.matchKey, arredAlt);
      }
    }

    const notasArr = Array.from(valoresPorDisc.values());
    const temNotas = notasArr.length > 0;
    const positivas = notasArr.filter((v) => v >= notaAprov).length;
    const negativas = notasArr.filter((v) => v < notaAprov).length;
    const mediaPrecisa = temNotas ? notasArr.reduce((a, b) => a + b, 0) / notasArr.length : 0;
    const mediaGeral = Math.round(mediaPrecisa * 10) / 10;

    let status: 'Aprovado' | 'Apto Recurso' | 'Reprovado' | 'Pendente' = 'Pendente';
    if (temNotas) {
      const obs = obterObservacaoPautaGeral(notasArr, classeNome, al.estado, regra);
      if (obs.categoria === 'Aprovado') status = 'Aprovado';
      else if (obs.categoria === 'Recurso') status = 'Apto Recurso';
      else if (obs.categoria === 'Reprovado') status = 'Reprovado';
    }
    if (!filtroDiscObj) {
      if (deliberacao?.decisao === 'Aprovar') status = 'Aprovado';
      else if (deliberacao?.decisao === 'Recurso') status = 'Apto Recurso';
      else if (deliberacao?.decisao === 'Nao_Aprovar') status = 'Reprovado';
    }

    return {
      aluno: al,
      turma,
      classeNome,
      turmaNome,
      cursoNome,
      nivelEnsino,
      escala: escInfo.escalaMaxima,
      notaAprovacao: notaAprov,
      mediaGeral,
      mediaPrecisa,
      positivas,
      negativas,
      totalDisciplinasAvaliadas: notasArr.length,
      temNotas,
      aprovado: temNotas && (filtroDiscObj ? positivas > 0 && negativas === 0 : status === 'Aprovado'),
      status,
      posicao: 0,
      posicaoClasse: 0,
      posicaoTurma: 0
    };
  });

  // Ordenação determinística normalizada (permite comparar Primário 0-10 e Secundário 0-20 com justiça)
  resultados.sort((a, b) => {
    if (a.temNotas !== b.temNotas) return a.temNotas ? -1 : 1;
    const normA = a.escala > 0 ? a.mediaPrecisa / a.escala : 0;
    const normB = b.escala > 0 ? b.mediaPrecisa / b.escala : 0;
    if (Math.abs(normB - normA) > 1e-6) return normB - normA;
    if (b.positivas !== a.positivas) return b.positivas - a.positivas;
    if (a.negativas !== b.negativas) return a.negativas - b.negativas;
    return (a.aluno.nomeCompleto || '').localeCompare(b.aluno.nomeCompleto || '', 'pt-AO', { sensitivity: 'base' });
  });

  const contClasse = new Map<string, number>();
  const contTurma = new Map<string, number>();
  resultados.forEach((r, idx) => {
    r.posicao = idx + 1;
    const cPos = (contClasse.get(r.classeNome) || 0) + 1;
    contClasse.set(r.classeNome, cPos);
    r.posicaoClasse = cPos;
    const tKey = r.turma?.id || r.turmaNome;
    const tPos = (contTurma.get(tKey) || 0) + 1;
    contTurma.set(tKey, tPos);
    r.posicaoTurma = tPos;
  });

  return resultados;
}

export interface EstatisticaProfessorTurmaDisc {
  turmaId: string;
  turmaNome: string;
  classe: string;
  disciplinaId: string;
  disciplinaNome: string;
  escalaMaxima: 10 | 20;
  avaliados: number;
  avaliadosM: number;
  avaliadosF: number;
  positivas: number;
  positivasM: number;
  positivasF: number;
  negativas: number;
  negativasM: number;
  negativasF: number;
  media: number | null;
  taxaAprovacao: number;
}

export interface EstatisticaProfessorCanonico {
  professor: Funcionario;
  totalTurmas: number;
  totalDisciplinas: number;
  avaliados: number;
  avaliadosM: number;
  avaliadosF: number;
  positivas: number;
  positivasM: number;
  positivasF: number;
  negativas: number;
  negativasM: number;
  negativasF: number;
  mediaGeral: number;
  taxaAprovacao: number;
  taxaAprovacaoM: number;
  taxaAprovacaoF: number;
  assiduidade: number;
  faltas: number;
  score: number;
  porTurmaDisc: EstatisticaProfessorTurmaDisc[];
}

/**
 * Motor Canónico de Estatísticas e Ranking por Professor.
 * Escopa estritamente aos pares (turmaId, disciplinaId) atribuídos a cada docente,
 * com separação completa Masculino / Feminino e dados 100% idênticos às Pautas Oficiais.
 */
export function calcularEstatisticasProfessorCanonico(params: {
  professores: Funcionario[];
  atribuicoes: AtribuicaoDocente[];
  alunos: Aluno[];
  turmas: Turma[];
  disciplinas: Disciplina[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes?: AvaliacaoCriada[];
  notas?: NotaEstudante[];
  presencas?: PresencaFuncionario[];
  regrasMAC?: RegraCalculoMAC[];
  juris?: ComissaoJuri[];
  trimestreFiltro?: '1' | '2' | '3' | 'anual';
  anoLectivo?: string;
  nppAtivo?: boolean;
  regimePeriodos?: RegimePeriodosLetivos;
  periodosConfig?: PeriodoLetivoConfig[];
  escolaId?: string;
}): EstatisticaProfessorCanonico[] {
  const {
    professores,
    atribuicoes,
    alunos,
    turmas,
    disciplinas,
    notasConsolidadas,
    avaliacoes = [],
    notas = [],
    presencas = [],
    regrasMAC = [],
    juris = [],
    trimestreFiltro = 'anual',
    anoLectivo,
    nppAtivo = true,
    regimePeriodos = 'Trimestral',
    periodosConfig = [],
    escolaId
  } = params;

  const turmasById = new Map<string, Turma>();
  turmas.forEach((t) => turmasById.set(t.id, t));
  const discById = new Map<string, Disciplina>();
  disciplinas.forEach((d) => discById.set(d.id, d));

  const anoNorm = anoLectivo && anoLectivo !== 'todos' ? anoLectivo.trim() : '';

  const presPorProf = new Map<string, PresencaFuncionario[]>();
  presencas.forEach((p) => {
    if (!p?.funcionarioId) return;
    if (escolaId && escolaId !== 'todas' && p.escolaId && p.escolaId !== escolaId) return;
    const arr = presPorProf.get(p.funcionarioId) || [];
    arr.push(p);
    presPorProf.set(p.funcionarioId, arr);
  });

  // Cache de estatística por (turmaId, disciplinaId)
  const cacheTD = new Map<string, EstatisticaDisciplinaPauta | null>();
  const obterStatTD = (turmaId: string, disciplinaId: string): EstatisticaDisciplinaPauta | null => {
    const key = `${turmaId}::${disciplinaId}`;
    if (cacheTD.has(key)) return cacheTD.get(key) || null;
    const turma = turmasById.get(turmaId);
    const disc = discById.get(disciplinaId);
    if (!turma || !disc) {
      cacheTD.set(key, null);
      return null;
    }
    const alunosTurma = alunos.filter((a) => a.turmaId === turmaId);
    const stats = calcularEstatisticasDisciplinaPauta({
      alunos: alunosTurma,
      turmas: [turma],
      disciplinas: [disc],
      disciplinasAlvo: [disc],
      notasConsolidadas,
      avaliacoes,
      notas,
      regrasMAC,
      juris,
      trimestreFiltro,
      anoLectivo: anoNorm || undefined,
      nppAtivo,
      regimePeriodos,
      periodosConfig,
      escolaId
    });
    const res = stats[0] || null;
    cacheTD.set(key, res);
    return res;
  };

  return professores
    .map((prof) => {
      const atrProf = atribuicoes.filter(
        (a) =>
          a.professorId === prof.id &&
          (!escolaId || escolaId === 'todas' || !a.escolaId || a.escolaId === escolaId) &&
          (!anoNorm || !a.anoLectivo || a.anoLectivo === anoNorm)
      );

      const paresUnicos = new Map<string, { turmaId: string; disciplinaId: string }>();
      atrProf.forEach((a) => {
        if (a.turmaId && a.disciplinaId) {
          paresUnicos.set(`${a.turmaId}::${a.disciplinaId}`, { turmaId: a.turmaId, disciplinaId: a.disciplinaId });
        }
      });

      const turmasSet = new Set<string>();
      const discsSet = new Set<string>();
      let avaliados = 0;
      let avaliadosM = 0;
      let avaliadosF = 0;
      let positivas = 0;
      let positivasM = 0;
      let positivasF = 0;
      let negativas = 0;
      let negativasM = 0;
      let negativasF = 0;
      let somaNorm20 = 0;
      const porTurmaDisc: EstatisticaProfessorTurmaDisc[] = [];

      paresUnicos.forEach(({ turmaId, disciplinaId }) => {
        const turma = turmasById.get(turmaId);
        const disc = discById.get(disciplinaId);
        if (!turma || !disc) return;
        turmasSet.add(turmaId);
        discsSet.add(disciplinaId);
        const st = obterStatTD(turmaId, disciplinaId);
        if (!st || st.avaliados === 0) return;

        avaliados += st.avaliados;
        avaliadosM += st.avaliadosM;
        avaliadosF += st.avaliadosF;
        positivas += st.positivas;
        positivasM += st.positivasM;
        positivasF += st.positivasF;
        negativas += st.negativas;
        negativasM += st.negativasM;
        negativasF += st.negativasF;
        somaNorm20 += (st.soma / st.escalaMaxima) * 20;

        porTurmaDisc.push({
          turmaId,
          turmaNome: turma.nome,
          classe: turma.classe,
          disciplinaId,
          disciplinaNome: disc.nome,
          escalaMaxima: st.escalaMaxima,
          avaliados: st.avaliados,
          avaliadosM: st.avaliadosM,
          avaliadosF: st.avaliadosF,
          positivas: st.positivas,
          positivasM: st.positivasM,
          positivasF: st.positivasF,
          negativas: st.negativas,
          negativasM: st.negativasM,
          negativasF: st.negativasF,
          media: st.media,
          taxaAprovacao: st.taxaAprovacao
        });
      });

      const presProf = presPorProf.get(prof.id) || [];
      const faltas = presProf.filter(
        (p) => p.estado === 'Falta_Injustificada' || p.estado === 'Falta_Justificada'
      ).length;
      const assiduidade = presProf.length > 0
        ? Math.round(((presProf.length - faltas) / presProf.length) * 100)
        : 100;

      const mediaGeral = avaliados > 0 ? Math.round((somaNorm20 / avaliados) * 10) / 10 : 0;
      const taxaAprovacao = avaliados > 0 ? Math.round((positivas / avaliados) * 100) : 0;
      const taxaAprovacaoM = avaliadosM > 0 ? Math.round((positivasM / avaliadosM) * 100) : 0;
      const taxaAprovacaoF = avaliadosF > 0 ? Math.round((positivasF / avaliadosF) * 100) : 0;
      const score = Math.round(taxaAprovacao * 0.55 + Math.min(100, mediaGeral * 5) * 0.25 + assiduidade * 0.2);

      return {
        professor: prof,
        totalTurmas: turmasSet.size,
        totalDisciplinas: discsSet.size,
        avaliados,
        avaliadosM,
        avaliadosF,
        positivas,
        positivasM,
        positivasF,
        negativas,
        negativasM,
        negativasF,
        mediaGeral,
        taxaAprovacao,
        taxaAprovacaoM,
        taxaAprovacaoF,
        assiduidade,
        faltas,
        score,
        porTurmaDisc
      };
    })
    .sort((a, b) => {
      if (b.avaliados > 0 !== a.avaliados > 0) return b.avaliados > 0 ? 1 : -1;
      if (b.score !== a.score) return b.score - a.score;
      if (b.taxaAprovacao !== a.taxaAprovacao) return b.taxaAprovacao - a.taxaAprovacao;
      return (a.professor.nomeCompleto || '').localeCompare(b.professor.nomeCompleto || '', 'pt-AO', { sensitivity: 'base' });
    });
}





