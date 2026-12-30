import { dbService } from '../services/storage';
import { Escola, Funcionario, RelatorioEncerramentoAno, RelatorioEncerramentoSecao } from '../types';
import { obterInformacaoEscala } from '../services/macEngine';

function fmtPct(v: number): string {
  return `${Math.round(v * 10) / 10}%`;
}

function fmtKz(v: number): string {
  return `${Math.round(v).toLocaleString('pt-AO')} Kz`;
}

export function gerarRelatorioEncerramentoAno(
  escola: Escola,
  anoLectivo: string,
  encerradoPor?: Funcionario | null
): RelatorioEncerramentoAno {
  const escolaId = escola.id;
  const alunos = dbService.getAlunos(escolaId, anoLectivo);
  const turmas = dbService.getTurmas(escolaId, anoLectivo);
  const disciplinas = dbService.getDisciplinas(escolaId, anoLectivo);
  const funcionarios = dbService.getFuncionarios(escolaId);
  const professores = funcionarios.filter((f) => f.role === 'Professor');
  const notasCons = dbService.getNotasConsolidadas(escolaId, anoLectivo);
  const juris = dbService.getJuris(escolaId, anoLectivo);
  const transacoes = dbService.getTransacoesFinanceiras(escolaId, anoLectivo);
  const despesas = dbService.getDespesasEscolares(escolaId, anoLectivo);
  const recibos = dbService.getRecibos(escolaId, anoLectivo);
  const presencasFunc = dbService.getPresencas(escolaId, anoLectivo);
  const patrimonio = dbService.getPatrimonio(escolaId);

  const masc = alunos.filter((a) => a.genero === 'M').length;
  const fem = alunos.filter((a) => a.genero === 'F').length;
  const alunosIds = new Set(alunos.map((a) => a.id));

  // Aproveitamento por aluno usando a nota final ou média trimestral mais recente por disciplina (ordenado por trimestre crescente)
  const ultimaNotaPorAlunoDisc = new Map<string, { alunoId: string; disciplinaId: string; nota: number; turmaId?: string; escalaMin: number }>();
  const turmaMap = new Map(turmas.map((t) => [t.id, t]));
  const alunoTurmaMap = new Map(alunos.map((a) => [a.id, a.turmaId]));
  const discMap = new Map(disciplinas.map((d) => [d.id, d]));

  const extrairNumTrimestre = (val: unknown): number => {
    const n = Number(String(val ?? '').replace(/[^0-9]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const notasConsOrdenadas = [...notasCons].sort((a, b) => {
    const ta = extrairNumTrimestre(a.trimestre);
    const tb = extrairNumTrimestre(b.trimestre);
    if (ta !== tb) return ta - tb;
    return String(a.atualizadoEm || '').localeCompare(String(b.atualizadoEm || ''));
  });

  notasConsOrdenadas.forEach((nc) => {
    if (alunosIds.size > 0 && !alunosIds.has(nc.alunoId)) return;
    const val = typeof nc.notaFinal === 'number' && !isNaN(nc.notaFinal)
      ? nc.notaFinal
      : typeof nc.mediaTrimestral === 'number' && !isNaN(nc.mediaTrimestral)
        ? nc.mediaTrimestral
        : null;
    if (val === null) return;
    const tId = nc.turmaId || alunoTurmaMap.get(nc.alunoId);
    const t = tId ? turmaMap.get(tId) : undefined;
    const esc = obterInformacaoEscala(t?.classe, t?.nivelEnsino as any);
    const key = `${nc.alunoId}::${nc.disciplinaId}`;
    ultimaNotaPorAlunoDisc.set(key, {
      alunoId: nc.alunoId,
      disciplinaId: nc.disciplinaId,
      nota: val,
      turmaId: tId,
      escalaMin: esc.notaAprovacao
    });
  });

  const todasNotasValidas = Array.from(ultimaNotaPorAlunoDisc.values());
  const somaGlobal = todasNotasValidas.reduce((acc, x) => acc + x.nota, 0);
  const mediaGeralEscola = todasNotasValidas.length > 0 ? Math.round((somaGlobal / todasNotasValidas.length) * 10) / 10 : 0;

  // Taxa de aprovação geral (disciplinas positivas / total)
  const totalPositivas = todasNotasValidas.filter((x) => x.nota >= x.escalaMin).length;
  const taxaAprovacaoGeral = todasNotasValidas.length > 0 ? Math.round((totalPositivas / todasNotasValidas.length) * 1000) / 10 : 0;

  // Por turma
  const linhasTurmas = turmas.slice(0, 40).map((t) => {
    const alTurma = alunos.filter((a) => a.turmaId === t.id);
    const notasT = todasNotasValidas.filter((x) => x.turmaId === t.id);
    const medT = notasT.length > 0 ? (notasT.reduce((a, b) => a + b.nota, 0) / notasT.length).toFixed(1) : '—';
    const aprovT = notasT.length > 0
      ? fmtPct((notasT.filter((x) => x.nota >= x.escalaMin).length / notasT.length) * 100)
      : '—';
    return [t.nome || '—', t.classe || '—', t.turno || '—', String(alTurma.length), medT, aprovT];
  });

  // Por disciplina
  const statsPorDisc = new Map<string, { nome: string; soma: number; qtd: number; pos: number }>();
  todasNotasValidas.forEach((n) => {
    const dNome = discMap.get(n.disciplinaId)?.nome || n.disciplinaId;
    const prev = statsPorDisc.get(n.disciplinaId) || { nome: dNome, soma: 0, qtd: 0, pos: 0 };
    prev.soma += n.nota;
    prev.qtd += 1;
    if (n.nota >= n.escalaMin) prev.pos += 1;
    statsPorDisc.set(n.disciplinaId, prev);
  });
  const rankingDiscs = Array.from(statsPorDisc.values())
    .map((d) => ({
      nome: d.nome,
      media: d.qtd > 0 ? Math.round((d.soma / d.qtd) * 10) / 10 : 0,
      taxa: d.qtd > 0 ? Math.round((d.pos / d.qtd) * 1000) / 10 : 0,
      qtd: d.qtd
    }))
    .sort((a, b) => b.taxa - a.taxa);

  // Financeiro (usa os campos oficiais valorTotalKz/valorKz e status Confirmado)
  const receitaTotal = transacoes
    .filter((t) => t && t.status === 'Confirmado')
    .reduce((acc, t) => acc + (Number(t.valorTotalKz ?? t.valorKz ?? 0) || 0), 0);
  const despesaTotal = despesas.reduce((acc, d) => acc + (Number(d.valorKz ?? (d as any).valor ?? 0) || 0), 0);
  const saldoLiquido = receitaTotal - despesaTotal;

  // Assiduidade docentes
  const totalPres = presencasFunc.length;
  const faltasInjust = presencasFunc.filter((p) => p.estado === 'Falta_Injustificada').length;
  const presentes = presencasFunc.filter((p) => p.estado === 'Presente').length;
  const taxaAssidDoc = totalPres > 0 ? Math.round((presentes / totalPres) * 1000) / 10 : 0;

  // Alunos com documentação pendente/sem BI
  const comBi = alunos.filter((a) => Boolean((a.numeroBI || '').trim() || (a.numeroDocumento || '').trim())).length;
  const transferidos = alunos.filter((a) => a.estado === 'Transferido').length;
  const desistentes = alunos.filter((a) => a.estado === 'Desistente').length;
  const ativos = Math.max(0, alunos.length - transferidos - desistentes);
  const jurisHomologados = juris.filter((j) => j.estado === 'Validada' || j.pautaHomologada).length;

  const secaoDiretorGeral: RelatorioEncerramentoSecao = {
    titulo: 'Relatório Síntese da Direção Geral',
    responsavelCargo: 'DiretorGeral',
    resumoExecutivo: `Síntese institucional do encerramento do Ano Lectivo ${anoLectivo} na ${escola.nomeOficial}. Foram acompanhados ${alunos.length} estudantes distribuídos em ${turmas.length} turmas, com ${funcionarios.length} funcionários (${professores.length} docentes), taxa global de aproveitamento positivo de ${fmtPct(taxaAprovacaoGeral)} e saldo operacional de ${fmtKz(saldoLiquido)}.`,
    indicadores: [
      { label: 'Total Estudantes', valor: String(alunos.length), destaque: 'azul' },
      { label: 'Turmas Ativas', valor: String(turmas.length), destaque: 'slate' },
      { label: 'Aproveitamento Geral', valor: fmtPct(taxaAprovacaoGeral), destaque: taxaAprovacaoGeral >= 70 ? 'verde' : 'amber' },
      { label: 'Média Global', valor: `${mediaGeralEscola}v`, destaque: 'azul' },
      { label: 'Júris Homologados', valor: `${jurisHomologados}/${juris.length}`, destaque: 'verde' },
      { label: 'Saldo Anual', valor: fmtKz(saldoLiquido), destaque: saldoLiquido >= 0 ? 'verde' : 'vermelho' }
    ],
    tabelas: [
      {
        titulo: 'Resumo de Aproveitamento por Turma',
        colunas: ['Turma', 'Classe', 'Turno', 'Estudantes', 'Média', 'Aprovação'],
        linhas: linhasTurmas.length > 0 ? linhasTurmas : [['Sem turmas registadas', '—', '—', '0', '—', '—']]
      }
    ],
    observacoes: [
      `Encerramento formalizado em ${new Date().toLocaleString('pt-AO')} por ${encerradoPor?.nomeCompleto || escola.diretorGeralNome || 'Direção Geral'}.`,
      `Distribuição por género: ${masc} Masculino(s) e ${fem} Feminino(s).`,
      `Foram realizadas ${juris.length} sessão(ões) de Comissão de Júri (${jurisHomologados} homologada(s)).`
    ],
    recomendacoes: [
      'Consolidar o arquivo anual e realizar cópia de segurança integral (JSON completo) antes da abertura do próximo ano lectivo.',
      'Analisar as turmas com menor índice de aprovação para reforço pedagógico logo no início do Iº Trimestre seguinte.'
    ]
  };

  const secaoPedagogico: RelatorioEncerramentoSecao = {
    titulo: 'Relatório Síntese da Subdireção Pedagógica',
    responsavelCargo: 'SubdiretorPedagogico',
    resumoExecutivo: `Balanço pedagógico do Ano Lectivo ${anoLectivo} com base em ${todasNotasValidas.length} registos finais de aproveitamento em ${disciplinas.length} disciplina(s). A média geral situou-se em ${mediaGeralEscola}v e a taxa de positivas em ${fmtPct(taxaAprovacaoGeral)}.`,
    indicadores: [
      { label: 'Docentes no Ativo', valor: String(professores.length), destaque: 'azul' },
      { label: 'Disciplinas Avaliadas', valor: String(statsPorDisc.size || disciplinas.length), destaque: 'slate' },
      { label: 'Registos de Nota', valor: String(todasNotasValidas.length), destaque: 'azul' },
      { label: 'Taxa de Positivas', valor: fmtPct(taxaAprovacaoGeral), destaque: taxaAprovacaoGeral >= 70 ? 'verde' : 'amber' },
      { label: 'Média Pedagógica', valor: `${mediaGeralEscola}v`, destaque: 'azul' },
      { label: 'Assiduidade Docente', valor: totalPres > 0 ? fmtPct(taxaAssidDoc) : '—', destaque: taxaAssidDoc >= 85 ? 'verde' : 'amber' }
    ],
    tabelas: [
      {
        titulo: 'Desempenho por Disciplina (Ordenado por Taxa de Positivas)',
        colunas: ['Disciplina', 'Registos', 'Média', 'Taxa Positivas'],
        linhas: rankingDiscs.length > 0
          ? rankingDiscs.slice(0, 20).map((d) => [d.nome, String(d.qtd), `${d.media}v`, fmtPct(d.taxa)])
          : [['Sem avaliações consolidadas', '0', '—', '—']]
      }
    ],
    observacoes: [
      rankingDiscs.length > 0
        ? `Disciplina com melhor rendimento: ${rankingDiscs[0].nome} (${fmtPct(rankingDiscs[0].taxa)}).`
        : 'Ainda sem disciplinas com notas consolidadas suficientes para comparação.',
      rankingDiscs.length > 1
        ? `Disciplina que exige maior intervenção: ${rankingDiscs[rankingDiscs.length - 1].nome} (${fmtPct(rankingDiscs[rankingDiscs.length - 1].taxa)}).`
        : 'Mantenha o acompanhamento contínuo das coordenações de disciplina.'
    ],
    recomendacoes: [
      'Agendar reuniões de balanço das coordenações de disciplina para planeamento curricular do novo ano.',
      'Rever estratégias didácticas nas disciplinas com taxa de aprovação inferior a 65%.'
    ]
  };

  const secaoAdministrativo: RelatorioEncerramentoSecao = {
    titulo: 'Relatório Síntese da Subdireção Administrativa',
    responsavelCargo: 'SubdiretorAdministrativo',
    resumoExecutivo: `Síntese administrativa, financeira e patrimonial do Ano Lectivo ${anoLectivo}. Receita registada de ${fmtKz(receitaTotal)}, despesas de ${fmtKz(despesaTotal)} e saldo líquido de ${fmtKz(saldoLiquido)}, com ${patrimonio.length} bem(ns) inventariado(s).`,
    indicadores: [
      { label: 'Receita Anual', valor: fmtKz(receitaTotal), destaque: 'verde' },
      { label: 'Despesas Anuais', valor: fmtKz(despesaTotal), destaque: 'amber' },
      { label: 'Saldo Líquido', valor: fmtKz(saldoLiquido), destaque: saldoLiquido >= 0 ? 'verde' : 'vermelho' },
      { label: 'Recibos Emitidos', valor: String(recibos.length), destaque: 'azul' },
      { label: 'Bens Patrimoniais', valor: String(patrimonio.length), destaque: 'slate' },
      { label: 'Faltas Injustif. RH', valor: String(faltasInjust), destaque: faltasInjust > 0 ? 'amber' : 'verde' }
    ],
    tabelas: [
      {
        titulo: 'Síntese Financeira & Recursos Humanos',
        colunas: ['Rubrica', 'Indicador'],
        linhas: [
          ['Total de Funcionários Registados', String(funcionarios.length)],
          ['Registos de Presença / Ponto', String(totalPres)],
          ['Faltas Injustificadas (Funcionários)', String(faltasInjust)],
          ['Total de Movimentos Financeiros', String(transacoes.length)],
          ['Total de Despesas Registadas', String(despesas.length)],
          ['Itens no Património Escolar', String(patrimonio.length)]
        ]
      }
    ],
    observacoes: [
      `A instituição encerra o período com ${recibos.length} recibo(s) emitido(s) e ${transacoes.length} movimento(s) financeiro(s).`,
      `Registo de recursos humanos contabiliza ${funcionarios.length} colaboradores ativos/registados.`
    ],
    recomendacoes: [
      'Realizar reconciliação final de caixa e arquivo físico/digital dos comprovativos de despesas.',
      'Atualizar o inventário patrimonial durante o período de férias escolares antes da reabertura.'
    ]
  };

  const secaoSecretaria: RelatorioEncerramentoSecao = {
    titulo: 'Relatório Síntese da Secretaria Escolar',
    responsavelCargo: 'Secretaria',
    resumoExecutivo: `Resumo documental e de matrículas da Secretaria para o Ano Lectivo ${anoLectivo}. Dos ${alunos.length} estudantes matriculados, ${ativos} encontram-se ativos no fecho, ${transferidos} transferido(s) e ${desistentes} desistente(s).`,
    indicadores: [
      { label: 'Total Matrículas', valor: String(alunos.length), destaque: 'azul' },
      { label: 'Estudantes Ativos', valor: String(ativos), destaque: 'verde' },
      { label: 'Masculino / Feminino', valor: `${masc} / ${fem}`, destaque: 'slate' },
      { label: 'Transferidos', valor: String(transferidos), destaque: 'amber' },
      { label: 'Desistentes', valor: String(desistentes), destaque: desistentes > 0 ? 'vermelho' : 'verde' },
      { label: 'Processos com BI', valor: `${comBi}/${alunos.length}`, destaque: 'azul' }
    ],
    tabelas: [
      {
        titulo: 'Situação Geral dos Processos & Matrículas',
        colunas: ['Categoria', 'Quantidade', 'Percentagem'],
        linhas: [
          ['Estudantes Ativos no Fecho', String(ativos), alunos.length > 0 ? fmtPct((ativos / alunos.length) * 100) : '0%'],
          ['Estudantes Transferidos', String(transferidos), alunos.length > 0 ? fmtPct((transferidos / alunos.length) * 100) : '0%'],
          ['Estudantes Desistentes', String(desistentes), alunos.length > 0 ? fmtPct((desistentes / alunos.length) * 100) : '0%'],
          ['Processos com BI Registado', String(comBi), alunos.length > 0 ? fmtPct((comBi / alunos.length) * 100) : '0%'],
          ['Pautas de Júri Homologadas', String(jurisHomologados), juris.length > 0 ? fmtPct((jurisHomologados / juris.length) * 100) : '0%']
        ]
      }
    ],
    observacoes: [
      `Total de ${turmas.length} turmas encerradas e arquiváveis na Secretaria Geral.`,
      `Existem ${Math.max(0, alunos.length - comBi)} processo(s) sem número de BI registado para regularização na confirmação de matrícula.`
    ],
    recomendacoes: [
      'Emitir e arquivar as pautas gerais finais em lote (Excel e PDF) de todas as turmas.',
      'Concluir a organização dos processos individuais dos alunos concluintes para emissão de certificados e declarações.'
    ]
  };

  return {
    id: `enc-${escolaId}-${anoLectivo.replace(/[^a-zA-Z0-9]/g, '_')}`,
    escolaId,
    escolaNome: escola.nomeOficial,
    anoLectivo,
    dataEncerramento: new Date().toISOString(),
    encerradoPorId: encerradoPor?.id,
    encerradoPorNome: encerradoPor?.nomeCompleto || escola.diretorGeralNome || 'Direção Geral',
    totalAlunos: alunos.length,
    totalTurmas: turmas.length,
    totalFuncionarios: funcionarios.length,
    totalProfessores: professores.length,
    mediaGeralEscola,
    taxaAprovacaoGeral,
    receitaTotalAnual: receitaTotal,
    despesaTotalAnual: despesaTotal,
    secoes: {
      diretorGeral: secaoDiretorGeral,
      subdiretorPedagogico: secaoPedagogico,
      subdiretorAdministrativo: secaoAdministrativo,
      secretaria: secaoSecretaria
    },
    vistoPorUsuariosIds: encerradoPor?.id ? [encerradoPor.id] : [],
    atualizadoEm: new Date().toISOString()
  };
}
