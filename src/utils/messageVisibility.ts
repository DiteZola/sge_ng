import { Aluno, AtribuicaoDocente, Funcionario, MensagemInterna, Turma } from '../types';
import { normalizarClasse } from '../services/academicHierarchyService';

const normTexto = (val?: string): string =>
  String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const ROLES_COORDENACAO = new Set([
  'CoordenadorPedagogico',
  'CoordenadorTurno',
  'CoordenadorDisciplina'
]);

const ROLES_SECRETARIA = new Set([
  'Secretaria',
  'ChefeSecretaria',
  'Secretario',
  'SecretarioEscolar'
]);

export interface ContextoVisibilidadeMensagem {
  atribuicoes?: AtribuicaoDocente[];
  turmas?: Turma[];
  alunos?: Aluno[];
  incluirRemetente?: boolean;
}

export function usuarioEhDocenteAtivo(
  user: Pick<Funcionario, 'id' | 'role' | 'ehProfessor' | 'ehAdministrativoQueLeciona'>,
  atribuicoes?: AtribuicaoDocente[]
): boolean {
  if (!user?.id) return false;
  if (
    user.role === 'Professor' ||
    Boolean(user.ehProfessor) ||
    Boolean(user.ehAdministrativoQueLeciona) ||
    ROLES_COORDENACAO.has(user.role)
  ) {
    return true;
  }
  if (Array.isArray(atribuicoes)) {
    return atribuicoes.some((a) => a.professorId === user.id);
  }
  return false;
}

export function usuarioPertenceAreaDestino(
  user: Funcionario,
  areaDestino?: string,
  atribuicoes?: AtribuicaoDocente[]
): boolean {
  const alvo = normTexto(areaDestino);
  if (!alvo) return user.role !== 'Encarregado';

  const role = user.role || '';
  const cargoNorm = normTexto(user.cargo);
  const deptNorm = normTexto(user.departamento);
  const espNorm = normTexto(user.especialidade);
  const ehDoc = usuarioEhDocenteAtivo(user, atribuicoes);

  if (deptNorm && (deptNorm === alvo || deptNorm.includes(alvo) || alvo.includes(deptNorm))) {
    return true;
  }
  if (cargoNorm && (cargoNorm === alvo || cargoNorm.includes(alvo) || alvo.includes(cargoNorm))) {
    return true;
  }
  if (espNorm && (espNorm === alvo || espNorm.includes(alvo))) {
    return true;
  }

  if (alvo.includes('direcao geral')) {
    return role === 'DiretorGeral' || cargoNorm.includes('diretor geral');
  }
  if (alvo.includes('subdirecao pedag')) {
    return role === 'SubdiretorPedagogico' || cargoNorm.includes('subdiretor pedag');
  }
  if (alvo.includes('subdirecao admin') || alvo.includes('financeir') || alvo.includes('tesouraria')) {
    return (
      role === 'SubdiretorAdministrativo' ||
      role === 'SubdirectorAdministrativo' ||
      role === 'Tesoureiro' ||
      cargoNorm.includes('tesoureir') ||
      cargoNorm.includes('financ')
    );
  }
  if (alvo.includes('secretaria')) {
    return ROLES_SECRETARIA.has(role) || cargoNorm.includes('secretar');
  }
  if (alvo.includes('docente') || alvo.includes('professor')) {
    return ehDoc;
  }
  if (alvo.includes('coordenac') || alvo.includes('pedag')) {
    return ROLES_COORDENACAO.has(role) || role === 'SubdiretorPedagogico';
  }
  if (alvo.includes('bibliotec')) {
    return role === 'Bibliotecario' || cargoNorm.includes('bibliotec');
  }
  if (alvo.includes('tic') || alvo.includes('informatic')) {
    return role === 'TecnicoTI' || cargoNorm.includes('informatic') || cargoNorm.includes('tecnico ti');
  }
  if (alvo.includes('limpeza') || alvo.includes('higiene') || alvo.includes('auxiliar')) {
    return role === 'AuxiliarLimpeza' || cargoNorm.includes('limpez');
  }

  return false;
}

/**
 * Indica se uma mensagem é privada/individual (direcionada a um utilizador específico).
 * Mesmo se `tipo` ou `destinatarioTipo` não estiver preenchido, a presença de `destinatarioId`
 * torna a mensagem estritamente direcionada a esse destinatário.
 */
export function ehMensagemIndividualOuPrivada(msg: MensagemInterna | null | undefined): boolean {
  if (!msg) return false;
  return (
    msg.tipo === 'DIRECTA' ||
    msg.destinatarioTipo === 'Individual' ||
    Boolean((msg.destinatarioId || '').trim())
  );
}

/**
 * Avalia se a mensagem foi lida especificamente pelo utilizador informado.
 * Para mensagens de grupo/comunicados gerais, utiliza `lidaPorUsuarios[userId]`
 * para que a leitura por um utilizador não marque como lida para os demais.
 */
export function ehMensagemLidaPorUsuario(
  msg: MensagemInterna | null | undefined,
  userId?: string
): boolean {
  if (!msg) return false;
  if (userId && msg.lidaPorUsuarios?.[userId]) return true;
  if (ehMensagemIndividualOuPrivada(msg)) {
    // Em mensagens individuais antigas sem mapa lidaPorUsuarios, respeita o flag `lida`
    if (msg.lida === true && (!msg.lidaPorUsuarios || Object.keys(msg.lidaPorUsuarios).length === 0)) {
      return true;
    }
    return false;
  }
  return false;
}

/**
 * Regra estrita de visibilidade de comunicados e mensagens diretas:
 * - Isola estritamente por instituição (`escolaId`) para utilizadores não-AdminGeral.
 * - Mensagens/comunicados direcionados a um utilizador específico (`destinatarioId`,
 *   `DIRECTA` ou `Individual`) SÓ são visíveis a esse destinatário (e opcionalmente ao remetente).
 * - Mensagens de grupo SÓ são visíveis aos membros desse grupo.
 */
export function usuarioPodeVerMensagem(
  msg: MensagemInterna,
  currentUser: Funcionario | null | undefined,
  ctx: ContextoVisibilidadeMensagem = {}
): boolean {
  if (!msg || !currentUser?.id) return false;

  const isAdminGeral = currentUser.role === 'AdminGeral';
  if (
    !isAdminGeral &&
    (msg.remetentePapel === 'AdminGeral' ||
      msg.destinatarioId === 'admin-geral' ||
      (msg.remetenteCargo || '').toLowerCase().includes('administrador geral') ||
      (msg.remetenteId || '').toLowerCase().includes('admin-geral'))
  ) {
    return false;
  }

  // Isolamento estrito de escola (exceto AdminGeral e comunicados globais)
  if (
    !isAdminGeral &&
    msg.escolaId &&
    msg.escolaId !== 'global' &&
    currentUser.escolaId &&
    currentUser.escolaId !== 'todas' &&
    msg.escolaId !== currentUser.escolaId
  ) {
    return false;
  }

  const incluirRemetente = ctx.incluirRemetente !== false;
  const ehRemetente = msg.remetenteId === currentUser.id;
  if (incluirRemetente && ehRemetente) {
    return true;
  }

  const ehIndividual = ehMensagemIndividualOuPrivada(msg);
  if (ehIndividual) {
    const destId = (msg.destinatarioId || '').trim();
    if (!destId) return false;
    if (destId === currentUser.id) return true;
    if (isAdminGeral && destId === 'admin-geral') return true;
    return false;
  }

  const dest = msg.destinatarioTipo || (msg.tipo === 'GERAL' ? 'Todos' : '');
  if (!dest || dest === 'Todos') {
    return true;
  }

  if (dest === 'Funcionarios') {
    return currentUser.role !== 'Encarregado';
  }

  if (dest === 'Docentes') {
    const ehDoc = usuarioEhDocenteAtivo(currentUser, ctx.atribuicoes);
    if (!ehDoc) return false;
    if ((msg.classeDestino || msg.turmaIdDestino) && Array.isArray(ctx.atribuicoes)) {
      const minhasAtribs = ctx.atribuicoes.filter((a) => a.professorId === currentUser.id);
      if (minhasAtribs.length > 0) {
        if (msg.turmaIdDestino) {
          return minhasAtribs.some((a) => a.turmaId === msg.turmaIdDestino);
        }
        if (msg.classeDestino) {
          const alvoCls = normalizarClasse(msg.classeDestino);
          return minhasAtribs.some((a) => {
            if (a.classe && normalizarClasse(a.classe) === alvoCls) return true;
            const turma = ctx.turmas?.find((t) => t.id === a.turmaId);
            return Boolean(turma?.classe && normalizarClasse(turma.classe) === alvoCls);
          });
        }
      }
    }
    return true;
  }

  if (dest === 'Encarregados') {
    if (currentUser.role !== 'Encarregado') return false;
    if ((msg.classeDestino || msg.turmaIdDestino) && Array.isArray(ctx.alunos) && ctx.alunos.length > 0) {
      const parentUser = currentUser as Funcionario & { educandosIds?: string[]; alunoId?: string };
      const educandosIds = new Set<string>(parentUser.educandosIds || []);
      if (parentUser.alunoId) educandosIds.add(parentUser.alunoId);
      const telUser = String(currentUser.telefone || '').replace(/\D/g, '');
      const filhos = ctx.alunos.filter(
        (a) =>
          educandosIds.has(a.id) ||
          (telUser.length >= 6 &&
            String(a.encarregadoTelefone || a.telefoneEncarregado || '').replace(/\D/g, '') === telUser)
      );
      if (filhos.length > 0) {
        if (msg.turmaIdDestino) {
          return filhos.some((f) => f.turmaId === msg.turmaIdDestino);
        }
        if (msg.classeDestino) {
          const alvoCls = normalizarClasse(msg.classeDestino);
          return filhos.some((f) => {
            const turma = ctx.turmas?.find((t) => t.id === f.turmaId);
            const cls = turma?.classe || f.classeId || '';
            return normalizarClasse(cls) === alvoCls;
          });
        }
      }
    }
    return true;
  }

  if (dest === 'Secretaria') {
    return (
      ROLES_SECRETARIA.has(currentUser.role) ||
      currentUser.role === 'Tesoureiro' ||
      normTexto(currentUser.departamento).includes('secretaria')
    );
  }

  if (dest === 'Area') {
    return usuarioPertenceAreaDestino(currentUser, msg.areaDestino, ctx.atribuicoes);
  }

  return false;
}

export function obterTimestampMensagem(msg: Pick<MensagemInterna, 'criadaEm' | 'dataHora' | 'atualizadoEm'>): number {
  const raw = msg.criadaEm || msg.dataHora || msg.atualizadoEm || '';
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ordenarMensagensMaisRecentesPrimeiro(lista: MensagemInterna[]): MensagemInterna[] {
  return [...lista].sort((a, b) => obterTimestampMensagem(b) - obterTimestampMensagem(a));
}
