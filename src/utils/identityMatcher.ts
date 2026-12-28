import { Aluno, Funcionario } from '../types';

const PLACEHOLDER_BI = new Set([
  '',
  's/doc',
  'sdoc',
  'semdoc',
  'semdocumento',
  'na',
  'n/a',
  'null',
  'undefined',
  '-',
  '—',
  '0',
  '000000',
  'pendente',
  'sem'
]);

const PLACEHOLDER_EMAIL = new Set([
  '',
  'na',
  'n/a',
  'sememail',
  's/email',
  'pendente',
  '-',
  '—'
]);

const PLACEHOLDER_MATRICULA = new Set([
  '',
  's/mat',
  'na',
  'n/a',
  '-',
  '—',
  '0',
  'pendente'
]);

/**
 * Normaliza um Número de Bilhete de Identidade (BI) ou documento equivalente:
 * remove espaços, hífens e barras, converte para maiúsculas e ignora placeholders.
 */
export function normalizarDocumentoBI(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const semMascara = raw.replace(/\*\*\*.*?\*\*\*/g, '').trim();
  if (!semMascara) return '';
  const lower = semMascara.toLowerCase();
  if (PLACEHOLDER_BI.has(lower)) return '';
  const compacto = semMascara.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!compacto || compacto.length < 5) return '';
  if (/^0+$/.test(compacto)) return '';
  // Ignorar BIs auto-gerados sintéticos do tipo "BI-123456" de importação antiga se forem muito curtos
  if (compacto.startsWith('BI') && compacto.length <= 8 && /^BI\d+$/.test(compacto)) return '';
  return compacto;
}

/**
 * Normaliza e-mail para comparação estrita, ignorando placeholders e textos mascarados.
 */
export function normalizarEmailIdentidade(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const limpo = raw.replace(/\*\*\*.*?\*\*\*/g, '').trim().toLowerCase();
  if (!limpo || PLACEHOLDER_EMAIL.has(limpo) || !limpo.includes('@')) return '';
  return limpo;
}

/**
 * Normaliza nome para comparação auxiliar (sem acentos, espaços colapsados, minúsculas).
 */
export function normalizarNomeIdentidade(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normaliza matrícula / número de agente escolar.
 */
export function normalizarCodigoIdentidade(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const limpo = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!limpo || PLACEHOLDER_MATRICULA.has(limpo.toLowerCase())) return '';
  return limpo;
}

/**
 * Retorna true quando ambos os registos têm BI válido e eles são DIFERENTES.
 * Garante que homónimos (mesmo nome) com BIs diferentes NUNCA sejam fundidos ou confundidos.
 */
export function temConflitoBI(
  a?: { numeroBI?: string | null; numeroDocumento?: string | null } | null,
  b?: { numeroBI?: string | null; numeroDocumento?: string | null } | null
): boolean {
  const biA = normalizarDocumentoBI(a?.numeroBI || a?.numeroDocumento);
  const biB = normalizarDocumentoBI(b?.numeroBI || b?.numeroDocumento);
  if (!biA || !biB) return false;
  return biA !== biB;
}

/**
 * Retorna true quando ambos os registos têm e-mail válido e eles são DIFERENTES.
 */
export function temConflitoEmail(
  a?: { email?: string | null } | null,
  b?: { email?: string | null } | null
): boolean {
  const emA = normalizarEmailIdentidade(a?.email);
  const emB = normalizarEmailIdentidade(b?.email);
  if (!emA || !emB) return false;
  return emA !== emB;
}

/**
 * Verifica se dois IDs de escola entram em conflito (ambos definidos, reais e diferentes).
 */
export function temConflitoEscola(
  escolaIdA?: string | null,
  escolaIdB?: string | null
): boolean {
  const a = (escolaIdA || '').trim();
  const b = (escolaIdB || '').trim();
  if (!a || !b || a === 'todas' || b === 'todas') return false;
  return a !== b;
}

/**
 * Garante que qualquer registo académico/docente pertença a uma escola real (nunca 'todas').
 */
export function resolverEscolaIdValida(
  escolaIdCandidata?: string | null,
  escolaIdFallback?: string | null,
  escolaAtivaId?: string | null
): string {
  const c1 = (escolaIdCandidata || '').trim();
  if (c1 && c1 !== 'todas') return c1;
  const c2 = (escolaIdFallback || '').trim();
  if (c2 && c2 !== 'todas') return c2;
  const c3 = (escolaAtivaId || '').trim();
  if (c3 && c3 !== 'todas') return c3;
  return '';
}

/**
 * Compara dois funcionários com rigor de identidade:
 * 1. Se tiverem BIs válidos DIFERENTES, são SEMPRE pessoas diferentes (mesmo com mesmo nome ou e-mail!).
 * 2. Se `exigirMesmaEscola` for true e pertencerem a escolas diferentes, são registos distintos.
 * 3. Corresponde por ID, BI normalizado, Nº de Agente (mesma escola) ou E-mail (sem conflito de BI/escola).
 * 4. Nome completo só é aceite se NENHUM dos dois tiver BI válido, e-mail válido nem Nº de Agente.
 */
export function saoMesmoFuncionario(
  a: Partial<Funcionario>,
  b: Partial<Funcionario>,
  opcoes?: { exigirMesmaEscola?: boolean; permitirPorNomeSemDoc?: boolean }
): boolean {
  const exigirMesmaEscola = opcoes?.exigirMesmaEscola ?? true;
  const permitirPorNomeSemDoc = opcoes?.permitirPorNomeSemDoc ?? false;

  // Regra suprema: BIs válidos diferentes = PESSOAS DIFERENTES (sempre!)
  if (temConflitoBI(a, b)) return false;

  // Mesmo ID único (e sem conflito de BI)
  if (a.id && b.id && a.id.trim() === b.id.trim()) {
    return true;
  }

  // Isolamento institucional quando exigido
  if (exigirMesmaEscola && temConflitoEscola(a.escolaId, b.escolaId)) {
    return false;
  }

  const biA = normalizarDocumentoBI(a.numeroBI);
  const biB = normalizarDocumentoBI(b.numeroBI);
  if (biA && biB && biA === biB) {
    return true;
  }

  const agA = normalizarCodigoIdentidade(a.numeroAgente);
  const agB = normalizarCodigoIdentidade(b.numeroAgente);
  if (agA && agB && agA === agB && !temConflitoEscola(a.escolaId, b.escolaId)) {
    return true;
  }

  const emA = normalizarEmailIdentidade(a.email);
  const emB = normalizarEmailIdentidade(b.email);
  if (emA && emB && emA === emB && !temConflitoEscola(a.escolaId, b.escolaId)) {
    return true;
  }

  // Fallback por nome apenas se nenhum possuir BI, email nem número de agente e opção explícita estiver ligada
  if (permitirPorNomeSemDoc && !biA && !biB && !emA && !emB && !agA && !agB) {
    const nA = normalizarNomeIdentidade(a.nomeCompleto);
    const nB = normalizarNomeIdentidade(b.nomeCompleto);
    if (nA && nB && nA === nB && !temConflitoEscola(a.escolaId, b.escolaId)) {
      return true;
    }
  }

  return false;
}

/**
 * Compara dois alunos com rigor de identidade:
 * 1. Isola por escola quando `exigirMesmaEscola` é true.
 * 2. Se tiverem BIs válidos DIFERENTES, são SEMPRE alunos diferentes (mesmo com mesmo nome!).
 * 3. Corresponde por ID, Matrícula (na mesma escola) ou BI normalizado.
 * 4. Nome completo só é usado quando ambos NÃO têm BI válido nem matrícula válida, e têm mesma escola/ano (e mesma data de nascimento se presente).
 */
export function saoMesmoAluno(
  a: Partial<Aluno> & { anoLectivo?: string; numeroDocumento?: string },
  b: Partial<Aluno> & { anoLectivo?: string; numeroDocumento?: string },
  opcoes?: { exigirMesmaEscola?: boolean; permitirPorNomeSemDoc?: boolean }
): boolean {
  const exigirMesmaEscola = opcoes?.exigirMesmaEscola ?? true;
  const permitirPorNomeSemDoc = opcoes?.permitirPorNomeSemDoc ?? true;

  if (exigirMesmaEscola && temConflitoEscola(a.escolaId, b.escolaId)) {
    return false;
  }

  // Regra suprema: BIs válidos diferentes = ALUNOS DIFERENTES (sempre!)
  if (temConflitoBI(a, b)) return false;

  if (a.id && b.id && a.id.trim() === b.id.trim()) {
    return true;
  }

  const matA = normalizarCodigoIdentidade(a.codigoMatricula || a.numeroProcesso);
  const matB = normalizarCodigoIdentidade(b.codigoMatricula || b.numeroProcesso);
  if (matA && matB && matA === matB && !temConflitoEscola(a.escolaId, b.escolaId)) {
    return true;
  }

  const biA = normalizarDocumentoBI(a.numeroBI || a.numeroDocumento);
  const biB = normalizarDocumentoBI(b.numeroBI || b.numeroDocumento);
  if (biA && biB && biA === biB) {
    return true;
  }

  if (permitirPorNomeSemDoc && !biA && !biB && !matA && !matB) {
    const nA = normalizarNomeIdentidade(a.nomeCompleto);
    const nB = normalizarNomeIdentidade(b.nomeCompleto);
    if (!nA || !nB || nA !== nB) return false;
    const anoA = (a.anoLectivo || a.anoMatricula || '').trim();
    const anoB = (b.anoLectivo || b.anoMatricula || '').trim();
    if (anoA && anoB && anoA !== anoB) return false;
    if (a.dataNascimento && b.dataNascimento && a.dataNascimento !== b.dataNascimento) return false;
    return true;
  }

  return false;
}

export interface ResultadoBuscaCandidatosLogin {
  candidatos: Funcionario[];
  matchTipo: 'admin' | 'id' | 'bi' | 'email' | 'nome' | 'nenhum';
}

/**
 * Classifica e filtra candidatos de login por prioridade estrita:
 * 1) Admin keyword
 * 2) ID exato
 * 3) BI normalizado exato (único documento nacional!)
 * 4) E-mail exato (caso haja vários, prioriza a escola selecionada)
 * 5) Nome completo exato (apenas se o identificador não for e-mail)
 * Nunca mistura perfis com BIs diferentes nem força a escolha de uma escola errada.
 */
export function filtrarCandidatosLogin(
  identificador: string,
  funcionarios: Funcionario[],
  escolaPreferidaId?: string
): ResultadoBuscaCandidatosLogin {
  const termo = (identificador || '').trim().toLowerCase();
  if (!termo) return { candidatos: [], matchTipo: 'nenhum' };

  const listaUnica = new Map<string, Funcionario>();
  for (const f of funcionarios) {
    if (!f || !f.id) continue;
    const existing = listaUnica.get(f.id);
    if (!existing) {
      listaUnica.set(f.id, f);
    } else {
      const ta = existing.atualizadoEm ? Date.parse(existing.atualizadoEm) || 0 : 0;
      const tb = f.atualizadoEm ? Date.parse(f.atualizadoEm) || 0 : 0;
      if (tb >= ta) listaUnica.set(f.id, f);
    }
  }
  const lista = Array.from(listaUnica.values());

  const ordenarPorPreferencia = (arr: Funcionario[]): Funcionario[] => {
    const escPref = (escolaPreferidaId || '').trim();
    return [...arr].sort((a, b) => {
      // Contas ativas primeiro
      const atA = a.ativo !== false && a.statusConta !== 'Suspensa' ? 1 : 0;
      const atB = b.ativo !== false && b.statusConta !== 'Suspensa' ? 1 : 0;
      if (atB !== atA) return atB - atA;
      // Escola selecionada como desempate
      if (escPref && escPref !== 'todas') {
        const emA = a.escolaId === escPref ? 1 : 0;
        const emB = b.escolaId === escPref ? 1 : 0;
        if (emB !== emA) return emB - emA;
      }
      // Mais recente
      const ta = a.atualizadoEm ? Date.parse(a.atualizadoEm) || 0 : 0;
      const tb = b.atualizadoEm ? Date.parse(b.atualizadoEm) || 0 : 0;
      return tb - ta;
    });
  };

  const isAdminKeyword =
    termo === 'admin' ||
    termo === 'admin.geral' ||
    termo === 'admingeral' ||
    termo === 'superadmin' ||
    termo === 'administrador';
  if (isAdminKeyword) {
    const admins = lista.filter(f => f.role === 'AdminGeral' && f.ativo !== false);
    if (admins.length > 0) {
      return { candidatos: ordenarPorPreferencia(admins), matchTipo: 'admin' };
    }
  }

  // 1. Correspondência exata por ID
  const porId = lista.filter(f => (f.id || '').trim().toLowerCase() === termo);
  if (porId.length > 0) {
    return { candidatos: ordenarPorPreferencia(porId), matchTipo: 'id' };
  }

  // 2. Correspondência exata por BI normalizado (identidade primária!)
  const biTermo = normalizarDocumentoBI(identificador);
  if (biTermo) {
    const porBI = lista.filter(f => {
      const fBi = normalizarDocumentoBI(f.numeroBI);
      return fBi && fBi === biTermo;
    });
    if (porBI.length > 0) {
      return { candidatos: ordenarPorPreferencia(porBI), matchTipo: 'bi' };
    }
  }

  // 3. Correspondência exata por E-mail
  if (termo.includes('@')) {
    const porEmail = lista.filter(f => normalizarEmailIdentidade(f.email) === termo);
    if (porEmail.length > 0) {
      return { candidatos: ordenarPorPreferencia(porEmail), matchTipo: 'email' };
    }
    return { candidatos: [], matchTipo: 'nenhum' };
  }

  // 4. Correspondência exata por Nome completo (apenas quando não é e-mail; preserva todos os homónimos para desambiguação!)
  const nomeTermo = normalizarNomeIdentidade(identificador);
  if (nomeTermo) {
    const porNome = lista.filter(f => normalizarNomeIdentidade(f.nomeCompleto) === nomeTermo);
    if (porNome.length > 0) {
      return { candidatos: ordenarPorPreferencia(porNome), matchTipo: 'nome' };
    }
  }

  return { candidatos: [], matchTipo: 'nenhum' };
}
