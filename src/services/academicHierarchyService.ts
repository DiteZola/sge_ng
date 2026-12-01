/**
 * =========================================================================
 * SGE-NG Angola - Serviço de Hierarquia e Coerência Acadêmica Oficial (MED)
 * =========================================================================
 * Garante a associação obrigatória e estrita de:
 * 1. Ensino Primário & 1º Ciclo: Classe -> Turma -> Sala -> Disciplinas da Matriz
 * 2. 2º Ciclo (Secundário Geral e Técnico): Classe -> Turma -> Sala -> Curso -> Disciplinas Específicas
 * 
 * Previne inconsistências, erros de cadastro e estudantes órfãos de sala/curso.
 */

import { Turma, Disciplina, Aluno, NivelEnsino, ClasseEscolar } from '../types';
export { isClasseFinal } from './macEngine';

export const CLASSES_ENSINO_PRIMARIO = ['Iniciação', '1ª', '2ª', '3ª', '4ª', '5ª', '6ª'];
export const CLASSES_PRIMEIRO_CICLO = ['7ª', '8ª', '9ª'];
export const CLASSES_SEGUNDO_CICLO = ['10ª', '11ª', '12ª', '13ª'];
export const TODAS_CLASSES_OFICIAIS_MED = [
  'Iniciação', '1ª', '2ª', '3ª', '4ª', '5ª', '6ª',
  '7ª', '8ª', '9ª',
  '10ª', '11ª', '12ª', '13ª'
];

export const AREAS_FORMACAO_SUGERIDAS_MED = [
  'Educação Básica',
  'Ciências Físicas e Biológicas',
  'Ciências Económicas e Jurídicas',
  'Ciências Humanas',
  'Ciências Exatas',
  'Ciências Sociais',
  'Técnico-Profissional',
  'Informática e Telecomunicações',
  'Construção Civil e Mecânica',
  'Electricidade e Electrónica',
  'Saúde',
  'Pedagógica / Magistério',
  'Administração, Contabilidade e Gestão',
  'Agrária e Veterinária'
];

export const CURSOS_SEGUNDO_CICLO = [
  'Ciências Físicas e Biológicas (PUNIV)',
  'Ciências Económicas e Jurídicas (PUNIV)',
  'Ciências Humanas',
  'Informática e Gestão de Redes',
  'Formação de Professores do Ensino Primário (Magistério)',
  'Técnico de Enfermagem / Saúde',
  'Contabilidade e Gestão'
];

export const SALAS_PADRAO_ESCOLA = [
  'Sala 01', 'Sala 02', 'Sala 03', 'Sala 04', 'Sala 05',
  'Sala 06', 'Sala 07', 'Sala 08', 'Sala 09', 'Sala 10',
  'Laboratório 1', 'Laboratório 2', 'Laboratório de Informática', 'Pavilhão Multiuso'
];

/**
 * Normaliza o rótulo de classe para comparação consistente
 */
export function normalizarClasse(classe: string | undefined | null): string {
  if (!classe) return '';
  const limpa = classe.trim();
  if (/inicia[cç][aã]o/i.test(limpa)) return 'Iniciação';
  
  const num = limpa.match(/\d+/);
  if (num) {
    return `${num[0]}ª`;
  }
  return limpa;
}

/**
 * Ordena classes escolares segundo a hierarquia oficial MED (Iniciação -> 1ª ... -> 13ª)
 */
export function ordenarClassesMED(classes: string[]): string[] {
  const unicas = Array.from(new Set(classes.map(c => normalizarClasse(c)).filter(Boolean)));
  return unicas.sort((a, b) => {
    const idxA = TODAS_CLASSES_OFICIAIS_MED.indexOf(a);
    const idxB = TODAS_CLASSES_OFICIAIS_MED.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b, 'pt');
  });
}

/**
 * Verifica se a classe pertence ao 2º Ciclo do Ensino Secundário (10ª a 13ª classe)
 */
export function isSegundoCiclo(classe: string | undefined | null): boolean {
  if (!classe) return false;
  const norm = normalizarClasse(classe);
  return CLASSES_SEGUNDO_CICLO.includes(norm);
}

/**
 * Verifica se a classe pertence ao Ensino Primário (Iniciação a 6ª classe)
 */
export function isEnsinoPrimario(classe: string | undefined | null): boolean {
  if (!classe) return false;
  const norm = normalizarClasse(classe);
  return CLASSES_ENSINO_PRIMARIO.includes(norm);
}

/**
 * Verifica se a classe pertence ao 1º Ciclo do Ensino Secundário (7ª a 9ª classe)
 */
export function isPrimeiroCiclo(classe: string | undefined | null): boolean {
  if (!classe) return false;
  const norm = normalizarClasse(classe);
  return CLASSES_PRIMEIRO_CICLO.includes(norm);
}

/**
 * Determina o Nível de Ensino oficial MED correspondente à classe
 */
export function getNivelEnsinoPorClasse(classe: string | undefined | null): NivelEnsino {
  if (!classe) return 'Primario';
  const norm = normalizarClasse(classe);
  if (norm === 'Iniciação') return 'Iniciacao';
  if (CLASSES_ENSINO_PRIMARIO.includes(norm)) return 'Primario';
  if (CLASSES_PRIMEIRO_CICLO.includes(norm)) return 'ICiclo';
  if (norm === '13ª') return 'EnsinoTecnico';
  return 'IICiclo';
}

/**
 * Matriz Curricular Oficial por Classe e Curso (MED Angola)
 */
export function getDisciplinasMatrizOficial(classe: string, curso?: string): string[] {
  const norm = normalizarClasse(classe);

  if (norm === 'Iniciação') {
    return [
      'Comunicação e Linguagem',
      'Matemática e Descoberta',
      'Estudo do Meio',
      'Expressão Motora',
      'Expressão Plástica e Musical'
    ];
  }

  if (['1ª', '2ª', '3ª', '4ª'].includes(norm)) {
    return [
      'Língua Portuguesa',
      'Matemática',
      'Estudo do Meio',
      'Educação Moral e Cívica',
      'Educação Visual e Plástica',
      'Educação Musical',
      'Educação Física'
    ];
  }

  if (['5ª', '6ª'].includes(norm)) {
    return [
      'Língua Portuguesa',
      'Matemática',
      'Ciências da Natureza',
      'História',
      'Geografia',
      'Educação Moral e Cívica',
      'Educação Visual e Plástica',
      'Educação Musical',
      'Educação Física'
    ];
  }

  if (['7ª', '8ª', '9ª'].includes(norm)) {
    return [
      'Língua Portuguesa',
      'Matemática',
      'Física',
      'Química',
      'Biologia',
      'Geografia',
      'História',
      'Língua Francesa',
      'Língua Inglesa',
      'Educação Visual e Plástica',
      'Educação Física',
      'Educação Moral e Cívica'
    ];
  }

  // 2º Ciclo: OBRIGATORIAMENTE associado à Classe + Curso!
  const cursoStr = (curso || '').toLowerCase();

  if (cursoStr.includes('física') || cursoStr.includes('biológica') || cursoStr.includes('cfb') || cursoStr.includes('exata')) {
    return [
      'Língua Portuguesa',
      'Literatura em Língua Portuguesa',
      'Matemática',
      'Física',
      'Química',
      'Biologia',
      'Geologia',
      'Filosofia',
      'Língua Inglesa',
      'Informática / TIC',
      'Educação Física'
    ];
  }

  if (cursoStr.includes('económica') || cursoStr.includes('jurídica') || cursoStr.includes('cej') || cursoStr.includes('direito') || cursoStr.includes('economia')) {
    return [
      'Língua Portuguesa',
      'Literatura em Língua Portuguesa',
      'Matemática',
      'Introdução à Economia',
      'Introdução ao Direito',
      'Desenvolvimento Económico e Social',
      'Geografia',
      'História',
      'Filosofia',
      'Língua Inglesa',
      'Educação Física'
    ];
  }

  if (cursoStr.includes('magistério') || cursoStr.includes('professor') || cursoStr.includes('pedagóg')) {
    return [
      'Língua Portuguesa',
      'Matemática',
      'Psicologia Geral e do Desenvolvimento',
      'Pedagogia Geral',
      'Didática da Língua Portuguesa',
      'Didática da Matemática',
      'Higiene e Saúde Escolar',
      'Ética e Deontologia Profissional',
      'Prática e Estágio Pedagógico',
      'Língua Inglesa',
      'Educação Física'
    ];
  }

  if (cursoStr.includes('informática') || cursoStr.includes('rede') || cursoStr.includes('téc')) {
    return [
      'Língua Portuguesa',
      'Matemática',
      'Física',
      'Técnicas e Linguagens de Programação (TLP)',
      'Sistemas de Informação e Redes',
      'Tecnologias de Informação e Comunicação (TIC)',
      'Empreendedorismo',
      'Organização e Gestão Empresarial (OGE)',
      'Língua Inglesa',
      'Educação Física'
    ];
  }

  // Padrão Geral para 2º Ciclo (Ciências Humanas / Geral)
  return [
    'Língua Portuguesa',
    'Literatura em Língua Portuguesa',
    'Matemática',
    'História',
    'Geografia',
    'Filosofia',
    'Psicologia',
    'Sociologia',
    'Língua Francesa',
    'Língua Inglesa',
    'Informática / TIC',
    'Educação Física'
  ];
}

/**
 * Filtra turmas que pertencem estritamente a uma classe específica
 */
export function getTurmasPorClasse(turmas: Turma[], classeSelecionada: string): Turma[] {
  if (!classeSelecionada || classeSelecionada === 'TODAS') return turmas;
  const norm = normalizarClasse(classeSelecionada);
  return turmas.filter(t => normalizarClasse(t.classe) === norm);
}

/**
 * Obtém a sala associada a uma turma com fallback seguro
 */
export function getSalaDaTurma(turma?: Turma | null): string {
  if (!turma) return 'Sem Sala Definida';
  if (turma.sala && turma.sala.trim()) return turma.sala.trim();
  return 'Sala Provisória';
}

/**
 * Obtém o curso associado a uma turma com validação de ciclo (preservando cursos personalizados da escola)
 */
export function getCursoDaTurma(turma?: Turma | null): string {
  if (!turma) return 'Geral';
  if (turma.curso && turma.curso.trim()) return turma.curso.trim();
  if (isSegundoCiclo(turma.classe)) {
    return 'Ciências Físicas e Biológicas (PUNIV)';
  }
  if (isPrimeiroCiclo(turma.classe)) {
    return 'Iº Ciclo do Ensino Secundário Geral';
  }
  return 'Ensino Primário Geral';
}

/**
 * Gera uma chave normalizada de contexto para ordenação específica de disciplinas por Classe e (no IIº Ciclo) Curso.
 */
export function gerarChaveOrdemDisciplina(classe?: string | null, curso?: string | null): string {
  const cNorm = normalizarClasse(classe);
  if (!cNorm || cNorm === 'todas') return 'GLOBAL';
  const cursoClean = isSegundoCiclo(cNorm) && curso && curso !== 'TODOS' && curso !== 'Geral'
    ? curso.trim().toLowerCase()
    : '';
  return cursoClean ? `${cNorm}::${cursoClean}` : cNorm;
}

/**
 * Obtém o índice numérico de ordenação de uma disciplina dentro do contexto Classe/Curso.
 */
export function getOrdemDisciplinaNoContexto(
  d: Disciplina,
  classe?: string | null,
  curso?: string | null
): number {
  const mapa = d.ordemPorClasseCurso;
  if (mapa && typeof mapa === 'object') {
    const chaveExata = gerarChaveOrdemDisciplina(classe, curso);
    if (typeof mapa[chaveExata] === 'number' && !isNaN(mapa[chaveExata])) {
      return mapa[chaveExata];
    }
    const cNorm = normalizarClasse(classe);
    if (cNorm && cNorm !== 'todas' && typeof mapa[cNorm] === 'number' && !isNaN(mapa[cNorm])) {
      return mapa[cNorm];
    }
  }
  return typeof d.ordem === 'number' && !isNaN(d.ordem) ? d.ordem : 9999;
}

/**
 * Ordena disciplinas rigorosamente de acordo com a ordem estabelecida na gestão de disciplinas
 * (priorizando a ordem contextual da classe/curso e recorrendo à ordem global e alfabética)
 */
export function ordenarDisciplinas(
  disciplinas: Disciplina[],
  classe?: string | null,
  curso?: string | null
): Disciplina[] {
  return [...disciplinas].sort((a, b) => {
    const ordemA = getOrdemDisciplinaNoContexto(a, classe, curso);
    const ordemB = getOrdemDisciplinaNoContexto(b, classe, curso);
    if (ordemA !== ordemB) return ordemA - ordemB;
    return a.nome.localeCompare(b.nome, 'pt-AO', { sensitivity: 'base' });
  });
}

/**
 * Filtra disciplinas disponíveis para uma turma baseada estritamente na sua Classe e Curso,
 * retornando-as na ordem curricular exata definida na gestão de disciplinas.
 */
export function getDisciplinasDaTurma(disciplinas: Disciplina[], turma?: Turma | null): Disciplina[] {
  if (!turma) return ordenarDisciplinas(disciplinas);
  return filtrarDisciplinasDaClasse(disciplinas, turma.classe, turma.curso);
}

/**
 * Validação rigorosa na criação/atualização de uma Turma:
 * Exige sala para todas as turmas e exige curso para o 2º Ciclo.
 */
export function validarCriacaoTurma(dados: {
  nome: string;
  classe: string;
  sala: string;
  curso?: string;
}): { valida: boolean; erro?: string; cursoAjustado: string; salaAjustada: string } {
  if (!dados.nome || !dados.nome.trim()) {
    return { valida: false, erro: 'O nome da turma é obrigatório (ex: "10ª A - Manhã").', cursoAjustado: '', salaAjustada: '' };
  }

  if (!dados.classe || !dados.classe.trim()) {
    return { valida: false, erro: 'A seleção da classe é obrigatória.', cursoAjustado: '', salaAjustada: '' };
  }

  // 1. Cada turma deve estar associada a uma sala para dados coerentes
  const salaAjustada = dados.sala && dados.sala.trim() ? dados.sala.trim() : 'Sala 01';

  // 2. Para o 2º Ciclo: associar sempre Classe, Turma, Sala e Curso!
  if (isSegundoCiclo(dados.classe)) {
    if (!dados.curso || !dados.curso.trim() || dados.curso === 'Geral') {
      return {
        valida: false,
        erro: `Para turmas do 2º Ciclo (${dados.classe}), é obrigatório associar um Curso (oficial ou criado pela Direção).`,
        cursoAjustado: 'Ciências Físicas e Biológicas (PUNIV)',
        salaAjustada
      };
    }
  }

  const cursoInformado = dados.curso && dados.curso.trim() && dados.curso !== 'Geral' ? dados.curso.trim() : '';
  const cursoAjustado = isSegundoCiclo(dados.classe)
    ? (cursoInformado || 'Ciências Físicas e Biológicas (PUNIV)')
    : '';

  return { valida: true, cursoAjustado, salaAjustada };
}

/**
 * Obtém a denominação do ciclo escolar a partir da classe
 */
export function formatarCicloPorClasse(classe: string): string {
  if (isEnsinoPrimario(classe)) return 'Ensino Primário';
  if (isPrimeiroCiclo(classe)) return 'Iº Ciclo do Ensino Secundário';
  if (isSegundoCiclo(classe)) return 'IIº Ciclo do Ensino Secundário';
  return 'Geral';
}

/**
 * Filtra disciplinas associadas a uma classe ou ciclo com suporte a múltiplas classes
 * Conforme requisito: "quando se seleciona uma classe ou ciclo, só pode se ver aquelas disciplinas e isso é aplicado nos documentos, pautas, etc."
 */
export function getDisciplinasPorClasseECiclo(
  disciplinas: Disciplina[],
  classeSelecionada?: string,
  cicloSelecionado?: string,
  cursoSelecionado?: string
): Disciplina[] {
  const cSel = classeSelecionada && classeSelecionada !== 'TODAS' && classeSelecionada !== 'todas' ? classeSelecionada : null;
  const ciSel = cicloSelecionado && cicloSelecionado !== 'TODOS' && cicloSelecionado !== 'todos' ? cicloSelecionado : null;
  const cuSel = cursoSelecionado && cursoSelecionado !== 'TODOS' && cursoSelecionado !== 'todos' ? cursoSelecionado : null;

  if (!cSel && !ciSel && !cuSel) return ordenarDisciplinas(disciplinas);

  if (cSel) {
    return filtrarDisciplinasDaClasse(disciplinas, cSel, cuSel);
  }

  // Filtro por ciclo e/ou curso
  let base = [...disciplinas];
  if (ciSel) {
    const cicloLower = ciSel.toLowerCase();
    base = base.filter(d => {
      if (d.ciclo && d.ciclo.toLowerCase().includes(cicloLower)) return true;
      if (ciSel.includes('Primário')) {
        if (d.nivelEnsino === 'Primario' || d.nivelEnsino === 'Iniciacao') return true;
        if (d.classe && isEnsinoPrimario(d.classe)) return true;
        if (d.classes && d.classes.some(c => isEnsinoPrimario(c))) return true;
      }
      if (ciSel.includes('Iº Ciclo')) {
        if (d.nivelEnsino === 'ICiclo') return true;
        if (d.classe && isPrimeiroCiclo(d.classe)) return true;
        if (d.classes && d.classes.some(c => isPrimeiroCiclo(c))) return true;
      }
      if (ciSel.includes('IIº Ciclo') || ciSel.includes('Secundário')) {
        if (d.nivelEnsino === 'IICiclo' || d.nivelEnsino === 'EnsinoTecnico') return true;
        if (d.classe && isSegundoCiclo(d.classe)) return true;
        if (d.classes && d.classes.some(c => isSegundoCiclo(c))) return true;
      }
      return false;
    });
  }

  if (cuSel) {
    const cuNorm = cuSel.trim().toLowerCase();
    base = base.filter(d => {
      const temCursosArray = Array.isArray(d.cursos) && d.cursos.length > 0;
      const temCursoStr = Boolean(d.curso && d.curso.trim() && d.curso.trim().toUpperCase() !== 'TODOS');
      if (!temCursosArray && !temCursoStr) return true; // Tronco comum
      if (temCursosArray && d.cursos!.some(c => {
        const cn = c.trim().toLowerCase();
        return cn === 'todos' || cn === cuNorm || cuNorm.includes(cn) || cn.includes(cuNorm);
      })) return true;
      if (temCursoStr) {
        const dc = d.curso!.trim().toLowerCase();
        return dc === cuNorm || cuNorm.includes(dc) || dc.includes(cuNorm);
      }
      return false;
    });
  }

  return ordenarDisciplinas(base, undefined, cuSel || undefined);
}

export function disciplinaPertenceAoCurso(d: Disciplina, cursoNorm: string): boolean {
  const temCursosArray = Array.isArray(d.cursos) && d.cursos.length > 0;
  const temCursoStr = Boolean(d.curso && d.curso.trim() && d.curso.trim().toUpperCase() !== 'TODOS');
  // Sem restrição de curso -> Tronco Comum (aplica-se a todos os cursos da classe)
  if (!temCursosArray && !temCursoStr) return true;

  if (temCursosArray) {
    return d.cursos!.some(c => {
      const cn = c.trim().toLowerCase();
      return cn === 'todos' || cn === cursoNorm || cursoNorm.includes(cn) || cn.includes(cursoNorm);
    });
  }

  if (temCursoStr) {
    const dc = d.curso!.trim().toLowerCase();
    return dc === cursoNorm || cursoNorm.includes(dc) || dc.includes(cursoNorm);
  }
  return true;
}

export function normalizarNomeSimplesDisciplina(nome?: string | null): string {
  return String(nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.\-_()\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizarTextoComparacaoDisciplina(nome?: string | null): string {
  return normalizarNomeSimplesDisciplina(nome)
    .replace(/\b(de|da|do|das|dos|e|em|a|o)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resolve de forma canónica uma disciplina registada na escola tendo em conta
 * estritamente o contexto (Escola, Ano Letivo, Classe e Curso no IIº Ciclo).
 * Previne alteração indevida de nomes após atualizações e evita disparidade entre
 * o Painel (Disciplinas em Destaque / Menor Rendimento) e os Documentos Oficiais.
 */
export function resolverDisciplinaCanonicalNoContexto(params: {
  disciplinas: Disciplina[];
  disciplinaId?: string | null;
  disciplinaNome?: string | null;
  classe?: string | null;
  curso?: string | null;
  escolaId?: string | null;
  anoLectivo?: string | null;
}): Disciplina | null {
  const {
    disciplinas,
    disciplinaId,
    disciplinaNome,
    classe,
    curso,
    escolaId,
    anoLectivo
  } = params;

  if (!disciplinas || disciplinas.length === 0) return null;

  const idClean = String(disciplinaId || '').trim();
  const nomeSimples = normalizarNomeSimplesDisciplina(disciplinaNome);
  const nomeCompact = normalizarTextoComparacaoDisciplina(disciplinaNome);
  if (!idClean && !nomeSimples) return null;

  // 1. Escopo por escola
  const porEscola = escolaId
    ? disciplinas.filter(d => !d.escolaId || d.escolaId === escolaId)
    : disciplinas;
  const baseEscola = porEscola.length > 0 ? porEscola : disciplinas;

  // 2. Escopo por ano letivo (preferir ano ativo quando houver registos desse ano)
  const anoTrim = String(anoLectivo || '').trim();
  const porAno = anoTrim && anoTrim !== 'todos'
    ? baseEscola.filter(d => d.anoLectivo === anoTrim)
    : [];
  const baseAno = porAno.length > 0
    ? [...porAno, ...baseEscola.filter(d => !d.anoLectivo)]
    : baseEscola;

  const classeNorm = classe ? normalizarClasse(classe) : '';
  const cursoValido = classeNorm && isSegundoCiclo(classeNorm) && curso && curso !== 'TODOS' && curso !== 'Geral'
    ? curso.trim()
    : undefined;
  const cursoNorm = cursoValido ? cursoValido.toLowerCase() : '';

  const candidatasContexto = classeNorm
    ? filtrarDisciplinasDaClasse(baseAno, classeNorm, cursoValido)
    : baseAno;

  const buscarPorLista = (lista: Disciplina[]): Disciplina | undefined => {
    if (lista.length === 0) return undefined;
    if (idClean) {
      const exatoId = lista.find(d => (d.id || '').trim() === idClean);
      if (exatoId) return exatoId;
    }
    if (nomeSimples) {
      const exatoNome = lista.find(d => normalizarNomeSimplesDisciplina(d.nome) === nomeSimples);
      if (exatoNome) return exatoNome;
      const compactMatch = lista.find(d => normalizarTextoComparacaoDisciplina(d.nome) === nomeCompact);
      if (compactMatch) return compactMatch;
      const siglaMatch = lista.find(d => d.sigla && normalizarNomeSimplesDisciplina(d.sigla) === nomeSimples);
      if (siglaMatch) return siglaMatch;
    }
    return undefined;
  };

  // Prioridade 1: Correspondência exata dentro das disciplinas registadas da Classe + Curso
  const matchContexto = buscarPorLista(candidatasContexto);
  if (matchContexto) return matchContexto;

  // Se o ID existir noutra coleção/ano da escola (ex: após replicação de ano/atualização),
  // cruzar o nome original desse ID com a lista canónica da Classe + Curso
  if (idClean) {
    const porIdGlobal = baseEscola.find(d => (d.id || '').trim() === idClean) || disciplinas.find(d => (d.id || '').trim() === idClean);
    if (porIdGlobal) {
      const nomeOriginalNorm = normalizarNomeSimplesDisciplina(porIdGlobal.nome);
      const nomeOriginalCompact = normalizarTextoComparacaoDisciplina(porIdGlobal.nome);
      const equivalContexto = candidatasContexto.find(
        d => normalizarNomeSimplesDisciplina(d.nome) === nomeOriginalNorm ||
             normalizarTextoComparacaoDisciplina(d.nome) === nomeOriginalCompact
      );
      if (equivalContexto) return equivalContexto;

      // Validar compatibilidade estrita de classe e curso antes de aceitar registo global
      const classesGlob = Array.isArray(porIdGlobal.classes) && porIdGlobal.classes.length > 0
        ? porIdGlobal.classes.map(normalizarClasse)
        : porIdGlobal.classe
          ? [normalizarClasse(porIdGlobal.classe)]
          : [];
      const classeCompativel = !classeNorm || classesGlob.length === 0 || classesGlob.includes(classeNorm);
      const cursoCompativel = !cursoNorm || !isSegundoCiclo(classeNorm) || disciplinaPertenceAoCurso(porIdGlobal, cursoNorm);
      if (classeCompativel && cursoCompativel) {
        return porIdGlobal;
      }
    }
  }

  // Prioridade 2 (apenas se não houver classe especificada ou se compatível com classe+curso):
  const candidatasCompat = baseAno.filter(d => {
    const classesDisc = Array.isArray(d.classes) && d.classes.length > 0
      ? d.classes.map(normalizarClasse)
      : d.classe
        ? [normalizarClasse(d.classe)]
        : [];
    const okClasse = !classeNorm || classesDisc.length === 0 || classesDisc.includes(classeNorm);
    const okCurso = !cursoNorm || !isSegundoCiclo(classeNorm) || disciplinaPertenceAoCurso(d, cursoNorm);
    return okClasse && okCurso;
  });

  return buscarPorLista(candidatasCompat) || null;
}

/**
 * Filtro estrito e infalível de disciplinas por classe e curso para Documentos, Pautas, Boletins, Histórico Escolar e Termos.
 * Garante que cada classe e curso exibe exclusivamente as disciplinas a ela vinculadas, preservando rigorosamente
 * a ordem curricular definida na funcionalidade Disciplinas.
 */
export function filtrarDisciplinasDaClasse(
  disciplinas: Disciplina[],
  classe: string | undefined | null,
  curso?: string | null
): Disciplina[] {
  if (!classe || classe === 'TODAS' || classe === 'todas') {
    if (curso && curso !== 'TODOS' && curso !== 'Geral') {
      const cNorm = curso.trim().toLowerCase();
      return ordenarDisciplinas(disciplinas.filter(d => disciplinaPertenceAoCurso(d, cNorm)));
    }
    return ordenarDisciplinas(disciplinas);
  }
  const normClasse = normalizarClasse(classe);
  const cursoClean = isSegundoCiclo(classe) && curso && curso !== 'TODOS' && curso !== 'Geral' ? curso.trim() : '';
  const cursoNorm = cursoClean.toLowerCase();

  // 1. Prioridade Absoluta: Disciplinas cadastradas especificamente para esta classe
  const disciplinasEspecificasClasse = disciplinas.filter(d => {
    if (d.classes && Array.isArray(d.classes) && d.classes.length > 0) {
      return d.classes.some(c => normalizarClasse(c) === normClasse);
    }
    if (d.classe && d.classe.trim()) {
      return normalizarClasse(d.classe) === normClasse;
    }
    return false;
  });

  if (disciplinasEspecificasClasse.length > 0) {
    if (isSegundoCiclo(normClasse) && cursoNorm) {
      // No IIº Ciclo / Ensino Médio, as disciplinas são estritamente por Classe e Curso:
      // nunca retornar disciplinas exclusivas de outro curso diferente do selecionado.
      const porCurso = disciplinasEspecificasClasse.filter(d => disciplinaPertenceAoCurso(d, cursoNorm));
      if (porCurso.length > 0) {
        return ordenarDisciplinas(porCurso, normClasse, cursoClean);
      }
      // Se nenhuma explícita da classe corresponder ao curso, tenta catálogo compatível com matriz do curso
      const matrizCurso = getDisciplinasMatrizOficial(classe, cursoClean);
      const compatCatalogo = disciplinas.filter(d => {
        if (!disciplinaPertenceAoCurso(d, cursoNorm)) return false;
        const nomeNorm = d.nome.toLowerCase().trim();
        return matrizCurso.some(m => m.toLowerCase().trim() === nomeNorm);
      });
      return ordenarDisciplinas(compatCatalogo, normClasse, cursoClean);
    }
    if (cursoNorm) {
      const porCurso = disciplinasEspecificasClasse.filter(d => disciplinaPertenceAoCurso(d, cursoNorm));
      if (porCurso.length > 0) {
        return ordenarDisciplinas(porCurso, normClasse, cursoClean);
      }
    }
    return ordenarDisciplinas(disciplinasEspecificasClasse, normClasse, cursoClean);
  }

  // 2. Se nenhuma disciplina tiver classe explicitamente atribuída no cadastro,
  // consultar a Matriz Curricular Oficial MED de Angola e o Ciclo correspondente:
  const matrizOficial = getDisciplinasMatrizOficial(classe, curso || undefined);
  const filtradas = disciplinas.filter(d => {
    if (cursoNorm && !disciplinaPertenceAoCurso(d, cursoNorm)) return false;

    const nomeNorm = d.nome.toLowerCase().trim();
    const naMatriz = matrizOficial.some(m => {
      const mNorm = m.toLowerCase().trim();
      return mNorm === nomeNorm || nomeNorm.includes(mNorm) || mNorm.includes(nomeNorm);
    });
    if (naMatriz) return true;

    if (isEnsinoPrimario(normClasse)) {
      return (d.nivelEnsino === 'Primario' || d.nivelEnsino === 'Iniciacao') && !d.ehTecnica;
    }
    if (isPrimeiroCiclo(normClasse)) {
      return (d.nivelEnsino === 'ICiclo' || (d.nivelEnsino as string) === 'I_Ciclo') && !d.ehTecnica;
    }
    if (isSegundoCiclo(normClasse)) {
      if (d.nivelEnsino === 'IICiclo' || (d.nivelEnsino as string) === 'II_Ciclo' || d.nivelEnsino === 'EnsinoTecnico') {
        if (d.ehTecnica && cursoClean) {
          return cursoNorm.includes('informática') || cursoNorm.includes('saúde') || cursoNorm.includes('técnic');
        }
        return true;
      }
    }

    return false;
  });

  const resultadoFinal = filtradas.length > 0 ? filtradas : disciplinas.filter(d => {
    if (isSegundoCiclo(normClasse) && cursoNorm && !disciplinaPertenceAoCurso(d, cursoNorm)) return false;
    const nomeNorm = d.nome.toLowerCase().trim();
    return matrizOficial.some(m => m.toLowerCase().trim() === nomeNorm);
  });

  return ordenarDisciplinas(resultadoFinal, normClasse, cursoClean);
}

/**
 * Resolve a lista final de nomes de disciplinas para Documentos, Certificados, Declarações e Matrículas:
 * prioriza as disciplinas reais cadastradas pela escola para a classe+curso e recorre à Matriz MED quando vazio.
 */
export function resolverNomesDisciplinasPorClasseECurso(
  disciplinas: Disciplina[],
  classe: string,
  curso?: string | null
): string[] {
  const cursoValido = isSegundoCiclo(classe) ? curso : undefined;
  const filtradas = filtrarDisciplinasDaClasse(disciplinas, classe, cursoValido);
  if (filtradas.length > 0) {
    return filtradas.map(d => d.nome);
  }
  return getDisciplinasMatrizOficial(classe, cursoValido || undefined);
}

/**
 * Ordena notas históricas de disciplinas (usadas em Certificados, Declarações e Histórico Escolar)
 * seguindo rigorosamente a ordem configurada no menu Disciplinas para a Classe e Curso.
 */
export function ordenarNotasHistoricoPorDisciplinas<T extends { disciplinaId?: string; disciplinaNome: string }>(
  notasDisciplinas: T[],
  disciplinas: Disciplina[],
  classe?: string | null,
  curso?: string | null
): T[] {
  if (!notasDisciplinas || notasDisciplinas.length <= 1) return notasDisciplinas;
  const cursoValido = isSegundoCiclo(classe) ? curso : undefined;
  const ordenadasClasse = filtrarDisciplinasDaClasse(disciplinas, classe, cursoValido);
  const todasOrdenadas = ordenarDisciplinas(disciplinas, classe, cursoValido);

  const normNome = (s?: string) =>
    (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const indexPorId = new Map<string, number>();
  const indexPorNome = new Map<string, number>();

  ordenadasClasse.forEach((d, idx) => {
    indexPorId.set(d.id, idx);
    indexPorNome.set(normNome(d.nome), idx);
  });
  todasOrdenadas.forEach((d, idx) => {
    if (!indexPorId.has(d.id)) indexPorId.set(d.id, 1000 + idx);
    const n = normNome(d.nome);
    if (!indexPorNome.has(n)) indexPorNome.set(n, 1000 + idx);
  });

  return [...notasDisciplinas].sort((a, b) => {
    const posA = (a.disciplinaId ? indexPorId.get(a.disciplinaId) : undefined) ?? indexPorNome.get(normNome(a.disciplinaNome)) ?? 9999;
    const posB = (b.disciplinaId ? indexPorId.get(b.disciplinaId) : undefined) ?? indexPorNome.get(normNome(b.disciplinaNome)) ?? 9999;
    if (posA !== posB) return posA - posB;
    return a.disciplinaNome.localeCompare(b.disciplinaNome, 'pt-AO', { sensitivity: 'base' });
  });
}

/**
 * Verifica se o utilizador é o Coordenador de Turma (Director de Turma) designado para esta turma.
 */
export function isProfessorCoordenadorTurma(
  turma: Turma | null | undefined,
  userId?: string | null
): boolean {
  if (!turma || !userId) return false;
  return Boolean(turma.coordenadorId && turma.coordenadorId === userId);
}

/**
 * Resolve de forma infalível TODAS as disciplinas atribuídas a um professor (seja em Atribuições Docentes ou Horários),
 * garantindo que o docente consegue sempre selecionar as suas disciplinas mesmo quando há divergências menores de cadastro/curso.
 */
export function getDisciplinasPermitidasProfessor(
  disciplinas: Disciplina[],
  turma: Turma | null | undefined,
  atribuicoes: Array<{
    professorId: string;
    turmaId?: string;
    disciplinaId?: string;
    disciplinaNome?: string;
    classe?: string;
  }>,
  professorId?: string | null,
  horarios?: Array<{
    professorId?: string;
    turmaId?: string;
    disciplinaId?: string;
    disciplinaNome?: string;
  }>
): Disciplina[] {
  if (!professorId) return [];

  const atribsProf = atribuicoes.filter(a => {
    if (a.professorId !== professorId) return false;
    if (!turma) return true;
    if (a.turmaId) return a.turmaId === turma.id;
    if (a.classe && turma.classe) {
      return normalizarClasse(a.classe) === normalizarClasse(turma.classe);
    }
    return false;
  });

  const horariosProf = (horarios || []).filter(h => {
    if (h.professorId !== professorId) return false;
    if (!turma) return true;
    return h.turmaId === turma.id;
  });

  const normalizarNomeSimples = (v?: string): string =>
    (v || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[.\-_()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const idsPermitidos = new Set<string>();
  const nomesNormPermitidos = new Set<string>();
  const nomesBrutos = new Map<string, { id: string; nome: string }>();

  const registrar = (discId?: string, discNome?: string) => {
    const idClean = (discId || '').trim();
    // Resolver nome real do catálogo sempre que o ID existir no catálogo da escola
    const discCatalogo = idClean ? disciplinas.find(d => (d.id || '').trim() === idClean) : undefined;
    const nomeReal = (discCatalogo?.nome || discNome || '').trim();
    const nomeNorm = normalizarNomeSimples(nomeReal);
    if (idClean) idsPermitidos.add(idClean);
    if (nomeNorm) nomesNormPermitidos.add(nomeNorm);
    const chave = idClean || nomeNorm;
    if (chave && !nomesBrutos.has(chave)) {
      nomesBrutos.set(chave, {
        id: idClean || `disc-prof-${nomeNorm.replace(/\s+/g, '-')}`,
        nome: nomeReal || idClean
      });
    }
  };

  atribsProf.forEach(a => registrar(a.disciplinaId, a.disciplinaNome));
  horariosProf.forEach(h => registrar(h.disciplinaId, h.disciplinaNome));

  if (idsPermitidos.size === 0 && nomesNormPermitidos.size === 0) {
    return [];
  }

  // Primeiro tenta cruzar com todas as disciplinas da turma e depois com o catálogo completo da escola
  const baseDaTurma = turma ? getDisciplinasDaTurma(disciplinas, turma) : ordenarDisciplinas(disciplinas);
  const encontradas = new Map<string, Disciplina>();

  const tentarAdicionar = (d: Disciplina) => {
    const dId = (d.id || '').trim();
    const dNome = normalizarNomeSimples(d.nome);
    if (idsPermitidos.has(dId) || (dNome && nomesNormPermitidos.has(dNome))) {
      if (!encontradas.has(dId)) {
        encontradas.set(dId, d);
      }
    }
  };

  baseDaTurma.forEach(tentarAdicionar);
  disciplinas.forEach(tentarAdicionar);

  // Fallback seguro: se uma atribuição aponta para um ID/nome que ainda não existe no catálogo da turma, sintetizar item selecionável
  nomesBrutos.forEach((info) => {
    const jaExiste = Array.from(encontradas.values()).some(
      d => d.id === info.id || (info.nome && normalizarNomeSimples(d.nome) === normalizarNomeSimples(info.nome))
    );
    if (!jaExiste && info.nome) {
      encontradas.set(info.id, {
        id: info.id,
        escolaId: turma?.escolaId || '',
        nome: info.nome,
        sigla: info.nome.replace(/[^A-Za-zÀ-ÿ]/g, '').slice(0, 4).toUpperCase() || 'DISC',
        nivelEnsino: turma?.nivelEnsino || getNivelEnsinoPorClasse(turma?.classe),
        classe: turma?.classe || '',
        classes: turma?.classe ? [turma.classe] : [],
        curso: isSegundoCiclo(turma?.classe) ? turma?.curso : '',
        cargaHorariaSemanal: 4,
        componente: 'Geral'
      });
    }
  });

  return ordenarDisciplinas(Array.from(encontradas.values()));
}

export interface DefinicaoTipoCoordenacao {
  tipo: string;
  descricao: string;
  requerTurno?: boolean;
  requerClasse?: boolean;
  requerTurma?: boolean;
  requerDisciplina?: boolean;
  requerCurso?: boolean; // Exclusivo IIº Ciclo
  requerAreaDisciplinar?: boolean;
}

export const TIPOS_COORDENACAO_POR_NIVEL: Record<'Primario' | 'ICiclo' | 'IICiclo', DefinicaoTipoCoordenacao[]> = {
  Primario: [
    {
      tipo: 'Coordenador Pedagógico',
      descricao: 'Supervisão pedagógica geral do Ensino Primário (Iniciação à 6ª Classe).'
    },
    {
      tipo: 'Coordenador da Iniciação',
      descricao: 'Coordenação específica das salas de Educação Pré-Escolar / Iniciação.',
      requerClasse: false
    },
    {
      tipo: 'Coordenador de Classe',
      descricao: 'Acompanhamento de planos de aula e pautas de uma classe do Primário (1ª à 6ª).',
      requerClasse: true
    },
    {
      tipo: 'Coordenador de Turma',
      descricao: 'Professor titular / diretor responsável pelo acompanhamento diário da turma.',
      requerClasse: true,
      requerTurma: true
    },
    {
      tipo: 'Coordenador de Turno',
      descricao: 'Gestão disciplinar, pontualidade e chamadas por turno no Ensino Primário.',
      requerTurno: true
    },
    {
      tipo: 'Coordenador de Área Disciplinar',
      descricao: 'Orientação didática nas áreas de Língua Portuguesa, Matemática ou Estudo do Meio.',
      requerAreaDisciplinar: true
    }
  ],
  ICiclo: [
    {
      tipo: 'Coordenador Pedagógico',
      descricao: 'Coordenação pedagógica do Iº Ciclo do Ensino Secundário (7ª à 9ª Classe).'
    },
    {
      tipo: 'Coordenador de Classe',
      descricao: 'Supervisão das turmas, pautas e aproveitamento da 7ª, 8ª ou 9ª Classe.',
      requerClasse: true
    },
    {
      tipo: 'Coordenador de Turma',
      descricao: 'Diretor de Turma responsável pelos boletins, assiduidade e ocorrências.',
      requerClasse: true,
      requerTurma: true
    },
    {
      tipo: 'Coordenador de Disciplina',
      descricao: 'Articulação dos conteúdos programáticos e provas de uma disciplina (7ª–9ª).',
      requerDisciplina: true
    },
    {
      tipo: 'Coordenador de Turno',
      descricao: 'Gestão de horários, aulas e chamadas por turno no Iº Ciclo.',
      requerTurno: true
    }
  ],
  IICiclo: [
    {
      tipo: 'Coordenador Pedagógico',
      descricao: 'Coordenação pedagógica geral do IIº Ciclo / Ensino Técnico-Profissional (10ª à 13ª).'
    },
    {
      tipo: 'Coordenador de Curso / Área de Formação',
      descricao: 'Coordenação científica e curricular exclusiva de um Curso do IIº Ciclo.',
      requerCurso: true
    },
    {
      tipo: 'Coordenador de Classe',
      descricao: 'Supervisão pedagógica das turmas da 10ª, 11ª, 12ª ou 13ª Classe.',
      requerClasse: true
    },
    {
      tipo: 'Coordenador de Turma',
      descricao: 'Diretor de Turma responsável pelo dossiê, boletins e disciplina da turma.',
      requerClasse: true,
      requerTurma: true
    },
    {
      tipo: 'Coordenador de Disciplina',
      descricao: 'Coordenação de área disciplinar e dosificação no IIº Ciclo.',
      requerDisciplina: true
    },
    {
      tipo: 'Coordenador de Turno',
      descricao: 'Gestão de turnos, horários e presenças no IIº Ciclo.',
      requerTurno: true
    },
    {
      tipo: 'Coordenador de Estágio / PAP',
      descricao: 'Orientação de estágios curriculares e Prova de Aptidão Profissional (Técnico).',
      requerCurso: true
    }
  ]
};

export function getClassesPorNivelCoordenacao(nivel: 'Primario' | 'ICiclo' | 'IICiclo'): string[] {
  if (nivel === 'Primario') return ['Iniciação', '1ª', '2ª', '3ª', '4ª', '5ª', '6ª'];
  if (nivel === 'ICiclo') return ['7ª', '8ª', '9ª'];
  return ['10ª', '11ª', '12ª', '13ª'];
}





