import {
  Aluno,
  ConfiguracaoCamposDocumento,
  ConfiguracaoDocumentoCustomizado,
  Escola,
  Funcionario,
  Turma
} from '../types';
import { DEFAULT_CAMPOS_DADOS_DOCUMENTO } from '../services/storage';
import { obterNomeDiretorGeral, obterNomeSubdiretorPedagogico, isPlaceholderInvalido } from './directorHelper';

export interface DocumentTemplateContext {
  escola?: Escola | null;
  aluno?: Aluno | null;
  turma?: Turma | null;
  funcionario?: Funcionario | null;
  diretor?: Funcionario | null;
  subdiretor?: Funcionario | null;
  anoLectivo?: string;
  trimestre?: string;
  livro?: string;
  folha?: string;
  numeroRegisto?: string;
  mediaGeral?: string | number;
  situacaoFinal?: string;
  camposDados?: Partial<ConfiguracaoCamposDocumento>;
}

export interface PlaceholderChip {
  token: string;
  rotulo: string;
  grupo: 'Escola' | 'Estudante' | 'Académico' | 'Funcionário';
}

export const DOCUMENT_PLACEHOLDER_CHIPS: PlaceholderChip[] = [
  // Escola
  { token: '{{ESCOLA_NOME}}', rotulo: 'Nome da Escola', grupo: 'Escola' },
  { token: '{{ESCOLA_CODIGO}}', rotulo: 'Código MED', grupo: 'Escola' },
  { token: '{{ESCOLA_PROVINCIA}}', rotulo: 'Província', grupo: 'Escola' },
  { token: '{{ESCOLA_MUNICIPIO}}', rotulo: 'Município', grupo: 'Escola' },
  { token: '{{ESCOLA_BAIRRO_ENDERECO}}', rotulo: 'Endereço/Bairro', grupo: 'Escola' },
  { token: '{{ESCOLA_NIF}}', rotulo: 'NIF da Escola', grupo: 'Escola' },
  { token: '{{ESCOLA_DECRETO}}', rotulo: 'Decreto de Criação', grupo: 'Escola' },
  { token: '{{ESCOLA_TELEFONE}}', rotulo: 'Telefone da Escola', grupo: 'Escola' },
  { token: '{{ESCOLA_EMAIL}}', rotulo: 'E-mail Institucional', grupo: 'Escola' },
  { token: '{{DIRETOR_NOME}}', rotulo: 'Nome do Director', grupo: 'Escola' },
  { token: '{{SUBDIRETOR_NOME}}', rotulo: 'Nome do Subdirector', grupo: 'Escola' },
  { token: '{{ANO_LECTIVO}}', rotulo: 'Ano Lectivo', grupo: 'Escola' },
  { token: '{{DATA_EXTENSO}}', rotulo: 'Data por Extenso', grupo: 'Escola' },
  // Estudante
  { token: '{{ALUNO_NOME}}', rotulo: 'Nome do Estudante', grupo: 'Estudante' },
  { token: '{{ALUNO_ARTIGO}}', rotulo: 'O Aluno / A Aluna', grupo: 'Estudante' },
  { token: '{{ALUNO_FILIACAO_LABEL}}', rotulo: 'filho / filha', grupo: 'Estudante' },
  { token: '{{ALUNO_PORTADOR_LABEL}}', rotulo: 'portador / portadora', grupo: 'Estudante' },
  { token: '{{ALUNO_PROCESSO}}', rotulo: 'Nº Processo', grupo: 'Estudante' },
  { token: '{{ALUNO_BI}}', rotulo: 'Nº B.I.', grupo: 'Estudante' },
  { token: '{{ALUNO_NASCIMENTO}}', rotulo: 'Data Nascimento', grupo: 'Estudante' },
  { token: '{{ALUNO_PAI}}', rotulo: 'Nome do Pai', grupo: 'Estudante' },
  { token: '{{ALUNO_MAE}}', rotulo: 'Nome da Mãe', grupo: 'Estudante' },
  { token: '{{ALUNO_NATURALIDADE}}', rotulo: 'Naturalidade', grupo: 'Estudante' },
  { token: '{{ALUNO_RESIDENCIA}}', rotulo: 'Residência', grupo: 'Estudante' },
  { token: '{{ALUNO_ENCARREGADO}}', rotulo: 'Encarregado', grupo: 'Estudante' },
  { token: '{{ALUNO_CONTACTO}}', rotulo: 'Tel. Encarregado', grupo: 'Estudante' },
  // Académico
  { token: '{{TURMA_NOME}}', rotulo: 'Turma', grupo: 'Académico' },
  { token: '{{CLASSE}}', rotulo: 'Classe', grupo: 'Académico' },
  { token: '{{CURSO}}', rotulo: 'Curso/Área', grupo: 'Académico' },
  { token: '{{TURNO}}', rotulo: 'Turno', grupo: 'Académico' },
  { token: '{{SALA}}', rotulo: 'Sala', grupo: 'Académico' },
  { token: '{{TRIMESTRE}}', rotulo: 'Trimestre', grupo: 'Académico' },
  { token: '{{MEDIA_GERAL}}', rotulo: 'Média Geral', grupo: 'Académico' },
  { token: '{{SITUACAO_FINAL}}', rotulo: 'Situação Final', grupo: 'Académico' },
  // Funcionário
  { token: '{{FUNC_NOME}}', rotulo: 'Nome do Funcionário', grupo: 'Funcionário' },
  { token: '{{FUNC_CARGO}}', rotulo: 'Cargo/Função', grupo: 'Funcionário' },
  { token: '{{FUNC_AGENTE}}', rotulo: 'Nº Agente', grupo: 'Funcionário' },
  { token: '{{FUNC_BI}}', rotulo: 'B.I. Funcionário', grupo: 'Funcionário' },
  { token: '{{FUNC_CATEGORIA}}', rotulo: 'Categoria Salarial', grupo: 'Funcionário' },
  { token: '{{FUNC_GRAU}}', rotulo: 'Grau Académico', grupo: 'Funcionário' },
  { token: '{{FUNC_TELEFONE}}', rotulo: 'Tel. Funcionário', grupo: 'Funcionário' }
];

export interface CampoDocumentoToggleDef {
  chave: keyof ConfiguracaoCamposDocumento;
  rotulo: string;
  descricao?: string;
}

export interface SecaoCamposDocumento {
  id: 'escola' | 'aluno' | 'academico' | 'funcionario';
  titulo: string;
  campos: CampoDocumentoToggleDef[];
}

export interface PdfDocumentDefinition {
  id: string;
  titulo: string;
  categoria: string;
  orientacaoPadrao: 'retrato' | 'paisagem';
  descricao: string;
  assinaturas: string;
  badge: string;
  grupoModulo: 'Pedagógico' | 'Secretaria & Alunos' | 'Finanças & RH' | 'Direcção & Relatórios';
}

export const PDF_DOCUMENT_DEFINITIONS: PdfDocumentDefinition[] = [
  {
    id: 'pauta_trimestral',
    titulo: 'Pauta Trimestral Oficial',
    categoria: 'Avaliação & Rendimento',
    orientacaoPadrao: 'paisagem',
    descricao: 'Pauta consolidada com disciplinas estritas da classe, médias trimestrais, MAC, NPP, NPT e validação estatística.',
    assinaturas: 'Director Geral, Subdirector Pedagógico e Coordenador',
    badge: 'MED Angola',
    grupoModulo: 'Pedagógico'
  },
  {
    id: 'boletim_oficial',
    titulo: 'Boletim de Notas Trimestrais',
    categoria: 'Comunicação com Encarregados',
    orientacaoPadrao: 'retrato',
    descricao: 'Boletim individual com aproveitamento por disciplina, assiduidade, comportamento e observações pedagógicas (1, 2 ou 4 por A4).',
    assinaturas: 'Director Geral, Professor Titular e Encarregado',
    badge: 'Oficial',
    grupoModulo: 'Pedagógico'
  },
  {
    id: 'certificado',
    titulo: 'Certificado de Habilitações Literárias',
    categoria: 'Certificação de Nível',
    orientacaoPadrao: 'retrato',
    descricao: 'Documento solene para 6ª, 9ª, 12ª e 13ª classes com averbamento ministerial, classes selecionadas e notas por extenso.',
    assinaturas: 'Director Geral e Conferência',
    badge: 'Soberania MED',
    grupoModulo: 'Secretaria & Alunos'
  },
  {
    id: 'declaracao_notas',
    titulo: 'Declaração com Notas',
    categoria: 'Certidão Provisória',
    orientacaoPadrao: 'retrato',
    descricao: 'Declaração provisória de aproveitamento (incluindo 6ª classe e restantes classes) para matrícula ou transferência.',
    assinaturas: 'Director Geral e Subdirector Pedagógico',
    badge: 'Com Notas',
    grupoModulo: 'Secretaria & Alunos'
  },
  {
    id: 'declaracao_matricula',
    titulo: 'Declaração de Matrícula Efectiva',
    categoria: 'Comprovativo de Frequência',
    orientacaoPadrao: 'retrato',
    descricao: 'Atestado de frequência regular do educando para apresentação em serviços consulares, bolsas ou instituições.',
    assinaturas: 'Director Geral e Secretaria Escolar',
    badge: 'Frequência',
    grupoModulo: 'Secretaria & Alunos'
  },
  {
    id: 'ficha_matricula_confirmacao',
    titulo: 'Ficha de Matrícula / Confirmação',
    categoria: 'Acto de Matrícula',
    orientacaoPadrao: 'retrato',
    descricao: 'Ficha oficial de matrícula ou reconfirmação com dados completos do estudante, encarregado e assinaturas obrigatórias.',
    assinaturas: 'Encarregado de Educação e Pessoal da Direcção / Secretaria',
    badge: 'Matrícula',
    grupoModulo: 'Secretaria & Alunos'
  },
  {
    id: 'ficha_individual_aluno',
    titulo: 'Ficha Individual do Estudante',
    categoria: 'Cadastro Discente',
    orientacaoPadrao: 'retrato',
    descricao: 'Cadastro biográfico completo, filiação, contacto, colocação académica e histórico de ocorrências.',
    assinaturas: 'Director Geral e Secretaria Escolar',
    badge: 'Cadastro',
    grupoModulo: 'Secretaria & Alunos'
  },
  {
    id: 'lista_nominal',
    titulo: 'Lista Nominal de Estudantes',
    categoria: 'Listagens & Pautas Nominais',
    orientacaoPadrao: 'retrato',
    descricao: 'Lista alfabética oficial por turma ou classe com colunas configuráveis (processo, contacto, género, encarregado).',
    assinaturas: 'Director Geral / Subdirector Pedagógico',
    badge: 'Ordem Alfabética',
    grupoModulo: 'Secretaria & Alunos'
  },
  {
    id: 'cartao_estudante',
    titulo: 'Cartão / Passe Escolar',
    categoria: 'Identificação Escolar',
    orientacaoPadrao: 'retrato',
    descricao: 'Passe estudantil e de funcionário com fotografia, código QR, dados selecionáveis e validade configurável.',
    assinaturas: 'Director Geral',
    badge: 'QR Dinâmico',
    grupoModulo: 'Secretaria & Alunos'
  },
  {
    id: 'termo_exame',
    titulo: 'Termo de Exame e Deliberação do Júri',
    categoria: 'Exames Finais de Nível',
    orientacaoPadrao: 'paisagem',
    descricao: 'Termo de exame com notas de frequência, prova escrita, deliberação final e assinaturas da comissão.',
    assinaturas: 'Presidente do Júri, Secretário e Vigilantes',
    badge: 'Júri Homologado',
    grupoModulo: 'Pedagógico'
  },
  {
    id: 'guia_transferencia',
    titulo: 'Guia de Transferência Escolar',
    categoria: 'Mobilidade Discente',
    orientacaoPadrao: 'retrato',
    descricao: 'Guia oficial de desvinculação e transferência entre instituições escolares com despacho da Direcção.',
    assinaturas: 'Director Geral e Secretaria Escolar',
    badge: 'Tramitação MED',
    grupoModulo: 'Secretaria & Alunos'
  },
  {
    id: 'recibo_pagamento',
    titulo: 'Recibo de Pagamento de Propinas',
    categoria: 'Tesouraria & Finanças',
    orientacaoPadrao: 'retrato',
    descricao: 'Comprovativo de propinas e emolumentos (POS ou 2 a 6 por folha A4) com classe, NIF e código QR.',
    assinaturas: 'Operador de Cobrança / Secretaria',
    badge: 'Tesouraria',
    grupoModulo: 'Finanças & RH'
  },
  {
    id: 'ficha_individual_funcionario',
    titulo: 'Ficha Individual do Funcionário',
    categoria: 'Recursos Humanos',
    orientacaoPadrao: 'retrato',
    descricao: 'Registo cadastral completo do docente ou funcionário administrativo, habilitações e carga horária.',
    assinaturas: 'Director Geral e Recursos Humanos',
    badge: 'RH MED',
    grupoModulo: 'Finanças & RH'
  },
  {
    id: 'ficha_presencas',
    titulo: 'Folha de Presenças & Assiduidade',
    categoria: 'Controlo Diário',
    orientacaoPadrao: 'paisagem',
    descricao: 'Mapa oficial de presenças diárias de estudantes ou folha de ponto dos funcionários.',
    assinaturas: 'Professor Titular / Subdirector Pedagógico',
    badge: 'Assiduidade',
    grupoModulo: 'Pedagógico'
  },
  {
    id: 'mapa_faltas',
    titulo: 'Mapa de Faltas e Taxas Aplicadas',
    categoria: 'Assiduidade & Taxas',
    orientacaoPadrao: 'paisagem',
    descricao: 'Listagem mensal, trimestral ou anual de faltas por classe, turma ou curso com valores aplicados.',
    assinaturas: 'Subdirector Pedagógico e Director Geral',
    badge: 'Faltas',
    grupoModulo: 'Pedagógico'
  },
  {
    id: 'ata_juri',
    titulo: 'Acta de Reunião / Comissão de Júri',
    categoria: 'Comissões & Júri',
    orientacaoPadrao: 'retrato',
    descricao: 'Acta formal de deliberação da Comissão de Júri ou de comissões de trabalho e visitas de supervisão.',
    assinaturas: 'Presidente da Comissão e Secretário',
    badge: 'Actas',
    grupoModulo: 'Direcção & Relatórios'
  },
  {
    id: 'relatorio_pedagogico',
    titulo: 'Relatório Pedagógico / Coordenação',
    categoria: 'Relatórios Pedagógicos',
    orientacaoPadrao: 'retrato',
    descricao: 'Relatório trimestral ou anual de aproveitamento docente e coordenação pedagógica com mapas estatísticos.',
    assinaturas: 'Docente / Coordenador, Subdirector e Director',
    badge: 'Pedagógico',
    grupoModulo: 'Direcção & Relatórios'
  },
  {
    id: 'relatorio_acontecimentos',
    titulo: 'Relatório de Acontecimentos & Ocorrências',
    categoria: 'Direcção & Ocorrências',
    orientacaoPadrao: 'retrato',
    descricao: 'Registo oficial de ocorrências institucionais, disciplinares ou administrativas para arquivo da Direcção.',
    assinaturas: 'Subdirector e Director Geral',
    badge: 'Arquivo',
    grupoModulo: 'Direcção & Relatórios'
  },
  {
    id: 'plano_atividades',
    titulo: 'Plano & Relatório de Actividades',
    categoria: 'Planeamento Escolar',
    orientacaoPadrao: 'paisagem',
    descricao: 'Mapa cronológico de actividades pedagógicas e institucionais com execução e relatórios associados.',
    assinaturas: 'Subdirector Pedagógico e Director Geral',
    badge: 'Planeamento',
    grupoModulo: 'Direcção & Relatórios'
  },
  {
    id: 'mapa_fiscalizacao_provas',
    titulo: 'Mapa de Fiscalização de Provas',
    categoria: 'Avaliação & Vigilância',
    orientacaoPadrao: 'paisagem',
    descricao: 'Relatório de inspecção, controlo de entrega e aplicação de provas e calendário de exames.',
    assinaturas: 'Subdirector Pedagógico e Director Geral',
    badge: 'Fiscalização',
    grupoModulo: 'Pedagógico'
  },
  {
    id: 'mapa_financeiro',
    titulo: 'Relatório Financeiro & Património',
    categoria: 'Finanças & Património',
    orientacaoPadrao: 'paisagem',
    descricao: 'Balancete de receitas, despesas, inventário patrimonial e mapas de consumíveis da instituição.',
    assinaturas: 'Subdirector Administrativo e Director Geral',
    badge: 'Finanças',
    grupoModulo: 'Finanças & RH'
  },
  {
    id: 'folha_salarios',
    titulo: 'Folha & Recibo de Salários',
    categoria: 'Vencimentos & RH',
    orientacaoPadrao: 'retrato',
    descricao: 'Comprovativo individual e mapa de processamento salarial, subsídios e descontos de colaboradores.',
    assinaturas: 'Recursos Humanos e Director Geral',
    badge: 'Salários',
    grupoModulo: 'Finanças & RH'
  },
  {
    id: 'ficha_avaliacao_desempenho',
    titulo: 'Ficha de Avaliação de Desempenho',
    categoria: 'Avaliação de Pessoal',
    orientacaoPadrao: 'retrato',
    descricao: 'Ficha oficial angolana de avaliação de desempenho docente e administrativo por comissão avaliadora.',
    assinaturas: 'Avaliado, Subdirector Pedagógico e Comissão',
    badge: 'Desempenho',
    grupoModulo: 'Finanças & RH'
  },
  {
    id: 'despacho_ata_direcao',
    titulo: 'Despachos, Actas & Mapas Executivos',
    categoria: 'Direcção Executiva',
    orientacaoPadrao: 'retrato',
    descricao: 'Despachos, actas da direcção, calendário escolar, mapa de férias, eventos e estatísticas institucionais.',
    assinaturas: 'Director Geral e Secretaria',
    badge: 'Executivo',
    grupoModulo: 'Direcção & Relatórios'
  }
];

export function resolverOrientacaoPdfDocumento(
  config?: ConfiguracaoDocumentoCustomizado | null,
  fallback: 'portrait' | 'landscape' = 'portrait'
): 'portrait' | 'landscape' {
  const ori = config?.disposicao?.orientacao as string | undefined;
  if (ori === 'paisagem' || ori === 'landscape') return 'landscape';
  if (ori === 'retrato' || ori === 'portrait') return 'portrait';
  return fallback;
}

export function formatarNomeEstudanteNatural(nome?: string): string {
  if (!nome || !nome.trim()) return '';
  const particulasMinusculas = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  return nome
    .trim()
    .split(/\s+/)
    .map((palavra, idx) => {
      const lower = palavra.toLocaleLowerCase('pt-PT');
      if (idx > 0 && particulasMinusculas.has(lower)) {
        return lower;
      }
      if (lower.includes('-')) {
        return lower
          .split('-')
          .map(p => (p ? p.charAt(0).toLocaleUpperCase('pt-PT') + p.slice(1) : ''))
          .join('-');
      }
      return lower.charAt(0).toLocaleUpperCase('pt-PT') + lower.slice(1);
    })
    .join(' ');
}

export function limparMencoesSoftwareTexto(texto?: string): string {
  if (!texto) return '';
  return texto
    .replace(/Sistema de Gest[aã]o Escolar\s*\(?(?:SGE-NG|SKOLA360)(?:\s*Angola)?\)?/gi, '')
    .replace(/Emitido eletr[oô]nicamente(?:\s+pelo\s+(?:SGE-NG|SKOLA360)(?:\s*Angola)?)?/gi, 'Emitido oficialmente')
    .replace(/Emitido electr[oó]nicamente(?:\s+pelo\s+(?:SGE-NG|SKOLA360)(?:\s*Angola)?)?/gi, 'Emitido oficialmente')
    .replace(/Documento\s+gerado\s+automaticamente[^.\n]*\.?/gi, '')
    .replace(/Gerado\s+automaticamente[^.\n]*\.?/gi, '')
    .replace(/Documento\s+emitido\s+exclusivamente\s+para\s+consulta\s+parental\s+atrav[eé]s\s+do\s+Portal[^.\n]*\.?/gi, 'Documento informativo destinado ao acompanhamento familiar.')
    .replace(/\bPortal\s+dos?\s+Encarregados?(?:\s+de\s+Educa[cç][aã]o)?\b/gi, 'Acompanhamento Familiar')
    .replace(/\batrav[eé]s\s+d[eo]\s+(?:portal|aplicativo|aplica[cç][aã]o|plataforma|sistema)\b/gi, 'pela instituição')
    .replace(/\bgerad[oa]\s+pel[ao]\s+(?:portal|aplicativo|aplica[cç][aã]o|plataforma|software)\b/gi, 'emitido pela instituição')
    .replace(/\bemitid[oa]\s+atrav[eé]s\s+d[eo]\s+(?:portal|aplicativo|aplica[cç][aã]o|plataforma|sistema)\b/gi, 'emitido pela instituição')
    .replace(/Autenticidade\s+(?:SGE-NG|SKOLA360)/gi, 'Autenticidade Escolar')
    .replace(/\b(?:SGE-NG|SKOLA360)(?:\s*Angola)?\b/gi, '')
    .replace(/\bSGE\b/gi, '')
    .replace(/\bFirebase\b/gi, '')
    .replace(/\bFirestore\b/gi, '')
    .replace(/\boffline\b/gi, '')
    .replace(/\bsincronizad[oa]s?\b/gi, '')
    .replace(/\bplataforma digital\b/gi, 'instituição')
    .replace(/\bvers[aã]o digital\b/gi, 'exemplar oficial')
    .replace(/\bsistema informativo\b/gi, 'registo escolar')
    .replace(/\baplicativo\b/gi, 'instituição')
    .replace(/\baplica[cç][aã]o\b/gi, 'instituição')
    .replace(/\bsoftware\b/gi, 'instituição')
    .replace(/\b(base|banco) de dados\b/gi, 'registos escolares')
    .replace(/\bno sistema\b/gi, 'nos registos escolares')
    .replace(/\bpelo sistema\b/gi, 'pela instituição')
    .replace(/\bdo sistema\b/gi, 'da instituição')
    .replace(/\bDica\s*:[^\n.]*\.?/gi, '')
    .replace(/\bClique em[^\n.]*\.?/gi, '')
    .replace(/\bCarregue aqui[^\n.]*\.?/gi, '')
    .replace(/\[Assinatura\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();
}

export function mesclarCamposDocumento(
  config?: ConfiguracaoDocumentoCustomizado | null
): ConfiguracaoCamposDocumento {
  return {
    ...DEFAULT_CAMPOS_DADOS_DOCUMENTO,
    ...(config?.camposDados || {})
  };
}

export function formatarDataExtensoAngola(data: Date = new Date()): string {
  const meses = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  return `${data.getDate()} de ${meses[data.getMonth()]} de ${data.getFullYear()}`;
}

export function interpolarTextoDocumento(
  texto: string | undefined,
  ctx: DocumentTemplateContext
): string {
  if (!texto) return '';
  const campos: ConfiguracaoCamposDocumento = {
    ...DEFAULT_CAMPOS_DADOS_DOCUMENTO,
    ...(ctx.camposDados || {})
  };

  const esc = ctx.escola;
  const alu = ctx.aluno;
  const tur = ctx.turma;
  const func = ctx.funcionario;

  const mapaTokens: Record<string, string> = {
    '{{ESCOLA_NOME}}': esc?.nomeOficial || '',
    '{{ESCOLA_CODIGO}}': esc?.codigoEscola || esc?.codigoSIGE || esc?.codigoMEC || '',
    '{{ESCOLA_PROVINCIA}}': campos.mostrarProvinciaMunicipio ? (esc?.provincia || '') : '',
    '{{ESCOLA_MUNICIPIO}}': campos.mostrarProvinciaMunicipio ? (esc?.municipio || '') : '',
    '{{ESCOLA_BAIRRO_ENDERECO}}': esc?.endereco || esc?.bairro || esc?.comunaDistrito || '',
    '{{ESCOLA_NIF}}': campos.mostrarNif ? (esc?.nif || '') : '',
    '{{ESCOLA_DECRETO}}': campos.mostrarDecreto ? (esc?.decretoCriacao || '') : '',
    '{{ESCOLA_TELEFONE}}': campos.mostrarContatosEmail ? (esc?.telefone || '') : '',
    '{{ESCOLA_EMAIL}}': campos.mostrarContatosEmail ? (esc?.email || '') : '',
    '{{DIRETOR_NOME}}': (ctx.diretor?.nomeCompleto && !isPlaceholderInvalido(ctx.diretor.nomeCompleto) ? ctx.diretor.nomeCompleto : '') || obterNomeDiretorGeral(esc),
    '{{SUBDIRETOR_NOME}}': (ctx.subdiretor?.nomeCompleto && !isPlaceholderInvalido(ctx.subdiretor.nomeCompleto) ? ctx.subdiretor.nomeCompleto : '') || obterNomeSubdiretorPedagogico(esc),
    '{{ANO_LECTIVO}}': ctx.anoLectivo || esc?.anoLectivoActivo || '',
    '{{DATA_EXTENSO}}': campos.mostrarDataLocalExtenso ? formatarDataExtensoAngola() : '',

    '{{ALUNO_NOME}}': alu?.nomeCompleto || '',
    '{{ALUNO_ARTIGO}}': alu?.genero === 'F' ? 'a aluna' : 'o aluno',
    '{{ALUNO_FILIACAO_LABEL}}': alu?.genero === 'F' ? 'filha' : 'filho',
    '{{ALUNO_PORTADOR_LABEL}}': alu?.genero === 'F' ? 'portadora' : 'portador',
    '{{ALUNO_PROCESSO}}': campos.mostrarNumeroProcessoMatricula ? (alu?.numeroProcesso || '') : '',
    '{{ALUNO_BI}}': campos.mostrarBI ? (alu?.numeroBI || '') : '',
    '{{ALUNO_NASCIMENTO}}': campos.mostrarDataNascimento ? (alu?.dataNascimento || '') : '',
    '{{ALUNO_PAI}}': campos.mostrarFiliacao ? (alu?.nomePai || '') : '',
    '{{ALUNO_MAE}}': campos.mostrarFiliacao ? (alu?.nomeMae || '') : '',
    '{{ALUNO_NATURALIDADE}}': campos.mostrarNaturalidadeProvincia ? (alu?.naturalidade || alu?.provinciaOrigem || '') : '',
    '{{ALUNO_RESIDENCIA}}': campos.mostrarResidencia ? (alu?.residencia || alu?.bairro || alu?.endereco || '') : '',
    '{{ALUNO_ENCARREGADO}}': campos.mostrarEncarregado ? (alu?.nomeEncarregado || alu?.encarregadoNome || '') : '',
    '{{ALUNO_CONTACTO}}': campos.mostrarContactoEncarregado ? (alu?.telefoneEncarregado || alu?.encarregadoTelefone || alu?.telefone || '') : '',

    '{{TURMA_NOME}}': campos.mostrarTurmaSalaTurno ? (tur?.nome || '') : '',
    '{{CLASSE}}': tur?.classe || alu?.classeId || '',
    '{{CURSO}}': campos.mostrarCurso ? (tur?.curso || alu?.curso || '') : '',
    '{{TURNO}}': campos.mostrarTurmaSalaTurno ? (tur?.turno || alu?.turno || '') : '',
    '{{SALA}}': campos.mostrarTurmaSalaTurno ? (tur?.sala || '') : '',
    '{{TRIMESTRE}}': ctx.trimestre || '',
    '{{MEDIA_GERAL}}': campos.mostrarMediaGeral && ctx.mediaGeral !== undefined ? String(ctx.mediaGeral) : '',
    '{{SITUACAO_FINAL}}': campos.mostrarSituacaoFinal ? (ctx.situacaoFinal || '') : '',
    '{{LIVRO}}': campos.mostrarLivroFolhaRegisto ? (ctx.livro || '') : '',
    '{{FOLHA}}': campos.mostrarLivroFolhaRegisto ? (ctx.folha || '') : '',
    '{{REGISTO}}': campos.mostrarLivroFolhaRegisto ? (ctx.numeroRegisto || '') : '',

    '{{FUNC_NOME}}': func?.nomeCompleto || '',
    '{{FUNC_CARGO}}': func?.cargo || '',
    '{{FUNC_AGENTE}}': campos.mostrarFuncionarioNumeroAgente ? (func?.numeroAgente || '') : '',
    '{{FUNC_BI}}': campos.mostrarFuncionarioBI ? (func?.numeroBI || '') : '',
    '{{FUNC_NIF}}': campos.mostrarFuncionarioNif ? (func?.nif || '') : '',
    '{{FUNC_CATEGORIA}}': campos.mostrarFuncionarioCategoriaContrato ? (func?.categoriaProfissional || func?.tipoContrato || '') : '',
    '{{FUNC_GRAU}}': campos.mostrarFuncionarioGrauEspecialidade ? (func?.grauAcademico || '') : '',
    '{{FUNC_TELEFONE}}': campos.mostrarFuncionarioContatos ? (func?.telefone || '') : ''
  };

  let resultado = texto;
  Object.entries(mapaTokens).forEach(([token, valor]) => {
    if (resultado.includes(token)) {
      resultado = resultado.split(token).join(valor || '—');
    }
  });
  return resultado;
}

export function obterSecoesCamposPorDocumento(tipoDocumento: string): SecaoCamposDocumento[] {
  const secaoEscola: SecaoCamposDocumento = {
    id: 'escola',
    titulo: 'Dados da Instituição (Escola)',
    campos: [
      { chave: 'mostrarGovernoGabinete', rotulo: 'Governo Provincial / Gabinete da Educação' },
      { chave: 'mostrarProvinciaMunicipio', rotulo: 'Província, Município e Endereço' },
      { chave: 'mostrarNif', rotulo: 'NIF e Código MED da Escola' },
      { chave: 'mostrarDecreto', rotulo: 'Decreto Executivo de Criação da Escola' },
      { chave: 'mostrarContatosEmail', rotulo: 'Telefone e E-mail Institucional' },
      { chave: 'mostrarDataLocalExtenso', rotulo: 'Local e Data por Extenso no Rodapé' }
    ]
  };

  const secaoAlunoCompleta: SecaoCamposDocumento = {
    id: 'aluno',
    titulo: 'Dados do Estudante (Buscados da Ficha)',
    campos: [
      { chave: 'mostrarFoto', rotulo: 'Fotografia Tipo Passe do Estudante' },
      { chave: 'mostrarNumeroProcessoMatricula', rotulo: 'Nº de Processo / Matrícula' },
      { chave: 'mostrarNumeroOrdem', rotulo: 'Nº de Ordem na Turma' },
      { chave: 'mostrarBI', rotulo: 'Bilhete de Identidade (Nº B.I.)' },
      { chave: 'mostrarDataEmissaoBI', rotulo: 'Data / Arquivo de Emissão do B.I.' },
      { chave: 'mostrarFiliacao', rotulo: 'Filiação (Nome do Pai e da Mãe)' },
      { chave: 'mostrarDataNascimento', rotulo: 'Data de Nascimento' },
      { chave: 'mostrarNaturalidadeProvincia', rotulo: 'Naturalidade e Província de Origem' },
      { chave: 'mostrarResidencia', rotulo: 'Morada / Residência' },
      { chave: 'mostrarEncarregado', rotulo: 'Nome do Encarregado de Educação' },
      { chave: 'mostrarContactoEncarregado', rotulo: 'Contacto Telefónico do Encarregado' },
      { chave: 'mostrarTurmaSalaTurno', rotulo: 'Turma, Sala e Turno' },
      { chave: 'mostrarCurso', rotulo: 'Curso / Área de Formação' },
      { chave: 'mostrarLivroFolhaRegisto', rotulo: 'Livro, Folha e Nº de Registo' }
    ]
  };

  const secaoAcademico: SecaoCamposDocumento = {
    id: 'academico',
    titulo: 'Dados Académicos, Notas & Comportamento',
    campos: [
      { chave: 'mostrarMacNppNptDetalhado', rotulo: 'Notas Detalhadas (MAC, NPP, NPT)' },
      { chave: 'mostrarFaltas', rotulo: 'Total de Faltas / Assiduidade' },
      { chave: 'mostrarComportamento', rotulo: 'Avaliação Comportamental' },
      { chave: 'mostrarMediaGeral', rotulo: 'Média Geral Calculada' },
      { chave: 'mostrarSituacaoFinal', rotulo: 'Situação Final / Classificação (Apto / Transita)' },
      { chave: 'mostrarEscalaExtenso', rotulo: 'Nota por Extenso e Escala MED' },
      { chave: 'mostrarHistoricoOcorrencias', rotulo: 'Histórico Disciplinar e Ocorrências' }
    ]
  };

  const secaoFuncionario: SecaoCamposDocumento = {
    id: 'funcionario',
    titulo: 'Dados do Funcionário / Docente (RH)',
    campos: [
      { chave: 'mostrarFuncionarioFoto', rotulo: 'Fotografia do Funcionário' },
      { chave: 'mostrarFuncionarioNumeroAgente', rotulo: 'Nº de Agente MED' },
      { chave: 'mostrarFuncionarioBI', rotulo: 'Nº do Bilhete de Identidade (B.I.)' },
      { chave: 'mostrarFuncionarioNif', rotulo: 'NIF Individual' },
      { chave: 'mostrarFuncionarioContatos', rotulo: 'Telefone, E-mail e Morada' },
      { chave: 'mostrarFuncionarioGrauEspecialidade', rotulo: 'Grau Académico e Especialidade' },
      { chave: 'mostrarFuncionarioCategoriaContrato', rotulo: 'Categoria Salarial e Regime de Contrato' },
      { chave: 'mostrarFuncionarioDadosBancariosIbanInss', rotulo: 'IBAN, Banco e Nº INSS' },
      { chave: 'mostrarFuncionarioCargaHoraria', rotulo: 'Turmas e Disciplinas Lecionadas' }
    ]
  };

  if (tipoDocumento === 'ficha_individual_funcionario') {
    return [secaoEscola, secaoFuncionario];
  }

  if (tipoDocumento === 'ficha_presencas' || tipoDocumento === 'pauta_trimestral' || tipoDocumento === 'termo_exame') {
    return [
      secaoEscola,
      {
        ...secaoAlunoCompleta,
        campos: secaoAlunoCompleta.campos.filter(c =>
          ['mostrarNumeroProcessoMatricula', 'mostrarNumeroOrdem', 'mostrarBI', 'mostrarTurmaSalaTurno', 'mostrarCurso'].includes(c.chave)
        )
      },
      {
        ...secaoAcademico,
        campos: secaoAcademico.campos.filter(c =>
          ['mostrarMacNppNptDetalhado', 'mostrarFaltas', 'mostrarComportamento', 'mostrarMediaGeral', 'mostrarSituacaoFinal'].includes(c.chave)
        )
      }
    ];
  }

  if (tipoDocumento === 'boletim_oficial') {
    return [
      secaoEscola,
      {
        ...secaoAlunoCompleta,
        campos: secaoAlunoCompleta.campos.filter(c =>
          ['mostrarFoto', 'mostrarNumeroProcessoMatricula', 'mostrarNumeroOrdem', 'mostrarTurmaSalaTurno', 'mostrarCurso', 'mostrarEncarregado'].includes(c.chave)
        )
      },
      {
        ...secaoAcademico,
        campos: secaoAcademico.campos.filter(c =>
          ['mostrarMacNppNptDetalhado', 'mostrarFaltas', 'mostrarComportamento', 'mostrarMediaGeral', 'mostrarSituacaoFinal'].includes(c.chave)
        )
      }
    ];
  }

  if (tipoDocumento === 'declaracao_notas' || tipoDocumento === 'declaracao_matricula' || tipoDocumento === 'certificado' || tipoDocumento === 'guia_transferencia') {
    return [
      secaoEscola,
      secaoAlunoCompleta,
      secaoAcademico
    ];
  }

  if (tipoDocumento === 'ficha_individual_aluno' || tipoDocumento === 'ficha_matricula_confirmacao') {
    return [
      secaoEscola,
      secaoAlunoCompleta,
      {
        ...secaoAcademico,
        campos: secaoAcademico.campos.filter(c =>
          ['mostrarMediaGeral', 'mostrarSituacaoFinal', 'mostrarHistoricoOcorrencias', 'mostrarFaltas', 'mostrarComportamento'].includes(c.chave)
        )
      }
    ];
  }

  if (tipoDocumento === 'lista_nominal' || tipoDocumento === 'mapa_faltas') {
    return [
      secaoEscola,
      {
        ...secaoAlunoCompleta,
        campos: secaoAlunoCompleta.campos.filter(c =>
          ['mostrarNumeroProcessoMatricula', 'mostrarNumeroOrdem', 'mostrarBI', 'mostrarDataNascimento', 'mostrarEncarregado', 'mostrarContactoEncarregado', 'mostrarTurmaSalaTurno', 'mostrarCurso'].includes(c.chave)
        )
      },
      {
        ...secaoAcademico,
        campos: secaoAcademico.campos.filter(c => ['mostrarFaltas', 'mostrarSituacaoFinal'].includes(c.chave))
      }
    ];
  }

  if (
    tipoDocumento === 'ficha_avaliacao_desempenho' ||
    tipoDocumento === 'folha_salarios'
  ) {
    return [secaoEscola, secaoFuncionario];
  }

  if (
    tipoDocumento === 'ata_juri' ||
    tipoDocumento === 'relatorio_pedagogico' ||
    tipoDocumento === 'relatorio_acontecimentos' ||
    tipoDocumento === 'plano_atividades' ||
    tipoDocumento === 'mapa_fiscalizacao_provas' ||
    tipoDocumento === 'mapa_financeiro' ||
    tipoDocumento === 'despacho_ata_direcao'
  ) {
    return [secaoEscola];
  }

  return [secaoEscola, secaoAlunoCompleta, secaoAcademico];
}
