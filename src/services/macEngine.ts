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
  RegimePeriodosLetivos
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
 * Avaliador seguro de expressões matemáticas para fórmulas criadas pela Direção
 * Suporta variáveis como MAC, NPP, NPT, MT1, MT2, MT3, MDF, NE, EXAME
 */
export function avaliarExpressaoNota(formula: string, variaveis: Record<string, number>): number | null {
  if (!formula || !formula.trim()) return null;
  try {
    let expressao = formula.trim().toUpperCase();

    // Substituir variáveis pelas chaves fornecidas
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

    // Avaliação segura através de Function controlada
    const resultado = new Function(`"use strict"; return (${expressao});`)();
    if (typeof resultado === 'number' && !isNaN(resultado) && isFinite(resultado)) {
      return resultado;
    }
    return null;
  } catch (err) {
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
  const temMac = typeof mac === 'number' && !isNaN(mac) && mac >= 0;
  const temNpp = nppAtivo && typeof npp === 'number' && !isNaN(npp) && npp >= 0;
  const temNpt = typeof npt === 'number' && !isNaN(npt) && npt >= 0;

  if (!temMac && !temNpp && !temNpt) {
    return {
      mediaTrimestral: 0,
      formulaAplicada: 'Sem componentes lançadas no trimestre (0)'
    };
  }

  // Regra Exata: onde devia haver nota e não tiver, considera-se estritamente 0
  const macVal = temMac ? Math.min(escala, Math.max(0, mac!)) : 0;
  const nppVal = temNpp ? Math.min(escala, Math.max(0, npp!)) : 0;
  const nptVal = temNpt ? Math.min(escala, Math.max(0, npt!)) : 0;

  const parsePeso = (val: unknown, fallback: number): number => {
    if (val === undefined || val === null || val === '') return fallback;
    const num = Number(val);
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
  }
): { mediaFinal: number; mdf: number; status: 'Aprovado' | 'Recurso' | 'Reprovado'; formulaDetalhe: string } {
  const escala = obterEscalaMaximaPorNivel(regra?.nivelEnsino, classe);
  const notaAprovacao = regra?.notaMinimaAprovacao || (escala === 10 ? 5 : 10);
  const notaMinRecurso = regra?.notaMinimaExameRecurso || (escala === 10 ? 4 : 7);

  const v1 = typeof mt1 === 'number' && !isNaN(mt1) ? Math.min(escala, Math.max(0, mt1)) : null;
  const v2 = typeof mt2 === 'number' && !isNaN(mt2) ? Math.min(escala, Math.max(0, mt2)) : null;
  const v3 = typeof mt3 === 'number' && !isNaN(mt3) ? Math.min(escala, Math.max(0, mt3)) : null;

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
  const temExameExplicito = typeof exameFinal === 'number' && !isNaN(exameFinal) && exameFinal >= 0;

  // 1. Se for classe final e houver exame ou exame esperado na turma
  if ((ehClasseFinal || regra?.tipoCalculo3Trimestre === 'PONDERADO_EXAME') && (temExameExplicito || options?.exameEsperado)) {
    const exameUsado = temExameExplicito ? Math.min(escala, Math.max(0, exameFinal!)) : 0;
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
  } else if (regra?.pesosTrimestresMF && regra?.formulaTipo !== 'ARITMETICA_SIMPLES' && trimestresEsperados.length > 0) {
    const w1 = trimestresEsperados.includes(1) ? parsePesoT(regra.pesosTrimestresMF.t1, 1) : 0;
    const w2 = trimestresEsperados.includes(2) ? parsePesoT(regra.pesosTrimestresMF.t2, 1) : 0;
    const w3 = trimestresEsperados.includes(3) ? parsePesoT(regra.pesosTrimestresMF.t3, 1) : 0;
    const totalW = w1 + w2 + w3;
    if (totalW > 0) {
      mf = ((v1 ?? 0) * w1 + (v2 ?? 0) * w2 + (v3 ?? 0) * w3) / totalW;
      detalhe = `Classes Não Finais: Ponderação T1(${w1}) + T2(${w2}) + T3(${w3})`;
    }
  }

  if (typeof notaRecurso === 'number' && !isNaN(notaRecurso) && notaRecurso >= 0) {
    if (notaRecurso > mf) {
      mf = notaRecurso;
      detalhe = `${detalhe} • Atualizada por Exame de Recurso (${notaRecurso}v)`;
    }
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
    n.mac,
    n.npp,
    n.npt,
    n.provaTrimestral,
    n.mediaTrimestral,
    n.notaFinal,
    n.notaExame
  ];
  return campos.some((v) => typeof v === 'number' && !isNaN(v));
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
    escolaId,
    anoLectivo,
    trimestreFiltro = 'anual',
    regimePeriodos = 'Trimestral'
  } = params;

  const macRealPorTurmaDiscTri = new Set<string>();

  const notasBase = notasConsolidadas.filter((n) => {
    if (escolaId && escolaId !== 'todas' && n.escolaId && n.escolaId !== escolaId) return false;
    if (anoLectivo && anoLectivo !== 'todos' && n.anoLectivo !== anoLectivo) return false;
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
    if (!nt?.avaliacaoId || typeof nt.valorNota !== 'number' || isNaN(nt.valorNota)) continue;
    const arr = notasPorAvId.get(nt.avaliacaoId);
    if (arr) arr.push(nt);
    else notasPorAvId.set(nt.avaliacaoId, [nt]);
  }

  const avsEscopo = avaliacoes.filter((av) => {
    if (!av?.id || !av.turmaId) return false;
    if (escolaId && escolaId !== 'todas' && av.escolaId && av.escolaId !== escolaId) return false;
    if (anoLectivo && anoLectivo !== 'todos' && av.anoLectivo !== anoLectivo) return false;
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

  const alunosPorTurma = new Map<string, Aluno[]>();
  for (const al of alunos) {
    if (!al?.id || !al.turmaId || al.estado === 'Desistente' || al.estado === 'Transferido') continue;
    const arr = alunosPorTurma.get(al.turmaId);
    if (arr) arr.push(al);
    else alunosPorTurma.set(al.turmaId, [al]);
  }

  const gruposAv = new Map<string, {
    turmaId: string;
    disciplinaId: string;
    disciplinaNome: string;
    tri: 1 | 2 | 3;
    avs: AvaliacaoCriada[];
    notasGrupo: NotaEstudante[];
    escolaId: string;
    anoLectivo?: string;
  }>();

  for (const av of avsEscopo) {
    const tri = extrairNumeroPeriodo(av.trimestre) || 1;
    const discKey = (av.disciplinaId || normalizarNomeDisc(av.disciplinaNome)).trim();
    if (!discKey) continue;
    const gk = `${av.turmaId}::${discKey}::${tri}`;
    let g = gruposAv.get(gk);
    if (!g) {
      g = {
        turmaId: av.turmaId,
        disciplinaId: av.disciplinaId || discKey,
        disciplinaNome: av.disciplinaNome || '',
        tri,
        avs: [],
        notasGrupo: [],
        escolaId: av.escolaId,
        anoLectivo: av.anoLectivo
      };
      gruposAv.set(gk, g);
    }
    g.avs.push(av);
    const nAv = notasPorAvId.get(av.id) || [];
    for (const item of nAv) g.notasGrupo.push(item);
    macRealPorTurmaDiscTri.add(gk);
    const discNn = normalizarNomeDisc(av.disciplinaNome);
    if (discNn) macRealPorTurmaDiscTri.add(`${av.turmaId}::${discNn}::${tri}`);
  }

  const combinadas = [...notasBase];
  const existeMap = new Map<string, number>();
  combinadas.forEach((n, idx) => {
    const tId = (n.turmaId || alunos.find(a => a.id === n.alunoId)?.turmaId || '').trim();
    const p = extrairNumeroPeriodo(n.trimestre) || 1;
    const dId = (n.disciplinaId || '').trim();
    const dNn = normalizarNomeDisc(n.disciplinaNome);
    if (n.alunoId && dId) existeMap.set(`${n.alunoId}::${tId}::${dId}::${p}`, idx);
    if (n.alunoId && dNn) existeMap.set(`${n.alunoId}::${tId}::${dNn}::${p}`, idx);
  });

  const obterRegra = (classe?: string, nivel?: NivelEnsino, escId?: string): RegraCalculoMAC | undefined => {
    const clLower = (classe || '').trim().toLowerCase();
    return (
      regrasMAC.find((r) => (!escId || r.escolaId === escId) && clLower && (r.classe || '').trim().toLowerCase() === clLower) ||
      regrasMAC.find((r) => (!escId || r.escolaId === escId) && nivel && r.nivelEnsino === nivel) ||
      regrasMAC[0]
    );
  };

  gruposAv.forEach((grupo) => {
    const turmaObj = turmasById.get(grupo.turmaId);
    const classeRef = turmaObj?.classe || '7ª';
    const nivelRef = turmaObj?.nivelEnsino || 'ICiclo';
    const regra: RegraCalculoMAC = obterRegra(classeRef, nivelRef, grupo.escolaId || escolaId) || {
      id: 'regra-fallback',
      escolaId: grupo.escolaId || escolaId || '',
      nivelEnsino: nivelRef,
      classe: classeRef,
      formulaTipo: 'ARITMETICA_SIMPLES',
      minAvaliacoesExigidas: 1,
      maxAvaliacoesPermitidas: 10,
      notaMinimaAprovacao: 9.5,
      notaMinimaExameRecurso: 7,
      descartarMenorNota: false,
      versao: 1,
      atualizadoEm: '',
      atualizadoPor: 'sistema'
    };

    let alunosAlvo = alunosPorTurma.get(grupo.turmaId) || [];
    if (alunosAlvo.length === 0) {
      const idsExtras = Array.from(new Set(grupo.notasGrupo.map(n => n.alunoId).filter(Boolean)));
      alunosAlvo = idsExtras
        .map(id => alunos.find(a => a.id === id))
        .filter((a): a is Aluno => Boolean(a && a.estado !== 'Desistente' && a.estado !== 'Transferido'));
    }

    for (const al of alunosAlvo) {
      const keyById = `${al.id}::${grupo.turmaId}::${grupo.disciplinaId}::${grupo.tri}`;
      const keyByNn = grupo.disciplinaNome ? `${al.id}::${grupo.turmaId}::${normalizarNomeDisc(grupo.disciplinaNome)}::${grupo.tri}` : '';
      const existingIdx = existeMap.get(keyById) ?? (keyByNn ? existeMap.get(keyByNn) : undefined);

      const resMac = calcularMACEstudante(al.id, grupo.avs, grupo.notasGrupo, regra, nivelRef, classeRef);

      if (existingIdx !== undefined) {
        const atual = combinadas[existingIdx];
        if (typeof atual.mac !== 'number' || isNaN(atual.mac)) {
          combinadas[existingIdx] = { ...atual, mac: resMac.macCalculada };
        }
      } else {
        combinadas.push({
          id: `virtual-mac-${grupo.turmaId}-${grupo.disciplinaId}-${grupo.tri}-${al.id}`,
          escolaId: grupo.escolaId || escolaId || '',
          alunoId: al.id,
          turmaId: grupo.turmaId,
          disciplinaId: grupo.disciplinaId,
          disciplinaNome: grupo.disciplinaNome,
          trimestre: String(grupo.tri) as '1' | '2' | '3',
          anoLectivo: grupo.anoLectivo || turmaObj?.anoLectivo || anoLectivo || '',
          mac: resMac.macCalculada,
          mediaTrimestral: resMac.macCalculada,
          notaFinal: resMac.macCalculada,
          faltas: 0,
          validadaPelaDirecao: false
        });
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
    return (
      regrasMAC.find((r) => (!escolaId || r.escolaId === escolaId) && clLower && (r.classe || '').trim().toLowerCase() === clLower) ||
      regrasMAC.find((r) => (!escolaId || r.escolaId === escolaId) && nivel && r.nivelEnsino === nivel) ||
      regrasMAC[0]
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
        const hasNppRec = nppAtivo && typeof n.npp === 'number' && !isNaN(n.npp);
        const hasNptRec = (typeof n.npt === 'number' && !isNaN(n.npt)) || (typeof n.provaTrimestral === 'number' && !isNaN(n.provaTrimestral));
        const macFromAv = macRealPorTurmaDiscTri.has(`${turmaId}::${idD}::${pNumRaw}`) || (nn && macRealPorTurmaDiscTri.has(`${turmaId}::${nn}::${pNumRaw}`));
        const hasMacRec = Boolean(macFromAv) || (typeof n.mac === 'number' && !isNaN(n.mac) && (n.mac > 0 || (!hasNppRec && !hasNptRec)));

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

  for (const al of alunos) {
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
    const juriAl = juris.find(
      (j) =>
        (j.pautaHomologada || j.estado === 'Validada') &&
        (!anoLectivo || anoLectivo === 'todos' || j.anoLectivo === anoLectivo) &&
        (j.turmasIds?.includes(al.turmaId) || (classeAl && j.classe === classeAl))
    );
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
        mediasPorDisc.set(discKey, val);
      }
    });

    // Taxa de aproveitamento progressiva até ao final do ano letivo:
    // - Nas disciplinas em que já há notas lançadas na turma, alunos sem nota recebem 0;
    // - Quando o período alvo / período final está fechado (ou pauta homologada), exige todas as disciplinas obrigatórias da classe com 0 para ausentes.
    const chavesObrigatorias = ctxTurma.exigirTodasDisciplinas
      ? ctxTurma.discKeys
      : ctxTurma.discKeysComNotas;
    if (ctxTurma.temNotasTurma && chavesObrigatorias.length > 0) {
      chavesObrigatorias.forEach((dKey) => {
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
          if (finalKey) mediasPorDisc.set(finalKey, alt.novaNota);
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
      if (categoriaFinal === 'Aprovado') aprovados++;
      else if (categoriaFinal === 'Recurso') recurso++;
      else if (categoriaFinal === 'Reprovado') reprovados++;

      if (mediasDisciplinas.length > 0) {
        const mediaAl = mediasDisciplinas.reduce((a, b) => a + b, 0) / mediasDisciplinas.length;
        somaMediasAlunos += mediaAl;
        countMediasAlunos++;
      }
    }
  }

  const totalAvaliados = aprovados + recurso + reprovados;
  const taxaAprovacao = totalAvaliados > 0 ? Math.round((aprovados / totalAvaliados) * 100) : 0;
  const taxaInsucesso = totalAvaliados > 0 ? Math.round(((recurso + reprovados) / totalAvaliados) * 100) : 0;
  const mediaNotas = countMediasAlunos > 0 ? Math.round((somaMediasAlunos / countMediasAlunos) * 10) / 10 : 0;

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
  const pt = typeof rec.npt === 'number' ? rec.npt : (typeof rec.provaTrimestral === 'number' ? rec.provaTrimestral : undefined);
  const temMac = typeof rec.mac === 'number' && !isNaN(rec.mac);
  const temNpp = nppAtivo && typeof rec.npp === 'number' && !isNaN(rec.npp);
  const temNpt = typeof pt === 'number' && !isNaN(pt);
  const temInputs = temMac || temNpp || temNpt;

  if (!temInputs) {
    const cand = typeof rec.mediaTrimestral === 'number' ? rec.mediaTrimestral : rec.notaFinal;
    return typeof cand === 'number' && !isNaN(cand) ? Math.min(escala, Math.max(0, cand)) : null;
  }

  // Se período encerrado/homologado OU todas as fases já foram iniciadas na turma, aplica fórmula integral (faltas = 0)
  if (!compEstado || compEstado.fecharTotal) {
    return calcularNotaTrimestralDinamica(
      temMac ? rec.mac : undefined,
      temNpp ? rec.npp : undefined,
      temNpt ? pt : undefined,
      regra,
      periodoNum,
      classe,
      nppAtivo
    ).mediaTrimestral;
  }

  // Em período aberto, avaliar apenas sobre as componentes já iniciadas na turma/disciplina
  const usarMac = compEstado.mac;
  const usarNpp = nppAtivo && compEstado.npp;
  const usarNpt = compEstado.npt;

  if ((usarMac ? 1 : 0) + (usarNpp ? 1 : 0) + (usarNpt ? 1 : 0) === 0) {
    const cand = typeof rec.mediaTrimestral === 'number' ? rec.mediaTrimestral : rec.notaFinal;
    return typeof cand === 'number' && !isNaN(cand) ? Math.min(escala, Math.max(0, cand)) : null;
  }

  const macVal = temMac ? Math.min(escala, Math.max(0, rec.mac!)) : 0;
  const nppVal = temNpp ? Math.min(escala, Math.max(0, rec.npp!)) : 0;
  const nptVal = temNpt ? Math.min(escala, Math.max(0, pt!)) : 0;

  const pesosAplicaveis =
    periodoNum === 3
      ? (regra?.pesosTerceiroTrimestre || regra?.pesosTrimestre)
      : (regra?.pesosPrimeirosTrimestres || regra?.pesosTrimestre);
  const parsePeso = (val: unknown, fallback: number): number => {
    if (val === undefined || val === null || val === '') return fallback;
    const num = Number(val);
    return !isNaN(num) && num >= 0 ? num : fallback;
  };

  const wMac = usarMac ? (pesosAplicaveis && regra?.formulaTipo !== 'ARITMETICA_SIMPLES' ? parsePeso(pesosAplicaveis.mac, 1) : 1) : 0;
  const wNpp = usarNpp ? (pesosAplicaveis && regra?.formulaTipo !== 'ARITMETICA_SIMPLES' ? parsePeso(pesosAplicaveis.npp, 1) : 1) : 0;
  const wNpt = usarNpt ? (pesosAplicaveis && regra?.formulaTipo !== 'ARITMETICA_SIMPLES' ? parsePeso(pesosAplicaveis.npt, 1) : 1) : 0;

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
    const rec = recs.find((r) => extrairNumeroPeriodo(r.trimestre) === periodoNum);
    if (!rec) return null;
    return calcularMediaTrimestralComEstadoComponentes(
      rec,
      regra,
      periodoNum,
      classe,
      nppAtivo,
      componentesPeriodoMap?.get(periodoNum)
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

  if (presentes.length === 0 && trimestresEsperados.length === 0) {
    const recFinal = recs.find((r) => extrairNumeroPeriodo(r.trimestre) === 3) || recs[recs.length - 1];
    return typeof recFinal?.notaFinal === 'number' && !isNaN(recFinal.notaFinal) ? recFinal.notaFinal : null;
  }

  const temPesosPersonalizados = periodosConfig.some((p) => typeof p.pesoPercentual === 'number' && p.pesoPercentual > 0);
  const recFinal = recs.find((r) => extrairNumeroPeriodo(r.trimestre) === (regimePeriodos === 'Semestral' ? 2 : 3)) || recs[recs.length - 1];
  const exame = typeof recFinal?.notaExame === 'number' && !isNaN(recFinal.notaExame) ? recFinal.notaExame : undefined;
  const recursoNota = typeof recFinal?.notaRecurso === 'number' && !isNaN(recFinal.notaRecurso) ? recFinal.notaRecurso : undefined;
  const exameEspecialNota = typeof recFinal?.notaExameEspecial === 'number' && !isNaN(recFinal.notaExameEspecial) ? recFinal.notaExameEspecial : undefined;
  const notaSuperacao = (() => {
    const candidatas = [recursoNota, exameEspecialNota].filter((v): v is number => typeof v === 'number' && !isNaN(v));
    if (candidatas.length === 0) return undefined;
    return Math.max(...candidatas);
  })();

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
    if ((isClasseFinal(classe, regra) || typeof exame === 'number') && (typeof exame === 'number' || exameEsperado)) {
      const exUsado = typeof exame === 'number' && !isNaN(exame) ? exame : 0;
      const pesoNE = regra?.pesoNEClassesFinais ?? 60;
      const pesoMDF = regra?.pesoMDFClassesFinais ?? 40;
      const tot = pesoNE + pesoMDF;
      const mf = tot > 0 ? (mdfSem * pesoMDF + exUsado * pesoNE) / tot : mdfSem;
      const finalComSuperacao = typeof notaSuperacao === 'number' && notaSuperacao > mf ? notaSuperacao : mf;
      return Math.min(escala, Math.max(0, Math.round(finalComSuperacao * 10) / 10));
    }
    const finalComSuperacao = typeof notaSuperacao === 'number' && notaSuperacao > mdfSem ? notaSuperacao : mdfSem;
    return Math.min(escala, Math.max(0, Math.round(finalComSuperacao * 10) / 10));
  }

  // Regime Trimestral com pesos configurados nos períodos letivos (sem regra especial de exame)
  if (temPesosPersonalizados && (!regra || regra.formulaTipo === 'ARITMETICA_SIMPLES') && typeof exame !== 'number' && !exameEsperado && typeof notaSuperacao !== 'number') {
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

  const baseMedia = calcularMediaFinal3Trimestre(
    valoresPorPeriodo[0]?.val ?? null,
    valoresPorPeriodo[1]?.val ?? null,
    valoresPorPeriodo[2]?.val ?? null,
    (isClasseFinal(classe, regra) || typeof exame === 'number') ? exame : undefined,
    regra,
    classe,
    recursoNota,
    {
      trimestresEsperados,
      regimePeriodos,
      exameEsperado: isClasseFinal(classe, regra) && exameEsperado
    }
  ).mediaFinal;

  const escalaFinal = obterEscalaMaximaPorNivel(regra?.nivelEnsino, classe);
  if (typeof exameEspecialNota === 'number' && exameEspecialNota > baseMedia) {
    return Math.min(escalaFinal, Math.max(0, Math.round(exameEspecialNota * 10) / 10));
  }
  return baseMedia;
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

  const regra =
    regrasMAC.find((r) => (!escolaId || r.escolaId === escolaId) && normalizarClasseSimples(r.classe) === normalizarClasseSimples(classe)) ||
    regrasMAC[0];

  const turmasByIdCls = new Map<string, Turma>(turmasDaClasse.map(t => [t.id, t]));
  const { notasCombinadas, macRealPorTurmaDiscTri } = sintetizarNotasComAvaliacoesContinuas({
    alunos: alunosAtivos,
    notasConsolidadas,
    avaliacoes,
    notas,
    turmasById: turmasByIdCls,
    regrasMAC,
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
    const hasNppRec = nppAtivo && typeof n.npp === 'number' && !isNaN(n.npp);
    const hasNptRec = (typeof n.npt === 'number' && !isNaN(n.npt)) || (typeof n.provaTrimestral === 'number' && !isNaN(n.provaTrimestral));
    const macFromAv = macRealPorTurmaDiscTri.has(`${tId}::${idDisc}::${pNumRaw}`) || (nn && macRealPorTurmaDiscTri.has(`${tId}::${nn}::${pNumRaw}`));
    const hasMacRec = Boolean(macFromAv) || (typeof n.mac === 'number' && !isNaN(n.mac) && (n.mac > 0 || (!hasNppRec && !hasNptRec)));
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

  // 2. Calcular média por disciplina necessária (missing = 0 em turmas já com notas)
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
        teveNotaRealNestaDisc = true;
        somaDisc += valor;
        qtdDisc += 1;
        alunosAvaliadosGeral.add(al.id);
      } else if (turmasComNotasSet.has(al.turmaId)) {
        // Aluno ativo numa turma que já possui avaliações no período recebe 0 nas disciplinas sem nota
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
      media: qtdDisc > 0 ? Math.round((somaDisc / qtdDisc) * 10) / 10 : (classeTemNotasNoPeriodo ? 0 : null),
      alunosAvaliados: qtdDisc,
    });
  });

  // 3. Média Geral da Classe calculada sobre TODAS as disciplinas necessárias (disciplina sem nota em classe ativa = 0)
  const totalDisciplinasNecessarias = mediasPorDisciplina.length;
  const disciplinasComNotas = disciplinasComNotasReais;
  const disciplinasPendentes = Math.max(0, totalDisciplinasNecessarias - disciplinasComNotas);
  const coberturaPct = totalDisciplinasNecessarias > 0
    ? Math.round((disciplinasComNotas / totalDisciplinasNecessarias) * 100)
    : 0;

  let mediaGeral: number | null = null;
  if (classeTemNotasNoPeriodo && totalDisciplinasNecessarias > 0) {
    const somaDisciplinas = mediasPorDisciplina.reduce((acc, m) => acc + (m.media ?? 0), 0);
    mediaGeral = Math.round((somaDisciplinas / totalDisciplinasNecessarias) * 10) / 10;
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
      const hasNpp = nppAtivo && typeof rec.npp === 'number' && !isNaN(rec.npp);
      const hasNpt = (typeof rec.npt === 'number' && !isNaN(rec.npt)) || (typeof rec.provaTrimestral === 'number' && !isNaN(rec.provaTrimestral));
      const idD = (rec.disciplinaId || '').trim();
      const nnD = normalizarNomeDisc(rec.disciplinaNome);
      const macFromAv =
        macRealPorTurmaDiscTri.has(`${turmaId}::${idD}::${pRaw}`) ||
        (nnD ? macRealPorTurmaDiscTri.has(`${turmaId}::${nnD}::${pRaw}`) : false);
      const hasMac = macFromAv || (typeof rec.mac === 'number' && !isNaN(rec.mac) && (rec.mac > 0 || (!hasNpp && !hasNpt)));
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

  // Agregar resultados arredondados (exactamente como nas Pautas Oficiais)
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
          soma: 0
        });
      }
    }
  }

  gruposAlunoDisc.forEach((item, adKey) => {
    const { turma, discInfo, recs } = item;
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
        soma: 0
      };
      buckets.set(bKey, bucket);
    }

    bucket.avaliados += 1;
    bucket.soma += arred;
    if (arred >= notaAprov) bucket.positivas += 1;
    else bucket.negativas += 1;
  });

  return Array.from(buckets.values())
    .filter((b) => incluirSemAvaliacoes || b.avaliados > 0)
    .sort((a, b) => a.ordem - b.ordem || a.disciplinaNome.localeCompare(b.disciplinaNome, 'pt-AO'))
    .map((b) => ({
      ...b,
      media: b.avaliados > 0 ? Math.round((b.soma / b.avaliados) * 10) / 10 : null,
      taxaAprovacao: b.avaliados > 0 ? parseFloat(((b.positivas / b.avaliados) * 100).toFixed(1)) : 0
    }));
}




