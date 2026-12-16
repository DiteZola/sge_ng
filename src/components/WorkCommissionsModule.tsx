import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Download,
  Edit3,
  FileCheck2,
  FileText,
  Gavel,
  Plus,
  Printer,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import {
  ClassificacaoDesempenhoAngola,
  ComissaoTrabalhoEscola,
  CriterioAvaliacaoDesempenhoAngola,
  Escola,
  FichaAvaliacaoDesempenhoAngola,
  Funcionario,
  IndicadoresVisitaSupervisao,
  MembroComissaoTrabalho,
  PapelNaComissao,
  ReuniaoComissaoTrabalho,
  TipoComissaoTrabalho,
  Turma,
  VisitaSupervisaoApoio
} from '../types';
import { dbService } from '../services/storage';
import { InsigniaAngola } from '../constants/insignia';
import { downloadElementAsPdf, imprimirElementoDiretamente } from '../utils/pdfGenerator';
import { formatarDataAngolana } from '../utils/dateFormat';
import { resolverOrientacaoPdfDocumento } from '../utils/documentTemplateResolver';
import { resolverPermissoesDelegacaoEComissao } from '../utils/delegationAndCommissionHelper';
import type { NavTab } from './Sidebar';

interface WorkCommissionsModuleProps {
  escola: Escola;
  currentUser: Funcionario;
  funcionarios: Funcionario[];
  turmas: Turma[];
  onNotify?: (msg: string) => void;
  onNavigate?: (tab: NavTab) => void;
}

const TIPOS_COMISSAO_LABELS: Record<TipoComissaoTrabalho, string> = {
  Avaliacao_Desempenho: 'Avaliação de Desempenho',
  Disciplina_Etica: 'Disciplina e Ética',
  Exames_Qualidade: 'Exames e Garantia da Qualidade',
  Patrimonio_Financas: 'Gestão Patrimonial e Finanças',
  Saude_Seguranca: 'Saúde, Higiene e Segurança',
  Personalizada: 'Comissão Específica / Personalizada'
};

const PAPEIS_COMISSAO: { id: PapelNaComissao; label: string }[] = [
  { id: 'Presidente', label: 'Presidente' },
  { id: 'Secretario', label: 'Secretário(a)' },
  { id: 'Relator', label: 'Relator(a)' },
  { id: 'Vogal', label: 'Vogal' }
];

const TIPOS_VISITA_LABELS: Record<VisitaSupervisaoApoio['tipoApoio'], string> = {
  Supervisao_Pedagogica: 'Supervisão Pedagógica',
  Apoio_Tecnico: 'Apoio Técnico e Metodológico',
  Observacao_Aula: 'Observação de Aula / Turma',
  Avaliacao_Administrativa: 'Supervisão Administrativa e Documental'
};

function calcularClassificacaoAngolana(nota20: number): ClassificacaoDesempenhoAngola {
  if (nota20 >= 17) return 'Muito Bom';
  if (nota20 >= 14) return 'Bom';
  if (nota20 >= 10) return 'Suficiente';
  return 'Insuficiente';
}

function obterClasseClassificacao(cls: ClassificacaoDesempenhoAngola): string {
  switch (cls) {
    case 'Muito Bom':
      return 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800';
    case 'Bom':
      return 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800';
    case 'Suficiente':
      return 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800';
    default:
      return 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800';
  }
}

function recalcularTotaisFicha(criterios: CriterioAvaliacaoDesempenhoAngola[]): {
  pontuacaoFinal20: number;
  pontuacaoFinal5: number;
  classificacaoQualitativa: ClassificacaoDesempenhoAngola;
} {
  const somaPesos = criterios.reduce((acc, c) => acc + (Number(c.pesoPercentual) || 0), 0);
  if (somaPesos <= 0) {
    return { pontuacaoFinal20: 0, pontuacaoFinal5: 0, classificacaoQualitativa: 'Insuficiente' };
  }
  const mediaPonderada20 =
    criterios.reduce((acc, c) => acc + (Number(c.notaEscala20) || 0) * (Number(c.pesoPercentual) || 0), 0) /
    somaPesos;
  const mediaPonderada5 =
    criterios.reduce((acc, c) => acc + (Number(c.notaEscala5) || 0) * (Number(c.pesoPercentual) || 0), 0) /
    somaPesos;

  const final20 = Number(mediaPonderada20.toFixed(2));
  const final5 = Number(mediaPonderada5.toFixed(2));
  return {
    pontuacaoFinal20: final20,
    pontuacaoFinal5: final5,
    classificacaoQualitativa: calcularClassificacaoAngolana(final20)
  };
}

function arredondarNota20De5(nota5: number): number {
  const clamped = Math.min(5, Math.max(1, Number(nota5) || 1));
  return Number((clamped * 4).toFixed(1));
}

function arredondarNota5De20(nota20: number): number {
  const clamped = Math.min(20, Math.max(0, Number(nota20) || 0));
  return Number(Math.min(5, Math.max(1, clamped / 4)).toFixed(2));
}

export const WorkCommissionsModule: React.FC<WorkCommissionsModuleProps> = ({
  escola,
  currentUser,
  funcionarios,
  turmas,
  onNotify,
  onNavigate
}) => {
  const anoLectivo = escola.anoLectivoActivo || '';
  const ehDirecaoExecutiva = [
    'DiretorGeral',
    'SubdiretorPedagogico',
    'SubdiretorAdministrativo',
    'SubdirectorAdministrativo',
    'CoordenadorPedagogico',
    'AdminGeral'
  ].includes(currentUser.role);
  const ehDiretorOuAdmin = ['DiretorGeral', 'AdminGeral'].includes(currentUser.role);
  const ehSubPedagogico = ['SubdiretorPedagogico', 'DiretorGeral', 'AdminGeral'].includes(currentUser.role);

  const [subSecao, setSubSecao] = useState<'comissoes' | 'reunioes' | 'visitas' | 'fichas' | 'auditoria'>('comissoes');
  const [filtroAuditComissao, setFiltroAuditComissao] = useState('');
  const [tick, setTick] = useState(0);

  const comissoes = useMemo(
    () => dbService.getComissoesTrabalho(escola.id, anoLectivo),
    [escola.id, anoLectivo, tick]
  );
  const reunioes = useMemo(
    () => dbService.getReunioesComissoes(escola.id, anoLectivo),
    [escola.id, anoLectivo, tick]
  );
  const visitas = useMemo(
    () => dbService.getVisitasSupervisao(escola.id, anoLectivo),
    [escola.id, anoLectivo, tick]
  );
  const fichas = useMemo(
    () => dbService.getFichasAvaliacaoDesempenho(escola.id, anoLectivo),
    [escola.id, anoLectivo, tick]
  );

  useEffect(() => {
    const refresh = () => setTick(v => v + 1);
    const onLocalWrite = (ev: Event) => {
      const key = (ev as CustomEvent<{ key?: string }>).detail?.key;
      if (
        !key ||
        [
          'sge_comissoes_trabalho',
          'sge_reunioes_comissoes',
          'sge_visitas_supervisao',
          'sge_fichas_avaliacao_desempenho'
        ].includes(key)
      ) {
        refresh();
      }
    };
    window.addEventListener('sge_local_write', onLocalWrite);
    window.addEventListener('sge_dados_atualizados_remoto', refresh);
    return () => {
      window.removeEventListener('sge_local_write', onLocalWrite);
      window.removeEventListener('sge_dados_atualizados_remoto', refresh);
    };
  }, []);

  const minComissoesAtivas = useMemo(
    () =>
      comissoes.filter(
        c =>
          c.estado === 'Ativa' &&
          c.membros?.some(
            m =>
              m.funcionarioId === currentUser.id ||
              (currentUser.nomeCompleto &&
                m.nome.trim().toLowerCase() === currentUser.nomeCompleto.trim().toLowerCase())
          )
      ),
    [comissoes, currentUser.id, currentUser.nomeCompleto]
  );

  const permissoesDC = useMemo(
    () => resolverPermissoesDelegacaoEComissao(currentUser, escola.id, anoLectivo),
    [currentUser, escola.id, anoLectivo, tick]
  );

  const ehMembroComissaoAvaliacao = permissoesDC.ehMembroAvaliacaoDesempenho;
  const podeGerirComissoes = ehDirecaoExecutiva;
  const podeAgendarReunioesEVisitas = ehDirecaoExecutiva || minComissoesAtivas.length > 0;
  const podeGerirFichasDesempenho =
    ehDirecaoExecutiva || ehSubPedagogico || ehMembroComissaoAvaliacao || permissoesDC.ehPresidenteOuSecretarioComissao;

  const logsAuditoriaComissoes = useMemo(() => {
    const membrosIds = new Set<string>();
    minComissoesAtivas.forEach(c => c.membros?.forEach(m => membrosIds.add(m.funcionarioId)));
    const todos = dbService.getAuditoria(escola.id);
    return todos.filter(l => {
      const acaoLow = (l.acao || '').toLowerCase();
      const detLow = (l.detalhe || l.detalhes || '').toLowerCase();
      const ehTemaComissao =
        acaoLow.includes('comiss') ||
        acaoLow.includes('supervis') ||
        acaoLow.includes('desempenho') ||
        acaoLow.includes('reuni') ||
        acaoLow.includes('prova') ||
        acaoLow.includes('disciplina') ||
        acaoLow.includes('patrim');
      const ehMeuOuColegaComissao =
        l.utilizadorId === currentUser.id ||
        (minComissoesAtivas.length > 0 && l.utilizadorId ? membrosIds.has(l.utilizadorId) : false);
      return ehTemaComissao || (ehDirecaoExecutiva ? false : ehMeuOuColegaComissao);
    });
  }, [escola.id, minComissoesAtivas, currentUser.id, ehDirecaoExecutiva, tick]);

  const avisar = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  // =========================================================================
  // 1. ESTADOS: CRIAR / EDITAR COMISSÃO
  // =========================================================================
  const [showModalComissao, setShowModalComissao] = useState(false);
  const [comissaoEditId, setComissaoEditId] = useState<string | null>(null);
  const [comNome, setComNome] = useState('');
  const [comTipo, setComTipo] = useState<TipoComissaoTrabalho>('Avaliacao_Desempenho');
  const [comGrupoAlvo, setComGrupoAlvo] = useState<ComissaoTrabalhoEscola['grupoAlvo']>('Docentes_e_Administrativos');
  const [comObjetivo, setComObjetivo] = useState('');
  const [comMandatoInicio, setComMandatoInicio] = useState(new Date().toISOString().split('T')[0]);
  const [comMandatoFim, setComMandatoFim] = useState('');
  const [comEstado, setComEstado] = useState<'Ativa' | 'Encerrada'>('Ativa');
  const [comMembros, setComMembros] = useState<MembroComissaoTrabalho[]>([]);
  const [novoMembroFuncId, setNovoMembroFuncId] = useState('');
  const [novoMembroPapel, setNovoMembroPapel] = useState<PapelNaComissao>('Vogal');

  const abrirNovaComissao = (preset?: TipoComissaoTrabalho) => {
    setComissaoEditId(null);
    const tipoAlvo = preset || 'Avaliacao_Desempenho';
    setComTipo(tipoAlvo);
    if (tipoAlvo === 'Avaliacao_Desempenho') {
      setComNome('Comissão de Avaliação de Desempenho (Docentes e Administrativos)');
      setComGrupoAlvo('Docentes_e_Administrativos');
      setComObjetivo(
        'Planificar reuniões, realizar visitas de supervisão e apoio técnico-pedagógico, registar pontos positivos e aspetos a melhorar e elaborar com o Subdiretor Pedagógico as fichas anuais de avaliação de desempenho.'
      );
    } else {
      setComNome('');
      setComGrupoAlvo('Geral');
      setComObjetivo('');
    }
    setComMandatoInicio(new Date().toISOString().split('T')[0]);
    setComMandatoFim('');
    setComEstado('Ativa');
    setComMembros([]);
    setNovoMembroFuncId('');
    setNovoMembroPapel('Presidente');
    setShowModalComissao(true);
  };

  const abrirEditarComissao = (c: ComissaoTrabalhoEscola) => {
    setComissaoEditId(c.id);
    setComNome(c.nome);
    setComTipo(c.tipo);
    setComGrupoAlvo(c.grupoAlvo || 'Geral');
    setComObjetivo(c.objetivo);
    setComMandatoInicio(c.mandatoInicio || new Date().toISOString().split('T')[0]);
    setComMandatoFim(c.mandatoFim || '');
    setComEstado(c.estado);
    setComMembros(c.membros || []);
    setShowModalComissao(true);
  };

  const adicionarMembroComissao = () => {
    if (!novoMembroFuncId) return;
    const func = funcionarios.find(f => f.id === novoMembroFuncId);
    if (!func) return;
    if (comMembros.some(m => m.funcionarioId === func.id)) {
      avisar(`${func.nomeCompleto} já integra esta comissão.`);
      return;
    }
    setComMembros(prev => [
      ...prev,
      {
        funcionarioId: func.id,
        nome: func.nomeCompleto,
        cargoOriginal: func.cargo || func.role,
        roleOriginal: func.role,
        papelNaComissao: novoMembroPapel
      }
    ]);
    setNovoMembroFuncId('');
    setNovoMembroPapel('Vogal');
  };

  const salvarComissao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comNome.trim() || !comObjetivo.trim()) return;
    const agora = new Date().toISOString();
    const existente = comissoes.find(c => c.id === comissaoEditId);
    const payload: ComissaoTrabalhoEscola = {
      id: comissaoEditId || `com-${Date.now()}`,
      escolaId: escola.id,
      anoLectivo,
      nome: comNome.trim(),
      tipo: comTipo,
      grupoAlvo: comGrupoAlvo,
      objetivo: comObjetivo.trim(),
      mandatoInicio: comMandatoInicio || undefined,
      mandatoFim: comMandatoFim || undefined,
      estado: comEstado,
      membros: comMembros,
      criadoPorId: existente?.criadoPorId || currentUser.id,
      criadoPorNome: existente?.criadoPorNome || currentUser.nomeCompleto,
      criadoEm: existente?.criadoEm || agora,
      atualizadoEm: agora
    };
    dbService.salvarComissaoTrabalho(payload);
    setShowModalComissao(false);
    setTick(v => v + 1);
    avisar(`Comissão "${payload.nome}" guardada com ${payload.membros.length} membro(s).`);
  };

  // =========================================================================
  // 2. ESTADOS: REUNIÕES & ATAS DA COMISSÃO
  // =========================================================================
  const [filtroComissaoReuniao, setFiltroComissaoReuniao] = useState<string>('TODAS');
  const [showModalReuniao, setShowModalReuniao] = useState(false);
  const [reuniaoEditId, setReuniaoEditId] = useState<string | null>(null);
  const [reunComissaoId, setReunComissaoId] = useState('');
  const [reunTitulo, setReunTitulo] = useState('');
  const [reunTipo, setReunTipo] = useState<ReuniaoComissaoTrabalho['tipo']>('Ordinaria');
  const [reunData, setReunData] = useState(new Date().toISOString().split('T')[0]);
  const [reunHora, setReunHora] = useState('10:00');
  const [reunLocal, setReunLocal] = useState('Sala de Reuniões da Direção');
  const [reunEstado, setReunEstado] = useState<ReuniaoComissaoTrabalho['estado']>('Agendada');
  const [reunOrdemDia, setReunOrdemDia] = useState('');
  const [reunParticipantesIds, setReunParticipantesIds] = useState<string[]>([]);
  const [reunSintese, setReunSintese] = useState('');
  const [reunDeliberacoes, setReunDeliberacoes] = useState('');
  const [reuniaoParaPdf, setReuniaoParaPdf] = useState<ReuniaoComissaoTrabalho | null>(null);

  const abrirNovaReuniao = (comIdPadrao?: string) => {
    setReuniaoEditId(null);
    const primeira = comIdPadrao || minComissoesAtivas[0]?.id || comissoes[0]?.id || '';
    setReunComissaoId(primeira);
    const comObj = comissoes.find(c => c.id === primeira);
    setReunTitulo(`Sessão de Trabalho — ${comObj?.nome || 'Comissão'}`);
    setReunTipo('Ordinaria');
    setReunData(new Date().toISOString().split('T')[0]);
    setReunHora('10:00');
    setReunLocal('Sala de Reuniões da Direção');
    setReunEstado('Agendada');
    setReunOrdemDia('1. Balanço das visitas de supervisão e apoio técnico-pedagógico\n2. Apreciação de indicadores e registos');
    setReunParticipantesIds(comObj?.membros?.map(m => m.funcionarioId) || []);
    setReunSintese('');
    setReunDeliberacoes('');
    setShowModalReuniao(true);
  };

  const abrirEditarReuniao = (r: ReuniaoComissaoTrabalho) => {
    setReuniaoEditId(r.id);
    setReunComissaoId(r.comissaoId);
    setReunTitulo(r.titulo);
    setReunTipo(r.tipo);
    setReunData(r.data);
    setReunHora(r.hora);
    setReunLocal(r.local);
    setReunEstado(r.estado);
    setReunOrdemDia((r.ordemDoDia || []).join('\n'));
    setReunParticipantesIds(r.participantesIds || []);
    setReunSintese(r.sinteseActa || '');
    setReunDeliberacoes((r.deliberacoes || []).join('\n'));
    setShowModalReuniao(true);
  };

  const salvarReuniao = (e: React.FormEvent) => {
    e.preventDefault();
    const comObj = comissoes.find(c => c.id === reunComissaoId);
    if (!comObj || !reunTitulo.trim()) return;
    const agora = new Date().toISOString();
    const existente = reunioes.find(r => r.id === reuniaoEditId);
    const nomesPart = reunParticipantesIds
      .map(id => funcionarios.find(f => f.id === id)?.nomeCompleto)
      .filter((v): v is string => Boolean(v));
    const payload: ReuniaoComissaoTrabalho = {
      id: reuniaoEditId || `reun-com-${Date.now()}`,
      escolaId: escola.id,
      anoLectivo,
      comissaoId: comObj.id,
      comissaoNome: comObj.nome,
      titulo: reunTitulo.trim(),
      tipo: reunTipo,
      data: reunData,
      hora: reunHora,
      local: reunLocal.trim() || 'Instalações da Escola',
      ordemDoDia: reunOrdemDia
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean),
      participantesIds: reunParticipantesIds,
      participantesNomes: nomesPart,
      estado: reunEstado,
      sinteseActa: reunSintese.trim() || undefined,
      deliberacoes: reunDeliberacoes
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean),
      criadoPorId: existente?.criadoPorId || currentUser.id,
      criadoPorNome: existente?.criadoPorNome || currentUser.nomeCompleto,
      criadoEm: existente?.criadoEm || agora,
      atualizadoEm: agora
    };
    dbService.salvarReuniaoComissao(payload);
    setShowModalReuniao(false);
    setTick(v => v + 1);
    avisar(`Reunião "${payload.titulo}" registada com sucesso.`);
  };

  const exportarReuniaoPdf = async (r: ReuniaoComissaoTrabalho, imprimir?: boolean) => {
    setReuniaoParaPdf(r);
    await new Promise<void>(resolve => setTimeout(resolve, 220));
    const el = document.getElementById('ata-comissao-a4-pdf');
    if (!el) return;
    const ori = resolverOrientacaoPdfDocumento(
      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'ata_juri'),
      'portrait'
    );
    if (imprimir) {
      imprimirElementoDiretamente(el, `${r.titulo} - ${r.comissaoNome}`, { orientation: ori, format: 'a4' });
    } else {
      await downloadElementAsPdf(el, `Ata_${r.comissaoNome.replace(/\s+/g, '_')}_${r.data}`, {
        orientation: ori,
        format: 'a4'
      });
      avisar('Ata da comissão descarregada em PDF.');
    }
  };

  // =========================================================================
  // 3. ESTADOS: VISITAS DE SUPERVISÃO E APOIO TÉCNICO-PEDAGÓGICO
  // =========================================================================
  const [filtroVisitaBusca, setFiltroVisitaBusca] = useState('');
  const [showModalVisita, setShowModalVisita] = useState(false);
  const [visitaEditId, setVisitaEditId] = useState<string | null>(null);
  const [visComissaoId, setVisComissaoId] = useState('');
  const [visAvaliadoId, setVisAvaliadoId] = useState('');
  const [visTurmaId, setVisTurmaId] = useState('');
  const [visDisciplina, setVisDisciplina] = useState('');
  const [visData, setVisData] = useState(new Date().toISOString().split('T')[0]);
  const [visHora, setVisHora] = useState('09:00');
  const [visTipoApoio, setVisTipoApoio] = useState<VisitaSupervisaoApoio['tipoApoio']>('Supervisao_Pedagogica');
  const [visEstado, setVisEstado] = useState<VisitaSupervisaoApoio['estado']>('Realizada');
  const [visObjetivos, setVisObjetivos] = useState('');
  const [visPontosPositivos, setVisPontosPositivos] = useState<string[]>(['']);
  const [visPontosNegativos, setVisPontosNegativos] = useState<string[]>(['']);
  const [visRecomendacoes, setVisRecomendacoes] = useState('');
  const [visIndicadores, setVisIndicadores] = useState<IndicadoresVisitaSupervisao>({
    competenciaTecnicaPedagogica: 4,
    planificacaoCumprimento: 4,
    assiduidadePontualidade: 4,
    relacionamentoEticaDeontologia: 4,
    iniciativaOrganizacaoDisciplina: 4
  });
  const [visitaParaPdf, setVisitaParaPdf] = useState<VisitaSupervisaoApoio | null>(null);

  const funcionariosAvaliaveis = useMemo(
    () => funcionarios.filter(f => f.role !== 'AdminGeral' && f.role !== 'Encarregado'),
    [funcionarios]
  );

  const abrirNovaVisita = () => {
    setVisitaEditId(null);
    const comAval =
      minComissoesAtivas.find(c => c.tipo === 'Avaliacao_Desempenho') ||
      minComissoesAtivas[0] ||
      comissoes.find(c => c.tipo === 'Avaliacao_Desempenho') ||
      comissoes[0];
    setVisComissaoId(comAval?.id || '');
    const primeiroAvaliado = funcionariosAvaliaveis[0];
    setVisAvaliadoId(primeiroAvaliado?.id || '');
    setVisTurmaId('');
    setVisDisciplina('');
    setVisData(new Date().toISOString().split('T')[0]);
    setVisHora('09:00');
    setVisTipoApoio(primeiroAvaliado?.ehProfessor ? 'Supervisao_Pedagogica' : 'Avaliacao_Administrativa');
    setVisEstado('Realizada');
    setVisObjetivos(
      'Acompanhar a execução dos planos, verificar registos e prestar apoio técnico e pedagógico no posto de trabalho.'
    );
    setVisPontosPositivos(['']);
    setVisPontosNegativos(['']);
    setVisRecomendacoes('');
    setVisIndicadores({
      competenciaTecnicaPedagogica: 4,
      planificacaoCumprimento: 4,
      assiduidadePontualidade: 4,
      relacionamentoEticaDeontologia: 4,
      iniciativaOrganizacaoDisciplina: 4
    });
    setShowModalVisita(true);
  };

  const abrirEditarVisita = (v: VisitaSupervisaoApoio) => {
    setVisitaEditId(v.id);
    setVisComissaoId(v.comissaoId || '');
    setVisAvaliadoId(v.avaliadoId);
    setVisTurmaId(v.turmaId || '');
    setVisDisciplina(v.disciplinaNome || '');
    setVisData(v.dataVisita);
    setVisHora(v.horaVisita);
    setVisTipoApoio(v.tipoApoio);
    setVisEstado(v.estado);
    setVisObjetivos(v.objetivosVisita);
    setVisPontosPositivos(v.pontosPositivos.length > 0 ? [...v.pontosPositivos] : ['']);
    setVisPontosNegativos(v.pontosNegativos.length > 0 ? [...v.pontosNegativos] : ['']);
    setVisRecomendacoes(v.recomendacoesApoio);
    setVisIndicadores(
      v.indicadoresObservados || {
        competenciaTecnicaPedagogica: 4,
        planificacaoCumprimento: 4,
        assiduidadePontualidade: 4,
        relacionamentoEticaDeontologia: 4,
        iniciativaOrganizacaoDisciplina: 4
      }
    );
    setShowModalVisita(true);
  };

  const salvarVisita = (e: React.FormEvent) => {
    e.preventDefault();
    const avaliado = funcionarios.find(f => f.id === visAvaliadoId);
    if (!avaliado) return;
    const comObj = comissoes.find(c => c.id === visComissaoId);
    const turmaObj = turmas.find(t => t.id === visTurmaId);
    const agora = new Date().toISOString();
    const existente = visitas.find(v => v.id === visitaEditId);

    const payload: VisitaSupervisaoApoio = {
      id: visitaEditId || `vis-${Date.now()}`,
      escolaId: escola.id,
      anoLectivo,
      comissaoId: comObj?.id,
      comissaoNome: comObj?.nome,
      supervisorId: existente?.supervisorId || currentUser.id,
      supervisorNome: existente?.supervisorNome || currentUser.nomeCompleto,
      supervisorCargo: existente?.supervisorCargo || currentUser.cargo || currentUser.role,
      avaliadoId: avaliado.id,
      avaliadoNome: avaliado.nomeCompleto,
      avaliadoCargo: avaliado.cargo || avaliado.role,
      avaliadoEhDocente: Boolean(avaliado.ehProfessor || avaliado.role === 'Professor'),
      turmaId: turmaObj?.id,
      turmaNome: turmaObj?.nome,
      disciplinaNome: visDisciplina.trim() || undefined,
      dataVisita: visData,
      horaVisita: visHora,
      tipoApoio: visTipoApoio,
      objetivosVisita: visObjetivos.trim(),
      pontosPositivos: visPontosPositivos.map(s => s.trim()).filter(Boolean),
      pontosNegativos: visPontosNegativos.map(s => s.trim()).filter(Boolean),
      recomendacoesApoio: visRecomendacoes.trim(),
      indicadoresObservados: visIndicadores,
      estado: visEstado,
      criadoEm: existente?.criadoEm || agora,
      atualizadoEm: agora
    };
    dbService.salvarVisitaSupervisao(payload);
    setShowModalVisita(false);
    setTick(v => v + 1);
    avisar(`Visita de supervisão a ${payload.avaliadoNome} guardada com sucesso.`);
  };

  const exportarVisitaPdf = async (v: VisitaSupervisaoApoio, imprimir?: boolean) => {
    setVisitaParaPdf(v);
    await new Promise<void>(resolve => setTimeout(resolve, 220));
    const el = document.getElementById('visita-supervisao-a4-pdf');
    if (!el) return;
    const ori = resolverOrientacaoPdfDocumento(
      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'ata_juri'),
      'portrait'
    );
    if (imprimir) {
      imprimirElementoDiretamente(el, `Visita_Supervisao_${v.avaliadoNome}`, { orientation: ori, format: 'a4' });
    } else {
      await downloadElementAsPdf(el, `Visita_${v.avaliadoNome.replace(/\s+/g, '_')}_${v.dataVisita}`, {
        orientation: ori,
        format: 'a4'
      });
      avisar('Relatório de visita descarregado em PDF.');
    }
  };

  // =========================================================================
  // 4. ESTADOS: FICHA DE AVALIAÇÃO DE DESEMPENHO (MODELO ANGOLANO)
  // =========================================================================
  const [filtroFichaBusca, setFiltroFichaBusca] = useState('');
  const [filtroFichaDept, setFiltroFichaDept] = useState<'TODOS' | 'Docente' | 'Administrativo_Direcao'>('TODOS');
  const [showModalGerarFicha, setShowModalGerarFicha] = useState(false);
  const [fichaFuncSelecionadoId, setFichaFuncSelecionadoId] = useState('');
  const [fichaPeriodoSelecionado, setFichaPeriodoSelecionado] = useState('Avaliação Anual de Desempenho');
  const [fichaComissaoId, setFichaComissaoId] = useState('');

  const [fichaEmEdicao, setFichaEmEdicao] = useState<FichaAvaliacaoDesempenhoAngola | null>(null);
  const [fichaParaPdf, setFichaParaPdf] = useState<FichaAvaliacaoDesempenhoAngola | null>(null);

  const construirFichaAutomatica = (
    func: Funcionario,
    periodo: string,
    comissaoId?: string
  ): FichaAvaliacaoDesempenhoAngola => {
    const ehDocente = Boolean(func.ehProfessor || func.role === 'Professor');
    const dept: FichaAvaliacaoDesempenhoAngola['departamentoOuGrupo'] = ehDocente
      ? 'Docente'
      : 'Administrativo_Direcao';

    // 1. Puxar assiduidade real de funcionários
    const presencasFunc = dbService
      .getPresencas(escola.id, anoLectivo)
      .filter(p => p.funcionarioId === func.id);
    const totalPresencas = presencasFunc.filter(p => p.estado === 'Presente').length;
    const totalFJ = presencasFunc.filter(p => p.estado === 'Falta_Justificada').length;
    const totalFI = presencasFunc.filter(p => p.estado === 'Falta_Injustificada').length;
    const totalRegistos = presencasFunc.length;
    const taxaAssiduidade =
      totalRegistos > 0 ? Number((((totalPresencas + totalFJ * 0.5) / totalRegistos) * 100).toFixed(1)) : 95;

    // 2. Puxar visitas de supervisão e apoio realizadas ao funcionário neste ano letivo
    const visitasFunc = visitas.filter(v => v.avaliadoId === func.id && v.estado === 'Realizada');
    const pontosPositivosConsolidados = Array.from(
      new Set(visitasFunc.flatMap(v => v.pontosPositivos || []).filter(Boolean))
    );
    const pontosNegativosConsolidados = Array.from(
      new Set(visitasFunc.flatMap(v => v.pontosNegativos || []).filter(Boolean))
    );

    const mediaInd = (campo: keyof IndicadoresVisitaSupervisao, fallback: number): number => {
      const vals = visitasFunc
        .map(v => v.indicadoresObservados?.[campo])
        .filter((n): n is number => typeof n === 'number' && !isNaN(n));
      if (vals.length === 0) return fallback;
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      return Number(Math.min(5, Math.max(1, avg)).toFixed(2));
    };

    const nota5Assiduidade =
      totalRegistos === 0
        ? mediaInd('assiduidadePontualidade', 4.2)
        : totalFI === 0 && taxaAssiduidade >= 95
        ? 5
        : totalFI <= 1 && taxaAssiduidade >= 88
        ? 4.25
        : taxaAssiduidade >= 78
        ? 3.5
        : taxaAssiduidade >= 65
        ? 2.75
        : 2;

    const notaComp = mediaInd('competenciaTecnicaPedagogica', 4);
    const notaPlan = mediaInd('planificacaoCumprimento', 4);
    const notaEtica = mediaInd('relacionamentoEticaDeontologia', 4.25);
    const notaInic = mediaInd('iniciativaOrganizacaoDisciplina', 4);
    const notaQual = Number(((notaComp + notaPlan) / 2).toFixed(2));

    const criterios: CriterioAvaliacaoDesempenhoAngola[] = ehDocente
      ? [
          {
            id: 'crit-1',
            codigo: 'I',
            dimensao: 'Competência Técnico-Pedagógica',
            indicador: 'Domínio científico dos conteúdos, metodologias de ensino e avaliação das aprendizagens',
            pesoPercentual: 25,
            notaEscala5: notaComp,
            notaEscala20: arredondarNota20De5(notaComp),
            evidenciasAutomaticas:
              visitasFunc.length > 0
                ? `Média de ${visitasFunc.length} visita(s) pedagógica(s) e observação de aulas.`
                : 'Registo base para aferição pela Comissão e Subdirecção Pedagógica.'
          },
          {
            id: 'crit-2',
            codigo: 'II',
            dimensao: 'Planificação & Cumprimento do Programa',
            indicador: 'Elaboração atempada dos planos de aula, caderneta, provas e entrega de pautas',
            pesoPercentual: 20,
            notaEscala5: notaPlan,
            notaEscala20: arredondarNota20De5(notaPlan),
            evidenciasAutomaticas: 'Verificação dos cadernos de planificação e cumprimento de prazos pedagógicos.'
          },
          {
            id: 'crit-3',
            codigo: 'III',
            dimensao: 'Assiduidade, Pontualidade & Disciplina',
            indicador: 'Presença regular às aulas, conselhos de notas e pontualidade institucional',
            pesoPercentual: 15,
            notaEscala5: nota5Assiduidade,
            notaEscala20: arredondarNota20De5(nota5Assiduidade),
            evidenciasAutomaticas:
              totalRegistos > 0
                ? `${totalPresencas} presenças, ${totalFJ} FJ, ${totalFI} FI (${taxaAssiduidade}% assiduidade).`
                : 'Sem faltas injustificadas registadas no livro de ponto eletrónico.'
          },
          {
            id: 'crit-4',
            codigo: 'IV',
            dimensao: 'Qualidade das Aprendizagens & Apoio Discente',
            indicador: 'Acompanhamento pedagógico aos alunos com dificuldades e aproveitamento da turma',
            pesoPercentual: 15,
            notaEscala5: notaQual,
            notaEscala20: arredondarNota20De5(notaQual),
            evidenciasAutomaticas:
              visitasFunc.length > 0
                ? `${pontosPositivosConsolidados.length} ponto(s) positivo(s) anotado(s) em supervisão.`
                : 'Acompanhamento contínuo do rendimento escolar das turmas atribuídas.'
          },
          {
            id: 'crit-5',
            codigo: 'V',
            dimensao: 'Ética, Deontologia & Relacionamento',
            indicador: 'Conduta profissional, respeito pela comunidade escolar e trabalho em equipa',
            pesoPercentual: 15,
            notaEscala5: notaEtica,
            notaEscala20: arredondarNota20De5(notaEtica),
            evidenciasAutomaticas: 'Relacionamento com encarregados, colegas, direção e estudantes.'
          },
          {
            id: 'crit-6',
            codigo: 'VI',
            dimensao: 'Iniciativa, Organização & Participação',
            indicador: 'Contributo para atividades extracurriculares, comissões e zelo pelos meios escolares',
            pesoPercentual: 10,
            notaEscala5: notaInic,
            notaEscala20: arredondarNota20De5(notaInic),
            evidenciasAutomaticas: 'Participação em reuniões metodológicas e dinâmicas institucionais.'
          }
        ]
      : [
          {
            id: 'crit-adm-1',
            codigo: 'I',
            dimensao: 'Competência Técnica & Execução de Tarefas',
            indicador: 'Domínio das rotinas administrativas/técnicas, rigor documental e qualidade do serviço',
            pesoPercentual: 25,
            notaEscala5: notaComp,
            notaEscala20: arredondarNota20De5(notaComp),
            evidenciasAutomaticas:
              visitasFunc.length > 0
                ? `Baseado em ${visitasFunc.length} visita(s) de supervisão e apoio técnico.`
                : 'Desempenho operacional no setor atribuído.'
          },
          {
            id: 'crit-adm-2',
            codigo: 'II',
            dimensao: 'Organização, Prazos & Arquivo',
            indicador: 'Cumprimento de prazos no expediente, arquivo oficial e organização do posto de trabalho',
            pesoPercentual: 20,
            notaEscala5: notaPlan,
            notaEscala20: arredondarNota20De5(notaPlan),
            evidenciasAutomaticas: 'Cumprimento das normas administrativas da escola e do MED.'
          },
          {
            id: 'crit-adm-3',
            codigo: 'III',
            dimensao: 'Assiduidade, Pontualidade & Disciplina Laboral',
            indicador: 'Cumprimento do horário de trabalho, permanência no posto e postura disciplinar',
            pesoPercentual: 20,
            notaEscala5: nota5Assiduidade,
            notaEscala20: arredondarNota20De5(nota5Assiduidade),
            evidenciasAutomaticas:
              totalRegistos > 0
                ? `${totalPresencas} presenças, ${totalFJ} FJ, ${totalFI} FI (${taxaAssiduidade}% assiduidade).`
                : 'Registo regular de assiduidade no período.'
          },
          {
            id: 'crit-adm-4',
            codigo: 'IV',
            dimensao: 'Atendimento, Ética & Sigilo Profissional',
            indicador: 'Urbanidade no atendimento ao público, respeito hierárquico e discrição institucional',
            pesoPercentual: 20,
            notaEscala5: notaEtica,
            notaEscala20: arredondarNota20De5(notaEtica),
            evidenciasAutomaticas: 'Observância da deontologia da Função Pública de Angola.'
          },
          {
            id: 'crit-adm-5',
            codigo: 'V',
            dimensao: 'Iniciativa, Colaboração & Zelo Patrimonial',
            indicador: 'Proatividade na resolução de problemas, economia de meios e espírito de equipa',
            pesoPercentual: 15,
            notaEscala5: notaInic,
            notaEscala20: arredondarNota20De5(notaInic),
            evidenciasAutomaticas: 'Contributo para o bom funcionamento dos serviços escolares.'
          }
        ];

    const totais = recalcularTotaisFicha(criterios);
    const comObj = comissoes.find(c => c.id === comissaoId) || comissoes.find(c => c.tipo === 'Avaliacao_Desempenho');
    const agora = new Date().toISOString();

    return {
      id: `ficha-av-${func.id}-${Date.now()}`,
      escolaId: escola.id,
      anoLectivo,
      periodoAvaliacao: periodo || 'Avaliação Anual de Desempenho',
      funcionarioId: func.id,
      funcionarioNome: func.nomeCompleto,
      numeroAgente: func.numeroAgente,
      categoriaProfissional: func.categoriaProfissional || func.grauAcademico || '',
      cargo: func.cargo || func.role,
      departamentoOuGrupo: dept,
      comissaoId: comObj?.id,
      comissaoNome: comObj?.nome,
      criterios,
      assiduidadeResumo: {
        presencas: totalPresencas,
        faltasJustificadas: totalFJ,
        faltasInjustificadas: totalFI,
        totalRegistos,
        taxaAssiduidade
      },
      visitasResumo: {
        totalVisitas: visitasFunc.length,
        pontosPositivosConsolidados,
        pontosNegativosConsolidados
      },
      ...totais,
      pontosFortes:
        pontosPositivosConsolidados.length > 0
          ? pontosPositivosConsolidados.map((p, i) => `${i + 1}. ${p}`).join('\n')
          : 'Compromisso com as atribuições funcionais e regularidade no cumprimento dos deveres.',
      aspetosMelhorar:
        pontosNegativosConsolidados.length > 0
          ? pontosNegativosConsolidados.map((p, i) => `${i + 1}. ${p}`).join('\n')
          : 'Continuar a aperfeiçoar as metodologias de trabalho e registo documental.',
      recomendacoesComissao:
        visitasFunc
          .map(v => v.recomendacoesApoio)
          .filter(Boolean)
          .join(' | ') || 'Manter o acompanhamento periódico e participação ativa nas ações de capacitação.',
      parecerSubdiretorPedagogico:
        ehSubPedagogico && currentUser.role === 'SubdiretorPedagogico'
          ? `Ficha apreciada e validada pela Subdirecção Pedagógica em consonância com a Comissão de Avaliação.`
          : '',
      estado: 'Rascunho',
      avaliadoPorId: currentUser.id,
      avaliadoPorNome: currentUser.nomeCompleto,
      avaliadoPorCargo: currentUser.cargo || currentUser.role,
      avaliadoEm: agora.split('T')[0],
      criadoEm: agora,
      atualizadoEm: agora
    };
  };

  const abrirGerarFichaModal = () => {
    const comAval = comissoes.find(c => c.tipo === 'Avaliacao_Desempenho') || comissoes[0];
    setFichaComissaoId(comAval?.id || '');
    setFichaFuncSelecionadoId(funcionariosAvaliaveis[0]?.id || '');
    setFichaPeriodoSelecionado(`Avaliação Anual — ${anoLectivo}`);
    setShowModalGerarFicha(true);
  };

  const handleConfirmarGerarFicha = (e: React.FormEvent) => {
    e.preventDefault();
    const func = funcionarios.find(f => f.id === fichaFuncSelecionadoId);
    if (!func) return;
    const novaFicha = construirFichaAutomatica(func, fichaPeriodoSelecionado, fichaComissaoId);
    setShowModalGerarFicha(false);
    setFichaEmEdicao(novaFicha);
    avisar(`Ficha pré-preenchida automaticamente para ${func.nomeCompleto}. Pode editar qualquer nota ou parecer antes de guardar.`);
  };

  const atualizarCriterioFicha = (
    idx: number,
    campo: 'notaEscala5' | 'notaEscala20' | 'pesoPercentual' | 'evidenciasAutomaticas' | 'observacoes',
    valor: string | number
  ) => {
    if (!fichaEmEdicao) return;
    const novos = fichaEmEdicao.criterios.map((c, i) => {
      if (i !== idx) return c;
      if (campo === 'notaEscala5') {
        const n5 = Math.min(5, Math.max(1, Number(valor) || 1));
        return { ...c, notaEscala5: n5, notaEscala20: arredondarNota20De5(n5) };
      }
      if (campo === 'notaEscala20') {
        const n20 = Math.min(20, Math.max(0, Number(valor) || 0));
        return { ...c, notaEscala20: n20, notaEscala5: arredondarNota5De20(n20) };
      }
      if (campo === 'pesoPercentual') {
        return { ...c, pesoPercentual: Math.min(100, Math.max(0, Number(valor) || 0)) };
      }
      return { ...c, [campo]: String(valor) };
    });
    const totais = recalcularTotaisFicha(novos);
    setFichaEmEdicao({
      ...fichaEmEdicao,
      criterios: novos,
      ...totais
    });
  };

  const salvarFichaEmEdicao = (novoEstado?: FichaAvaliacaoDesempenhoAngola['estado']) => {
    if (!fichaEmEdicao) return;
    const estadoFinal = novoEstado || fichaEmEdicao.estado;
    const payload: FichaAvaliacaoDesempenhoAngola = {
      ...fichaEmEdicao,
      estado: estadoFinal,
      homologadoPorDiretorNome:
        estadoFinal === 'Homologada'
          ? escola.diretorGeralNome || currentUser.nomeCompleto
          : fichaEmEdicao.homologadoPorDiretorNome,
      homologadoEm: estadoFinal === 'Homologada' ? new Date().toISOString().split('T')[0] : fichaEmEdicao.homologadoEm,
      atualizadoEm: new Date().toISOString()
    };
    dbService.salvarFichaAvaliacaoDesempenho(payload);
    setFichaEmEdicao(null);
    setTick(v => v + 1);
    avisar(`Ficha de Avaliação de ${payload.funcionarioNome} guardada (${payload.classificacaoQualitativa} · ${payload.pontuacaoFinal20}/20).`);
  };

  const exportarFichaPdf = async (f: FichaAvaliacaoDesempenhoAngola, imprimir?: boolean) => {
    setFichaParaPdf(f);
    await new Promise<void>(resolve => setTimeout(resolve, 240));
    const el = document.getElementById('ficha-desempenho-angola-a4-pdf');
    if (!el) return;
    const ori = resolverOrientacaoPdfDocumento(
      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'ficha_avaliacao_desempenho'),
      'portrait'
    );
    if (imprimir) {
      imprimirElementoDiretamente(el, `Ficha_Avaliacao_${f.funcionarioNome}`, {
        orientation: ori,
        format: 'a4'
      });
    } else {
      await downloadElementAsPdf(el, `Ficha_Avaliacao_${f.funcionarioNome.replace(/\s+/g, '_')}_${f.anoLectivo}`, {
        orientation: ori,
        format: 'a4'
      });
      avisar('Ficha oficial de avaliação descarregada em PDF.');
    }
  };

  // Filtros calculados
  const reunioesFiltradas = useMemo(() => {
    return reunioes.filter(r => filtroComissaoReuniao === 'TODAS' || r.comissaoId === filtroComissaoReuniao);
  }, [reunioes, filtroComissaoReuniao]);

  const visitasFiltradas = useMemo(() => {
    const t = filtroVisitaBusca.toLowerCase().trim();
    return visitas.filter(v => {
      if (!t) return true;
      return (
        v.avaliadoNome.toLowerCase().includes(t) ||
        v.supervisorNome.toLowerCase().includes(t) ||
        (v.comissaoNome || '').toLowerCase().includes(t) ||
        (v.disciplinaNome || '').toLowerCase().includes(t)
      );
    });
  }, [visitas, filtroVisitaBusca]);

  const fichasVisiveis = useMemo(() => {
    return fichas.filter(f => {
      if (!podeGerirComissoes && !podeGerirFichasDesempenho && !ehMembroComissaoAvaliacao) {
        if (f.funcionarioId !== currentUser.id) return false;
      }
      if (filtroFichaDept !== 'TODOS' && f.departamentoOuGrupo !== filtroFichaDept) return false;
      const t = filtroFichaBusca.toLowerCase().trim();
      if (t) {
        return (
          f.funcionarioNome.toLowerCase().includes(t) ||
          f.cargo.toLowerCase().includes(t) ||
          f.classificacaoQualitativa.toLowerCase().includes(t)
        );
      }
      return true;
    });
  }, [fichas, podeGerirComissoes, podeGerirFichasDesempenho, ehMembroComissaoAvaliacao, currentUser.id, filtroFichaDept, filtroFichaBusca]);

  const cidadeComDataCentralizada = `${[escola.municipio, escola.provincia].filter(Boolean).join(', ') || 'Luanda'}`;

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Navegação Interna das Comissões */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Direção Escolar · Ano Letivo {anoLectivo}
            </p>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Comissões de Trabalho, Supervisão &amp; Avaliação de Desempenho
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
              Constituição de comissões institucionais, agendamento de reuniões, visitas de supervisão e apoio técnico-pedagógico e emissão da Ficha de Avaliação de Desempenho (Modelo Angolano).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {podeGerirComissoes && (
              <>
                <button
                  type="button"
                  onClick={() => abrirNovaComissao('Avaliacao_Desempenho')}
                  className="px-3.5 py-2 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nova Comissão</span>
                </button>
              </>
            )}
            {podeGerirFichasDesempenho && (
              <button
                type="button"
                onClick={() => {
                  setSubSecao('fichas');
                  abrirGerarFichaModal();
                }}
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Gerar Ficha de Avaliação</span>
              </button>
            )}
          </div>
        </div>

        {/* Controlo Segmentado de Sub-secções */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-fit">
          {[
            { id: 'comissoes' as const, label: `Comissões (${comissoes.length})`, icon: Users },
            { id: 'reunioes' as const, label: `Reuniões & Atas (${reunioes.length})`, icon: Calendar },
            { id: 'visitas' as const, label: `Visitas de Supervisão (${visitas.length})`, icon: ClipboardList },
            { id: 'fichas' as const, label: `Fichas de Desempenho (${fichasVisiveis.length})`, icon: Award },
            { id: 'auditoria' as const, label: `Auditoria (${logsAuditoriaComissoes.length})`, icon: ShieldCheck }
          ].map(tab => {
            const Icon = tab.icon;
            const ativo = subSecao === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubSecao(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  ativo
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* PAINEL OPERACIONAL DO MEMBRO DA COMISSÃO: MENUS DESBLOQUEADOS & MANDATO ATIVO */}
      {minComissoesAtivas.length > 0 && (
        <div className="bg-slate-900 dark:bg-slate-950 text-white rounded-2xl border border-slate-800 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Acesso Operacional Ativo · Auditoria Contínua
              </p>
              <h3 className="text-sm font-bold text-white">
                Participa em {minComissoesAtivas.length} comissão(ões):{' '}
                {minComissoesAtivas
                  .map(c => `${c.nome} (${permissoesDC.papeisPorComissaoId[c.id] || 'Membro'})`)
                  .join(' · ')}
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-slate-300 shrink-0">
              Menus desbloqueados sem restrições
            </span>
          </div>

          {onNavigate && (
            <div className="flex flex-wrap gap-2">
              {permissoesDC.menusDetalhados
                .filter(m => m.categoria === 'Comissão' && !['comissoes_trabalho', 'direcao'].includes(m.tab))
                .map(menuItem => (
                  <button
                    key={menuItem.tab}
                    type="button"
                    onClick={() => onNavigate(menuItem.tab as NavTab)}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title={menuItem.motivo}
                  >
                    <span>{menuItem.label}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-emerald-300" />
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECÇÃO 1: COMISSÕES DE TRABALHO */}
      {/* =================================================================== */}
      {subSecao === 'comissoes' && (
        <div className="space-y-4">
          {comissoes.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
              <Users className="h-9 w-9 mx-auto text-slate-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Nenhuma comissão de trabalho criada para {anoLectivo}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                A Direção pode criar comissões de Avaliação de Desempenho (professores e funcionários administrativos), Disciplina, Exames ou outras equipas especializadas.
              </p>
              {podeGerirComissoes && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => abrirNovaComissao('Avaliacao_Desempenho')}
                    className="px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Criar Comissão de Avaliação de Desempenho</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => abrirNovaComissao('Personalizada')}
                    className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Outra Comissão
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {comissoes.map(com => {
                const reunCount = reunioes.filter(r => r.comissaoId === com.id).length;
                const visCount = visitas.filter(v => v.comissaoId === com.id).length;
                return (
                  <div
                    key={com.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            <span>{TIPOS_COMISSAO_LABELS[com.tipo]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{com.estado}</span>
                            {com.mandatoInicio && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">Desde {formatarDataAngolana(com.mandatoInicio, 'curto')}</span>
                              </>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">{com.nome}</h3>
                        </div>

                        {podeGerirComissoes && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => abrirEditarComissao(com)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              title="Editar Comissão"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            {ehDiretorOuAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  dbService.eliminarComissaoTrabalho(com.id);
                                  setTick(v => v + 1);
                                  avisar(`Comissão "${com.nome}" removida.`);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                title="Eliminar Comissão"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{com.objetivo}</p>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                        <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Membros Designados ({com.membros?.length || 0})
                        </p>
                        {com.membros && com.membros.length > 0 ? (
                          <div className="space-y-1">
                            {com.membros.map(m => (
                              <div
                                key={m.funcionarioId}
                                className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60"
                              >
                                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                  {m.nome}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                                  {m.papelNaComissao} · {m.cargoOriginal}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-400">Sem membros associados.</p>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {reunCount} reunião(ões) · {visCount} visita(s)
                      </span>
                      <div className="flex items-center gap-2">
                        {podeAgendarReunioesEVisitas && (
                          <button
                            type="button"
                            onClick={() => {
                              setSubSecao('reunioes');
                              abrirNovaReuniao(com.id);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-[11px] cursor-pointer"
                          >
                            Agendar Reunião
                          </button>
                        )}
                        {podeAgendarReunioesEVisitas && (
                          <button
                            type="button"
                            onClick={() => {
                              setSubSecao('visitas');
                              abrirNovaVisita();
                              setVisComissaoId(com.id);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 text-blue-700 dark:text-blue-300 font-bold text-[11px] cursor-pointer"
                          >
                            Registar Visita
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECÇÃO 2: REUNIÕES & ATAS DAS COMISSÕES */}
      {/* =================================================================== */}
      {subSecao === 'reunioes' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Comissão:</label>
              <select
                value={filtroComissaoReuniao}
                onChange={e => setFiltroComissaoReuniao(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="TODAS">Todas as Comissões</option>
                {comissoes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
            {podeAgendarReunioesEVisitas && comissoes.length > 0 && (
              <button
                type="button"
                onClick={() => abrirNovaReuniao()}
                className="px-3.5 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agendar / Registar Reunião</span>
              </button>
            )}
          </div>

          {reunioesFiltradas.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-500">
              Nenhuma reunião registada para esta seleção.
            </div>
          ) : (
            <div className="space-y-3">
              {reunioesFiltradas.map(r => (
                <div
                  key={r.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span>{r.comissaoNome}</span>
                        <span aria-hidden="true">·</span>
                        <span>Sessão {r.tipo}</span>
                        <span aria-hidden="true">·</span>
                        <span>{r.estado}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatarDataAngolana(r.data, 'curto')} às {r.hora} ({r.local})
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">{r.titulo}</h4>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {podeAgendarReunioesEVisitas && (
                        <button
                          type="button"
                          onClick={() => abrirEditarReuniao(r)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          Editar / Ata
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => exportarReuniaoPdf(r, true)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>A4</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => exportarReuniaoPdf(r, false)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                      {podeGerirComissoes && (
                        <button
                          type="button"
                          onClick={() => {
                            dbService.eliminarReuniaoComissao(r.id);
                            setTick(v => v + 1);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Eliminar"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {r.ordemDoDia && r.ordemDoDia.length > 0 && (
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-bold text-slate-800 dark:text-slate-200">Ordem do Dia: </span>
                      {r.ordemDoDia.join(' · ')}
                    </div>
                  )}
                  {r.sinteseActa && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl whitespace-pre-line">
                      {r.sinteseActa}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECÇÃO 3: VISITAS DE SUPERVISÃO E APOIO TÉCNICO-PEDAGÓGICO */}
      {/* =================================================================== */}
      {subSecao === 'visitas' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={filtroVisitaBusca}
                onChange={e => setFiltroVisitaBusca(e.target.value)}
                placeholder="Pesquisar por funcionário avaliado, supervisor ou disciplina..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-700 rounded-xl text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            {podeAgendarReunioesEVisitas && (
              <button
                type="button"
                onClick={abrirNovaVisita}
                className="px-3.5 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nova Visita de Supervisão &amp; Apoio</span>
              </button>
            )}
          </div>

          {visitasFiltradas.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2 text-xs text-slate-500">
              <ClipboardList className="h-8 w-8 mx-auto text-slate-400" />
              <p className="font-bold text-slate-700 dark:text-slate-300">
                Nenhuma visita de supervisão registada até o momento.
              </p>
              <p>
                Registe visitas a docentes e funcionários administrativos anotando pontos positivos, pontos negativos e recomendações para alimentar automaticamente as fichas anuais de avaliação.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {visitasFiltradas.map(v => (
                <div
                  key={v.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span>{TIPOS_VISITA_LABELS[v.tipoApoio]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{v.estado}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatarDataAngolana(v.dataVisita, 'curto')} ({v.horaVisita})
                        </span>
                        {v.comissaoNome && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{v.comissaoNome}</span>
                          </>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Avaliado: {v.avaliadoNome}{' '}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({v.avaliadoCargo}
                          {v.turmaNome ? ` · Turma ${v.turmaNome}` : ''}
                          {v.disciplinaNome ? ` · ${v.disciplinaNome}` : ''})
                        </span>
                      </h4>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {podeAgendarReunioesEVisitas && (
                        <button
                          type="button"
                          onClick={() => abrirEditarVisita(v)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          Editar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => exportarVisitaPdf(v, true)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>A4</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => exportarVisitaPdf(v, false)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                      {podeGerirComissoes && (
                        <button
                          type="button"
                          onClick={() => {
                            dbService.eliminarVisitaSupervisao(v.id);
                            setTick(t => t + 1);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Eliminar Visita"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 space-y-1">
                      <p className="font-bold text-emerald-900 dark:text-emerald-300">
                        Pontos Positivos ({v.pontosPositivos.length})
                      </p>
                      {v.pontosPositivos.length > 0 ? (
                        <ul className="list-disc pl-4 space-y-0.5 text-emerald-950 dark:text-emerald-200">
                          {v.pontosPositivos.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-slate-500">Sem pontos positivos anotados.</p>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 space-y-1">
                      <p className="font-bold text-amber-900 dark:text-amber-300">
                        Pontos Negativos / Aspetos a Melhorar ({v.pontosNegativos.length})
                      </p>
                      {v.pontosNegativos.length > 0 ? (
                        <ul className="list-disc pl-4 space-y-0.5 text-amber-950 dark:text-amber-200">
                          {v.pontosNegativos.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-slate-500">Sem constatações negativas anotadas.</p>
                      )}
                    </div>
                  </div>

                  {v.recomendacoesApoio && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      <strong>Recomendações de Apoio:</strong> {v.recomendacoesApoio}
                    </p>
                  )}

                  <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between gap-2">
                    <span>
                      Supervisor: <strong>{v.supervisorNome}</strong> ({v.supervisorCargo})
                    </span>
                    {v.indicadoresObservados && (
                      <span className="tabular-nums">
                        Indicadores (1–5): Técnico {v.indicadoresObservados.competenciaTecnicaPedagogica} · Planificação{' '}
                        {v.indicadoresObservados.planificacaoCumprimento} · Assiduidade{' '}
                        {v.indicadoresObservados.assiduidadePontualidade}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECÇÃO 4: FICHAS DE AVALIAÇÃO DE DESEMPENHO (MODELO ANGOLANO) */}
      {/* =================================================================== */}
      {subSecao === 'fichas' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={filtroFichaBusca}
                  onChange={e => setFiltroFichaBusca(e.target.value)}
                  placeholder="Pesquisar funcionário, cargo ou classificação..."
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-700 rounded-xl text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <select
                value={filtroFichaDept}
                onChange={e => setFiltroFichaDept(e.target.value as any)}
                className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="TODOS">Todos os Corpos (Docente &amp; Administrativo)</option>
                <option value="Docente">Corpo Docente</option>
                <option value="Administrativo_Direcao">Administrativos &amp; Direção</option>
              </select>
            </div>

            {podeGerirFichasDesempenho && (
              <button
                type="button"
                onClick={abrirGerarFichaModal}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>Gerar Ficha Automática &amp; Editável</span>
              </button>
            )}
          </div>

          {fichasVisiveis.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2 text-xs text-slate-500">
              <Award className="h-8 w-8 mx-auto text-slate-400" />
              <p className="font-bold text-slate-700 dark:text-slate-300">
                Nenhuma Ficha de Avaliação de Desempenho emitida para {anoLectivo}.
              </p>
              <p>
                No final do período ou ano letivo, o Subdiretor Pedagógico e a Comissão de Avaliação podem gerar fichas automáticas a partir da assiduidade e das visitas de supervisão, editando todas as notas e pareceres antes da homologação.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4 font-bold">Funcionário / Cargo</th>
                      <th className="py-3 px-3 font-bold">Grupo</th>
                      <th className="py-3 px-3 font-bold">Assiduidade</th>
                      <th className="py-3 px-3 font-bold">Visitas</th>
                      <th className="py-3 px-3 font-bold">Nota Final</th>
                      <th className="py-3 px-3 font-bold">Classificação</th>
                      <th className="py-3 px-3 font-bold">Estado</th>
                      <th className="py-3 px-4 font-bold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {fichasVisiveis.map(f => (
                      <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 dark:text-white">{f.funcionarioNome}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {f.cargo} · {f.periodoAvaliacao}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                          {f.departamentoOuGrupo === 'Docente' ? 'Docente' : 'Administrativo'}
                        </td>
                        <td className="py-3 px-3 tabular-nums text-slate-700 dark:text-slate-300">
                          {f.assiduidadeResumo.taxaAssiduidade}% ({f.assiduidadeResumo.faltasInjustificadas} FI)
                        </td>
                        <td className="py-3 px-3 tabular-nums text-slate-700 dark:text-slate-300">
                          {f.visitasResumo.totalVisitas} visita(s)
                        </td>
                        <td className="py-3 px-3 tabular-nums font-bold text-slate-900 dark:text-white">
                          {f.pontuacaoFinal20.toFixed(1)}/20 ({f.pontuacaoFinal5.toFixed(1)}/5)
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${obterClasseClassificacao(
                              f.classificacaoQualitativa
                            )}`}
                          >
                            {f.classificacaoQualitativa}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {f.estado === 'Revisao_Comissao' ? 'Em Revisão' : f.estado}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {podeGerirFichasDesempenho && (
                              <button
                                type="button"
                                onClick={() => setFichaEmEdicao(JSON.parse(JSON.stringify(f)))}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 font-bold cursor-pointer"
                              >
                                Editar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => exportarFichaPdf(f, true)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>A4</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => exportarFichaPdf(f, false)}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>PDF</span>
                            </button>
                            {ehDiretorOuAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  dbService.eliminarFichaAvaliacaoDesempenho(f.id);
                                  setTick(v => v + 1);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Eliminar Ficha"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECÇÃO 5: AUDITORIA & INTEGRIDADE DAS COMISSÕES E SUPERVISÃO */}
      {/* =================================================================== */}
      {subSecao === 'auditoria' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Registo de Auditoria Contínua — Comissões, Supervisão &amp; Desempenho
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Rastreabilidade completa das ações executadas pelas comissões de trabalho e órgãos de supervisão escolar.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={filtroAuditComissao}
                onChange={e => setFiltroAuditComissao(e.target.value)}
                placeholder="Filtrar por operador ou ação..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-700 rounded-xl text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {(() => {
              const termo = filtroAuditComissao.trim().toLowerCase();
              const filtrados = logsAuditoriaComissoes.filter(l => {
                if (!termo) return true;
                return (
                  (l.utilizadorNome || '').toLowerCase().includes(termo) ||
                  (l.acao || '').toLowerCase().includes(termo) ||
                  (l.detalhe || l.detalhes || '').toLowerCase().includes(termo)
                );
              });
              if (filtrados.length === 0) {
                return (
                  <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                    <ShieldCheck className="h-8 w-8 mx-auto text-slate-400" />
                    <p className="font-bold text-slate-700 dark:text-slate-300">
                      Nenhum registo de auditoria encontrado para os critérios selecionados.
                    </p>
                  </div>
                );
              }
              return (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                        <th className="py-3 px-4 font-bold">Data &amp; Hora</th>
                        <th className="py-3 px-4 font-bold">Operador</th>
                        <th className="py-3 px-4 font-bold">Módulo / Ação</th>
                        <th className="py-3 px-4 font-bold">Detalhe Auditado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filtrados.slice(0, 120).map(l => (
                        <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                            {l.dataHora}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <p className="font-bold text-slate-900 dark:text-white">{l.utilizadorNome}</p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">{l.papel}</p>
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {l.acao}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                            {l.detalhe || l.detalhes}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CRIAR / EDITAR COMISSÃO DE TRABALHO */}
      {/* =================================================================== */}
      {showModalComissao && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {comissaoEditId ? 'Editar Comissão de Trabalho' : 'Criar Nova Comissão de Trabalho'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModalComissao(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={salvarComissao} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tipo de Comissão</label>
                  <select
                    value={comTipo}
                    onChange={e => setComTipo(e.target.value as TipoComissaoTrabalho)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {Object.entries(TIPOS_COMISSAO_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Âmbito / Grupo Alvo</label>
                  <select
                    value={comGrupoAlvo}
                    onChange={e => setComGrupoAlvo(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Docentes_e_Administrativos">Docentes e Administrativos</option>
                    <option value="Docentes">Corpo Docente</option>
                    <option value="Administrativos">Funcionários Administrativos</option>
                    <option value="Geral">Geral / Toda a Escola</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Designação Oficial *</label>
                <input
                  type="text"
                  required
                  value={comNome}
                  onChange={e => setComNome(e.target.value)}
                  placeholder="Ex: Comissão de Avaliação de Desempenho"
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Atribuições &amp; Objetivo *</label>
                <textarea
                  rows={2}
                  required
                  value={comObjetivo}
                  onChange={e => setComObjetivo(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Início do Mandato</label>
                  <input
                    type="date"
                    value={comMandatoInicio}
                    onChange={e => setComMandatoInicio(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Fim do Mandato</label>
                  <input
                    type="date"
                    value={comMandatoFim}
                    onChange={e => setComMandatoFim(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Estado</label>
                  <select
                    value={comEstado}
                    onChange={e => setComEstado(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Ativa">Ativa</option>
                    <option value="Encerrada">Encerrada</option>
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                <p className="font-bold text-slate-800 dark:text-slate-200">Adicionar Membros à Comissão</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={novoMembroFuncId}
                    onChange={e => setNovoMembroFuncId(e.target.value)}
                    className="flex-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="">Selecionar funcionário...</option>
                    {funcionariosAvaliaveis.map(f => (
                      <option key={f.id} value={f.id}>
                        {f.nomeCompleto} ({f.cargo || f.role})
                      </option>
                    ))}
                  </select>
                  <select
                    value={novoMembroPapel}
                    onChange={e => setNovoMembroPapel(e.target.value as PapelNaComissao)}
                    className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {PAPEIS_COMISSAO.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={adicionarMembroComissao}
                    className="px-3 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-lg font-bold cursor-pointer"
                  >
                    Adicionar
                  </button>
                </div>

                {comMembros.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {comMembros.map(m => (
                      <div
                        key={m.funcionarioId}
                        className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800"
                      >
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {m.nome} — <span className="text-slate-500">{m.papelNaComissao}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setComMembros(prev => prev.filter(x => x.funcionarioId !== m.funcionarioId))}
                          className="text-rose-600 font-bold cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModalComissao(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Guardar Comissão</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: AGENDAR / EDITAR REUNIÃO DE COMISSÃO */}
      {/* =================================================================== */}
      {showModalReuniao && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {reuniaoEditId ? 'Editar Reunião & Ata' : 'Agendar Reunião da Comissão'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModalReuniao(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={salvarReuniao} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Comissão *</label>
                  <select
                    required
                    value={reunComissaoId}
                    onChange={e => setReunComissaoId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {comissoes.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Título / Sessão *</label>
                  <input
                    type="text"
                    required
                    value={reunTitulo}
                    onChange={e => setReunTitulo(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={reunData}
                    onChange={e => setReunData(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Hora</label>
                  <input
                    type="time"
                    value={reunHora}
                    onChange={e => setReunHora(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tipo</label>
                  <select
                    value={reunTipo}
                    onChange={e => setReunTipo(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Ordinaria">Ordinária</option>
                    <option value="Extraordinaria">Extraordinária</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Estado</label>
                  <select
                    value={reunEstado}
                    onChange={e => setReunEstado(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Agendada">Agendada</option>
                    <option value="Realizada">Realizada</option>
                    <option value="Cancelada">Cancelada</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Local</label>
                <input
                  type="text"
                  value={reunLocal}
                  onChange={e => setReunLocal(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Ordem do Dia (um item por linha)</label>
                <textarea
                  rows={2}
                  value={reunOrdemDia}
                  onChange={e => setReunOrdemDia(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Síntese da Ata</label>
                <textarea
                  rows={3}
                  value={reunSintese}
                  onChange={e => setReunSintese(e.target.value)}
                  placeholder="Resumo dos trabalhos, intervenções e decisões..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Deliberações (uma por linha)</label>
                <textarea
                  rows={2}
                  value={reunDeliberacoes}
                  onChange={e => setReunDeliberacoes(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModalReuniao(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Guardar Reunião</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: REGISTAR / EDITAR VISITA DE SUPERVISÃO & APOIO */}
      {/* =================================================================== */}
      {showModalVisita && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {visitaEditId ? 'Editar Visita de Supervisão & Apoio' : 'Registar Visita de Supervisão e Apoio Técnico-Pedagógico'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModalVisita(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={salvarVisita} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Professor / Funcionário Supervisionado *
                  </label>
                  <select
                    required
                    value={visAvaliadoId}
                    onChange={e => setVisAvaliadoId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {funcionariosAvaliaveis.map(f => (
                      <option key={f.id} value={f.id}>
                        {f.nomeCompleto} ({f.cargo || f.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Comissão Responsável</label>
                  <select
                    value={visComissaoId}
                    onChange={e => setVisComissaoId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="">Direcção / Subdirecção Pedagógica</option>
                    {comissoes.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tipo de Ação</label>
                  <select
                    value={visTipoApoio}
                    onChange={e => setVisTipoApoio(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {Object.entries(TIPOS_VISITA_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={visData}
                    onChange={e => setVisData(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Hora</label>
                  <input
                    type="time"
                    value={visHora}
                    onChange={e => setVisHora(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Estado</label>
                  <select
                    value={visEstado}
                    onChange={e => setVisEstado(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Realizada">Realizada</option>
                    <option value="Agendada">Agendada</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Turma (Opcional)</label>
                  <select
                    value={visTurmaId}
                    onChange={e => setVisTurmaId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="">Não aplicável / Setor Administrativo</option>
                    {turmas.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.nome} ({t.classe})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Disciplina / Setor</label>
                  <input
                    type="text"
                    value={visDisciplina}
                    onChange={e => setVisDisciplina(e.target.value)}
                    placeholder="Ex: Matemática ou Secretaria Geral"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Objetivos da Visita</label>
                <textarea
                  rows={2}
                  value={visObjetivos}
                  onChange={e => setVisObjetivos(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              {/* Indicadores Angolanos (1-5) */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  Indicadores de Avaliação da Visita (Escala 1 a 5)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {[
                    { k: 'competenciaTecnicaPedagogica' as const, label: 'Competência Técnica' },
                    { k: 'planificacaoCumprimento' as const, label: 'Planificação / Prazos' },
                    { k: 'assiduidadePontualidade' as const, label: 'Assiduidade' },
                    { k: 'relacionamentoEticaDeontologia' as const, label: 'Ética & Relação' },
                    { k: 'iniciativaOrganizacaoDisciplina' as const, label: 'Iniciativa & Ordem' }
                  ].map(ind => (
                    <div key={ind.k}>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        {ind.label}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        step={0.5}
                        value={visIndicadores[ind.k]}
                        onChange={e =>
                          setVisIndicadores(prev => ({
                            ...prev,
                            [ind.k]: Math.min(5, Math.max(1, Number(e.target.value) || 1))
                          }))
                        }
                        className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Pontos Positivos e Negativos */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-emerald-800 dark:text-emerald-300">Pontos Positivos</label>
                    <button
                      type="button"
                      onClick={() => setVisPontosPositivos(prev => [...prev, ''])}
                      className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                    >
                      + Adicionar Ponto
                    </button>
                  </div>
                  {visPontosPositivos.map((p, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <input
                        type="text"
                        value={p}
                        onChange={e =>
                          setVisPontosPositivos(prev => prev.map((x, i) => (i === idx ? e.target.value : x)))
                        }
                        placeholder={`Ponto positivo ${idx + 1}...`}
                        className="flex-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                      {visPontosPositivos.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setVisPontosPositivos(prev => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600 px-1.5 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-amber-800 dark:text-amber-300">
                      Pontos Negativos / Aspetos a Melhorar
                    </label>
                    <button
                      type="button"
                      onClick={() => setVisPontosNegativos(prev => [...prev, ''])}
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                    >
                      + Adicionar Ponto
                    </button>
                  </div>
                  {visPontosNegativos.map((p, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <input
                        type="text"
                        value={p}
                        onChange={e =>
                          setVisPontosNegativos(prev => prev.map((x, i) => (i === idx ? e.target.value : x)))
                        }
                        placeholder={`Aspeto a melhorar ${idx + 1}...`}
                        className="flex-1 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                      {visPontosNegativos.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setVisPontosNegativos(prev => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600 px-1.5 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Recomendações de Apoio Técnico e Pedagógico
                </label>
                <textarea
                  rows={2}
                  value={visRecomendacoes}
                  onChange={e => setVisRecomendacoes(e.target.value)}
                  placeholder="Orientações práticas dadas ao avaliado para superação dos pontos a melhorar..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModalVisita(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Guardar Visita</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: ASSISTENTE PARA GERAR FICHA AUTOMÁTICA */}
      {/* =================================================================== */}
      {showModalGerarFicha && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Gerar Ficha de Avaliação de Desempenho
              </h3>
              <button
                type="button"
                onClick={() => setShowModalGerarFicha(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmarGerarFicha} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Funcionário a Avaliar *
                </label>
                <select
                  required
                  value={fichaFuncSelecionadoId}
                  onChange={e => setFichaFuncSelecionadoId(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {funcionariosAvaliaveis.map(f => (
                    <option key={f.id} value={f.id}>
                      {f.nomeCompleto} — {f.cargo || f.role}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Período Avaliativo</label>
                <input
                  type="text"
                  required
                  value={fichaPeriodoSelecionado}
                  onChange={e => setFichaPeriodoSelecionado(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Comissão Avaliadora</label>
                <select
                  value={fichaComissaoId}
                  onChange={e => setFichaComissaoId(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Subdirecção Pedagógica / Direção</option>
                  {comissoes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                O sistema calcula automaticamente a assiduidade e compila todos os pontos positivos, negativos e médias das visitas de supervisão realizadas ao funcionário, abrindo a ficha totalmente editável.
              </p>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModalGerarFicha(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Gerar Ficha Editável</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: EDITOR COMPLETO DA FICHA DE AVALIAÇÃO (MODELO ANGOLANO) */}
      {/* =================================================================== */}
      {fichaEmEdicao && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-5xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5 my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Ficha de Avaliação de Desempenho (Modelo Angolano) · {fichaEmEdicao.anoLectivo}
                </p>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {fichaEmEdicao.funcionarioNome} · {fichaEmEdicao.cargo}
                </h3>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Nota Ponderada Final</p>
                  <p className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {fichaEmEdicao.pontuacaoFinal20.toFixed(1)}/20 ({fichaEmEdicao.pontuacaoFinal5.toFixed(2)}/5) ·{' '}
                    {fichaEmEdicao.classificacaoQualitativa}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFichaEmEdicao(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Resumo Automático (Assiduidade & Visitas) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Assiduidade Registada</p>
                <p className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {fichaEmEdicao.assiduidadeResumo.taxaAssiduidade}% ({fichaEmEdicao.assiduidadeResumo.presencas} presenças ·{' '}
                  {fichaEmEdicao.assiduidadeResumo.faltasInjustificadas} FI)
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Visitas de Supervisão</p>
                <p className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {fichaEmEdicao.visitasResumo.totalVisitas} visita(s) ·{' '}
                  {fichaEmEdicao.visitasResumo.pontosPositivosConsolidados.length} positivos /{' '}
                  {fichaEmEdicao.visitasResumo.pontosNegativosConsolidados.length} a melhorar
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Período / Comissão
                </label>
                <input
                  type="text"
                  value={fichaEmEdicao.periodoAvaliacao}
                  onChange={e => setFichaEmEdicao({ ...fichaEmEdicao, periodoAvaliacao: e.target.value })}
                  className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Grelha Editável de Critérios */}
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                    <th className="py-2.5 px-3 font-bold">Critério &amp; Indicador</th>
                    <th className="py-2.5 px-2 font-bold w-20 text-center">Peso %</th>
                    <th className="py-2.5 px-2 font-bold w-24 text-center">Escala 1–5</th>
                    <th className="py-2.5 px-2 font-bold w-24 text-center">Escala 0–20</th>
                    <th className="py-2.5 px-3 font-bold">Evidências / Fundamentação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {fichaEmEdicao.criterios.map((c, idx) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {c.codigo}. {c.dimensao}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{c.indicador}</p>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={c.pesoPercentual}
                          onChange={e => atualizarCriterioFicha(idx, 'pesoPercentual', e.target.value)}
                          className="w-16 p-1.5 text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums font-bold text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          min={1}
                          max={5}
                          step={0.25}
                          value={c.notaEscala5}
                          onChange={e => atualizarCriterioFicha(idx, 'notaEscala5', e.target.value)}
                          className="w-16 p-1.5 text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums font-bold text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={20}
                          step={0.5}
                          value={c.notaEscala20}
                          onChange={e => atualizarCriterioFicha(idx, 'notaEscala20', e.target.value)}
                          className="w-16 p-1.5 text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums font-bold text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={c.evidenciasAutomaticas || ''}
                          onChange={e => atualizarCriterioFicha(idx, 'evidenciasAutomaticas', e.target.value)}
                          className="w-full p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Textos Qualitativos e Pareceres */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                  Pontos Positivos / Fortes Observados
                </label>
                <textarea
                  rows={3}
                  value={fichaEmEdicao.pontosFortes}
                  onChange={e => setFichaEmEdicao({ ...fichaEmEdicao, pontosFortes: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-amber-800 dark:text-amber-300 mb-1">
                  Pontos Negativos / Aspetos a Melhorar
                </label>
                <textarea
                  rows={3}
                  value={fichaEmEdicao.aspetosMelhorar}
                  onChange={e => setFichaEmEdicao({ ...fichaEmEdicao, aspetosMelhorar: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Recomendações da Comissão de Avaliação
                </label>
                <textarea
                  rows={2}
                  value={fichaEmEdicao.recomendacoesComissao}
                  onChange={e => setFichaEmEdicao({ ...fichaEmEdicao, recomendacoesComissao: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Parecer do Subdiretor Pedagógico
                </label>
                <textarea
                  rows={2}
                  value={fichaEmEdicao.parecerSubdiretorPedagogico}
                  onChange={e => setFichaEmEdicao({ ...fichaEmEdicao, parecerSubdiretorPedagogico: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setFichaEmEdicao(null)}
                className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Fechar sem Guardar
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => salvarFichaEmEdicao('Rascunho')}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white font-bold cursor-pointer"
                >
                  Guardar Rascunho
                </button>
                <button
                  type="button"
                  onClick={() => salvarFichaEmEdicao('Revisao_Comissao')}
                  className="px-4 py-2 rounded-xl bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Submeter à Comissão
                </button>
                {ehSubPedagogico && (
                  <button
                    type="button"
                    onClick={() => salvarFichaEmEdicao('Homologada')}
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Homologar Ficha</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/*ÁREA OFFSCREEN A4 PARA PDF/IMPRESSÃO: ATA DE COMISSÃO */}
      {/* =================================================================== */}
      {reuniaoParaPdf && (
        <div
          id="ata-comissao-a4-pdf"
          data-doc-root="true"
          style={{ position: 'fixed', left: '-10000px', top: 0, width: '794px' }}
          className="bg-white p-10 text-black font-serif space-y-4"
        >
          <div className="text-center space-y-1 border-b-2 border-black pb-3">
            <div className="flex justify-center mb-1">
              <InsigniaAngola size={54} />
            </div>
            <p className="text-xs font-black uppercase tracking-widest">REPÚBLICA DE ANGOLA</p>
            <p className="text-[11px] font-bold uppercase">
              {escola.governoProvincial || 'GOVERNO PROVINCIAL'} · {escola.gabineteEducacao || 'MINISTÉRIO DA EDUCAÇÃO'}
            </p>
            <h2 className="text-base font-black uppercase">{escola.nomeOficial}</h2>
          </div>

          <div className="text-center py-1">
            <h3 className="text-sm font-black uppercase">
              ATA DE REUNIÃO · {reuniaoParaPdf.comissaoNome}
            </h3>
            <p className="text-xs font-bold">{reuniaoParaPdf.titulo}</p>
          </div>

          <p className="text-xs text-justify leading-relaxed">
            Aos {formatarDataAngolana(reuniaoParaPdf.data, 'extenso')}, pelas {reuniaoParaPdf.hora}, reuniu-se em sessão{' '}
            {reuniaoParaPdf.tipo} a <strong>{reuniaoParaPdf.comissaoNome}</strong>, em{' '}
            <strong>{reuniaoParaPdf.local}</strong>, referente ao ano letivo {reuniaoParaPdf.anoLectivo}.
          </p>

          {reuniaoParaPdf.participantesNomes?.length > 0 && (
            <div className="text-xs space-y-1">
              <p className="font-bold uppercase">Participantes:</p>
              <p>{reuniaoParaPdf.participantesNomes.join(', ')}</p>
            </div>
          )}

          {reuniaoParaPdf.ordemDoDia?.length > 0 && (
            <div className="text-xs space-y-1">
              <p className="font-bold uppercase">Ordem de Trabalhos:</p>
              <ul className="list-disc pl-5 space-y-0.5">
                {reuniaoParaPdf.ordemDoDia.map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            </div>
          )}

          {reuniaoParaPdf.sinteseActa && (
            <div className="text-xs space-y-1">
              <p className="font-bold uppercase">Síntese da Sessão:</p>
              <p className="text-justify whitespace-pre-line">{reuniaoParaPdf.sinteseActa}</p>
            </div>
          )}

          {reuniaoParaPdf.deliberacoes && reuniaoParaPdf.deliberacoes.length > 0 && (
            <div className="text-xs space-y-1">
              <p className="font-bold uppercase">Deliberações:</p>
              <ol className="list-decimal pl-5 space-y-0.5">
                {reuniaoParaPdf.deliberacoes.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ol>
            </div>
          )}

          <p className="text-center font-bold text-xs pt-4">
            {cidadeComDataCentralizada}, aos {formatarDataAngolana(reuniaoParaPdf.data, 'extenso')}.
          </p>

          <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
            <div>
              <p className="font-bold uppercase">O Presidente da Comissão</p>
              <div className="h-10" />
              <div className="w-52 border-b border-black mx-auto my-1" />
              <p>{reuniaoParaPdf.criadoPorNome}</p>
            </div>
            <div>
              <p className="font-bold uppercase">Visto da Direção da Escola</p>
              <div className="h-10" />
              <div className="w-52 border-b border-black mx-auto my-1" />
              <p>{escola.diretorGeralNome || 'Direção Geral'}</p>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ÁREA OFFSCREEN A4: RELATÓRIO DE VISITA DE SUPERVISÃO */}
      {/* =================================================================== */}
      {visitaParaPdf && (
        <div
          id="visita-supervisao-a4-pdf"
          data-doc-root="true"
          style={{ position: 'fixed', left: '-10000px', top: 0, width: '794px' }}
          className="bg-white p-10 text-black font-serif space-y-4"
        >
          <div className="text-center space-y-1 border-b-2 border-black pb-3">
            <div className="flex justify-center mb-1">
              <InsigniaAngola size={54} />
            </div>
            <p className="text-xs font-black uppercase tracking-widest">REPÚBLICA DE ANGOLA</p>
            <p className="text-[11px] font-bold uppercase">
              {escola.governoProvincial || 'GOVERNO PROVINCIAL'} · {escola.gabineteEducacao || 'MINISTÉRIO DA EDUCAÇÃO'}
            </p>
            <h2 className="text-base font-black uppercase">{escola.nomeOficial}</h2>
          </div>

          <div className="text-center py-1">
            <h3 className="text-sm font-black uppercase">
              FICHA DE VISITA DE SUPERVISÃO E APOIO TÉCNICO-PEDAGÓGICO
            </h3>
            <p className="text-xs">{TIPOS_VISITA_LABELS[visitaParaPdf.tipoApoio]}</p>
          </div>

          <table className="w-full border-collapse border border-black text-xs">
            <tbody>
              <tr>
                <td className="border border-black p-2 font-bold w-1/3">Funcionário Supervisionado</td>
                <td className="border border-black p-2">
                  {visitaParaPdf.avaliadoNome} ({visitaParaPdf.avaliadoCargo})
                </td>
              </tr>
              <tr>
                <td className="border border-black p-2 font-bold">Supervisor / Comissão</td>
                <td className="border border-black p-2">
                  {visitaParaPdf.supervisorNome}
                  {visitaParaPdf.comissaoNome ? ` · ${visitaParaPdf.comissaoNome}` : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black p-2 font-bold">Turma / Disciplina / Setor</td>
                <td className="border border-black p-2">
                  {[visitaParaPdf.turmaNome, visitaParaPdf.disciplinaNome].filter(Boolean).join(' · ') || 'Geral'}
                </td>
              </tr>
              <tr>
                <td className="border border-black p-2 font-bold">Objetivos da Visita</td>
                <td className="border border-black p-2">{visitaParaPdf.objetivosVisita}</td>
              </tr>
            </tbody>
          </table>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="border border-black p-3 space-y-1">
              <p className="font-bold uppercase">Pontos Positivos Constatados</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {visitaParaPdf.pontosPositivos.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
            <div className="border border-black p-3 space-y-1">
              <p className="font-bold uppercase">Pontos Negativos / A Melhorar</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {visitaParaPdf.pontosNegativos.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          </div>

          {visitaParaPdf.recomendacoesApoio && (
            <div className="border border-black p-3 text-xs space-y-1">
              <p className="font-bold uppercase">Recomendações de Apoio Técnico-Pedagógico</p>
              <p>{visitaParaPdf.recomendacoesApoio}</p>
            </div>
          )}

          <p className="text-center font-bold text-xs pt-4">
            {cidadeComDataCentralizada}, aos {formatarDataAngolana(visitaParaPdf.dataVisita, 'extenso')}.
          </p>

          <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
            <div>
              <p className="font-bold uppercase">O Supervisor / Comissão</p>
              <div className="h-10" />
              <div className="w-52 border-b border-black mx-auto my-1" />
              <p>{visitaParaPdf.supervisorNome}</p>
            </div>
            <div>
              <p className="font-bold uppercase">O Funcionário Supervisionado</p>
              <div className="h-10" />
              <div className="w-52 border-b border-black mx-auto my-1" />
              <p>{visitaParaPdf.avaliadoNome}</p>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ÁREA OFFSCREEN A4: FICHA OFICIAL DE AVALIAÇÃO DE DESEMPENHO ANGOLA */}
      {/* =================================================================== */}
      {fichaParaPdf && (
        <div
          id="ficha-desempenho-angola-a4-pdf"
          data-doc-root="true"
          style={{ position: 'fixed', left: '-10000px', top: 0, width: '794px' }}
          className="bg-white p-8 text-black font-serif space-y-3"
        >
          <div className="text-center space-y-0.5 border-b-2 border-black pb-2">
            <div className="flex justify-center mb-1">
              <InsigniaAngola size={48} />
            </div>
            <p className="text-[11px] font-black uppercase tracking-widest">REPÚBLICA DE ANGOLA</p>
            <p className="text-[10px] font-bold uppercase">
              {escola.governoProvincial || 'GOVERNO PROVINCIAL'} · {escola.gabineteEducacao || 'MINISTÉRIO DA EDUCAÇÃO'}
            </p>
            <h2 className="text-sm font-black uppercase">{escola.nomeOficial}</h2>
          </div>

          <div className="text-center py-1">
            <h3 className="text-xs font-black uppercase tracking-wide">
              FICHA INDIVIDUAL DE AVALIAÇÃO DE DESEMPENHO — {fichaParaPdf.periodoAvaliacao}
            </h3>
            <p className="text-[10px]">Ano Letivo {fichaParaPdf.anoLectivo}</p>
          </div>

          <table className="w-full border-collapse border border-black text-[10px]">
            <tbody>
              <tr>
                <td className="border border-black p-1.5 font-bold bg-gray-100 w-1/4">Nome Completo</td>
                <td className="border border-black p-1.5 w-1/3">{fichaParaPdf.funcionarioNome}</td>
                <td className="border border-black p-1.5 font-bold bg-gray-100 w-1/6">N.º Agente</td>
                <td className="border border-black p-1.5">{fichaParaPdf.numeroAgente || '—'}</td>
              </tr>
              <tr>
                <td className="border border-black p-1.5 font-bold bg-gray-100">Cargo / Função</td>
                <td className="border border-black p-1.5">{fichaParaPdf.cargo}</td>
                <td className="border border-black p-1.5 font-bold bg-gray-100">Grupo</td>
                <td className="border border-black p-1.5">
                  {fichaParaPdf.departamentoOuGrupo === 'Docente' ? 'Pessoal Docente' : 'Pessoal Administrativo'}
                </td>
              </tr>
              <tr>
                <td className="border border-black p-1.5 font-bold bg-gray-100">Assiduidade Anual</td>
                <td className="border border-black p-1.5" colSpan={3}>
                  Taxa: <strong>{fichaParaPdf.assiduidadeResumo.taxaAssiduidade}%</strong> · Presenças:{' '}
                  {fichaParaPdf.assiduidadeResumo.presencas} · Faltas Justificadas:{' '}
                  {fichaParaPdf.assiduidadeResumo.faltasJustificadas} · Faltas Injustificadas:{' '}
                  {fichaParaPdf.assiduidadeResumo.faltasInjustificadas} · Visitas de Supervisão:{' '}
                  {fichaParaPdf.visitasResumo.totalVisitas}
                </td>
              </tr>
            </tbody>
          </table>

          <table className="w-full border-collapse border border-black text-[10px]">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-black p-1.5 text-left">Critério de Avaliação</th>
                <th className="border border-black p-1.5 text-center w-14">Peso</th>
                <th className="border border-black p-1.5 text-center w-16">Nota (1-5)</th>
                <th className="border border-black p-1.5 text-center w-16">Nota (0-20)</th>
                <th className="border border-black p-1.5 text-left">Evidências</th>
              </tr>
            </thead>
            <tbody>
              {fichaParaPdf.criterios.map(c => (
                <tr key={c.id}>
                  <td className="border border-black p-1.5">
                    <strong>
                      {c.codigo}. {c.dimensao}
                    </strong>
                    <div className="text-[9px]">{c.indicador}</div>
                  </td>
                  <td className="border border-black p-1.5 text-center">{c.pesoPercentual}%</td>
                  <td className="border border-black p-1.5 text-center font-bold">{c.notaEscala5}</td>
                  <td className="border border-black p-1.5 text-center font-bold">{c.notaEscala20}</td>
                  <td className="border border-black p-1.5 text-[9px]">{c.evidenciasAutomaticas || '—'}</td>
                </tr>
              ))}
              <tr className="bg-gray-100 font-bold">
                <td className="border border-black p-1.5" colSpan={2}>
                  CLASSIFICAÇÃO FINAL PONDERADA
                </td>
                <td className="border border-black p-1.5 text-center">{fichaParaPdf.pontuacaoFinal5.toFixed(2)} / 5</td>
                <td className="border border-black p-1.5 text-center">{fichaParaPdf.pontuacaoFinal20.toFixed(1)} / 20</td>
                <td className="border border-black p-1.5 uppercase">{fichaParaPdf.classificacaoQualitativa}</td>
              </tr>
            </tbody>
          </table>

          <div className="grid grid-cols-2 gap-3 text-[10px]">
            <div className="border border-black p-2">
              <p className="font-bold uppercase mb-0.5">Pontos Positivos / Fortes</p>
              <p className="whitespace-pre-line">{fichaParaPdf.pontosFortes}</p>
            </div>
            <div className="border border-black p-2">
              <p className="font-bold uppercase mb-0.5">Pontos Negativos / Aspetos a Melhorar</p>
              <p className="whitespace-pre-line">{fichaParaPdf.aspetosMelhorar}</p>
            </div>
          </div>

          <div className="border border-black p-2 text-[10px] space-y-1">
            <p>
              <strong>Recomendações da Comissão:</strong> {fichaParaPdf.recomendacoesComissao || '—'}
            </p>
            <p>
              <strong>Parecer do Subdiretor Pedagógico:</strong> {fichaParaPdf.parecerSubdiretorPedagogico || '—'}
            </p>
          </div>

          <p className="text-center font-bold text-xs pt-2">
            {cidadeComDataCentralizada}, aos{' '}
            {formatarDataAngolana(
              fichaParaPdf.homologadoEm || fichaParaPdf.avaliadoEm || new Date().toISOString().split('T')[0],
              'extenso'
            )}
            .
          </p>

          <div className="grid grid-cols-3 gap-4 pt-6 text-center text-[10px]">
            <div>
              <p className="font-bold uppercase">O Funcionário Avaliado</p>
              <div className="h-8" />
              <div className="border-b border-black my-1" />
              <p>{fichaParaPdf.funcionarioNome}</p>
            </div>
            <div>
              <p className="font-bold uppercase">Subdiretor Pedagógico / Comissão</p>
              <div className="h-8" />
              <div className="border-b border-black my-1" />
              <p>{escola.subdiretorPedagogicoNome || fichaParaPdf.avaliadoPorNome || 'Subdirecção Pedagógica'}</p>
            </div>
            <div>
              <p className="font-bold uppercase">Homologação (Diretor Geral)</p>
              <div className="h-8" />
              <div className="border-b border-black my-1" />
              <p>{fichaParaPdf.homologadoPorDiretorNome || escola.diretorGeralNome || 'Direcção Geral'}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
