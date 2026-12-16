import {
  ComissaoTrabalhoEscola,
  DelegacaoCobrancaFinanceira,
  DelegacaoPoderes,
  Funcionario,
  PapelNaComissao,
  TipoComissaoTrabalho
} from '../types';
import { dbService } from '../services/storage';

export interface MenuDesbloqueadoInfo {
  tab: string;
  label: string;
  motivo: string;
  categoria: 'Comissão' | 'Delegação' | 'Interinidade';
}

export interface PermissoesDelegacaoEComissao {
  temInterinidade: boolean;
  interinidadeAtiva: DelegacaoPoderes | null;
  temDelegacaoMatriculas: boolean;
  temDelegacaoCobranca: boolean;
  temAlgumaDelegacao: boolean;
  delegacoesAtivas: DelegacaoPoderes[];
  delegacoesCobrancaAtivas: DelegacaoCobrancaFinanceira[];
  comissoesAtivas: ComissaoTrabalhoEscola[];
  papeisPorComissaoId: Record<string, PapelNaComissao>;
  tiposComissaoAtivos: Set<TipoComissaoTrabalho>;
  ehMembroComissaoTrabalho: boolean;
  ehPresidenteOuSecretarioComissao: boolean;
  ehMembroAvaliacaoDesempenho: boolean;
  ehMembroDisciplinaEtica: boolean;
  ehMembroExamesQualidade: boolean;
  ehMembroPatrimonioFinancas: boolean;
  ehMembroSaudeSeguranca: boolean;
  ehMembroPersonalizada: boolean;
  menusDesbloqueados: Set<string>;
  menusDetalhados: MenuDesbloqueadoInfo[];
}

const DESCRICAO_MENU_CATALOGO: Record<string, string> = {
  comissoes_trabalho: 'Comissões & Supervisão',
  delegacao_poderes: 'Delegação de Poderes',
  direcao: 'Direção & Governança',
  alunos: 'Alunos & Matrículas',
  consultas_admissao: 'Admissões & Triagem',
  historico_escolar: 'Histórico & Dossiê Escolar',
  arquivo_finalistas: 'Arquivo de Finalistas',
  pagamentos: 'Caixa & Propinas',
  cobranca_rapida: 'Cobrança Rápida',
  lembrete_whatsapp: 'Avisos & Cobrança',
  registo_anulacoes: 'Registo de Anulações',
  receitas_despesas: 'Despesas & Caixa',
  relatorios_financeiros: 'Balancete Financeiro',
  professores: 'Pessoal & Assiduidade',
  presencas: 'Mapa de Presenças',
  plano_atividades: 'Plano de Atividades',
  provas_fiscalizacao: 'Provas, Mapas & Atas',
  pautas: 'Pautas Trimestrais/Finais',
  termos_exame: 'Termos de Exame',
  boletins: 'Boletins de Notas',
  avaliacoes: 'Avaliações & Notas (MAC)',
  patrimonio: 'Património Escolar',
  estoque_limpeza: 'Material de Limpeza',
  comunicacao: 'Mensagens & Comunicados',
  calendario_escolar: 'Calendário Escolar',
  relatorios: 'Relatórios Oficiais',
  estatisticas: 'Estatísticas & Indicadores',
  auditoria_logs: 'Auditoria & Integridade'
};

export const TIPO_COMISSAO_DESCRICAO: Record<TipoComissaoTrabalho, string> = {
  Avaliacao_Desempenho: 'Avaliação de Desempenho',
  Disciplina_Etica: 'Disciplina, Ética & Conduta',
  Exames_Qualidade: 'Exames, Júris & Qualidade',
  Patrimonio_Financas: 'Património & Finanças',
  Saude_Seguranca: 'Saúde, Higiene & Segurança',
  Personalizada: 'Comissão Especial'
};

export const MENUS_POR_TIPO_COMISSAO: Record<TipoComissaoTrabalho, string[]> = {
  Avaliacao_Desempenho: [
    'comissoes_trabalho',
    'direcao',
    'professores',
    'presencas',
    'plano_atividades',
    'relatorios',
    'estatisticas',
    'auditoria_logs'
  ],
  Disciplina_Etica: [
    'comissoes_trabalho',
    'direcao',
    'alunos',
    'historico_escolar',
    'presencas',
    'comunicacao',
    'relatorios',
    'auditoria_logs'
  ],
  Exames_Qualidade: [
    'comissoes_trabalho',
    'direcao',
    'provas_fiscalizacao',
    'pautas',
    'termos_exame',
    'boletins',
    'avaliacoes',
    'relatorios',
    'estatisticas',
    'auditoria_logs'
  ],
  Patrimonio_Financas: [
    'comissoes_trabalho',
    'direcao',
    'patrimonio',
    'estoque_limpeza',
    'relatorios_financeiros',
    'receitas_despesas',
    'registo_anulacoes',
    'relatorios',
    'estatisticas',
    'auditoria_logs'
  ],
  Saude_Seguranca: [
    'comissoes_trabalho',
    'direcao',
    'estoque_limpeza',
    'patrimonio',
    'presencas',
    'calendario_escolar',
    'relatorios',
    'auditoria_logs'
  ],
  Personalizada: [
    'comissoes_trabalho',
    'direcao',
    'presencas',
    'plano_atividades',
    'calendario_escolar',
    'relatorios',
    'estatisticas',
    'auditoria_logs'
  ]
};

export function usuarioPertenceAComissao(
  comissao: ComissaoTrabalhoEscola,
  user?: Pick<Funcionario, 'id' | 'nomeCompleto'> | null
): boolean {
  if (!user || !comissao?.membros) return false;
  const nomeNorm = (user.nomeCompleto || '').trim().toLowerCase();
  return comissao.membros.some(
    m =>
      (Boolean(user.id) && m.funcionarioId === user.id) ||
      (Boolean(nomeNorm) && (m.nome || '').trim().toLowerCase() === nomeNorm)
  );
}

export function resolverPermissoesDelegacaoEComissao(
  user?: Funcionario | null,
  escolaId?: string,
  anoLectivo?: string
): PermissoesDelegacaoEComissao {
  const empty: PermissoesDelegacaoEComissao = {
    temInterinidade: false,
    interinidadeAtiva: null,
    temDelegacaoMatriculas: false,
    temDelegacaoCobranca: false,
    temAlgumaDelegacao: false,
    delegacoesAtivas: [],
    delegacoesCobrancaAtivas: [],
    comissoesAtivas: [],
    papeisPorComissaoId: {},
    tiposComissaoAtivos: new Set<TipoComissaoTrabalho>(),
    ehMembroComissaoTrabalho: false,
    ehPresidenteOuSecretarioComissao: false,
    ehMembroAvaliacaoDesempenho: false,
    ehMembroDisciplinaEtica: false,
    ehMembroExamesQualidade: false,
    ehMembroPatrimonioFinancas: false,
    ehMembroSaudeSeguranca: false,
    ehMembroPersonalizada: false,
    menusDesbloqueados: new Set<string>(),
    menusDetalhados: []
  };

  if (!user || !user.id) return empty;
  const escId = escolaId || user.escolaId || '';
  if (user.role === 'AdminGeral' && (!escId || escId === 'todas')) {
    return empty;
  }

  const poderes = dbService.verificarPoderesDelegados(user.id, escId);
  const delegacoesCobrancaAtivas = dbService
    .getDelegacoesCobranca(escId)
    .filter(d => d.funcionarioId === user.id && d.ativo);

  const interinidadeAtiva = poderes.interinidadeAtiva || dbService.getInterinidadeAtivaUsuario(user.id, escId);
  const temInterinidade = Boolean(interinidadeAtiva);
  const temDelegacaoMatriculas = Boolean(poderes.podeMatricular);
  const temDelegacaoCobranca = Boolean(
    poderes.podeCobrarEmolumentos || poderes.podeCobrar || delegacoesCobrancaAtivas.length > 0
  );
  const temAlgumaDelegacao = temInterinidade || temDelegacaoMatriculas || temDelegacaoCobranca;

  const comissoesEscola = dbService.getComissoesTrabalho(escId, anoLectivo);
  const nomeNorm = (user.nomeCompleto || '').trim().toLowerCase();
  const comissoesAtivas = comissoesEscola.filter(
    c => c.estado === 'Ativa' && usuarioPertenceAComissao(c, user)
  );

  const papeisPorComissaoId: Record<string, PapelNaComissao> = {};
  const tiposComissaoAtivos = new Set<TipoComissaoTrabalho>();
  let ehPresidenteOuSecretarioComissao = false;

  comissoesAtivas.forEach(c => {
    tiposComissaoAtivos.add(c.tipo);
    const membro = c.membros.find(
      m => m.funcionarioId === user.id || (Boolean(nomeNorm) && (m.nome || '').trim().toLowerCase() === nomeNorm)
    );
    if (membro) {
      papeisPorComissaoId[c.id] = membro.papelNaComissao;
      if (
        membro.papelNaComissao === 'Presidente' ||
        membro.papelNaComissao === 'Secretario' ||
        membro.papelNaComissao === 'Relator'
      ) {
        ehPresidenteOuSecretarioComissao = true;
      }
    }
  });

  const menusDesbloqueados = new Set<string>();
  const mapaDetalhado = new Map<string, MenuDesbloqueadoInfo>();

  const registarMenu = (tab: string, motivo: string, categoria: MenuDesbloqueadoInfo['categoria']) => {
    menusDesbloqueados.add(tab);
    if (!mapaDetalhado.has(tab)) {
      mapaDetalhado.set(tab, {
        tab,
        label: DESCRICAO_MENU_CATALOGO[tab] || tab,
        motivo,
        categoria
      });
    }
  };

  if (temInterinidade && interinidadeAtiva) {
    const cargoLabel = interinidadeAtiva.cargoDelegadoTitulo || String(interinidadeAtiva.cargoDelegadoRole || 'Direção');
    ['delegacao_poderes', 'direcao', 'auditoria_logs'].forEach(tab =>
      registarMenu(tab, `Interinidade: ${cargoLabel}`, 'Interinidade')
    );
  }

  if (temDelegacaoMatriculas) {
    ['delegacao_poderes', 'direcao', 'alunos', 'consultas_admissao', 'historico_escolar', 'arquivo_finalistas', 'auditoria_logs'].forEach(tab =>
      registarMenu(tab, 'Delegação de Matrículas & Registos', 'Delegação')
    );
  }

  if (temDelegacaoCobranca) {
    ['delegacao_poderes', 'direcao', 'pagamentos', 'cobranca_rapida', 'lembrete_whatsapp', 'registo_anulacoes', 'auditoria_logs'].forEach(tab =>
      registarMenu(tab, 'Delegação de Cobrança de Emolumentos', 'Delegação')
    );
  }

  comissoesAtivas.forEach(c => {
    const listaMenus = MENUS_POR_TIPO_COMISSAO[c.tipo] || MENUS_POR_TIPO_COMISSAO.Personalizada;
    const motivo = `Comissão: ${c.nome}`;
    listaMenus.forEach(tab => registarMenu(tab, motivo, 'Comissão'));
  });

  return {
    temInterinidade,
    interinidadeAtiva,
    temDelegacaoMatriculas,
    temDelegacaoCobranca,
    temAlgumaDelegacao,
    delegacoesAtivas: poderes.delegacoesAtivas,
    delegacoesCobrancaAtivas,
    comissoesAtivas,
    papeisPorComissaoId,
    tiposComissaoAtivos,
    ehMembroComissaoTrabalho: comissoesAtivas.length > 0,
    ehPresidenteOuSecretarioComissao,
    ehMembroAvaliacaoDesempenho: tiposComissaoAtivos.has('Avaliacao_Desempenho'),
    ehMembroDisciplinaEtica: tiposComissaoAtivos.has('Disciplina_Etica'),
    ehMembroExamesQualidade: tiposComissaoAtivos.has('Exames_Qualidade'),
    ehMembroPatrimonioFinancas: tiposComissaoAtivos.has('Patrimonio_Financas'),
    ehMembroSaudeSeguranca: tiposComissaoAtivos.has('Saude_Seguranca'),
    ehMembroPersonalizada: tiposComissaoAtivos.has('Personalizada'),
    menusDesbloqueados,
    menusDetalhados: Array.from(mapaDetalhado.values())
  };
}
