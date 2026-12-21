/**
 * SGE-NG Angola - Motor de Critérios & Deliberações da Comissão de Júri
 * Conforme Normas Oficiais do Ministério da Educação da República de Angola (MED)
 */

import {
  Aluno,
  Turma,
  Disciplina,
  NotaTrimestralConsolidada,
  ComissaoJuri,
  CriterioJuri,
  CondicaoCriterio,
  MembroComissaoJuri,
  AtribuicaoDocente,
  Escola,
  AtaJuri,
  PresencaAlunoItem,
  RegraCalculoMAC,
  PeriodoLetivoConfig,
  RegimePeriodosLetivos,
  DecisaoDeliberacaoJuri
} from '../types';
import {
  obterInformacaoEscala,
  normalizarNomeDisc,
  obterDisciplinasDaClasseComCurso,
  extrairNumeroPeriodo,
  resolverTrimestresEsperadosScope,
  calcularValorDisciplinaPeriodo,
  isClasseFinal
} from './macEngine';

export interface RegimeEnsinoJuriInfo {
  nivel: 'Primario' | 'ICiclo' | 'IICiclo';
  rotuloNivel: string;
  ehClasseFinal: boolean;
  regimeTexto: string;
  escalaMax: 10 | 20;
  notaMinimaAprovacao: number;
  notaMinimaRecurso: number | null;
  maxNegativasAdmissiveis: number;
  regrasResumo: string;
}

export interface PropostaAjusteNotaCriterio {
  alunoId: string;
  alunoNome: string;
  turmaNome: string;
  disciplinaId: string;
  disciplinaNome: string;
  notaAntes: number;
  notaDepois: number;
  emFalta: boolean;
  criterioId: string;
  criterioCodigo: string;
  criterioNome: string;
  motivo: string;
  novaDecisaoSugerida: DecisaoDeliberacaoJuri;
  tipoAjuste?: 'REGRA_APROVACAO' | 'AJUSTE_PROPORCIONAL_JUSTICA';
}

export function gerarBibliotecaRegrasPadraoJuri(regime: RegimeEnsinoJuriInfo): CriterioJuri[] {
  const minApr = regime.notaMinimaAprovacao; // 5 ou 10
  const maxEsc = regime.escalaMax; // 10 ou 20
  const ehPrim = regime.nivel === 'Primario';
  const tol1 = ehPrim ? 1 : 2;
  const tol2 = ehPrim ? 1.5 : 3;
  const mediaAlta = ehPrim ? 6.5 : 12;
  const mediaComp = ehPrim ? 4.8 : 9.5;
  const ts = 'preset';

  return [
    {
      id: `${ts}-nucleares-bonus`,
      codigo: 'R01',
      nome: `Nucleares Positivas (LP + Mat) → Elevar até 2 Neg. (${minApr}v)`,
      descricao: `Alunos com positiva em Língua Portuguesa e Matemática e até 2 negativas próximas (${(minApr - tol1).toFixed(1)}–${(minApr - 0.1).toFixed(1)}v) sobem para ${minApr}v com ajuste proporcional de justiça aos já aprovados.`,
      finalidade: 'Aprovacao',
      nivelEscopo: regime.nivel,
      ehPreset: true,
      escala: maxEsc,
      categoriaRegra: 'Nucleares + Justiça',
      condicoes: [
        { id: 'c-r01-a', campo: 'disciplina_especifica', operador: '>=', valorMin: minApr, disciplinaNome: 'Língua Portuguesa', operadorLogico: 'E' },
        { id: 'c-r01-b', campo: 'disciplina_especifica', operador: '>=', valorMin: minApr, disciplinaNome: 'Matemática', operadorLogico: 'E' }
      ],
      acaoNota: {
        tipo: 'ARREDONDAR_PARA_MINIMA',
        aplicarEm: 'TODAS_NEGATIVAS',
        notaMinimaAlvo: minApr,
        toleranciaAbaixo: tol1,
        maxDisciplinasBeneficiadas: 2,
        maxNegativasAdmissiveis: 2,
        disciplinasObrigatoriasPositivas: ['Língua Portuguesa', 'Matemática'],
        bonusAcimaMinima: 0,
        ajusteProporcionalAprovados: true,
        maxBonusProporcional: ehPrim ? 0.5 : 1,
        exigirFrequenciaMinima: 70
      },
      ativo: true
    },
    {
      id: `${ts}-1neg-bonus1`,
      codigo: 'R02',
      nome: `Apenas 1 Negativa → Aprovar em ${minApr + 1}v (+1v) + Ajuste Justo`,
      descricao: `Beneficia alunos com exatamente 1 negativa (diferença até ${tol1}v), elevando-a para ${minApr + 1}v e ajustando proporcionalmente os já aprovados.`,
      finalidade: 'Aprovacao',
      nivelEscopo: regime.nivel,
      ehPreset: true,
      escala: maxEsc,
      categoriaRegra: 'Compensação +1v',
      condicoes: [
        { id: 'c-r02-a', campo: 'disciplinas_negativas', operador: 'between', valorMin: 1, valorMax: 1, operadorLogico: 'E' }
      ],
      acaoNota: {
        tipo: 'ARREDONDAR_PARA_MINIMA',
        aplicarEm: 'TODAS_NEGATIVAS',
        notaMinimaAlvo: minApr,
        toleranciaAbaixo: tol1,
        maxDisciplinasBeneficiadas: 1,
        maxNegativasAdmissiveis: 1,
        bonusAcimaMinima: 1,
        ajusteProporcionalAprovados: true,
        maxBonusProporcional: ehPrim ? 0.5 : 1,
        exigirFrequenciaMinima: 75
      },
      ativo: true
    },
    {
      id: `${ts}-media-alta`,
      codigo: 'R03',
      nome: `Média Geral >= ${mediaAlta}v → Compensação até 2 Neg. (${minApr}v)`,
      descricao: `Compensa até 2 disciplinas negativas de alunos com excelente média global (>= ${mediaAlta}v), premiando o esforço global.`,
      finalidade: 'Aprovacao',
      nivelEscopo: regime.nivel,
      ehPreset: true,
      escala: maxEsc,
      categoriaRegra: 'Mérito Global',
      condicoes: [
        { id: 'c-r03-a', campo: 'media', operador: '>=', valorMin: mediaAlta, operadorLogico: 'E' },
        { id: 'c-r03-b', campo: 'disciplinas_negativas', operador: 'between', valorMin: 1, valorMax: 2, operadorLogico: 'E' }
      ],
      acaoNota: {
        tipo: 'ARREDONDAR_PARA_MINIMA',
        aplicarEm: 'TODAS_NEGATIVAS',
        notaMinimaAlvo: minApr,
        toleranciaAbaixo: tol2,
        maxDisciplinasBeneficiadas: 2,
        maxNegativasAdmissiveis: 2,
        mediaGeralMinima: mediaAlta,
        bonusAcimaMinima: 0,
        ajusteProporcionalAprovados: false
      },
      ativo: true
    },
    {
      id: `${ts}-arredondamento-med`,
      codigo: 'R04',
      nome: `Arredondamento Limiar MED (${(minApr - (ehPrim ? 0.5 : 1)).toFixed(1)}–${(minApr - 0.1).toFixed(1)}v → ${minApr}v)`,
      descricao: `Arredonda automaticamente notas residuais muito próximas da positiva (tolerância de ${ehPrim ? '0.5' : '1.0'}v) sem necessidade de bónus extra.`,
      finalidade: 'Aprovacao',
      nivelEscopo: regime.nivel,
      ehPreset: true,
      escala: maxEsc,
      categoriaRegra: 'Limiar Residual',
      condicoes: [
        { id: 'c-r04-a', campo: 'disciplinas_negativas', operador: '>=', valorMin: 1, operadorLogico: 'E' }
      ],
      acaoNota: {
        tipo: 'ARREDONDAR_PARA_MINIMA',
        aplicarEm: 'TODAS_NEGATIVAS',
        notaMinimaAlvo: minApr,
        toleranciaAbaixo: ehPrim ? 0.5 : 1,
        maxDisciplinasBeneficiadas: 3,
        maxNegativasAdmissiveis: 3,
        bonusAcimaMinima: 0,
        ajusteProporcionalAprovados: false
      },
      ativo: true
    },
    {
      id: `${ts}-assiduidade-merito`,
      codigo: 'R05',
      nome: `Mérito de Assiduidade (>= 85%) → +${ehPrim ? '0.5' : '1'}v em Baixas`,
      descricao: `Reconhece alunos assíduos (>= 85% de presenças) com bónus de +${ehPrim ? '0.5' : '1'}v até 2 disciplinas mais baixas (incluindo positivas baixas).`,
      finalidade: 'Aprovacao',
      nivelEscopo: regime.nivel,
      ehPreset: true,
      escala: maxEsc,
      categoriaRegra: 'Assiduidade',
      condicoes: [
        { id: 'c-r05-a', campo: 'frequencia', operador: '>=', valorMin: 85, operadorLogico: 'E' }
      ],
      acaoNota: {
        tipo: 'SOMAR_PONTOS',
        aplicarEm: 'AMBAS',
        notaMinimaAlvo: ehPrim ? 7 : 13,
        toleranciaAbaixo: ehPrim ? 3 : 5,
        incrementoPontos: ehPrim ? 0.5 : 1,
        maxDisciplinasBeneficiadas: 2,
        exigirFrequenciaMinima: 85,
        ajusteProporcionalAprovados: false
      },
      ativo: true
    },
    {
      id: `${ts}-recurso-2neg`,
      codigo: 'R06',
      nome: `Admissão a Recurso (Até ${regime.maxNegativasAdmissiveis} Negativas)`,
      descricao: `Identifica e delibera automaticamente recurso para alunos dentro do limite legal de negativas (${regime.maxNegativasAdmissiveis}).`,
      finalidade: 'Recurso',
      nivelEscopo: regime.nivel,
      ehPreset: true,
      escala: maxEsc,
      categoriaRegra: 'Recurso Legal',
      condicoes: [
        { id: 'c-r06-a', campo: 'disciplinas_negativas', operador: 'between', valorMin: 1, valorMax: regime.maxNegativasAdmissiveis, operadorLogico: 'E' }
      ],
      ativo: true
    },
    {
      id: `${ts}-bonus-maximo-2`,
      codigo: 'R07',
      nome: `Proteção +2v Acima da Mínima (${minApr + 2}v) c/ Equilíbrio`,
      descricao: `Para deliberações especiais: alunos com positiva em Língua Portuguesa e média >= ${mediaComp}v têm até 1 negativa elevada para ${minApr + 2}v, e os já aprovados recebem ajuste proporcional justo.`,
      finalidade: 'Aprovacao',
      nivelEscopo: regime.nivel,
      ehPreset: true,
      escala: maxEsc,
      categoriaRegra: 'Justiça +2v',
      condicoes: [
        { id: 'c-r07-a', campo: 'media', operador: '>=', valorMin: mediaComp, operadorLogico: 'E' },
        { id: 'c-r07-b', campo: 'disciplinas_negativas', operador: 'between', valorMin: 1, valorMax: 1, operadorLogico: 'E' }
      ],
      acaoNota: {
        tipo: 'ARREDONDAR_PARA_MINIMA',
        aplicarEm: 'TODAS_NEGATIVAS',
        notaMinimaAlvo: minApr,
        toleranciaAbaixo: tol1,
        maxDisciplinasBeneficiadas: 1,
        maxNegativasAdmissiveis: 1,
        disciplinasObrigatoriasPositivas: ['Língua Portuguesa'],
        mediaGeralMinima: mediaComp,
        bonusAcimaMinima: 2,
        ajusteProporcionalAprovados: true,
        maxBonusProporcional: ehPrim ? 1 : 2
      },
      ativo: true
    },
    {
      id: `${ts}-lp-obrigatoria`,
      codigo: 'R08',
      nome: `Aprovação Nuclear LP Positiva + Até 2 Negativas`,
      descricao: `Eleva até 2 negativas próximas para ${minApr}v para estudantes que demonstram domínio de Língua Portuguesa (>= ${minApr}v).`,
      finalidade: 'Aprovacao',
      nivelEscopo: regime.nivel,
      ehPreset: true,
      escala: maxEsc,
      categoriaRegra: 'Base Linguística',
      condicoes: [
        { id: 'c-r08-a', campo: 'disciplina_especifica', operador: '>=', valorMin: minApr, disciplinaNome: 'Língua Portuguesa', operadorLogico: 'E' }
      ],
      acaoNota: {
        tipo: 'ARREDONDAR_PARA_MINIMA',
        aplicarEm: 'TODAS_NEGATIVAS',
        notaMinimaAlvo: minApr,
        toleranciaAbaixo: tol1,
        maxDisciplinasBeneficiadas: 2,
        maxNegativasAdmissiveis: 2,
        disciplinasObrigatoriasPositivas: ['Língua Portuguesa'],
        bonusAcimaMinima: 0,
        ajusteProporcionalAprovados: false
      },
      ativo: true
    }
  ];
}

export function obterRegimeEnsinoJuri(classe?: string, nivelEnsino?: string): RegimeEnsinoJuriInfo {
  const s = String(classe || '').trim().toLowerCase();
  const numMatch = s.match(/(\d{1,2})/);
  const num = numMatch ? Number(numMatch[1]) : null;
  const ehIniciacao = s.includes('inicia');
  const escala = obterInformacaoEscala(classe, nivelEnsino as any);
  const ehFinal = isClasseFinal(classe);

  let nivel: RegimeEnsinoJuriInfo['nivel'] = 'IICiclo';
  let rotuloNivel = 'IIº Ciclo do Ensino Secundário / Técnico';

  if (ehIniciacao || (num !== null && num <= 6) || nivelEnsino === 'Primario' || nivelEnsino === 'Iniciacao') {
    nivel = 'Primario';
    rotuloNivel = 'Ensino Primário (Iniciação à 6ª Classe)';
  } else if ((num !== null && num >= 7 && num <= 9) || nivelEnsino === 'ICiclo') {
    nivel = 'ICiclo';
    rotuloNivel = 'Iº Ciclo do Ensino Secundário (7ª à 9ª Classe)';
  } else {
    nivel = 'IICiclo';
    rotuloNivel =
      num === 13 || nivelEnsino === 'EnsinoTecnico'
        ? 'Ensino Técnico-Profissional / IIº Ciclo (10ª à 13ª)'
        : 'IIº Ciclo do Ensino Secundário (10ª à 12ª Classe)';
  }

  const escalaMax = escala.escalaMaxima;
  const notaMinimaAprovacao = escala.notaAprovacao;
  const notaMinimaRecurso = nivel === 'Primario' ? (ehFinal ? 3.5 : null) : 7;
  const maxNegativasAdmissiveis = nivel === 'Primario' ? (ehFinal ? 1 : 2) : 2;
  const regimeTexto = ehFinal
    ? 'Classe Terminal / de Exame Final (Homologação Rigorosa MED)'
    : 'Classe de Transição Não Final (Avaliação Contínua e Progressão)';

  const regrasResumo =
    nivel === 'Primario'
      ? ehFinal
        ? `Ensino Primário — 6ª Classe Final: Escala 0 a 10v, aprovação >= ${notaMinimaAprovacao}v. Admissão a exame/recuperação exige rigor nas disciplinas nucleares (Língua Portuguesa e Matemática).`
        : `Ensino Primário — Classe de Transição: Escala 0 a 10v, aprovação >= ${notaMinimaAprovacao}v. Foco na consolidação de leitura, escrita e cálculo com deliberação pedagógica assistida.`
      : nivel === 'ICiclo'
        ? ehFinal
          ? `Iº Ciclo — 9ª Classe Final: Escala 0 a 20v, aprovação >= ${notaMinimaAprovacao}v, recurso >= 7v. Classe terminal de ciclo sujeita a exame nacional/provincial e pauta homologada.`
          : `Iº Ciclo — Classe Não Final (7ª/8ª): Escala 0 a 20v, aprovação >= ${notaMinimaAprovacao}v, recurso >= 7v até ${maxNegativasAdmissiveis} negativas.`
        : ehFinal
          ? `IIº Ciclo / Técnico — Classe Final (${num || '12/13'}ª): Escala 0 a 20v, aprovação >= ${notaMinimaAprovacao}v. Deliberação de exame, estágio/PAP e certificação de conclusão de curso.`
          : `IIº Ciclo / Técnico — Classe Não Final (10ª/11ª): Escala 0 a 20v, aprovação >= ${notaMinimaAprovacao}v, exame de recurso >= 7v até ${maxNegativasAdmissiveis} negativas.`;

  return {
    nivel,
    rotuloNivel,
    ehClasseFinal: ehFinal,
    regimeTexto,
    escalaMax,
    notaMinimaAprovacao,
    notaMinimaRecurso,
    maxNegativasAdmissiveis,
    regrasResumo
  };
}

export interface AnaliseDisciplinaAlunoJuri {
  disciplinaId: string;
  disciplinaNome: string;
  mac: number | null;
  npp: number | null;
  npt: number | null;
  mt1: number | null;
  mt2: number | null;
  mt3: number | null;
  exame: number | null;
  notaBase: number | null;
  notaEfetiva: number;
  alteradaPeloJuri: boolean;
  emFalta: boolean;
  positiva: boolean;
  notaMinimaAprovacao: number;
}

export interface AnaliseJuriOpcoes {
  presencasAlunos?: PresencaAlunoItem[];
  regrasMAC?: RegraCalculoMAC[];
  nppAtivo?: boolean;
  periodosConfig?: PeriodoLetivoConfig[];
  regimePeriodos?: RegimePeriodosLetivos;
  comissao?: ComissaoJuri;
}

export interface DadosCalculadosJuri {
  mediaGeral: number;
  percentagemAproveitamento: number;
  disciplinasPositivas: number;
  disciplinasNegativas: number;
  disciplinasEmFalta: number;
  notaMinima: number;
  totalDisciplinas: number;
  temNotasLancadas: boolean;
  frequenciaPercentual: number;
  totalChamadas: number;
  faltasJustificadas: number;
  faltasInjustificadas: number;
}

export interface ResultadoAvaliacaoCriterio {
  cumpre: boolean;
  explicacao: string[];
  condicoesNaoCumpridas: string[];
  dados: DadosCalculadosJuri;
}

export interface AnaliseAlunoJuri {
  aluno: Aluno;
  turma?: Turma;
  disciplinasDetalhadas: AnaliseDisciplinaAlunoJuri[];
  criteriosCumpridos: { criterio: CriterioJuri; explicacao: string[] }[];
  criteriosNaoCumpridos: { criterio: CriterioJuri; condicoesNaoCumpridas: string[] }[];
  dadosCalculados: DadosCalculadosJuri;
  dados: DadosCalculadosJuri;
  situacaoPrevia: 'Aprovado Directo' | 'Recurso / Deliberação' | 'Retenção Sugerida' | 'Sem Notas';
  sugestaoAutomatica: 'Aprovar' | 'Recurso' | 'Nao_Aprovar';
  temConflitoInteresse: boolean;
  professoresConflito: string[];
  pendencias: string[];
}

export interface ResumoTurmaJuri {
  turmaId: string;
  turmaNome: string;
  classe: string;
  curso: string;
  totalAlunos: number;
  aprovadosDirectos: number;
  emDeliberacaoOuRecurso: number;
  naoAprovados: number;
  deliberados: number;
  pendentes: number;
  conflitos: number;
  mediaTurma: number;
  frequenciaMedia: number;
  alunos: AnaliseAlunoJuri[];
}

export interface ResumoDisciplinaJuri {
  disciplinaId: string;
  disciplinaNome: string;
  totalAlunos: number;
  positivas: number;
  negativas: number;
  emFaltaZero: number;
  alteradasJuri: number;
  mediaDisciplina: number;
  taxaAprovacao: number;
  taxaInsucesso: number;
  alunosAbaixoCorte: Array<{
    analise: AnaliseAlunoJuri;
    detalhe: AnaliseDisciplinaAlunoJuri;
  }>;
}

function normalizarClasseJuri(cls?: string): string {
  const s = String(cls || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('inicia')) return 'iniciação';
  const m = s.match(/(\d{1,2})/);
  return m ? `${m[1]}ª` : s;
}

function resolverFiltroPeriodoJuri(periodo?: string): '1' | '2' | '3' | 'anual' {
  const s = String(periodo || '').trim().toLowerCase();
  if (!s) return 'anual';
  if (s.includes('anual') || s.includes('final') || s.includes('exame') || s.startsWith('3') || s.startsWith('iii')) {
    return 'anual';
  }
  if (s.startsWith('1') || s.startsWith('iº') || s.startsWith('i ')) return '1';
  if (s.startsWith('2') || s.startsWith('ii')) return '2';
  return 'anual';
}

export class JuryEngine {
  /**
   * Calcula todas as notas disciplinares, média exata (ausentes = 0) e frequência real de um estudante
   */
  static calcularPerfilAcademicoAluno(
    aluno: Aluno,
    turma: Turma | undefined,
    disciplinas: Disciplina[],
    todasNotas: NotaTrimestralConsolidada[],
    opcoes?: AnaliseJuriOpcoes,
    trimestresEsperadosTurma?: Array<1 | 2 | 3>,
    turmaTemNotas?: boolean,
    exameEsperadoTurma?: boolean
  ): {
    dados: DadosCalculadosJuri;
    disciplinasDetalhadas: AnaliseDisciplinaAlunoJuri[];
  } {
    const comissao = opcoes?.comissao;
    const anoAlvo = comissao?.anoLectivo || turma?.anoLectivo || aluno.anoLectivo;
    const classeAlvo = turma?.classe || comissao?.classe || aluno.classeId || '';
    const escala = obterInformacaoEscala(classeAlvo, turma?.nivelEnsino);
    const nppAtivo = opcoes?.nppAtivo ?? true;
    const regimePeriodos = opcoes?.regimePeriodos ?? 'Trimestral';
    const periodosConfig = opcoes?.periodosConfig ?? [];
    const periodoFiltro = resolverFiltroPeriodoJuri(comissao?.periodo);

    const regras = opcoes?.regrasMAC || [];
    const regra =
      regras.find(
        (r) =>
          (!comissao?.escolaId || r.escolaId === comissao.escolaId) &&
          normalizarClasseJuri(r.classe) === normalizarClasseJuri(classeAlvo)
      ) || regras[0];

    const notaCorteAprovacao = regra?.notaMinimaAprovacao ?? escala.notaAprovacao;

    // Notas consolidadas do aluno estritamente no ano letivo e escola da comissão
    const notasAluno = todasNotas.filter((n) => {
      if (n.alunoId !== aluno.id) return false;
      if (comissao?.escolaId && comissao.escolaId !== 'todas' && n.escolaId && n.escolaId !== comissao.escolaId) {
        return false;
      }
      if (anoAlvo && n.anoLectivo && n.anoLectivo !== anoAlvo) {
        return false;
      }
      if (periodoFiltro !== 'anual') {
        const p = extrairNumeroPeriodo(n.trimestre);
        return String(p ?? n.trimestre) === periodoFiltro;
      }
      return true;
    });

    // Disciplinas curriculares da classe/curso + quaisquer disciplinas com notas ou alterações do Júri
    const discsCurriculares = obterDisciplinasDaClasseComCurso(
      disciplinas,
      classeAlvo,
      turma ? [turma] : []
    );
    const discMap = new Map<string, { id: string; nome: string; norm: string }>();
    for (const d of discsCurriculares) {
      const norm = normalizarNomeDisc(d.nome);
      const key = d.id || norm;
      if (key && !discMap.has(key)) {
        discMap.set(key, { id: d.id, nome: d.nome, norm });
      }
    }

    const delibAluno = comissao?.deliberacoes?.[aluno.id];
    for (const n of notasAluno) {
      const normN = normalizarNomeDisc(n.disciplinaNome);
      const existente = Array.from(discMap.values()).find(
        (v) => (n.disciplinaId && v.id === n.disciplinaId) || (normN && v.norm === normN)
      );
      if (!existente) {
        const dCatalogo = disciplinas.find(
          (d) => d.id === n.disciplinaId || (normN && normalizarNomeDisc(d.nome) === normN)
        );
        const id = dCatalogo?.id || n.disciplinaId || normN;
        const nome = dCatalogo?.nome || n.disciplinaNome || 'Disciplina';
        if (id) {
          discMap.set(id, { id, nome, norm: normalizarNomeDisc(nome) });
        }
      }
    }

    for (const alt of delibAluno?.notasAlteradas || []) {
      const normA = normalizarNomeDisc(alt.disciplinaNome);
      const existente = Array.from(discMap.values()).find(
        (v) => (alt.disciplinaId && v.id === alt.disciplinaId) || (normA && v.norm === normA)
      );
      if (!existente && (alt.disciplinaId || alt.disciplinaNome)) {
        const id = alt.disciplinaId || normA;
        discMap.set(id, { id, nome: alt.disciplinaNome || 'Disciplina', norm: normA });
      }
    }

    const trimestresEsperados =
      trimestresEsperadosTurma && trimestresEsperadosTurma.length > 0
        ? trimestresEsperadosTurma
        : resolverTrimestresEsperadosScope(notasAluno, periodosConfig, regimePeriodos, periodoFiltro);

    const exameEsperado =
      exameEsperadoTurma ??
      (periodoFiltro === 'anual' && notasAluno.some((n) => typeof n.notaExame === 'number' && !isNaN(n.notaExame)));

    const alunoTemAlgumaNota = notasAluno.length > 0 || (delibAluno?.notasAlteradas?.length ?? 0) > 0;
    const temNotasNoContexto = Boolean(turmaTemNotas || alunoTemAlgumaNota);

    const disciplinasDetalhadas: AnaliseDisciplinaAlunoJuri[] = [];

    discMap.forEach((dInfo) => {
      const recsDisc = notasAluno.filter(
        (n) =>
          (dInfo.id && n.disciplinaId === dInfo.id) ||
          (dInfo.norm && normalizarNomeDisc(n.disciplinaNome) === dInfo.norm)
      );

      const getRecTri = (t: 1 | 2 | 3) => recsDisc.find((r) => extrairNumeroPeriodo(r.trimestre) === t);
      const r1 = getRecTri(1);
      const r2 = getRecTri(2);
      const r3 = getRecTri(3);
      const recMaisRecente = r3 || r2 || r1 || recsDisc[recsDisc.length - 1];

      const extrairMT = (r?: NotaTrimestralConsolidada): number | null => {
        if (!r) return null;
        if (typeof r.mediaTrimestral === 'number' && !isNaN(r.mediaTrimestral)) return r.mediaTrimestral;
        if (typeof r.notaFinal === 'number' && !isNaN(r.notaFinal)) return r.notaFinal;
        return null;
      };

      const notaBase =
        recsDisc.length > 0
          ? calcularValorDisciplinaPeriodo(
              recsDisc,
              periodoFiltro,
              classeAlvo,
              regra,
              nppAtivo,
              regimePeriodos,
              periodosConfig,
              trimestresEsperados,
              exameEsperado
            )
          : null;

      const altJuri = delibAluno?.notasAlteradas?.find(
        (na) =>
          na.disciplinaId === dInfo.id ||
          (na.disciplinaNome && normalizarNomeDisc(na.disciplinaNome) === dInfo.norm)
      );

      const alteradaPeloJuri = Boolean(altJuri && typeof altJuri.novaNota === 'number' && !isNaN(altJuri.novaNota));
      const emFalta = notaBase === null && !alteradaPeloJuri;
      const notaEfetiva = alteradaPeloJuri
        ? Math.min(escala.escalaMaxima, Math.max(0, Number(altJuri!.novaNota)))
        : notaBase !== null && !isNaN(notaBase)
          ? Math.min(escala.escalaMaxima, Math.max(0, notaBase))
          : 0;

      const ptVal = recMaisRecente
        ? typeof recMaisRecente.npt === 'number'
          ? recMaisRecente.npt
          : typeof recMaisRecente.provaTrimestral === 'number'
            ? recMaisRecente.provaTrimestral
            : null
        : null;

      disciplinasDetalhadas.push({
        disciplinaId: dInfo.id,
        disciplinaNome: dInfo.nome,
        mac: typeof recMaisRecente?.mac === 'number' ? recMaisRecente.mac : null,
        npp: nppAtivo && typeof recMaisRecente?.npp === 'number' ? recMaisRecente.npp : null,
        npt: ptVal,
        mt1: extrairMT(r1),
        mt2: extrairMT(r2),
        mt3: extrairMT(r3),
        exame: typeof r3?.notaExame === 'number' ? r3.notaExame : typeof recMaisRecente?.notaExame === 'number' ? recMaisRecente.notaExame : null,
        notaBase,
        notaEfetiva,
        alteradaPeloJuri,
        emFalta,
        positiva: temNotasNoContexto ? notaEfetiva >= notaCorteAprovacao : false,
        notaMinimaAprovacao: notaCorteAprovacao
      });
    });

    const totalDisciplinas = disciplinasDetalhadas.length;
    let somaNotas = 0;
    let positivas = 0;
    let negativas = 0;
    let emFaltaCount = 0;
    let minNota = totalDisciplinas > 0 && temNotasNoContexto ? escala.escalaMaxima : 0;

    if (temNotasNoContexto && totalDisciplinas > 0) {
      disciplinasDetalhadas.forEach((d) => {
        somaNotas += d.notaEfetiva;
        if (d.emFalta) emFaltaCount++;
        if (d.notaEfetiva >= notaCorteAprovacao) {
          positivas++;
        } else {
          negativas++;
        }
        if (d.notaEfetiva < minNota) {
          minNota = d.notaEfetiva;
        }
      });
    } else {
      minNota = 0;
    }

    const mediaGeral =
      temNotasNoContexto && totalDisciplinas > 0
        ? Math.round((somaNotas / totalDisciplinas) * 10) / 10
        : 0;

    const percentagemAproveitamento =
      temNotasNoContexto && totalDisciplinas > 0
        ? Math.round((positivas / totalDisciplinas) * 100)
        : 0;

    // Cálculo real de frequência escolar a partir dos registos de presença do aluno
    const presencasDoAluno = (opcoes?.presencasAlunos || []).filter((p) => {
      if (p.alunoId !== aluno.id) return false;
      if (anoAlvo && p.anoLectivo && p.anoLectivo !== anoAlvo) return false;
      return true;
    });
    const totalChamadas = presencasDoAluno.length;
    let presentes = 0;
    let faltasJustificadas = 0;
    let faltasInjustificadas = 0;
    presencasDoAluno.forEach((p) => {
      if (p.estado === 'Presente') presentes++;
      else if (p.estado === 'Falta_Justificada') faltasJustificadas++;
      else if (p.estado === 'Falta_Injustificada') faltasInjustificadas++;
    });

    const frequenciaPercentual =
      totalChamadas > 0
        ? Math.round(((presentes + faltasJustificadas) / totalChamadas) * 100)
        : 100;

    return {
      dados: {
        mediaGeral,
        percentagemAproveitamento,
        disciplinasPositivas: positivas,
        disciplinasNegativas: negativas,
        disciplinasEmFalta: emFaltaCount,
        notaMinima: minNota,
        totalDisciplinas,
        temNotasLancadas: temNotasNoContexto,
        frequenciaPercentual,
        totalChamadas,
        faltasJustificadas,
        faltasInjustificadas
      },
      disciplinasDetalhadas
    };
  }

  /**
   * Avalia um aluno contra um critério configurável do Júri
   */
  static avaliarAlunoContraCriterio(
    aluno: Aluno,
    turma: Turma | undefined,
    disciplinas: Disciplina[],
    todasNotas: NotaTrimestralConsolidada[],
    criterio: CriterioJuri,
    opcoes?: AnaliseJuriOpcoes,
    perfilPreCalculado?: {
      dados: DadosCalculadosJuri;
      disciplinasDetalhadas: AnaliseDisciplinaAlunoJuri[];
    }
  ): ResultadoAvaliacaoCriterio {
    const escala = obterInformacaoEscala(turma?.classe, turma?.nivelEnsino);
    const perfil =
      perfilPreCalculado ||
      this.calcularPerfilAcademicoAluno(aluno, turma, disciplinas, todasNotas, opcoes);

    const { dados, disciplinasDetalhadas } = perfil;
    const {
      mediaGeral,
      percentagemAproveitamento,
      disciplinasPositivas: positivas,
      disciplinasNegativas: negativas,
      frequenciaPercentual
    } = dados;

    const explicacao: string[] = [];
    const condicoesNaoCumpridas: string[] = [];
    let todosE_Cumpridos = true;
    let algumOU_Cumprido = false;
    let temCondicaoOU = false;

    criterio.condicoes.forEach((cond: CondicaoCriterio) => {
      let condicaoPassou = false;
      let detalheCondicao = '';

      const avaliarIntervalo = (valor: number, rotulo: string, sufixo = ''): { ok: boolean; msg: string } => {
        if (cond.operador === 'between' && cond.valorMin !== undefined && cond.valorMax !== undefined) {
          return {
            ok: valor >= cond.valorMin && valor <= cond.valorMax,
            msg: `${rotulo} entre ${cond.valorMin}${sufixo} e ${cond.valorMax}${sufixo} (atual: ${valor}${sufixo})`
          };
        }
        if (cond.operador === '>=' && cond.valorMin !== undefined) {
          return {
            ok: valor >= cond.valorMin,
            msg: `${rotulo} >= ${cond.valorMin}${sufixo} (atual: ${valor}${sufixo})`
          };
        }
        if (cond.operador === '<=' && (cond.valorMax !== undefined || cond.valorMin !== undefined)) {
          const lim = cond.valorMax ?? cond.valorMin ?? 0;
          return {
            ok: valor <= lim,
            msg: `${rotulo} <= ${lim}${sufixo} (atual: ${valor}${sufixo})`
          };
        }
        if (cond.operador === '==' && (cond.valorMin !== undefined || cond.valorMax !== undefined)) {
          const alvo = cond.valorMin ?? cond.valorMax ?? 0;
          return {
            ok: valor === alvo,
            msg: `${rotulo} = ${alvo}${sufixo} (atual: ${valor}${sufixo})`
          };
        }
        return { ok: false, msg: `${rotulo} sem limites configurados (atual: ${valor}${sufixo})` };
      };

      if (!dados.temNotasLancadas && cond.campo !== 'frequencia') {
        condicaoPassou = false;
        detalheCondicao = `${cond.campo}: sem notas lançadas no sistema`;
      } else {
        switch (cond.campo) {
          case 'percentagem': {
            const res = avaliarIntervalo(percentagemAproveitamento, 'Aproveitamento', '%');
            condicaoPassou = res.ok;
            detalheCondicao = res.msg;
            break;
          }

          case 'media': {
            const res = avaliarIntervalo(mediaGeral, 'Média geral', 'v');
            condicaoPassou = res.ok;
            detalheCondicao = res.msg;
            break;
          }

          case 'disciplinas_positivas': {
            const res = avaliarIntervalo(positivas, 'Disciplinas positivas');
            condicaoPassou = res.ok;
            detalheCondicao = res.msg;
            break;
          }

          case 'disciplinas_negativas': {
            if (cond.operador === '<=' && cond.valorMax === undefined && cond.valorMin !== undefined) {
              condicaoPassou = negativas <= cond.valorMin;
              detalheCondicao = `Disciplinas negativas <= ${cond.valorMin} (atual: ${negativas})`;
            } else {
              const res = avaliarIntervalo(negativas, 'Disciplinas negativas');
              condicaoPassou = res.ok;
              detalheCondicao = res.msg;
            }
            break;
          }

          case 'nota_minima': {
            const res = avaliarIntervalo(dados.notaMinima, 'Nota mínima entre todas as disciplinas', 'v');
            condicaoPassou = res.ok;
            detalheCondicao = res.msg;
            break;
          }

          case 'disciplina_especifica': {
            if (cond.disciplinaNome) {
              const alvoNorm = normalizarNomeDisc(cond.disciplinaNome);
              const dMatch = disciplinasDetalhadas.find(
                (d) =>
                  normalizarNomeDisc(d.disciplinaNome) === alvoNorm ||
                  (alvoNorm.length >= 4 && normalizarNomeDisc(d.disciplinaNome).includes(alvoNorm))
              );
              const notaDisc = dMatch ? dMatch.notaEfetiva : 0;
              const notaCorte = cond.valorMin ?? escala.notaAprovacao;
              if (cond.operador === '<=' && cond.valorMax !== undefined) {
                condicaoPassou = notaDisc <= cond.valorMax;
                detalheCondicao = `${cond.disciplinaNome} <= ${cond.valorMax}v (atual: ${notaDisc}v)`;
              } else if (cond.operador === 'between' && cond.valorMin !== undefined && cond.valorMax !== undefined) {
                condicaoPassou = notaDisc >= cond.valorMin && notaDisc <= cond.valorMax;
                detalheCondicao = `${cond.disciplinaNome} entre ${cond.valorMin}v e ${cond.valorMax}v (atual: ${notaDisc}v)`;
              } else {
                condicaoPassou = notaDisc >= notaCorte;
                detalheCondicao = `${cond.disciplinaNome} >= ${notaCorte}v (atual: ${notaDisc}v${dMatch?.emFalta ? ' - ausente = 0' : ''})`;
              }
            }
            break;
          }

          case 'frequencia': {
            const res = avaliarIntervalo(frequenciaPercentual, 'Frequência escolar', '%');
            condicaoPassou = res.ok;
            detalheCondicao = res.msg;
            break;
          }

          default:
            condicaoPassou = true;
            detalheCondicao = 'Condição geral satisfeita';
        }
      }

      if (cond.operadorLogico === 'NAO') {
        condicaoPassou = !condicaoPassou;
        detalheCondicao = `NÃO (${detalheCondicao})`;
      }

      if (cond.operadorLogico === 'OU') {
        temCondicaoOU = true;
        if (condicaoPassou) algumOU_Cumprido = true;
      } else {
        if (!condicaoPassou) todosE_Cumpridos = false;
      }

      if (condicaoPassou) {
        explicacao.push(detalheCondicao);
      } else {
        condicoesNaoCumpridas.push(detalheCondicao);
      }
    });

    const cumpre = temCondicaoOU
      ? todosE_Cumpridos || algumOU_Cumprido
      : todosE_Cumpridos;

    return {
      cumpre,
      explicacao,
      condicoesNaoCumpridas,
      dados
    };
  }

  /**
   * Identifica situação de conflito de interesse para um membro do Júri
   */
  static verificarConflitoInteresse(
    membro: MembroComissaoJuri,
    aluno: Aluno,
    atribuicoes: AtribuicaoDocente[]
  ): { temConflito: boolean; turmasDisciplinas: string[]; aviso: string } {
    const turmasDisciplinasDoMembro = atribuicoes.filter(
      (a) => a.professorId === membro.usuarioId && a.turmaId === aluno.turmaId
    );

    const temConflito = turmasDisciplinasDoMembro.length > 0;
    const disciplinas = turmasDisciplinasDoMembro.map((a) => a.disciplinaId);

    const aviso = temConflito
      ? `Atenção: O membro ${membro.nome} (${membro.funcao}) é professor do aluno na turma ${aluno.turmaId}. Conforme normas do MED, não pode ser o único validador da decisão.`
      : '';

    return {
      temConflito,
      turmasDisciplinas: disciplinas,
      aviso
    };
  }

  /**
   * Processa a análise de todos os alunos ativos da comissão usando o motor exato (missing = 0)
   */
  static analisarAlunosComissao(
    comissao: ComissaoJuri,
    todosAlunos: Aluno[],
    turmas: Turma[],
    disciplinas: Disciplina[],
    notasConsolidadas: NotaTrimestralConsolidada[],
    atribuicoes: AtribuicaoDocente[],
    opcoes?: Omit<AnaliseJuriOpcoes, 'comissao'>
  ): AnaliseAlunoJuri[] {
    const turmasPermitidas =
      comissao.turmasIds && comissao.turmasIds.length > 0
        ? comissao.turmasIds
        : comissao.turmaId
          ? [comissao.turmaId]
          : [];

    const classeComissaoNorm = normalizarClasseJuri(comissao.classe);

    const alunosEscopo = todosAlunos.filter((a) => {
      if (a.escolaId !== comissao.escolaId) return false;
      if (a.estado === 'Desistente' || a.estado === 'Transferido') return false;
      if (turmasPermitidas.length > 0) {
        return turmasPermitidas.includes(a.turmaId);
      }
      if (classeComissaoNorm) {
        const tAl = turmas.find((t) => t.id === a.turmaId);
        const clAlNorm = normalizarClasseJuri(tAl?.classe || a.classeId);
        return clAlNorm === classeComissaoNorm;
      }
      return true;
    });

    const regimeComissao = obterRegimeEnsinoJuri(
      comissao.classe,
      turmas.find((t) => turmasPermitidas.includes(t.id))?.nivelEnsino
    );
    const criteriosAtivos = (comissao.criterios || []).filter((c) => {
      if (c.ativo === false) return false;
      if (c.nivelEscopo && c.nivelEscopo !== 'Todos' && c.nivelEscopo !== regimeComissao.nivel) return false;
      if (c.regimeClasseEscopo === 'Final' && !regimeComissao.ehClasseFinal) return false;
      if (c.regimeClasseEscopo === 'NaoFinal' && regimeComissao.ehClasseFinal) return false;
      return true;
    });
    const periodoFiltro = resolverFiltroPeriodoJuri(comissao.periodo);
    const regimePeriodos = opcoes?.regimePeriodos ?? 'Trimestral';
    const periodosConfig = opcoes?.periodosConfig ?? [];

    // Contexto por turma (para saber quais turmas têm notas lançadas, períodos esperados e exame esperado)
    const notasPorTurma = new Map<string, NotaTrimestralConsolidada[]>();
    const alunosPorTurma = new Map<string, Set<string>>();
    alunosEscopo.forEach((al) => {
      const set = alunosPorTurma.get(al.turmaId) || new Set<string>();
      set.add(al.id);
      alunosPorTurma.set(al.turmaId, set);
    });

    notasConsolidadas.forEach((n) => {
      if (comissao.escolaId && comissao.escolaId !== 'todas' && n.escolaId && n.escolaId !== comissao.escolaId) return;
      if (comissao.anoLectivo && n.anoLectivo && n.anoLectivo !== comissao.anoLectivo) return;
      if (periodoFiltro !== 'anual') {
        const p = extrairNumeroPeriodo(n.trimestre);
        if (String(p ?? n.trimestre) !== periodoFiltro) return;
      }
      let tId = n.turmaId;
      if (!tId) {
        for (const [turmaKey, setIds] of alunosPorTurma.entries()) {
          if (setIds.has(n.alunoId)) {
            tId = turmaKey;
            break;
          }
        }
      }
      if (!tId) return;
      const arr = notasPorTurma.get(tId) || [];
      arr.push(n);
      notasPorTurma.set(tId, arr);
    });

    const opcoesCompletas: AnaliseJuriOpcoes = {
      ...opcoes,
      comissao
    };

    return alunosEscopo.map((aluno) => {
      const turma = turmas.find((t) => t.id === aluno.turmaId);
      const notasTurma = notasPorTurma.get(aluno.turmaId) || [];
      const turmaTemNotas = notasTurma.length > 0;
      const trimestresTurma = resolverTrimestresEsperadosScope(
        notasTurma,
        periodosConfig,
        regimePeriodos,
        periodoFiltro
      );
      const exameEsperadoTurma =
        periodoFiltro === 'anual' &&
        notasTurma.some((n) => typeof n.notaExame === 'number' && !isNaN(n.notaExame));

      const perfil = this.calcularPerfilAcademicoAluno(
        aluno,
        turma,
        disciplinas,
        notasConsolidadas,
        opcoesCompletas,
        trimestresTurma,
        turmaTemNotas,
        exameEsperadoTurma
      );

      const criteriosCumpridos: { criterio: CriterioJuri; explicacao: string[] }[] = [];
      const criteriosNaoCumpridos: { criterio: CriterioJuri; condicoesNaoCumpridas: string[] }[] = [];

      criteriosAtivos.forEach((crit) => {
        const res = this.avaliarAlunoContraCriterio(
          aluno,
          turma,
          disciplinas,
          notasConsolidadas,
          crit,
          opcoesCompletas,
          perfil
        );
        if (res.cumpre) {
          criteriosCumpridos.push({ criterio: crit, explicacao: res.explicacao });
        } else {
          criteriosNaoCumpridos.push({ criterio: crit, condicoesNaoCumpridas: res.condicoesNaoCumpridas });
        }
      });

      const professoresConflito: string[] = [];
      let temConflitoGeral = false;

      (comissao.membros || []).forEach((m) => {
        const conf = this.verificarConflitoInteresse(m, aluno, atribuicoes);
        if (conf.temConflito) {
          temConflitoGeral = true;
          professoresConflito.push(`${m.nome} (${m.funcao})`);
        }
      });

      const escala = obterInformacaoEscala(turma?.classe || comissao.classe, turma?.nivelEnsino);
      let situacaoPrevia: AnaliseAlunoJuri['situacaoPrevia'] = 'Sem Notas';
      let sugestaoAutomatica: AnaliseAlunoJuri['sugestaoAutomatica'] = 'Recurso';

      if (!perfil.dados.temNotasLancadas) {
        situacaoPrevia = 'Sem Notas';
        sugestaoAutomatica = 'Nao_Aprovar';
      } else if (perfil.dados.disciplinasNegativas === 0 && perfil.dados.mediaGeral >= escala.notaAprovacao) {
        situacaoPrevia = 'Aprovado Directo';
        sugestaoAutomatica = 'Aprovar';
      } else if (
        perfil.dados.disciplinasNegativas <= 2 ||
        criteriosCumpridos.some((c) => c.criterio.finalidade === 'Recurso' || c.criterio.finalidade === 'Aprovacao')
      ) {
        situacaoPrevia = 'Recurso / Deliberação';
        sugestaoAutomatica = criteriosCumpridos.some((c) => c.criterio.finalidade === 'Aprovacao')
          ? 'Aprovar'
          : 'Recurso';
      } else {
        situacaoPrevia = 'Retenção Sugerida';
        sugestaoAutomatica = 'Nao_Aprovar';
      }

      const pendencias: string[] = [];
      if (!perfil.dados.temNotasLancadas) {
        pendencias.push('Sem notas consolidadas lançadas no período');
      } else if (perfil.dados.disciplinasEmFalta > 0) {
        pendencias.push(`${perfil.dados.disciplinasEmFalta} disciplina(s) sem lançamento (contabilizadas como 0)`);
      }
      if (!comissao.deliberacoes || !comissao.deliberacoes[aluno.id]) {
        pendencias.push('Deliberação da Comissão de Júri pendente');
      }

      return {
        aluno,
        turma,
        disciplinasDetalhadas: perfil.disciplinasDetalhadas,
        criteriosCumpridos,
        criteriosNaoCumpridos,
        dadosCalculados: perfil.dados,
        dados: perfil.dados,
        situacaoPrevia,
        sugestaoAutomatica,
        temConflitoInteresse: temConflitoGeral,
        professoresConflito,
        pendencias
      };
    });
  }

  /**
   * Agrupa as análises por Turma para revisão e deliberação por turma
   */
  static agruparAnalisePorTurma(
    comissao: ComissaoJuri | undefined,
    analises: AnaliseAlunoJuri[],
    turmas: Turma[]
  ): ResumoTurmaJuri[] {
    const mapa = new Map<string, AnaliseAlunoJuri[]>();
    analises.forEach((a) => {
      const tid = a.turma?.id || a.aluno.turmaId || 'sem_turma';
      const arr = mapa.get(tid) || [];
      arr.push(a);
      mapa.set(tid, arr);
    });

    const resumos: ResumoTurmaJuri[] = [];
    mapa.forEach((alunosTurma, turmaId) => {
      const turmaObj = alunosTurma[0]?.turma || turmas.find((t) => t.id === turmaId);
      const totalAlunos = alunosTurma.length;
      let aprovadosDirectos = 0;
      let emDeliberacaoOuRecurso = 0;
      let naoAprovados = 0;
      let deliberados = 0;
      let conflitos = 0;
      let somaMedias = 0;
      let somaFreq = 0;

      alunosTurma.forEach((a) => {
        if (a.situacaoPrevia === 'Aprovado Directo') aprovadosDirectos++;
        else if (a.situacaoPrevia === 'Recurso / Deliberação') emDeliberacaoOuRecurso++;
        else naoAprovados++;

        if (comissao?.deliberacoes?.[a.aluno.id]) deliberados++;
        if (a.temConflitoInteresse) conflitos++;
        somaMedias += a.dados.mediaGeral;
        somaFreq += a.dados.frequenciaPercentual;
      });

      const alunosTurmaOrdenados = [...alunosTurma].sort((a, b) =>
        (a.aluno.nomeCompleto || '').trim().localeCompare((b.aluno.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
      );

      resumos.push({
        turmaId,
        turmaNome: turmaObj?.nome || 'Turma sem nome',
        classe: turmaObj?.classe || comissao?.classe || '—',
        curso: turmaObj?.curso || comissao?.curso || 'Ensino Geral',
        totalAlunos,
        aprovadosDirectos,
        emDeliberacaoOuRecurso,
        naoAprovados,
        deliberados,
        pendentes: totalAlunos - deliberados,
        conflitos,
        mediaTurma: totalAlunos > 0 ? Math.round((somaMedias / totalAlunos) * 10) / 10 : 0,
        frequenciaMedia: totalAlunos > 0 ? Math.round(somaFreq / totalAlunos) : 0,
        alunos: alunosTurmaOrdenados
      });
    });

    return resumos.sort((a, b) => a.turmaNome.localeCompare(b.turmaNome, 'pt'));
  }

  /**
   * Agrupa as análises por Disciplina para revisão do rendimento e ajuste colegial
   */
  static agruparAnalisePorDisciplina(
    analises: AnaliseAlunoJuri[],
    disciplinas: Disciplina[]
  ): ResumoDisciplinaJuri[] {
    const mapa = new Map<
      string,
      {
        disciplinaId: string;
        disciplinaNome: string;
        itens: Array<{ analise: AnaliseAlunoJuri; detalhe: AnaliseDisciplinaAlunoJuri }>;
      }
    >();

    analises.forEach((analise) => {
      analise.disciplinasDetalhadas.forEach((det) => {
        const key = normalizarNomeDisc(det.disciplinaNome) || det.disciplinaId;
        if (!key) return;
        const grupo = mapa.get(key) || {
          disciplinaId: det.disciplinaId || disciplinas.find((d) => normalizarNomeDisc(d.nome) === key)?.id || key,
          disciplinaNome: det.disciplinaNome,
          itens: []
        };
        grupo.itens.push({ analise, detalhe: det });
        mapa.set(key, grupo);
      });
    });

    const lista: ResumoDisciplinaJuri[] = [];
    mapa.forEach((grupo) => {
      const totalAlunos = grupo.itens.length;
      let soma = 0;
      let positivas = 0;
      let negativas = 0;
      let emFaltaZero = 0;
      let alteradasJuri = 0;
      const alunosAbaixoCorte: Array<{ analise: AnaliseAlunoJuri; detalhe: AnaliseDisciplinaAlunoJuri }> = [];

      grupo.itens.forEach(({ analise, detalhe }) => {
        soma += detalhe.notaEfetiva;
        if (detalhe.emFalta) emFaltaZero++;
        if (detalhe.alteradaPeloJuri) alteradasJuri++;
        if (detalhe.positiva) {
          positivas++;
        } else {
          negativas++;
          alunosAbaixoCorte.push({ analise, detalhe });
        }
      });

      const taxaAprovacao = totalAlunos > 0 ? Math.round((positivas / totalAlunos) * 100) : 0;
      lista.push({
        disciplinaId: grupo.disciplinaId,
        disciplinaNome: grupo.disciplinaNome,
        totalAlunos,
        positivas,
        negativas,
        emFaltaZero,
        alteradasJuri,
        mediaDisciplina: totalAlunos > 0 ? Math.round((soma / totalAlunos) * 10) / 10 : 0,
        taxaAprovacao,
        taxaInsucesso: totalAlunos > 0 ? 100 - taxaAprovacao : 0,
        alunosAbaixoCorte: alunosAbaixoCorte.sort((a, b) => b.detalhe.notaEfetiva - a.detalhe.notaEfetiva)
      });
    });

    return lista.sort((a, b) => b.negativas - a.negativas || a.disciplinaNome.localeCompare(b.disciplinaNome, 'pt'));
  }

  /**
   * Validação Rigorosa: Checklist completo que deve estar 100% OK antes de validar
   */
  static validarChecklistSessao(
    comissao: ComissaoJuri,
    analises: AnaliseAlunoJuri[]
  ): {
    podeValidar: boolean;
    totalPendencias: number;
    checklist: { item: string; ok: boolean; detalhe: string }[];
    pendencias: string[];
  } {
    const checklist: { item: string; ok: boolean; detalhe: string }[] = [];
    const pendencias: string[] = [];

    // 1. Notas completas
    const alunosSemNotas = analises.filter((a) => !a.dadosCalculados.temNotasLancadas || a.dadosCalculados.totalDisciplinas === 0);
    const notasCompletas = analises.length > 0 && alunosSemNotas.length === 0;
    checklist.push({
      item: 'Notas Completas e Consolidadas',
      ok: notasCompletas,
      detalhe: analises.length === 0
        ? 'Nenhum estudante enquadrado no escopo da comissão'
        : notasCompletas
          ? 'Todas as pautas possuem notas lançadas (disciplinas sem nota contabilizadas como 0)'
          : `${alunosSemNotas.length} aluno(s) sem notas lançadas no período`
    });
    if (analises.length === 0) {
      pendencias.push('Não existem alunos abrangidos pelas turmas selecionadas desta comissão.');
    } else if (!notasCompletas) {
      pendencias.push(`${alunosSemNotas.length} alunos não possuem notas lançadas no período.`);
    }

    // 2. Critérios definidos
    const criteriosOk = (comissao.criterios || []).filter((c) => c.ativo !== false).length > 0;
    checklist.push({
      item: 'Critérios de Avaliação Homologados',
      ok: criteriosOk,
      detalhe: criteriosOk
        ? `${(comissao.criterios || []).filter((c) => c.ativo !== false).length} critérios configurados e ativos`
        : 'Nenhum critério foi configurado para a comissão'
    });
    if (!criteriosOk) {
      pendencias.push('É obrigatório homologar ao menos 1 critério antes da deliberação.');
    }

    // 3. Deliberações registradas
    const alunosSemDeliberacao = analises.filter((a) => !comissao.deliberacoes || !comissao.deliberacoes[a.aluno.id]);
    const deliberacoesOk = analises.length > 0 && alunosSemDeliberacao.length === 0;
    checklist.push({
      item: 'Deliberações Registadas para Todos os Casos',
      ok: deliberacoesOk,
      detalhe: deliberacoesOk
        ? 'Todos os alunos abrangidos possuem deliberação registada'
        : `${alunosSemDeliberacao.length} alunos sem deliberação registada`
    });
    if (analises.length > 0 && !deliberacoesOk) {
      pendencias.push(`Existem ${alunosSemDeliberacao.length} alunos sem deliberação formal do Júri.`);
    }

    // 4. Conflitos de Interesse resolvidos (exige colegialidade com >= 2 pareceres se decidido por docente em conflito)
    let conflitosImpedindo = 0;
    analises.forEach((a) => {
      const delib = comissao.deliberacoes?.[a.aluno.id];
      if (delib && a.temConflitoInteresse) {
        const autorNorm = normalizarNomeDisc(delib.deliberadoPor);
        const membroConflitante = (comissao.membros || []).some((m) => {
          const ehConf = a.professoresConflito.some((p) => normalizarNomeDisc(p).includes(normalizarNomeDisc(m.nome)));
          if (!ehConf) return false;
          return (
            delib.conflitoInteresseDetectado ||
            (autorNorm && normalizarNomeDisc(m.nome) && autorNorm.includes(normalizarNomeDisc(m.nome)))
          );
        });
        const pareceresUnicos = new Set((delib.pareceres || []).map((p) => p.membroId || p.membroNome)).size;
        if (membroConflitante && pareceresUnicos < 2) {
          conflitosImpedindo++;
          pendencias.push(
            `Conflito de Interesse: ${a.aluno.nomeCompleto} necessita de pelo menos 2 pareceres colegiais (atualmente ${pareceresUnicos}).`
          );
        }
      }
    });

    checklist.push({
      item: 'Conflitos de Interesse Auditados',
      ok: conflitosImpedindo === 0,
      detalhe:
        conflitosImpedindo === 0
          ? 'Nenhuma deliberação unipessoal com conflito de interesse'
          : `${conflitosImpedindo} caso(s) com conflito aguardando parecer conjunto (mín. 2 membros)`
    });

    // 5. Presidência e Secretariado Definidos
    const composicaoOk =
      !!(comissao.presidenteId || comissao.membros?.some((m) => m.funcao === 'Presidente')) &&
      !!(comissao.secretarioId || comissao.membros?.some((m) => m.funcao === 'Secretario'));
    checklist.push({
      item: 'Quórum e Funções Formais (Presidente & Secretário)',
      ok: composicaoOk,
      detalhe: composicaoOk
        ? 'Presidente e Secretário formalmente designados'
        : 'Falta definir Presidente ou Secretário da Comissão'
    });
    if (!composicaoOk) {
      pendencias.push('Comissão sem Presidente ou Secretário formalmente atribuídos.');
    }

    const podeValidar = checklist.every((c) => c.ok) && pendencias.length === 0;

    return {
      podeValidar,
      totalPendencias: pendencias.length,
      checklist,
      pendencias
    };
  }

  /**
   * Simula a aplicação automática dos critérios com ação sobre notas (elevar negativas / melhorar notas baixas)
   */
  static simularAplicacaoCriterioNotas(
    comissao: ComissaoJuri,
    analises: AnaliseAlunoJuri[],
    criterioIdEspecifico?: string
  ): PropostaAjusteNotaCriterio[] {
    const propostas: PropostaAjusteNotaCriterio[] = [];
    const criteriosComAcao = (comissao.criterios || []).filter(
      (c) =>
        c.ativo !== false &&
        Boolean(c.acaoNota) &&
        (!criterioIdEspecifico || c.id === criterioIdEspecifico)
    );

    if (criteriosComAcao.length === 0) return propostas;

    const mapaAlunoDisciplina = new Set<string>();
    const alunosBeneficiadosPorCriterio = new Map<string, Set<string>>();
    const somaGanhosPorCriterio = new Map<string, { soma: number; qtd: number; maxGanho: number }>();

    criteriosComAcao.forEach((crit) => {
      const acao = crit.acaoNota!;
      const decisaoSugerida: DecisaoDeliberacaoJuri =
        crit.finalidade === 'Aprovacao'
          ? 'Aprovar'
          : crit.finalidade === 'Reprovacao'
            ? 'Nao_Aprovar'
            : crit.finalidade === 'Aguardar_Documentacao'
              ? 'Aguardar_Informacao'
              : 'Recurso';

      const discsObrig = (acao.disciplinasObrigatoriasPositivas || []).map((d) => normalizarNomeDisc(d)).filter(Boolean);
      const bonusAcima = Math.max(0, Math.min(2, Number(acao.bonusAcimaMinima || 0)));

      analises.forEach((analise) => {
        if (!analise.dados.temNotasLancadas) return;

        const regime = obterRegimeEnsinoJuri(
          analise.turma?.classe || comissao.classe,
          analise.turma?.nivelEnsino
        );
        if (crit.nivelEscopo && crit.nivelEscopo !== 'Todos' && crit.nivelEscopo !== regime.nivel) return;
        if (crit.regimeClasseEscopo === 'Final' && !regime.ehClasseFinal) return;
        if (crit.regimeClasseEscopo === 'NaoFinal' && regime.ehClasseFinal) return;

        if (
          typeof acao.exigirFrequenciaMinima === 'number' &&
          acao.exigirFrequenciaMinima > 0 &&
          analise.dados.frequenciaPercentual < acao.exigirFrequenciaMinima
        ) {
          return;
        }

        if (
          typeof acao.mediaGeralMinima === 'number' &&
          acao.mediaGeralMinima > 0 &&
          analise.dados.mediaGeral < acao.mediaGeralMinima
        ) {
          return;
        }

        if (
          typeof acao.maxNegativasAdmissiveis === 'number' &&
          acao.maxNegativasAdmissiveis > 0 &&
          analise.dados.disciplinasNegativas > acao.maxNegativasAdmissiveis
        ) {
          return;
        }

        // Exigência de disciplinas obrigatórias positivas (ex: alunos com positiva em X e Y...)
        if (discsObrig.length > 0) {
          const cumpriuTodasObrigatorias = discsObrig.every((normReq) => {
            const match = analise.disciplinasDetalhadas.find(
              (dd) =>
                normalizarNomeDisc(dd.disciplinaNome) === normReq ||
                normalizarNomeDisc(dd.disciplinaNome).includes(normReq) ||
                normReq.includes(normalizarNomeDisc(dd.disciplinaNome))
            );
            return Boolean(match && match.positiva);
          });
          if (!cumpriuTodasObrigatorias) return;
        }

        if (crit.condicoes && crit.condicoes.length > 0) {
          const cumpriu = analise.criteriosCumpridos.some((c) => c.criterio.id === crit.id);
          // Se o critério tem disciplinasObrigatoriasPositivas explícitas, não bloqueia caso a condição de nome difira por acento/abreviação
          if (!cumpriu && discsObrig.length === 0) return;
        }

        const alvoBaseRaw =
          typeof acao.notaMinimaAlvo === 'number' && !isNaN(acao.notaMinimaAlvo)
            ? acao.notaMinimaAlvo
            : regime.notaMinimaAprovacao;
        const alvoBase = Math.min(regime.escalaMax, Math.max(0, alvoBaseRaw));
        const alvoComBonus = Math.min(regime.escalaMax, Math.round((alvoBase + bonusAcima) * 10) / 10);
        const tolerancia = Math.max(0, Number(acao.toleranciaAbaixo ?? 2));
        const aplicarEm = acao.aplicarEm || 'TODAS_NEGATIVAS';
        const pisoElegivel = Math.max(0, alvoBase - tolerancia);

        const candidatas = analise.disciplinasDetalhadas
          .filter((d) => {
            if (aplicarEm === 'TODAS_NEGATIVAS') {
              return !d.positiva && d.notaEfetiva >= pisoElegivel && d.notaEfetiva < alvoComBonus;
            }
            if (aplicarEm === 'NOTAS_BAIXAS_POSITIVAS') {
              return d.positiva && d.notaEfetiva >= regime.notaMinimaAprovacao && d.notaEfetiva < alvoComBonus;
            }
            return d.notaEfetiva >= pisoElegivel && d.notaEfetiva < alvoComBonus;
          })
          .sort((a, b) => b.notaEfetiva - a.notaEfetiva);

        const limite =
          typeof acao.maxDisciplinasBeneficiadas === 'number' && acao.maxDisciplinasBeneficiadas > 0
            ? acao.maxDisciplinasBeneficiadas
            : candidatas.length;

        candidatas.slice(0, limite).forEach((det) => {
          const chaveUnica = `${analise.aluno.id}::${det.disciplinaId}`;
          if (mapaAlunoDisciplina.has(chaveUnica)) return;

          let notaDepois = det.notaEfetiva;
          if (acao.tipo === 'SOMAR_PONTOS') {
            const inc = Math.max(0.5, Number(acao.incrementoPontos ?? 1));
            notaDepois = Math.min(alvoComBonus, Math.min(regime.escalaMax, Math.round((det.notaEfetiva + inc) * 10) / 10));
          } else {
            notaDepois = Math.min(regime.escalaMax, Math.max(det.notaEfetiva, alvoComBonus));
          }

          if (notaDepois <= det.notaEfetiva) return;
          mapaAlunoDisciplina.add(chaveUnica);

          if (!alunosBeneficiadosPorCriterio.has(crit.id)) alunosBeneficiadosPorCriterio.set(crit.id, new Set());
          alunosBeneficiadosPorCriterio.get(crit.id)!.add(analise.aluno.id);

          const ganho = Math.round((notaDepois - det.notaEfetiva) * 10) / 10;
          const prevStat = somaGanhosPorCriterio.get(crit.id) || { soma: 0, qtd: 0, maxGanho: 0 };
          somaGanhosPorCriterio.set(crit.id, {
            soma: prevStat.soma + ganho,
            qtd: prevStat.qtd + 1,
            maxGanho: Math.max(prevStat.maxGanho, ganho)
          });

          const bonusLabel = bonusAcima > 0 ? ` (+${bonusAcima}v acima da mínima)` : '';
          propostas.push({
            alunoId: analise.aluno.id,
            alunoNome: analise.aluno.nomeCompleto,
            turmaNome: analise.turma?.nome || 'Turma',
            disciplinaId: det.disciplinaId,
            disciplinaNome: det.disciplinaNome,
            notaAntes: det.notaEfetiva,
            notaDepois,
            emFalta: det.emFalta,
            criterioId: crit.id,
            criterioCodigo: crit.codigo,
            criterioNome: crit.nome,
            motivo: `Regra ${crit.codigo} (${crit.nome})${bonusLabel}: ajuste de ${det.notaEfetiva}v para ${notaDepois}v.`,
            novaDecisaoSugerida: decisaoSugerida,
            tipoAjuste: 'REGRA_APROVACAO'
          });
        });
      });

      // Ajuste Proporcional de Justiça para estudantes JÁ APROVADOS sem uso de nenhuma regra
      if (acao.ajusteProporcionalAprovados) {
        const beneficiadosSet = alunosBeneficiadosPorCriterio.get(crit.id);
        const statGanho = somaGanhosPorCriterio.get(crit.id);
        if (beneficiadosSet && beneficiadosSet.size > 0 && statGanho && statGanho.qtd > 0) {
          const mediaGanho = statGanho.soma / statGanho.qtd;
          const maxBonusProp = Math.max(0.5, Math.min(2, Number(acao.maxBonusProporcional ?? (bonusAcima > 0 ? Math.max(1, bonusAcima) : 1))));

          analises.forEach((analise) => {
            if (!analise.dados.temNotasLancadas) return;
            // Apenas alunos já aprovados diretamente (0 negativas) que NÃO foram beneficiados pela regra
            if (beneficiadosSet.has(analise.aluno.id)) return;
            if (analise.dados.disciplinasNegativas > 0) return;

            const regime = obterRegimeEnsinoJuri(
              analise.turma?.classe || comissao.classe,
              analise.turma?.nivelEnsino
            );

            const minApr = regime.notaMinimaAprovacao;
            // Calcula bónus proporcional baseado no desempenho do aluno em relação à escala (sem nunca diminuir notas)
            const fatorProporcional = Math.min(
              1,
              Math.max(0.35, (analise.dados.mediaGeral - minApr + 1) / Math.max(1, regime.escalaMax - minApr))
            );
            const bonusCalculadoRaw = Math.min(maxBonusProp, Math.max(0.5, mediaGanho * fatorProporcional));
            const bonusArredondado = Math.round(bonusCalculadoRaw * 2) / 2; // passos de 0.5v

            // Aplica às disciplinas que ainda têm margem abaixo da escala máxima (priorizando as mais próximas da média para fairness equilibrado)
            const discsAjustaveis = analise.disciplinasDetalhadas
              .filter((d) => d.positiva && d.notaEfetiva < regime.escalaMax)
              .sort((a, b) => a.notaEfetiva - b.notaEfetiva);

            // Limita a até 3 disciplinas ou o máximo de disciplinas da regra + 1 para equilíbrio proporcional
            const maxDiscsProp = Math.max(2, Math.min(discsAjustaveis.length, (acao.maxDisciplinasBeneficiadas || 2) + 1));

            discsAjustaveis.slice(0, maxDiscsProp).forEach((det) => {
              const chaveUnica = `${analise.aluno.id}::${det.disciplinaId}`;
              if (mapaAlunoDisciplina.has(chaveUnica)) return;

              const notaDepois = Math.min(regime.escalaMax, Math.round((det.notaEfetiva + bonusArredondado) * 10) / 10);
              if (notaDepois <= det.notaEfetiva) return;

              mapaAlunoDisciplina.add(chaveUnica);
              propostas.push({
                alunoId: analise.aluno.id,
                alunoNome: analise.aluno.nomeCompleto,
                turmaNome: analise.turma?.nome || 'Turma',
                disciplinaId: det.disciplinaId,
                disciplinaNome: det.disciplinaNome,
                notaAntes: det.notaEfetiva,
                notaDepois,
                emFalta: false,
                criterioId: crit.id,
                criterioCodigo: crit.codigo,
                criterioNome: `${crit.nome} (Ajuste Proporcional)`,
                motivo: `Ajuste proporcional de justiça (${crit.codigo}): aluno já aprovado sem regra (+${bonusArredondado}v).`,
                novaDecisaoSugerida: 'Aprovar',
                tipoAjuste: 'AJUSTE_PROPORCIONAL_JUSTICA'
              });
            });
          });
        }
      }
    });

    return propostas;
  }

  /**
   * Gera a Ata Oficial Automática da Comissão de Júri
   */
  static gerarAtaOficial(
    comissao: ComissaoJuri,
    escola: Escola,
    analises: AnaliseAlunoJuri[]
  ): AtaJuri {
    const dataHoje = new Date().toLocaleDateString('pt-AO', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });

    let aprovados = 0;
    let reprovados = 0;
    let recurso = 0;
    let especiais = 0;

    analises.forEach((a) => {
      const delib = comissao.deliberacoes?.[a.aluno.id]?.decisao;
      if (delib === 'Aprovar') aprovados++;
      else if (delib === 'Nao_Aprovar') reprovados++;
      else if (delib === 'Recurso' || delib === 'Reavaliar') recurso++;
      else especiais++;
    });

    const membrosPresentes = (comissao.membros || []).map((m) => ({
      nome: m.nome,
      funcao: m.funcao,
      cargoOriginal: m.cargoOriginal
    }));

    const presidenteNome = comissao.membros?.find((m) => m.funcao === 'Presidente')?.nome || 'Presidente do Júri';
    const secretarioNome = comissao.membros?.find((m) => m.funcao === 'Secretario')?.nome || 'Secretário do Júri';
    const vogais =
      comissao.membros
        ?.filter((m) => m.funcao === 'Membro' || m.funcao === '1º Vogal' || m.funcao === '2º Vogal' || m.funcao === 'Vogal')
        .map((m) => m.nome) || [];

    const numeroAta = `ATA-JURI-${comissao.numeroSessao?.replace(/[^0-9]/g, '') || '01'}/${comissao.anoLectivo}`;
    const regimeInfo = obterRegimeEnsinoJuri(comissao.classe);
    const criteriosTexto = (comissao.criterios || [])
      .map((c) => `- ${c.codigo}: ${c.nome} (${c.finalidade})`)
      .join('\n');
    const totalNotasAlteradas = Object.values(comissao.deliberacoes || {}).reduce(
      (acc, d) => acc + (d.notasAlteradas?.length || 0),
      0
    );

    const textoCompleto = `
REPÚBLICA DE ANGOLA
MINISTÉRIO DA EDUCAÇÃO
${escola.nomeOficial.toUpperCase()}
GABINETE DA COMISSÃO DE JÚRI DE AVALIAÇÃO E HOMOLOGAÇÃO DE RESULTADOS

ATA N.º ${numeroAta}
SESSÃO: ${comissao.numeroSessao || 'Sessão Ordinária n.º 01'}
ANO LECTIVO: ${comissao.anoLectivo} • PERÍODO: ${comissao.periodo || 'IIIº Trimestre'}
CLASSE(S): ${comissao.classe} • CURSO: ${comissao.curso || 'Geral'}
NÍVEL & REGIME: ${regimeInfo.rotuloNivel} • ${regimeInfo.regimeTexto}

Aos ${dataHoje}, reuniu-se ordinariamente nas instalações do ${escola.nomeOficial}, a Comissão de Júri de Exame e Homologação de Resultados Escolares, constituída em conformidade com as disposições legais e regulamentares emanadas pelo Ministério da Educação da República de Angola.

COMPOSIÇÃO DO JÚRI:
- Presidente: ${presidenteNome}
- Secretário: ${secretarioNome}
- Membros / Vogais: ${vogais.join(', ') || 'Corpo Docente designado'}

FINALIDADE DOS TRABALHOS:
${comissao.finalidade || 'Apreciação, análise das pautas de aproveitamento escolar, aplicação de critérios homologados e deliberação sobre transições, recursos e certificação de estudos.'}

CRITÉRIOS HOMOLOGADOS APLICADOS:
${criteriosTexto || '- Critérios regulamentares gerais do MED Angola'}

DELIBERAÇÕES E ESTATÍSTICA GERAL:
Total de Alunos Analisados: ${analises.length}
- Alunos com Aproveitamento / Aprovados: ${aprovados}
- Alunos com Resultados Negativos / Não Aprovados: ${reprovados}
- Alunos Encaminhados para Provas de Recurso / Recuperação: ${recurso}
- Alunos com Processos Especiais ou em Averiguação: ${especiais}
- Retificações/Melhorias de Notas em Pauta pelo Júri: ${totalNotasAlteradas} registo(s)

A Comissão procedeu ao cruzamento automatizado dos critérios homologados com o histórico de aproveitamento, assiduidade e MAC, assegurando que todas as decisões respeitassem o princípio da transparência, justiça pedagógica e mitigação de conflitos de interesse.

Nada mais havendo a tratar, foi dada por encerrada a sessão pelo Presidente da Comissão, lavrando-se a presente ata que, após lida e achada conforme, vai assinada pelos membros presentes nos termos regulamentares.
    `.trim();

    return {
      id: `ata-${Date.now()}`,
      numeroAta,
      sessaoNumero: comissao.numeroSessao || 'Sessão n.º 01',
      escolaNome: escola.nomeOficial,
      anoLectivo: comissao.anoLectivo,
      periodo: comissao.periodo || 'III Trimestre',
      data: dataHoje,
      membrosPresentes,
      turmasAnalisadas: comissao.turmasIds || (comissao.turmaId ? [comissao.turmaId] : []),
      totalAlunos: analises.length,
      totalAprovados: aprovados,
      totalReprovados: reprovados,
      totalRecurso: recurso,
      totalEspeciais: especiais,
      deliberacoesResumo: `${aprovados} Aprovados, ${reprovados} Não Aprovados, ${recurso} Recurso`,
      conteudoTextoCompleto: textoCompleto,
      dataEncerramento: new Date().toISOString(),
      assinaturaPresidente: presidenteNome,
      assinaturaSecretario: secretarioNome,
      assinaturasVogais: vogais
    };
  }
}
