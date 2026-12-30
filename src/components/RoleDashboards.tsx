import React, { useMemo, useState } from 'react';
import {
  Users,
  GraduationCap,
  Award,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  BarChart3,
  Activity,
  FileText,
  UserCheck,
  Calendar,
  Bell,
  ShieldCheck,
  CreditCard,
  BookOpen,
  Database,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Wallet,
  PlusCircle,
  Boxes,
  Library,
  LifeBuoy,
  Server,
  UserCog,
  FileCheck2,
  ClipboardList,
  Send,
  CalendarCheck,
  Sparkles,
  CalendarDays,
  PackageCheck,
  ArrowDownCircle,
  ArrowUpCircle
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  ComposedChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import {
  Escola,
  Aluno,
  Funcionario,
  Turma,
  NotaTrimestralConsolidada,
  MensagemInterna,
  ReciboPagamento,
  AtribuicaoDocente,
  ConfiguracaoSistema,
  SessaoAtivaUsuario
} from '../types';
import { dbService } from '../services/storage';
import { InsigniaAngola } from '../constants/insignia';
import { StudentRankingSection } from './StudentRankingSection';
import { SchoolTrimesterProgressionChart } from './SchoolTrimesterProgressionChart';
import {
  calcularEstatisticasDisciplinaPauta,
  normalizarNomeDisc,
  obterInformacaoEscala,
  toNotaNumber
} from '../services/macEngine';
import {
  calcularEvolucaoFinanceiraMensal,
  calcularDividaRealPropinas,
  normalizarMovimentosReceita
} from '../utils/financialAnalytics';
import { CORES_AVALIACAO, GradeLaunchStatusSection } from './GradeLaunchWaveCard';

export interface DesempenhoDisciplinaDash {
  disciplinaId: string;
  disciplina: string;
  nomeCompleto: string;
  media: number;
  positivas: number;
  negativas: number;
  totalNotas: number;
  escala: number;
  limiar: number;
  taxaAprovacao: number;
}

export interface ResumoAssiduidadeDash {
  totalRegistos: number;
  presentesTotal: number;
  justificadasTotal: number;
  injustificadasTotal: number;
  presentesHoje: number;
  faltasHoje: number;
  registosHoje: number;
  taxaPresencaGeral: number;
  pctJustificadasGeral: number;
  pctInjustificadasGeral: number;
  turmasComChamadaHoje: number;
}

export interface DadoAssiduidadeTurmaDash {
  turma: string;
  nomeCompleto: string;
  Presenças: number;
  Justificadas: number;
  Injustificadas: number;
  totalPresentes: number;
  totalFaltas: number;
}

export interface SharedRoleDashboardProps {
  escola: Escola;
  currentUser: Funcionario;
  alunos: Aluno[];
  funcionarios: Funcionario[];
  turmas: Turma[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  atribuicoes: AtribuicaoDocente[];
  mensagens: MensagemInterna[];
  recibos: ReciboPagamento[];
  configSistema: ConfiguracaoSistema;
  professoresEscola: Funcionario[];
  alunosComNotaCount: number;
  taxaAprovacaoEscola: number;
  dadosDesempenhoDisciplinas: DesempenhoDisciplinaDash[];
  melhoresDisciplinas: DesempenhoDisciplinaDash[];
  pioresDisciplinas: DesempenhoDisciplinaDash[];
  dadosAssiduidade: DadoAssiduidadeTurmaDash[];
  resumoAssiduidadeAlunos: ResumoAssiduidadeDash;
  alunosEmRiscoCount: number;
  usuariosOnline: SessaoAtivaUsuario[];
  usuarios24Horas: SessaoAtivaUsuario[];
  statusBanco: {
    tamanhoFormatado: string;
    totalRegistos: number;
  };
  onNavigate: (tab: any) => void;
  onOpenUsuariosModal: () => void;
  onEnviarLembreteNotas: () => void;
}

const isClassePrimaria = (classeStr?: string): boolean => {
  const norm = (classeStr || '').trim().toLowerCase();
  return (
    norm.includes('inicia') ||
    ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª', '1a', '2a', '3a', '4a', '5a', '6a', '1', '2', '3', '4', '5', '6'].includes(norm)
  );
};

const getDiaSemanaAtualPt = (): string => {
  const mapa = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  return mapa[new Date().getDay()] || 'Segunda-feira';
};

const RoleHeaderCard: React.FC<{
  badge: string;
  badgeClass: string;
  title: string;
  subtitle: string;
  configSistema: ConfiguracaoSistema;
  escola: Escola;
  actions: React.ReactNode;
}> = ({ badge, badgeClass, title, subtitle, configSistema, escola, actions }) => {
  const [uiDesignMode, setUiDesignMode] = React.useState<'classico' | 'moderno_hub'>(() => dbService.getUiDesignMode());
  const [hubCorDestaque, setHubCorDestaque] = React.useState<string>(() => dbService.getHubCorDestaque());

  React.useEffect(() => {
    const sync = () => {
      setUiDesignMode(dbService.getUiDesignMode());
      setHubCorDestaque(dbService.getHubCorDestaque());
    };
    window.addEventListener('sge_ui_design_changed', sync);
    window.addEventListener('sge_configuracao_sistema_atualizada', sync);
    return () => {
      window.removeEventListener('sge_ui_design_changed', sync);
      window.removeEventListener('sge_configuracao_sistema_atualizada', sync);
    };
  }, []);

  const isHub = uiDesignMode === 'moderno_hub';

  return (
    <div
      style={isHub ? { borderTop: `3px solid ${hubCorDestaque}` } : undefined}
      className={`border rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
        isHub
          ? 'bg-white dark:bg-[#0f172a] border-slate-200/80 dark:border-slate-800'
          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="flex items-start sm:items-center space-x-3.5 min-w-0">
        <div
          style={isHub ? { borderColor: `${hubCorDestaque}55` } : undefined}
          className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center"
        >
          <InsigniaAngola
            size={44}
            customUrl={configSistema.insigniaNacionalUrl}
            className="object-contain"
          />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              style={isHub ? { backgroundColor: `${hubCorDestaque}18`, color: hubCorDestaque, borderColor: `${hubCorDestaque}45` } : undefined}
              className={`px-2.5 py-0.5 text-[11px] font-bold rounded-md border ${isHub ? '' : badgeClass}`}
            >
              {badge}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold truncate">
              {escola.nomeOficial} · {escola.anoLectivoActivo || 'Sem Ano'}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-950 dark:text-white tracking-tight mt-1 truncate">
            {title}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">{subtitle}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
    </div>
  );
};

const RecentNoticesCard: React.FC<{
  mensagens: MensagemInterna[];
  onNavigateComunicacao: () => void;
  titulo?: string;
}> = ({ mensagens, onNavigateComunicacao, titulo = 'Comunicados & Avisos Recentes' }) => (
  <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
    <div className="flex items-center justify-between mb-3">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
        <Bell className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
        <span>{titulo}</span>
      </h3>
      <button
        type="button"
        onClick={onNavigateComunicacao}
        className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
      >
        Ver todos →
      </button>
    </div>
    {mensagens.length === 0 ? (
      <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
        Nenhum comunicado registado recentemente.
      </div>
    ) : (
      <div className="space-y-2 text-xs">
        {mensagens.slice(0, 3).map((m) => (
          <div key={m.id} className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{m.titulo || m.assunto || 'Aviso Institucional'}</span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono shrink-0">{(m.dataHora || m.criadaEm || '').slice(0, 16)}</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">{m.conteudo}</p>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-semibold">
              {m.remetenteNome} ({m.remetentePapel})
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);

interface WavePoint {
  k: string;
  a: number;
  b: number;
}

const buildWaveSeries = (primaryRaw: number, secondaryRaw: number, phase = 0): WavePoint[] => {
  const clamp = (v: number) => Math.min(92, Math.max(12, Math.round(v)));
  const aBase = clamp(primaryRaw > 0 ? primaryRaw : 24 + (phase % 3) * 6);
  const bBase = clamp(secondaryRaw > 0 ? secondaryRaw : 14 + ((phase + 1) % 3) * 5);
  const ampA = Math.max(7, Math.min(18, Math.round(aBase * 0.22)));
  const ampB = Math.max(6, Math.min(16, Math.round(bBase * 0.24)));
  const p = (phase % 4) * 2;
  return [
    { k: '1', a: clamp(aBase - ampA + p), b: clamp(bBase - Math.round(ampB * 0.6)) },
    { k: '2', a: clamp(aBase + Math.round(ampA * 0.75) - Math.round(p / 2)), b: clamp(bBase + ampB) },
    { k: '3', a: clamp(aBase - Math.round(ampA * 0.45)), b: clamp(bBase - ampB + p) },
    { k: '4', a: clamp(aBase + ampA), b: clamp(bBase + Math.round(ampB * 0.55)) }
  ];
};

export const pctRatio = (part: number, total: number, fallback = 0): number =>
  total > 0 ? Math.min(100, Math.max(0, Math.round((part / total) * 100))) : fallback;

export const WaveKpiCard: React.FC<{
  gradId: string;
  primColor: string;
  secColor: string;
  borderClass?: string;
  primaryPct: number;
  secondaryPct: number;
  phase?: number;
  children: React.ReactNode;
}> = ({
  gradId,
  primColor,
  secColor,
  borderClass = 'border-slate-200 dark:border-slate-800',
  primaryPct,
  secondaryPct,
  phase = 0,
  children
}) => {
  const serie = useMemo(
    () => buildWaveSeries(primaryPct, secondaryPct, phase),
    [primaryPct, secondaryPct, phase]
  );
  const gA = `${gradId}_a`;
  const gB = `${gradId}_b`;

  return (
    <div className={`relative overflow-hidden bg-white dark:bg-slate-900 p-4 rounded-xl border ${borderClass} shadow-2xs`}>
      <div
        className="absolute inset-x-0 bottom-0 h-[72%] pointer-events-none select-none opacity-30 dark:opacity-25"
        aria-hidden="true"
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={serie} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={gA} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={primColor} stopOpacity={0.75} />
                <stop offset="95%" stopColor={primColor} stopOpacity={0.04} />
              </linearGradient>
              <linearGradient id={gB} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={secColor} stopOpacity={0.62} />
                <stop offset="95%" stopColor={secColor} stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <YAxis hide domain={[0, 100]} />
            <Area
              type="monotone"
              dataKey="a"
              stroke={primColor}
              strokeWidth={1.75}
              fill={`url(#${gA})`}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="b"
              stroke={secColor}
              strokeWidth={1.5}
              fill={`url(#${gB})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
};

/* =========================================================================
   1. SUBDIRETOR PEDAGÓGICO / COORDENADOR PEDAGÓGICO (SEM BLOCO FINANCEIRO)
   ========================================================================= */
export const SubdiretorPedagogicoDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  currentUser,
  alunos,
  turmas,
  notasConsolidadas,
  atribuicoes,
  mensagens,
  configSistema,
  professoresEscola,
  alunosComNotaCount,
  taxaAprovacaoEscola,
  dadosDesempenhoDisciplinas,
  melhoresDisciplinas,
  pioresDisciplinas,
  dadosAssiduidade,
  resumoAssiduidadeAlunos,
  alunosEmRiscoCount,
  onNavigate,
  onEnviarLembreteNotas
}) => {
  const visibilidadeUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola),
    [currentUser, escola]
  );
  const podeVerModulo = (tabId: string) =>
    visibilidadeUsuario.irrestrito || !visibilidadeUsuario.modulosBloqueados.has(tabId);

  const solicitacoesPendentes = useMemo(
    () => dbService.getSolicitacoesNota(escola.id, escola.anoLectivoActivo).filter(s => s.estado === 'Pendente'),
    [escola.id, escola.anoLectivoActivo]
  );

  const anoActivo = escola.anoLectivoActivo || '';
  const alunosAno = anoActivo
    ? alunos.filter(a => (a.anoLectivo || a.anoMatricula || '') === anoActivo)
    : alunos;

  const dadosCalculoProgresso = useMemo(
    () => ({
      avaliacoes: dbService.getAvaliacoes(escola.id, anoActivo),
      notasEstudantes: dbService.getNotas(escola.id, anoActivo),
      regrasMAC: dbService.obterRegrasMAC(),
      horariosProvas: dbService.getHorariosProvas(escola.id, anoActivo)
    }),
    [escola.id, anoActivo, notasConsolidadas]
  );

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge={currentUser.cargo || 'Subdireção Pedagógica'}
        badgeClass="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800"
        title={`Coordenação Pedagógica · ${escola.nomeOficial}`}
        subtitle={`Supervisão curricular, lançamento MAC, fecho de pautas (${escola.trimestreActivo}º Trimestre) e rendimento discente.`}
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            {podeVerModulo('coordenacao') && (
              <button
                type="button"
                onClick={() => onNavigate('coordenacao')}
                className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Award className="h-4 w-4 shrink-0" />
                <span>Coordenação MAC</span>
              </button>
            )}
            {podeVerModulo('pautas') && (
              <button
                type="button"
                onClick={() => onNavigate('pautas')}
                className="px-3.5 py-2 text-xs font-bold text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>Pautas Trimestrais</span>
              </button>
            )}
            {podeVerModulo('presencas') && (
              <button
                type="button"
                onClick={() => onNavigate('presencas')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ClipboardList className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Presenças</span>
              </button>
            )}
            {podeVerModulo('horarios') && (
              <button
                type="button"
                onClick={() => onNavigate('horarios')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Horários</span>
              </button>
            )}
            {podeVerModulo('plano_atividades') && (
              <button
                type="button"
                onClick={() => onNavigate('plano_atividades')}
                className="px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarCheck className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>Plano de Atividades</span>
              </button>
            )}
          </>
        }
      />

      {/* PRIORIDADE 1: Solicitações Pendentes de Alteração de Notas */}
      {solicitacoesPendentes.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start space-x-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-xs font-black text-amber-950 dark:text-amber-200 uppercase tracking-wide">
                {solicitacoesPendentes.length} Pedido(s) de Alteração de Nota Pendente(s)
              </h3>
              <p className="text-xs text-amber-900 dark:text-amber-300 mt-0.5">
                Último pedido: {solicitacoesPendentes[0].professorNome} solicitou ajuste em {solicitacoesPendentes[0].disciplinaNome} ({solicitacoesPendentes[0].turmaNome}) para {solicitacoesPendentes[0].alunoNome}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('coordenacao')}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Deliberar Pedidos →
          </button>
        </div>
      )}

      {/* PRIORIDADE 2: 4 KPIs Pedagógicos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <WaveKpiCard
          gradId="sp_efetivo"
          primColor="#4f46e5"
          secColor="#3b82f6"
          borderClass="border-indigo-200/75 dark:border-indigo-800/60"
          primaryPct={pctRatio(alunosAno.filter(a => a.estado === 'Ativo').length, alunosAno.length, 48)}
          secondaryPct={pctRatio(alunosAno.filter(a => a.estado === 'Desistente').length, alunosAno.length, 16)}
          phase={0}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Efetivo Discente</span>
            <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-slate-950 dark:text-white tabular-nums">{alunosAno.length}</span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{turmas.length} turmas</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {alunosAno.filter(a => a.estado === 'Ativo').length} ativos · {alunosAno.filter(a => a.estado === 'Desistente').length} desistentes
          </div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="sp_aprov"
          primColor="#10b981"
          secColor="#14b8a6"
          borderClass="border-emerald-200/75 dark:border-emerald-800/60"
          primaryPct={alunosComNotaCount > 0 ? taxaAprovacaoEscola : 40}
          secondaryPct={alunosComNotaCount > 0 ? Math.max(8, 100 - taxaAprovacaoEscola) : 20}
          phase={1}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Taxa de Aproveitamento</span>
            <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
              {alunosComNotaCount > 0 ? `${taxaAprovacaoEscola}%` : '—'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">positivos</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {alunosComNotaCount} aluno(s) com notas avaliadas
          </div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="sp_assid"
          primColor="#0d9488"
          secColor="#06b6d4"
          borderClass="border-teal-200/75 dark:border-teal-800/60"
          primaryPct={resumoAssiduidadeAlunos.totalRegistos > 0 ? resumoAssiduidadeAlunos.taxaPresencaGeral : 45}
          secondaryPct={resumoAssiduidadeAlunos.totalRegistos > 0 ? resumoAssiduidadeAlunos.pctInjustificadasGeral + resumoAssiduidadeAlunos.pctJustificadasGeral : 18}
          phase={2}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Assiduidade Discente</span>
            <Calendar className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-teal-700 dark:text-teal-400 tabular-nums">
              {resumoAssiduidadeAlunos.totalRegistos > 0 ? `${resumoAssiduidadeAlunos.taxaPresencaGeral}%` : '—'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              {resumoAssiduidadeAlunos.turmasComChamadaHoje} turma(s) hoje
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">
              {resumoAssiduidadeAlunos.injustificadasTotal + resumoAssiduidadeAlunos.justificadasTotal} faltas registadas
            </span>
            <button type="button" onClick={() => onNavigate('presencas')} className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer">
              Mapa →
            </button>
          </div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="sp_docentes"
          primColor="#7c3aed"
          secColor="#f43f5e"
          borderClass="border-violet-200/75 dark:border-violet-800/60"
          primaryPct={Math.min(88, Math.max(24, professoresEscola.length * 6))}
          secondaryPct={pctRatio(alunosEmRiscoCount, Math.max(alunosAno.length, 1), 18)}
          phase={3}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Corpo Docente & Risco</span>
            <UserCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-slate-950 dark:text-white tabular-nums">{professoresEscola.length}</span>
            <span className="text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">{alunosEmRiscoCount} em alerta</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>{solicitacoesPendentes.length} pedido(s) nota</span>
            <button type="button" onClick={() => onNavigate('professores')} className="text-blue-700 dark:text-blue-400 font-bold hover:underline cursor-pointer">
              Docentes →
            </button>
          </div>
        </WaveKpiCard>
      </div>

      {/* PRIORIDADE 3: Estado de Cumprimento do Lançamento de Notas por Professor */}
      <GradeLaunchStatusSection
        escola={escola}
        professoresEscola={professoresEscola}
        atribuicoes={atribuicoes}
        alunos={alunos}
        turmas={turmas}
        notasConsolidadas={notasConsolidadas}
        avaliacoes={dadosCalculoProgresso.avaliacoes}
        notasEstudantes={dadosCalculoProgresso.notasEstudantes}
        regrasMAC={dadosCalculoProgresso.regrasMAC}
        horariosProvas={dadosCalculoProgresso.horariosProvas}
        gradPrefix="subped"
        titulo={`Cumprimento de Lançamento de Notas (Trimestre ${escola.trimestreActivo})`}
        onEnviarLembreteNotas={onEnviarLembreteNotas}
        onAbrirAvaliacoes={() => onNavigate('avaliacoes')}
        labelAbrirAvaliacoes="Abrir MAC →"
      />

      {/* PRIORIDADE 4: Disciplinas em Destaque vs Menor Rendimento + Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center space-x-2">
              <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Disciplinas em Destaque</span>
            </h4>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{melhoresDisciplinas.length}</span>
          </div>
          {melhoresDisciplinas.length === 0 ? (
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
              Sem disciplinas com notas consolidadas positivas.
            </div>
          ) : (
            <div className="space-y-2">
              {melhoresDisciplinas.map((disc, idx) => (
                <div key={disc.nomeCompleto} className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/60 text-xs">
                  <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{idx + 1}. {disc.nomeCompleto}</span>
                  <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0 ml-2">{disc.media.toFixed(1)} val. ({disc.taxaAprovacao}%)</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center space-x-2">
              <TrendingDown className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              <span>Disciplinas que Requerem Intervenção</span>
            </h4>
            <span className="text-xs font-bold text-rose-700 dark:text-rose-400 tabular-nums">{pioresDisciplinas.length}</span>
          </div>
          {pioresDisciplinas.length === 0 ? (
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhuma disciplina com rendimento negativo identificada.
            </div>
          ) : (
            <div className="space-y-2">
              {pioresDisciplinas.map((disc, idx) => (
                <div key={disc.nomeCompleto} className="flex items-center justify-between p-2.5 rounded-lg bg-rose-50/50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/60 text-xs">
                  <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{idx + 1}. {disc.nomeCompleto}</span>
                  <span className="font-black text-rose-700 dark:text-rose-400 tabular-nums shrink-0 ml-2">{disc.media.toFixed(1)} val. ({disc.negativas} neg.)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Progressão das Médias da Escola por Trimestre (Ano Letivo Ativo) */}
      <SchoolTrimesterProgressionChart
        escola={escola}
        alunos={alunos}
        turmas={turmas}
        notasConsolidadas={notasConsolidadas}
        onNavigatePautas={() => onNavigate('pautas')}
      />

      {/* PRIORIDADE 5: Performance & Assiduidade Gráficos + Ranking */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <h4 className="text-sm font-black text-slate-900 dark:text-white mb-3 flex items-center space-x-2">
            <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>Médias por Disciplina</span>
          </h4>
          {dadosDesempenhoDisciplinas.length === 0 ? (
            <div className="h-56 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
              Aguardando lançamento de notas.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dadosDesempenhoDisciplinas.slice(0, 8)}>
                  <defs>
                    <linearGradient id="rolePedDiscWave" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="disciplina" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} domain={[0, 20]} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '11px', border: '1px solid #334155' }} />
                  <Area type="monotone" dataKey="media" name="Média" stroke="#4f46e5" strokeWidth={2.5} fill="url(#rolePedDiscWave)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <h4 className="text-sm font-black text-slate-900 dark:text-white mb-3 flex items-center space-x-2">
            <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span>Assiduidade por Turma (%)</span>
          </h4>
          {dadosAssiduidade.length === 0 ? (
            <div className="h-56 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
              Sem chamadas registadas.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dadosAssiduidade}>
                  <XAxis dataKey="turma" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} unit="%" domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '11px', border: '1px solid #334155' }} />
                  <Bar dataKey="Presenças" fill="#10b981" stackId="a" />
                  <Bar dataKey="Justificadas" fill="#f59e0b" stackId="a" />
                  <Bar dataKey="Injustificadas" fill="#ef4444" stackId="a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <StudentRankingSection
        escola={escola}
        alunos={alunos}
        turmas={turmas}
        currentUser={currentUser}
        isDiretorPanel={true}
      />

      <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
    </div>
  );
};

/* =========================================================================
   2. SUBDIRETOR ADMINISTRATIVO (FINANCEIRO & PATRIMÓNIO NO TOPO)
   ========================================================================= */
export const SubdiretorAdministrativoDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  currentUser,
  alunos,
  turmas,
  funcionarios,
  notasConsolidadas,
  atribuicoes,
  professoresEscola,
  mensagens,
  recibos,
  configSistema,
  resumoAssiduidadeAlunos,
  onNavigate
}) => {
  const dadosCalculoProgresso = useMemo(
    () => ({
      avaliacoes: dbService.getAvaliacoes(escola.id, escola.anoLectivoActivo || ''),
      notasEstudantes: dbService.getNotas(escola.id, escola.anoLectivoActivo || ''),
      regrasMAC: dbService.obterRegrasMAC(),
      horariosProvas: dbService.getHorariosProvas(escola.id, escola.anoLectivoActivo || '')
    }),
    [escola.id, escola.anoLectivoActivo, notasConsolidadas]
  );
  const transacoes = useMemo(
    () => dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo),
    [escola.id, escola.anoLectivoActivo]
  );
  const despesas = useMemo(
    () => dbService.getDespesasEscolares(escola.id, escola.anoLectivoActivo),
    [escola.id, escola.anoLectivoActivo]
  );
  const patrimonio = useMemo(
    () => dbService.getPatrimonio(escola.id),
    [escola.id]
  );
  const presencasFuncs = useMemo(
    () => dbService.getPresencas(escola.id, escola.anoLectivoActivo),
    [escola.id, escola.anoLectivoActivo]
  );

  const visibilidadeUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola),
    [currentUser, escola]
  );
  const podeVerModulo = (tabId: string) =>
    visibilidadeUsuario.irrestrito || !visibilidadeUsuario.modulosBloqueados.has(tabId);
  const podeVerPropinas = visibilidadeUsuario.dadosSensiveis.verSituacaoFinanceiraPropinasAlunos;

  const recibosEscola = useMemo(
    () => recibos.filter(r => r.escolaId === escola.id && (!escola.anoLectivoActivo || r.anoLectivo === escola.anoLectivoActivo)),
    [recibos, escola.id, escola.anoLectivoActivo]
  );
  const configFinanceira = useMemo(() => dbService.getConfiguracaoFinanceira(escola.id), [escola.id]);
  const emolumentosCustom = useMemo(() => dbService.getEmolumentosPersonalizados(escola.id), [escola.id]);
  const movimentosReceita = useMemo(() => normalizarMovimentosReceita(transacoes, recibosEscola), [transacoes, recibosEscola]);
  const evolucaoFinanceiraMensal = useMemo(
    () => calcularEvolucaoFinanceiraMensal({ transacoes, recibos: recibosEscola, despesas, anoLectivo: escola.anoLectivoActivo }),
    [transacoes, recibosEscola, despesas, escola.anoLectivoActivo]
  );

  const totalReceitas = movimentosReceita.reduce((acc, t) => acc + t.valorKz, 0);
  const totalDespesas = despesas.reduce((acc, d) => acc + (d.valorKz || 0), 0);
  const saldoCaixa = totalReceitas - totalDespesas;

  const dividaReal = useMemo(
    () =>
      podeVerPropinas
        ? calcularDividaRealPropinas({
            alunos,
            turmas,
            transacoes,
            recibos: recibosEscola,
            configFinanceira,
            emolumentosPersonalizados: emolumentosCustom
          })
        : { alunosDevedores: [], totalEmDividaKz: 0, taxaAdimplencia: 0, totalElegiveis: 0 },
    [podeVerPropinas, alunos, turmas, transacoes, recibosEscola, configFinanceira, emolumentosCustom]
  );
  const alunosDevedores = dividaReal.alunosDevedores;
  const taxaAdimplencia = dividaReal.taxaAdimplencia;

  const bensDanificados = patrimonio.filter(p =>
    ['Danificado', 'Em Reparação', 'Inoperante', 'Para Abate'].includes(p.estadoConservacao)
  ).length;
  const valorPatrimonio = patrimonio.reduce((acc, p) => acc + ((p.valorEstimadoKz || 0) * (p.quantidade || 1)), 0);

  const dadosTurnos = [
    { name: 'Manhã', value: alunos.filter(a => (turmas.find(t => t.id === a.turmaId)?.turno === 'Manhã') || a.periodo === 'Matinal').length, color: '#2563eb' },
    { name: 'Tarde', value: alunos.filter(a => (turmas.find(t => t.id === a.turmaId)?.turno === 'Tarde') || a.periodo === 'Vespertino').length, color: '#10b981' },
    { name: 'Noite', value: alunos.filter(a => (turmas.find(t => t.id === a.turmaId)?.turno === 'Noite') || a.periodo === 'Noturno').length, color: '#f59e0b' }
  ];

  const despesasPorCategoria = useMemo(() => {
    const map: Record<string, number> = {};
    despesas.forEach(d => {
      const cat = d.categoria || 'Outras Despesas';
      map[cat] = (map[cat] || 0) + (d.valorKz || 0);
    });
    return Object.entries(map)
      .map(([categoria, valor]) => ({
        categoria: categoria.length > 16 ? categoria.slice(0, 14) + '..' : categoria,
        valor
      }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 6);
  }, [despesas]);

  const hojeIso = new Date().toISOString().split('T')[0];
  const funcsPresentesHoje = presencasFuncs.filter(p => p.data === hojeIso && p.estado === 'Presente').length;

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge={currentUser.cargo || 'Subdireção Administrativa'}
        badgeClass="bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800"
        title={`Gestão Administrativa, Caixa & Património · ${escola.nomeOficial}`}
        subtitle="Controlo financeiro de propinas e emolumentos, despesas operacionais, inventário patrimonial e assiduidade institucional."
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            {podeVerModulo('pagamentos') && (
              <button
                type="button"
                onClick={() => onNavigate('pagamentos')}
                className="px-3.5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <DollarSign className="h-4 w-4 shrink-0" />
                <span>Pagamentos & Caixa</span>
              </button>
            )}
            {podeVerModulo('relatorios_financeiros') && (
              <button
                type="button"
                onClick={() => onNavigate('relatorios_financeiros')}
                className="px-3.5 py-2 text-xs font-bold text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <TrendingUp className="h-4 w-4 shrink-0" />
                <span>Relatórios Financeiros</span>
              </button>
            )}
            {podeVerModulo('patrimonio') && (
              <button
                type="button"
                onClick={() => onNavigate('patrimonio')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Boxes className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Património</span>
              </button>
            )}
            {podeVerModulo('declaracoes') && (
              <button
                type="button"
                onClick={() => onNavigate('declaracoes')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Declarações</span>
              </button>
            )}
            {podeVerModulo('plano_atividades') && (
              <button
                type="button"
                onClick={() => onNavigate('plano_atividades')}
                className="px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarCheck className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>Plano de Atividades</span>
              </button>
            )}
            {podeVerModulo('estoque_limpeza') && (
              <button
                type="button"
                onClick={() => onNavigate('estoque_limpeza')}
                className="px-3.5 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <PackageCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>Estoque de Limpeza</span>
              </button>
            )}
            {podeVerModulo('mapa_ferias') && (
              <button
                type="button"
                onClick={() => onNavigate('mapa_ferias')}
                className="px-3.5 py-2 text-xs font-bold text-purple-900 dark:text-purple-200 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarDays className="h-4 w-4 text-purple-700 dark:text-purple-400 shrink-0" />
                <span>Mapa de Férias</span>
              </button>
            )}
          </>
        }
      />

      {/* PRIORIDADE 1: 4 Indicadores Financeiros */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <WaveKpiCard
          gradId="sa_receitas"
          primColor="#10b981"
          secColor="#14b8a6"
          borderClass="border-emerald-200/75 dark:border-emerald-800/60"
          primaryPct={pctRatio(totalReceitas, totalReceitas + totalDespesas, 42)}
          secondaryPct={pctRatio(totalDespesas, totalReceitas + totalDespesas, 18)}
          phase={0}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Total Arrecadado</span>
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {totalReceitas.toLocaleString('pt-AO')} Kz
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{movimentosReceita.length} lançamentos confirmados</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="sa_despesas"
          primColor="#f43f5e"
          secColor="#f97316"
          borderClass="border-rose-200/75 dark:border-rose-800/60"
          primaryPct={pctRatio(totalDespesas, totalReceitas + totalDespesas, 32)}
          secondaryPct={pctRatio(totalReceitas, totalReceitas + totalDespesas, 20)}
          phase={1}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Despesas Executadas</span>
            <TrendingDown className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="mt-2 text-xl font-black text-rose-700 dark:text-rose-400 font-mono tabular-nums">
            {totalDespesas.toLocaleString('pt-AO')} Kz
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{despesas.length} lançamentos de despesa</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="sa_saldo"
          primColor="#2563eb"
          secColor="#4f46e5"
          borderClass="border-blue-200/75 dark:border-blue-800/60"
          primaryPct={pctRatio(Math.max(0, saldoCaixa), Math.max(totalReceitas, 1), 50)}
          secondaryPct={pctRatio(totalDespesas, Math.max(totalReceitas, 1), 22)}
          phase={2}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Saldo Líquido em Caixa</span>
            <Wallet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className={`mt-2 text-xl font-black font-mono tabular-nums ${saldoCaixa >= 0 ? 'text-slate-950 dark:text-white' : 'text-rose-700 dark:text-rose-400'}`}>
            {saldoCaixa.toLocaleString('pt-AO')} Kz
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Ano Letivo {escola.anoLectivoActivo}</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="sa_adimplencia"
          primColor="#f59e0b"
          secColor="#f43f5e"
          borderClass="border-amber-200/75 dark:border-amber-800/60"
          primaryPct={podeVerPropinas ? taxaAdimplencia : 36}
          secondaryPct={podeVerPropinas ? pctRatio(alunosDevedores.length, alunos.length, 18) : 18}
          phase={3}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Adimplência de Propinas</span>
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          {podeVerPropinas ? (
            <>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-amber-700 dark:text-amber-400 tabular-nums">{taxaAdimplencia}%</span>
                <span className="text-xs font-semibold text-rose-700 dark:text-rose-400 tabular-nums">{alunosDevedores.length} pendentes</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{alunos.length} estudantes no total</div>
            </>
          ) : (
            <div className="mt-2 text-xs font-bold text-slate-500 dark:text-slate-400">
              Restrito pela Direção Geral
            </div>
          )}
        </WaveKpiCard>
      </div>

      {/* PRIORIDADE 2: Evolução Financeira Mensal Real */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <TrendingUp className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Evolução Financeira Mensal (Receitas vs Despesas)</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Fluxo real registado no ano letivo {escola.anoLectivoActivo || ''}</p>
          </div>
          <button type="button" onClick={() => onNavigate('relatorios_financeiros')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
            Relatório Completo →
          </button>
        </div>
        {evolucaoFinanceiraMensal.length === 0 ? (
          <div className="h-52 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-500 dark:text-slate-400">
            Sem receitas ou despesas registadas neste ano letivo.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={evolucaoFinanceiraMensal}>
                <defs>
                  <linearGradient id="roleAdmRecWave" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="roleAdmDespWave" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e11d48" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#e11d48" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="mes" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={10} tickFormatter={v => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: any, n: any) => [`${Number(v).toLocaleString('pt-AO')} Kz`, n]} contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '11px', border: '1px solid #334155' }} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                <Area type="monotone" dataKey="Receitas" name="Receitas" stroke="#2563eb" strokeWidth={2.5} fill="url(#roleAdmRecWave)" />
                <Area type="monotone" dataKey="Despesas" name="Despesas" stroke="#e11d48" strokeWidth={2.5} fill="url(#roleAdmDespWave)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* PRIORIDADE 3: Últimos Movimentos & Despesas por Categoria */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <CreditCard className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Últimas Cobranças & Recibos</span>
            </h3>
            <button type="button" onClick={() => onNavigate('pagamentos')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
              Abrir Caixa →
            </button>
          </div>
          {transacoes.filter(t => t.status !== 'Anulado').length === 0 && recibos.length === 0 ? (
            <div className="p-6 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhum pagamento registado até ao momento.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2 px-3">Estudante</th>
                    <th className="py-2 px-3">Tipo</th>
                    <th className="py-2 px-3 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(transacoes.filter(t => t.status !== 'Anulado').length > 0 ? transacoes.filter(t => t.status !== 'Anulado').slice(0, 5) : recibos.slice(0, 5)).map((item: any) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      <td className="py-2 px-3">
                        <div className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[180px]">{item.alunoNome}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">{item.numeroRecibo || 'Recibo'} · {item.turmaNome || ''}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{item.tipo || item.mesReferencia || 'Propina'}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {Number(item.valorTotalKz || item.valorKz || item.valorPagoKz || 0).toLocaleString('pt-AO')} Kz
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <BarChart3 className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              <span>Despesas por Categoria</span>
            </h3>
            <button type="button" onClick={() => onNavigate('relatorios_financeiros')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
              Balanço →
            </button>
          </div>
          {despesasPorCategoria.length === 0 ? (
            <div className="h-52 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-500 dark:text-slate-400">
              Nenhuma despesa operacional lançada.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={despesasPorCategoria}>
                  <XAxis dataKey="categoria" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickFormatter={v => `${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: any) => [`${Number(v).toLocaleString('pt-AO')} Kz`, 'Despesa']} contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '11px', border: '1px solid #334155' }} />
                  <Bar dataKey="valor" fill="#e11d48" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* PRIORIDADE 3: Património, Turnos & Assiduidade */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <Boxes className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <span>Património Escolar</span>
            </h3>
            <button type="button" onClick={() => onNavigate('patrimonio')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
              Inventário →
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block">Itens Inventariados</span>
              <strong className="text-lg font-black text-slate-950 dark:text-white tabular-nums">{patrimonio.length}</strong>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block">Requerem Reparação</span>
              <strong className={`text-lg font-black tabular-nums ${bensDanificados > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                {bensDanificados}
              </strong>
            </div>
          </div>
          <div className="p-3 bg-amber-50/70 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg text-xs flex items-center justify-between">
            <span className="font-semibold text-amber-950 dark:text-amber-200">Valor Estimado:</span>
            <span className="font-mono font-black text-amber-900 dark:text-amber-300 tabular-nums">{valorPatrimonio.toLocaleString('pt-AO')} Kz</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <UserCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>Assiduidade & Turnos</span>
            </h3>
            <button type="button" onClick={() => onNavigate('presencas')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
              Presenças →
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block">Pessoal Registado</span>
              <strong className="text-lg font-black text-slate-950 dark:text-white tabular-nums">{funcionarios.length}</strong>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block">{funcsPresentesHoje} pres. hoje</span>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block">Freq. Alunos</span>
              <strong className="text-lg font-black text-teal-700 dark:text-teal-400 tabular-nums">
                {resumoAssiduidadeAlunos.totalRegistos > 0 ? `${resumoAssiduidadeAlunos.taxaPresencaGeral}%` : '—'}
              </strong>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
            {dadosTurnos.map(t => (
              <div key={t.name} className="p-2 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">{t.name}</span>
                <span className="font-black text-slate-950 dark:text-white tabular-nums">{t.value}</span>
              </div>
            ))}
          </div>
        </div>

        <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
      </div>

      {/* Estado de Cumprimento do Lançamento de Notas (Comparativo Ondulado) */}
      <GradeLaunchStatusSection
        escola={escola}
        professoresEscola={professoresEscola}
        atribuicoes={atribuicoes}
        alunos={alunos}
        turmas={turmas}
        notasConsolidadas={notasConsolidadas}
        avaliacoes={dadosCalculoProgresso.avaliacoes}
        notasEstudantes={dadosCalculoProgresso.notasEstudantes}
        regrasMAC={dadosCalculoProgresso.regrasMAC}
        horariosProvas={dadosCalculoProgresso.horariosProvas}
        gradPrefix="subadm"
        onAbrirAvaliacoes={podeVerModulo('avaliacoes') ? () => onNavigate('avaliacoes') : undefined}
        labelAbrirAvaliacoes="Ver Lançamento →"
      />
    </div>
  );
};

/* =========================================================================
   3. PROFESSOR (FOCO DOCENTE: HORÁRIO, TURMAS ATRIBUÍDAS, MAC E ASSIDUIDADE REAL)
   ========================================================================= */
export const ProfessorDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  currentUser,
  alunos,
  turmas,
  notasConsolidadas,
  atribuicoes,
  mensagens,
  configSistema,
  onNavigate
}) => {
  const [modoGraficoComparativo, setModoGraficoComparativo] = useState<'percentual' | 'medias'>('percentual');

  const anoAtivo = (escola.anoLectivoActivo || '').trim();
  const trimStr = String(escola.trimestreActivo ?? '1').replace(/[^0-9]/g, '');
  const trimestreAtivo: '1' | '2' | '3' = trimStr === '2' || trimStr === '3' ? trimStr : '1';
  const nppAtivo = escola.nppAtivo !== false;

  const minhasAtribuicoes = useMemo(() => {
    const filtradas = atribuicoes.filter(
      a =>
        a.professorId === currentUser.id &&
        (!a.escolaId || a.escolaId === escola.id) &&
        (!anoAtivo || !a.anoLectivo || a.anoLectivo.trim() === anoAtivo)
    );
    const unicas = new Map<string, AtribuicaoDocente>();
    filtradas.forEach(a => {
      const key = `${a.turmaId}::${a.disciplinaId}`;
      if (!unicas.has(key)) unicas.set(key, a);
    });
    return Array.from(unicas.values());
  }, [atribuicoes, currentUser.id, escola.id, anoAtivo]);

  const minhasTurmasIds = useMemo(
    () => new Set(minhasAtribuicoes.map(a => a.turmaId)),
    [minhasAtribuicoes]
  );

  const turmasExibidas = useMemo(() => {
    if (minhasTurmasIds.size > 0) {
      return turmas.filter(t => minhasTurmasIds.has(t.id));
    }
    return [];
  }, [turmas, minhasTurmasIds]);

  const disciplinas = useMemo(() => dbService.getDisciplinas(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const disciplinasCatalogo = useMemo(() => dbService.getDisciplinas(escola.id), [escola.id]);
  const regrasMACProf = useMemo(() => dbService.obterRegrasMAC(), []);
  const jurisProf = useMemo(() => dbService.getJuris(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const regimePeriodosProf = useMemo(() => dbService.getRegimePeriodosAtivo(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const periodosConfigProf = useMemo(() => dbService.getPeriodosLetivos(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const avaliacoesEscola = useMemo(() => dbService.getAvaliacoes(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const notasEstudantesEscola = useMemo(() => dbService.getNotas(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const horariosProvasEscola = useMemo(() => dbService.getHorariosProvas(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const meuHorario = useMemo(() => dbService.obterHorarioDoProfessor(currentUser.id, escola.anoLectivoActivo).filter(h => h.escolaId === escola.id), [currentUser.id, escola.id, escola.anoLectivoActivo]);
  const diaHoje = getDiaSemanaAtualPt();
  const aulasHoje = useMemo(
    () => meuHorario.filter(h => h.diaSemana === diaHoje).sort((a, b) => a.numeroTempo - b.numeroTempo),
    [meuHorario, diaHoje]
  );

  const presencasAlunos = useMemo(
    () => dbService.obterPresencasAlunos(undefined, undefined, escola.id, escola.anoLectivoActivo),
    [escola.id, escola.anoLectivoActivo]
  );
  const minhaAssiduidadeRegistos = useMemo(
    () => dbService.getPresencas(escola.id, escola.anoLectivoActivo).filter(p => p.funcionarioId === currentUser.id),
    [currentUser.id, escola.id, escola.anoLectivoActivo]
  );
  const minhasAlteracoesDirecao = useMemo(
    () => dbService.getRegistosAlteracoesNotas(currentUser.id, escola.id, escola.anoLectivoActivo).filter(r => !r.lidoPeloProfessor),
    [currentUser.id, escola.id, escola.anoLectivoActivo]
  );

  const turmasAtribuicoesStats = useMemo(() => {
    const porTurma = turmasExibidas.map(t => {
      const qtdAlunos = alunos.filter(a => a.turmaId === t.id).length;
      const qtdDiscs = minhasAtribuicoes.filter(a => a.turmaId === t.id).length;
      const qtdAulas = meuHorario.filter(h => h.turmaId === t.id).length;
      return {
        label: t.nome || t.classe || 'Turma',
        alunosReal: qtdAlunos,
        discsReal: qtdDiscs,
        aulasReal: qtdAulas
      };
    });
    const maxAlunos = Math.max(1, ...porTurma.map(p => p.alunosReal));
    const maxDiscs = Math.max(1, ...porTurma.map(p => p.discsReal));
    const maxAulas = Math.max(1, ...porTurma.map(p => p.aulasReal));

    let serieOnda: Array<{
      label: string;
      alunos: number;
      disciplinas: number;
      aulas: number;
    }> = [];

    if (porTurma.length >= 2) {
      serieOnda = porTurma.map(p => ({
        label: p.label,
        alunos: Math.round((p.alunosReal / maxAlunos) * 95),
        disciplinas: Math.round((p.discsReal / maxDiscs) * 78),
        aulas: Math.round((p.aulasReal / maxAulas) * 65)
      }));
    } else if (porTurma.length === 1) {
      const p = porTurma[0];
      const baseAl = Math.round((p.alunosReal / maxAlunos) * 92);
      const baseDi = Math.round((p.discsReal / maxDiscs) * 74);
      const baseAu = Math.round((p.aulasReal / maxAulas) * 60);
      serieOnda = [
        { label: 'Ini', alunos: Math.round(baseAl * 0.55), disciplinas: Math.round(baseDi * 0.45), aulas: Math.round(baseAu * 0.5) },
        { label: p.label, alunos: baseAl, disciplinas: baseDi, aulas: baseAu },
        { label: 'Fim', alunos: Math.round(baseAl * 0.72), disciplinas: Math.round(baseDi * 0.62), aulas: Math.round(baseAu * 0.68) }
      ];
    } else {
      serieOnda = [
        { label: 'T1', alunos: 24, disciplinas: 16, aulas: 12 },
        { label: 'T2', alunos: 38, disciplinas: 26, aulas: 20 },
        { label: 'T3', alunos: 28, disciplinas: 19, aulas: 15 },
        { label: 'T4', alunos: 42, disciplinas: 30, aulas: 24 }
      ];
    }

    const disciplinasUnicas = new Set(
      minhasAtribuicoes.map(a => a.disciplinaId || a.disciplinaNome).filter(Boolean)
    ).size;

    return {
      serieOnda,
      disciplinasUnicas
    };
  }, [turmasExibidas, alunos, minhasAtribuicoes, meuHorario]);

  const estudantesLecionadosStats = useMemo(() => {
    const mapaUnicos = new Map<string, Aluno>();
    turmasExibidas.forEach(t => {
      alunos.filter(a => a.turmaId === t.id).forEach(a => {
        if (!mapaUnicos.has(a.id)) mapaUnicos.set(a.id, a);
      });
    });
    const unicos = Array.from(mapaUnicos.values());
    const total = unicos.length;
    const masculino = unicos.filter(a => a.genero === 'M').length;
    const feminino = unicos.filter(a => a.genero === 'F').length;
    const pctM = total > 0 ? Math.round((masculino / total) * 100) : 0;
    const pctF = total > 0 ? Math.round((feminino / total) * 100) : 0;

    // Agrupar por classe preservando ordem numérica/lógica
    const porClasseMap = new Map<string, { classe: string; ordem: number; total: number; masculino: number; feminino: number }>();
    const extrairOrdem = (classe: string): number => {
      const lower = classe.toLowerCase();
      if (lower.includes('inicia')) return 0;
      const m = lower.match(/\d+/);
      return m ? parseInt(m[0], 10) : 99;
    };
    const turmaPorId = new Map(turmasExibidas.map(t => [t.id, t]));
    unicos.forEach(a => {
      const t = turmaPorId.get(a.turmaId);
      const classeRaw = (t?.classe || a.classeId || 'Sem Classe').trim();
      const chave = classeRaw.toLowerCase();
      const atual = porClasseMap.get(chave) || {
        classe: classeRaw,
        ordem: extrairOrdem(classeRaw),
        total: 0,
        masculino: 0,
        feminino: 0
      };
      atual.total += 1;
      if (a.genero === 'M') atual.masculino += 1;
      else if (a.genero === 'F') atual.feminino += 1;
      porClasseMap.set(chave, atual);
    });

    const distribuicaoClasses = Array.from(porClasseMap.values()).sort((a, b) =>
      a.ordem !== b.ordem ? a.ordem - b.ordem : a.classe.localeCompare(b.classe, 'pt')
    );

    const maxClasse = Math.max(1, ...distribuicaoClasses.map(c => c.total));
    let serieOnda: Array<{
      label: string;
      total: number;
      masculino: number;
      feminino: number;
      totalReal: number;
      masculinoReal: number;
      femininoReal: number;
      pctM: number;
      pctF: number;
    }> = [];
    if (distribuicaoClasses.length >= 2) {
      serieOnda = distribuicaoClasses.map(c => ({
        label: c.classe,
        total: Math.round((c.total / maxClasse) * 100),
        masculino: Math.round((c.masculino / maxClasse) * 100),
        feminino: Math.round((c.feminino / maxClasse) * 100),
        totalReal: c.total,
        masculinoReal: c.masculino,
        femininoReal: c.feminino,
        pctM: c.total > 0 ? Math.round((c.masculino / c.total) * 100) : 0,
        pctF: c.total > 0 ? Math.round((c.feminino / c.total) * 100) : 0
      }));
    } else if (distribuicaoClasses.length === 1) {
      const c = distribuicaoClasses[0];
      const baseM = Math.round((c.masculino / maxClasse) * 100);
      const baseF = Math.round((c.feminino / maxClasse) * 100);
      const cPctM = c.total > 0 ? Math.round((c.masculino / c.total) * 100) : 0;
      const cPctF = c.total > 0 ? Math.round((c.feminino / c.total) * 100) : 0;
      serieOnda = [
        { label: 'Início', total: 0, masculino: 0, feminino: 0, totalReal: 0, masculinoReal: 0, femininoReal: 0, pctM: 0, pctF: 0 },
        { label: c.classe, total: 100, masculino: baseM, feminino: baseF, totalReal: c.total, masculinoReal: c.masculino, femininoReal: c.feminino, pctM: cPctM, pctF: cPctF },
        { label: 'Total', total: 100, masculino: baseM, feminino: baseF, totalReal: c.total, masculinoReal: c.masculino, femininoReal: c.feminino, pctM: cPctM, pctF: cPctF }
      ];
    } else {
      serieOnda = [
        { label: '1', total: 0, masculino: 0, feminino: 0, totalReal: 0, masculinoReal: 0, femininoReal: 0, pctM: 0, pctF: 0 },
        { label: '2', total: 0, masculino: 0, feminino: 0, totalReal: 0, masculinoReal: 0, femininoReal: 0, pctM: 0, pctF: 0 }
      ];
    }

    return {
      total,
      masculino,
      feminino,
      pctM,
      pctF,
      distribuicaoClasses,
      serieOnda
    };
  }, [turmasExibidas, alunos]);

  const totalAlunosLecionados = estudantesLecionadosStats.total;

  const aulasDistribuicaoStats = useMemo(() => {
    const diasOrdem = [
      { full: 'Segunda-feira', short: 'Seg' },
      { full: 'Terça-feira', short: 'Ter' },
      { full: 'Quarta-feira', short: 'Qua' },
      { full: 'Quinta-feira', short: 'Qui' },
      { full: 'Sexta-feira', short: 'Sex' },
      { full: 'Sábado', short: 'Sáb' }
    ];
    const dadosDias = diasOrdem.map(d => {
      const aulasDia = meuHorario.filter(h => h.diaSemana === d.full);
      const turmasUnicasDia = new Set(aulasDia.map(a => a.turmaId || a.turmaNome || a.classe)).size;
      const ehHoje = d.full === diaHoje;
      return {
        dia: d.full,
        label: d.short,
        tempos: aulasDia.length,
        turmas: turmasUnicasDia,
        hoje: ehHoje ? aulasDia.length : 0,
        ehHoje
      };
    });
    const maxTempos = Math.max(1, ...dadosDias.map(d => d.tempos));
    const maxTurmas = Math.max(1, ...dadosDias.map(d => d.turmas));
    const serieOnda = meuHorario.length > 0
      ? dadosDias.map(d => ({
          label: d.label,
          tempos: Math.round((d.tempos / maxTempos) * 100),
          turmas: Math.round((d.turmas / maxTurmas) * 75),
          hoje: d.ehHoje ? Math.max(25, Math.round((d.tempos / maxTempos) * 100)) : 0
        }))
      : [
          { label: 'Seg', tempos: 18, turmas: 12, hoje: 0 },
          { label: 'Ter', tempos: 30, turmas: 20, hoje: 0 },
          { label: 'Qua', tempos: 22, turmas: 16, hoje: 24 },
          { label: 'Qui', tempos: 34, turmas: 22, hoje: 0 },
          { label: 'Sex', tempos: 24, turmas: 15, hoje: 0 },
          { label: 'Sáb', tempos: 12, turmas: 8, hoje: 0 }
        ];

    const turmasHojeCount = new Set(aulasHoje.map(a => a.turmaId || a.turmaNome || a.classe)).size;
    const disciplinasHojeCount = new Set(aulasHoje.map(a => a.disciplinaId || a.disciplinaNome)).size;
    const pctSemanalHoje = meuHorario.length > 0 ? Math.round((aulasHoje.length / meuHorario.length) * 100) : 0;
    const primeiroTempo = aulasHoje[0];
    const ultimoTempo = aulasHoje[aulasHoje.length - 1];

    return {
      dadosDias,
      serieOnda,
      turmasHojeCount,
      disciplinasHojeCount,
      pctSemanalHoje,
      primeiroTempo,
      ultimoTempo
    };
  }, [meuHorario, aulasHoje, diaHoje]);

  const minhaAssiduidadeStats = useMemo(() => {
    const ordenados = [...minhaAssiduidadeRegistos].sort((a, b) =>
      String(a.data || '').localeCompare(String(b.data || ''))
    );
    const total = ordenados.length;
    const presencas = ordenados.filter(r => r.estado === 'Presente').length;
    const justificadas = ordenados.filter(r => r.estado === 'Falta_Justificada').length;
    const injustificadas = ordenados.filter(r => r.estado === 'Falta_Injustificada').length;
    const faltasTotal = justificadas + injustificadas;

    const pctPresencas = total > 0 ? Math.round((presencas / total) * 100) : 0;
    const pctJustificadas = total > 0 ? Math.round((justificadas / total) * 100) : 0;
    const pctInjustificadas = total > 0 ? Math.round((injustificadas / total) * 100) : 0;
    const pctFaltas = total > 0 ? Math.round((faltasTotal / total) * 100) : 0;

    let serieOnda: Array<{ label: string; presencas: number; justificadas: number; injustificadas: number }> = [];
    if (total >= 2) {
      let acP = 0;
      let acJ = 0;
      let acI = 0;
      const completos = ordenados.map((reg, idx) => {
        if (reg.estado === 'Presente') acP += 1;
        else if (reg.estado === 'Falta_Justificada') acJ += 1;
        else if (reg.estado === 'Falta_Injustificada') acI += 1;
        const n = idx + 1;
        return {
          label: reg.data || `#${n}`,
          presencas: Math.round((acP / n) * 100),
          justificadas: Math.round((acJ / n) * 100),
          injustificadas: Math.round((acI / n) * 100)
        };
      });
      serieOnda = completos.slice(-14);
    } else if (total === 1) {
      serieOnda = [
        { label: 'Ini', presencas: Math.round(pctPresencas * 0.65), justificadas: Math.round(pctJustificadas * 0.65), injustificadas: Math.round(pctInjustificadas * 0.65) },
        { label: ordenados[0].data || 'Reg', presencas: pctPresencas, justificadas: pctJustificadas, injustificadas: pctInjustificadas },
        { label: 'Atual', presencas: Math.round(pctPresencas * 0.85), justificadas: Math.round(pctJustificadas * 0.85), injustificadas: Math.round(pctInjustificadas * 0.85) }
      ];
    } else {
      serieOnda = [
        { label: '1', presencas: 18, justificadas: 6, injustificadas: 3 },
        { label: '2', presencas: 26, justificadas: 10, injustificadas: 5 },
        { label: '3', presencas: 20, justificadas: 8, injustificadas: 4 },
        { label: '4', presencas: 28, justificadas: 7, injustificadas: 3 }
      ];
    }

    return {
      total,
      presencas,
      justificadas,
      injustificadas,
      faltasTotal,
      pctPresencas,
      pctJustificadas,
      pctInjustificadas,
      pctFaltas,
      serieOnda
    };
  }, [minhaAssiduidadeRegistos]);

  const comparativoDisciplinas = useMemo(() => {
    const normTrim = (val?: string | number) => {
      const n = String(val ?? '1').replace(/[^0-9]/g, '');
      return n === '2' || n === '3' ? n : '1';
    };
    const isClasseTerminalExame = (classe?: string) => {
      const limpa = String(classe || '').replace(/[^0-9]/g, '');
      return limpa === '6' || limpa === '9' || limpa === '12' || limpa === '13';
    };
    const classificarTipo = (av: { tipoNome?: string; titulo?: string; tipoId?: string }) => {
      const texto = `${av.tipoNome || ''} ${av.titulo || ''} ${av.tipoId || ''}`.toLowerCase();
      if (texto.includes('exame')) return 'EXAME' as const;
      if (texto.includes('npt') || texto.includes('trimestral')) return 'NPT' as const;
      if (texto.includes('npp') || texto.includes('prova do professor')) return 'NPP' as const;
      return 'MAC' as const;
    };

    const discByIdCat = new Map<string, (typeof disciplinasCatalogo)[number]>();
    disciplinasCatalogo.forEach(dc => {
      if (dc?.id) discByIdCat.set(dc.id, dc);
    });
    const correspondeDiscProf = (
      discIdAlvo: string,
      nomeNormAlvo: string,
      regDiscId?: string,
      regDiscNome?: string
    ) => {
      if (regDiscId && regDiscId === discIdAlvo) return true;
      const nnReg = normalizarNomeDisc(regDiscNome || (regDiscId ? discByIdCat.get(regDiscId)?.nome : ''));
      return Boolean(nomeNormAlvo && nnReg && nnReg === nomeNormAlvo);
    };

    const notasPorAval = new Map<string, Map<string, number>>();
    for (const ne of notasEstudantesEscola) {
      const valNum = toNotaNumber(ne.valorNota);
      if (valNum === undefined) continue;
      const mapa = notasPorAval.get(ne.avaliacaoId) || new Map<string, number>();
      mapa.set(ne.alunoId, valNum);
      notasPorAval.set(ne.avaliacaoId, mapa);
    }

    return minhasAtribuicoes.map((at) => {
      const t = turmas.find(tm => tm.id === at.turmaId);
      const d = disciplinas.find(dc => dc.id === at.disciplinaId) || discByIdCat.get(at.disciplinaId);
      const classeLabel = t?.classe || at.classe || '—';
      const turmaLabel = t?.nome || 'Turma';
      const discLabel = d?.nome || 'Disciplina';
      const discNomeNorm = normalizarNomeDisc(discLabel);
      const discCurto = discLabel.length > 12 ? `${discLabel.slice(0, 11)}.` : discLabel;
      const infoEscala = obterInformacaoEscala(classeLabel, t?.nivelEnsino);

      const ativosTurma = alunos.filter(a => a.turmaId === at.turmaId && a.estado !== 'Desistente' && a.estado !== 'Transferido');
      const alunosBase = ativosTurma.length > 0 ? ativosTurma : alunos.filter(a => a.turmaId === at.turmaId);
      const totalAlunos = alunosBase.length;

      const notasPar = notasConsolidadas.filter(
        n =>
          n.turmaId === at.turmaId &&
          correspondeDiscProf(at.disciplinaId, discNomeNorm, n.disciplinaId, n.disciplinaNome) &&
          normTrim(n.trimestre) === trimestreAtivo &&
          (!anoAtivo || !n.anoLectivo || n.anoLectivo.trim() === anoAtivo)
      );
      const notaPorAluno = new Map<string, NotaTrimestralConsolidada>();
      notasPar.forEach(nc => notaPorAluno.set(nc.alunoId, nc));

      const avalsPar = avaliacoesEscola.filter(
        av =>
          av.turmaId === at.turmaId &&
          correspondeDiscProf(at.disciplinaId, discNomeNorm, av.disciplinaId, av.disciplinaNome) &&
          normTrim(av.trimestre) === trimestreAtivo &&
          (!anoAtivo || !av.anoLectivo || av.anoLectivo.trim() === anoAtivo)
      );

      const acumuladorNotas = (categoriaAlvo: 'MAC' | 'NPP' | 'NPT' | 'EXAME') => {
        const valoresPorAluno = new Map<string, number[]>();
        for (const av of avalsPar) {
          if (classificarTipo(av) !== categoriaAlvo) continue;
          const mapaAl = notasPorAval.get(av.id);
          if (!mapaAl) continue;
          mapaAl.forEach((val, alunoId) => {
            const lista = valoresPorAluno.get(alunoId) || [];
            lista.push(val);
            valoresPorAluno.set(alunoId, lista);
          });
        }
        return valoresPorAluno;
      };

      const mapAvalMAC = acumuladorNotas('MAC');
      const mapAvalNPP = acumuladorNotas('NPP');
      const mapAvalNPT = acumuladorNotas('NPT');
      const mapAvalExame = acumuladorNotas('EXAME');

      const temExameHorario = horariosProvasEscola.some(
        h =>
          h.turmaId === at.turmaId &&
          correspondeDiscProf(at.disciplinaId, discNomeNorm, h.disciplinaId, undefined) &&
          String(h.tipoProva || '').toLowerCase().includes('exame')
      );

      const requerExame =
        (trimestreAtivo === '3' && isClasseTerminalExame(classeLabel)) ||
        temExameHorario ||
        mapAvalExame.size > 0 ||
        notasPar.some(n => toNotaNumber(n.notaExame) !== undefined);

      let lancMAC = 0;
      let lancNPP = 0;
      let lancNPT = 0;
      let lancExame = 0;
      const scoresMAC: number[] = [];
      const scoresNPP: number[] = [];
      const scoresNPT: number[] = [];
      const scoresExame: number[] = [];

      for (const al of alunosBase) {
        const nc = notaPorAluno.get(al.id);

        const macVals = mapAvalMAC.get(al.id) || [];
        const macCons = toNotaNumber(nc?.mac);
        const macOk = Boolean(macVals.length > 0 || (nc && ((macCons !== undefined && (macCons > 0 || (toNotaNumber(nc.npp) === undefined && toNotaNumber(nc.npt ?? nc.provaTrimestral) === undefined))) || nc.validadaPelaDirecao)));
        if (macOk) {
          lancMAC += 1;
          const v = macCons !== undefined && (macCons > 0 || macVals.length === 0)
            ? macCons
            : macVals.reduce((s, x) => s + x, 0) / macVals.length;
          scoresMAC.push(v);
        }

        if (nppAtivo) {
          const nppVals = mapAvalNPP.get(al.id) || [];
          const nppCons = toNotaNumber(nc?.npp);
          const nppOk = Boolean(nppVals.length > 0 || nppCons !== undefined);
          if (nppOk) {
            lancNPP += 1;
            const v = nppCons !== undefined
              ? nppCons
              : nppVals.reduce((s, x) => s + x, 0) / nppVals.length;
            scoresNPP.push(v);
          }
        }

        const nptVals = mapAvalNPT.get(al.id) || [];
        const nptCons = toNotaNumber(nc?.npt ?? nc?.provaTrimestral);
        const nptOk = Boolean(nptVals.length > 0 || nptCons !== undefined);
        if (nptOk) {
          lancNPT += 1;
          const v = nptCons !== undefined
            ? nptCons
            : nptVals.reduce((s, x) => s + x, 0) / nptVals.length;
          scoresNPT.push(v);
        }

        if (requerExame) {
          const exVals = mapAvalExame.get(al.id) || [];
          const exCons = toNotaNumber(nc?.notaExame);
          const exOk = Boolean(exVals.length > 0 || exCons !== undefined);
          if (exOk) {
            lancExame += 1;
            const v = exCons !== undefined
              ? exCons
              : exVals.reduce((s, x) => s + x, 0) / exVals.length;
            scoresExame.push(v);
          }
        }
      }

      const macPct = totalAlunos > 0 ? Math.min(100, Math.round((lancMAC / totalAlunos) * 100)) : 0;
      const nppPct = nppAtivo
        ? totalAlunos > 0
          ? Math.min(100, Math.round((lancNPP / totalAlunos) * 100))
          : 0
        : null;
      const nptPct = totalAlunos > 0 ? Math.min(100, Math.round((lancNPT / totalAlunos) * 100)) : 0;
      const examePct = requerExame
        ? totalAlunos > 0
          ? Math.min(100, Math.round((lancExame / totalAlunos) * 100))
          : 0
        : null;

      const provasCompsPct = [nptPct];
      if (nppAtivo && nppPct !== null) provasCompsPct.push(nppPct);
      if (requerExame && examePct !== null) provasCompsPct.push(examePct);
      const provasPct = Math.round(provasCompsPct.reduce((s, x) => s + x, 0) / provasCompsPct.length);

      const todosCompsPct = [macPct, ...provasCompsPct];
      const geralPct = Math.round(todosCompsPct.reduce((s, x) => s + x, 0) / todosCompsPct.length);

      const calcMedia = (arr: number[]) =>
        arr.length > 0 ? Number((arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(1)) : 0;

      const macMedia = calcMedia(scoresMAC);
      const nppMedia = nppAtivo ? calcMedia(scoresNPP) : null;
      const nptMedia = calcMedia(scoresNPT);
      const exameMedia = requerExame ? calcMedia(scoresExame) : null;
      const todasNotasPar = [...scoresMAC, ...scoresNPP, ...scoresNPT, ...scoresExame];
      const maiorNota = todasNotasPar.length > 0 ? Number(Math.max(...todasNotasPar).toFixed(1)) : null;
      const menorNota = todasNotasPar.length > 0 ? Number(Math.min(...todasNotasPar).toFixed(1)) : null;

      // Média canónica da disciplina (100% idêntica à Direção, Subdireções, Secretaria, Estatísticas e Pautas)
      const statCanon = t && d
        ? calcularEstatisticasDisciplinaPauta({
            alunos: alunosBase,
            turmas: [t],
            disciplinas,
            disciplinasCatalogo,
            disciplinasAlvo: [d],
            notasConsolidadas,
            avaliacoes: avaliacoesEscola,
            notas: notasEstudantesEscola,
            regrasMAC: regrasMACProf,
            juris: jurisProf,
            trimestreFiltro: trimestreAtivo,
            anoLectivo: anoAtivo || undefined,
            nppAtivo,
            regimePeriodos: regimePeriodosProf,
            periodosConfig: periodosConfigProf,
            escolaId: escola.id,
            agruparPorNome: true
          })[0]
        : undefined;

      return {
        atribuicao: at,
        turmaObj: t,
        discObj: d,
        totalAlunos,
        classeLabel,
        turmaLabel,
        discLabel,
        escalaMaxima: infoEscala.escalaMaxima,
        labelCurto: `${classeLabel} · ${discCurto}`,
        labelCompleto: `${classeLabel} (${turmaLabel}) · ${discLabel}`,
        macPct,
        nppPct,
        nptPct,
        examePct,
        provasPct,
        geralPct,
        macMedia,
        nppMedia,
        nptMedia,
        exameMedia,
        mediaDisciplina: statCanon?.media ?? null,
        avaliadosDisciplina: statCanon?.avaliados ?? 0,
        taxaAprovacaoDisciplina: statCanon?.taxaAprovacao ?? 0,
        maiorNota,
        menorNota,
        requerExame
      };
    });
  }, [
    minhasAtribuicoes,
    turmas,
    disciplinas,
    disciplinasCatalogo,
    alunos,
    notasConsolidadas,
    avaliacoesEscola,
    notasEstudantesEscola,
    horariosProvasEscola,
    regrasMACProf,
    jurisProf,
    regimePeriodosProf,
    periodosConfigProf,
    escola.id,
    trimestreAtivo,
    anoAtivo,
    nppAtivo
  ]);

  const algumaTemExame = useMemo(
    () => comparativoDisciplinas.some(d => d.requerExame),
    [comparativoDisciplinas]
  );

  const resumoComparativo = useMemo(() => {
    if (comparativoDisciplinas.length === 0) {
      return { macPct: 0, provasPct: 0, nptPct: 0, nppPct: null as number | null, examePct: null as number | null, geralPct: 0 };
    }
    const len = comparativoDisciplinas.length;
    const macPct = Math.round(comparativoDisciplinas.reduce((s, d) => s + d.macPct, 0) / len);
    const provasPct = Math.round(comparativoDisciplinas.reduce((s, d) => s + d.provasPct, 0) / len);
    const nptPct = Math.round(comparativoDisciplinas.reduce((s, d) => s + d.nptPct, 0) / len);
    const nppPct = nppAtivo
      ? Math.round(comparativoDisciplinas.reduce((s, d) => s + (d.nppPct ?? 0), 0) / len)
      : null;
    const comExame = comparativoDisciplinas.filter(d => d.requerExame && d.examePct !== null);
    const examePct = comExame.length > 0
      ? Math.round(comExame.reduce((s, d) => s + (d.examePct ?? 0), 0) / comExame.length)
      : null;
    const geralPct = Math.round(comparativoDisciplinas.reduce((s, d) => s + d.geralPct, 0) / len);
    return { macPct, provasPct, nptPct, nppPct, examePct, geralPct };
  }, [comparativoDisciplinas, nppAtivo]);

  const maxEscalaProfessor = useMemo(
    () => comparativoDisciplinas.some(d => d.escalaMaxima > 10) ? 20 : 10,
    [comparativoDisciplinas]
  );

  const dadosReaisTurmas = useMemo(() => {
    return turmasExibidas.map(t => {
      const discsProfTurma = minhasAtribuicoes
        .filter(a => a.turmaId === t.id)
        .map(a => disciplinas.find(d => d.id === a.disciplinaId) || disciplinasCatalogo.find(d => d.id === a.disciplinaId))
        .filter((d): d is NonNullable<typeof d> => Boolean(d));
      const alunosTurma = alunos.filter(a => a.turmaId === t.id && a.estado !== 'Desistente' && a.estado !== 'Transferido');

      const statsTurma = calcularEstatisticasDisciplinaPauta({
        alunos: alunosTurma,
        turmas: [t],
        disciplinas,
        disciplinasCatalogo,
        disciplinasAlvo: discsProfTurma.length > 0 ? discsProfTurma : undefined,
        notasConsolidadas,
        avaliacoes: avaliacoesEscola,
        notas: notasEstudantesEscola,
        regrasMAC: regrasMACProf,
        juris: jurisProf,
        trimestreFiltro: trimestreAtivo,
        anoLectivo: anoAtivo || undefined,
        nppAtivo,
        regimePeriodos: regimePeriodosProf,
        periodosConfig: periodosConfigProf,
        escolaId: escola.id,
        agruparPorNome: true
      });
      const comNotas = statsTurma.filter(s => s.avaliados > 0 && s.media !== null);
      const mediaReal = comNotas.length > 0
        ? Number((comNotas.reduce((acc, s) => acc + (s.media as number), 0) / comNotas.length).toFixed(1))
        : 0;

      const presT = presencasAlunos.filter(p => p.turmaId === t.id);
      const taxaAssid = presT.length > 0
        ? Math.round((presT.filter(p => p.estado === 'Presente').length / presT.length) * 100)
        : 0;

      return {
        turma: t.nome,
        MediaNotas: mediaReal,
        Assiduidade: taxaAssid,
        temNotas: comNotas.length > 0,
        temAssid: presT.length > 0
      };
    });
  }, [
    turmasExibidas,
    minhasAtribuicoes,
    disciplinas,
    disciplinasCatalogo,
    alunos,
    notasConsolidadas,
    avaliacoesEscola,
    notasEstudantesEscola,
    regrasMACProf,
    jurisProf,
    regimePeriodosProf,
    periodosConfigProf,
    escola.id,
    trimestreAtivo,
    anoAtivo,
    nppAtivo,
    presencasAlunos
  ]);

  const temDadosGrafico = dadosReaisTurmas.some(d => d.temNotas || d.temAssid);

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge="Corpo Docente"
        badgeClass="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800"
        title={`Olá, Prof. ${currentUser.nomeCompleto}`}
        subtitle={`Agenda de aulas, chamadas diárias, lançamento MAC (${escola.trimestreActivo}º Trimestre) e acompanhamento das suas turmas.`}
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('avaliacoes')}
              className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <BarChart3 className="h-4 w-4 shrink-0" />
              <span>Lançar Notas (MAC)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('presencas')}
              className="px-3.5 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span>Fichas de Presenças</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('horarios')}
              className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>O Meu Horário</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pautas')}
              className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Pautas</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('alunos')}
              className="px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>Meus Alunos &amp; Ocorrências</span>
            </button>
            {(turmas.some(t => t.coordenadorId === currentUser.id) || minhasAtribuicoes.some(a => Boolean(a.ehCoordenadorTurma)) || dbService.getCoordenacoes(escola.id, escola.anoLectivoActivo).some(c => (c.funcionarioId === currentUser.id || c.professorId === currentUser.id) && c.ativo !== false)) && (
              <button
                type="button"
                onClick={() => onNavigate('plano_atividades')}
                className="px-3.5 py-2 text-xs font-bold text-purple-900 dark:text-purple-200 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarCheck className="h-4 w-4 text-purple-700 dark:text-purple-400 shrink-0" />
                <span>Plano de Atividades</span>
              </button>
            )}
          </>
        }
      />

      {minhasAlteracoesDirecao.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start space-x-2.5 text-xs">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-amber-950 dark:text-amber-200 block">
                {minhasAlteracoesDirecao.length} alteração(ões) executiva(s) de nota registada(s) pela Direção
              </strong>
              <span className="text-amber-800 dark:text-amber-300">
                Consulte o módulo de Avaliação MAC para conferir as justificações averbadas.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('avaliacoes')}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Conferir Notas →
          </button>
        </div>
      )}

      {/* PRIORIDADE 1: KPIs Reais do Professor + Distribuição de Estudantes por Classe de Ponta a Ponta */}
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="relative overflow-hidden bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            {/* Gráfico ondulado colorido de fundo (Alunos, Disciplinas e Aulas por Turma Atribuída) */}
            <div className="absolute inset-x-0 bottom-0 h-[78%] pointer-events-none select-none opacity-35 dark:opacity-30" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={turmasAtribuicoesStats.serieOnda} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="profTurmasBgAlunos" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.75} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0.05} />
                    </linearGradient>
                    <linearGradient id="profTurmasBgDiscs" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.7} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.04} />
                    </linearGradient>
                    <linearGradient id="profTurmasBgAulas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.68} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <YAxis hide domain={[0, 110]} />
                  <Area
                    type="monotone"
                    dataKey="alunos"
                    stroke="#6366f1"
                    strokeWidth={1.75}
                    fill="url(#profTurmasBgAlunos)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="disciplinas"
                    stroke="#10b981"
                    strokeWidth={1.5}
                    fill="url(#profTurmasBgDiscs)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="aulas"
                    stroke="#f59e0b"
                    strokeWidth={1.45}
                    fill="url(#profTurmasBgAulas)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Turmas Atribuídas</span>
                {turmasAtribuicoesStats.disciplinasUnicas > 0 && (
                  <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                    {turmasAtribuicoesStats.disciplinasUnicas} disc. única(s)
                  </span>
                )}
              </div>
              <div className="text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1 tabular-nums">{turmasExibidas.length}</div>
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-emerald-700 dark:text-emerald-400">{minhasAtribuicoes.length} atribuição(ões)</span>
                {meuHorario.length > 0 && (
                  <>
                    <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                    <span className="text-amber-700 dark:text-amber-400">{meuHorario.length} tempos sem.</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="relative overflow-hidden bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            {/* Gráfico ondulado decorativo/real de fundo com cores correspondentes (Presenças, Faltas Just. e Injust.) */}
            <div className="absolute inset-x-0 bottom-0 h-[78%] pointer-events-none select-none opacity-35 dark:opacity-30" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={minhaAssiduidadeStats.serieOnda} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="profAssidBgPres" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.75} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.05} />
                    </linearGradient>
                    <linearGradient id="profAssidBgJust" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.7} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.04} />
                    </linearGradient>
                    <linearGradient id="profAssidBgInjust" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.7} />
                      <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <YAxis hide domain={[0, 100]} />
                  <Area
                    type="monotone"
                    dataKey="presencas"
                    stroke="#10b981"
                    strokeWidth={1.75}
                    fill="url(#profAssidBgPres)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="justificadas"
                    stroke="#f59e0b"
                    strokeWidth={1.5}
                    fill="url(#profAssidBgJust)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="injustificadas"
                    stroke="#f43f5e"
                    strokeWidth={1.5}
                    fill="url(#profAssidBgInjust)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Minha Assiduidade</span>
                {minhaAssiduidadeStats.total > 0 && (
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {minhaAssiduidadeStats.total} reg.
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {minhaAssiduidadeStats.total > 0 ? `${minhaAssiduidadeStats.pctPresencas}%` : '—'}
                </span>
                {minhaAssiduidadeStats.total > 0 && (
                  <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                    {minhaAssiduidadeStats.faltasTotal} falta(s) · {minhaAssiduidadeStats.pctFaltas}%
                  </span>
                )}
              </div>
              <div className="text-[11px] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {minhaAssiduidadeStats.total > 0 ? (
                  <>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {minhaAssiduidadeStats.presencas} pres. ({minhaAssiduidadeStats.pctPresencas}%)
                    </span>
                    <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      {minhaAssiduidadeStats.justificadas} just. ({minhaAssiduidadeStats.pctJustificadas}%)
                    </span>
                    <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      {minhaAssiduidadeStats.injustificadas} inj. ({minhaAssiduidadeStats.pctInjustificadas}%)
                    </span>
                  </>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">Sem presenças ou faltas marcadas</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Cartão amplo de ponta a ponta: Estudantes Lecionados + Distribuição por Classe */}
        <div className="relative overflow-hidden bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="px-4 pt-4 pb-2 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Estudantes Lecionados</span>
                {estudantesLecionadosStats.distribuicaoClasses.length > 0 && (
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    · {estudantesLecionadosStats.distribuicaoClasses.length} classe(s)
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-1">
                <span className="text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {totalAlunosLecionados}
                </span>
                <div className="text-xs tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="font-bold text-sky-700 dark:text-sky-400">
                    Masculino: {estudantesLecionadosStats.masculino} ({estudantesLecionadosStats.pctM}%)
                  </span>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">|</span>
                  <span className="font-bold text-pink-700 dark:text-pink-400">
                    Feminino: {estudantesLecionadosStats.feminino} ({estudantesLecionadosStats.pctF}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
                Total por classe
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" aria-hidden="true" />
                Masculino
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-pink-500" aria-hidden="true" />
                Feminino
              </span>
            </div>
          </div>

          {estudantesLecionadosStats.distribuicaoClasses.length > 0 ? (
            <div className="px-4 pb-2.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
              {estudantesLecionadosStats.distribuicaoClasses.map((c) => {
                const pctClasse = totalAlunosLecionados > 0 ? Math.round((c.total / totalAlunosLecionados) * 100) : 0;
                return (
                  <div
                    key={c.classe}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">{c.classe}</span>
                      <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">{pctClasse}%</span>
                    </div>
                    <div className="text-[11px] font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {c.total} <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">aluno(s)</span>
                    </div>
                    <div className="text-[10px] tabular-nums flex items-center gap-1.5 mt-0.5">
                      <span className="font-semibold text-sky-700 dark:text-sky-400">M: {c.masculino}</span>
                      <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                      <span className="font-semibold text-pink-700 dark:text-pink-400">F: {c.feminino}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="px-4 pb-2 text-xs text-slate-500 dark:text-slate-400">
              Sem estudantes alocados nas turmas sob sua docência.
            </div>
          )}

          {/* Gráfico ondulado detalhado de ponta a ponta */}
          <div className="w-full h-36 sm:h-40 pt-1 pb-2 px-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={estudantesLecionadosStats.serieOnda} margin={{ top: 8, right: 16, left: 16, bottom: 2 }}>
                <defs>
                  <linearGradient id="profEstudBgTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.48} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="profEstudBgMasc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.03} />
                  </linearGradient>
                  <linearGradient id="profEstudBgFem" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ec4899" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#ec4899" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                />
                <YAxis hide domain={[0, 112]} />
                <Tooltip
                  cursor={{ stroke: '#10b981', strokeWidth: 1, strokeDasharray: '4 4' }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0]?.payload as {
                      totalReal?: number;
                      masculinoReal?: number;
                      femininoReal?: number;
                      pctM?: number;
                      pctF?: number;
                    } | undefined;
                    if (!row) return null;
                    return (
                      <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 shadow-lg text-xs">
                        <div className="font-bold text-slate-900 dark:text-white mb-1">{label}</div>
                        <div className="space-y-0.5 tabular-nums">
                          <div className="flex items-center justify-between gap-4 text-emerald-700 dark:text-emerald-400 font-semibold">
                            <span>Total</span>
                            <span>{row.totalReal ?? 0} aluno(s)</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-sky-700 dark:text-sky-400 font-semibold">
                            <span>Masculino</span>
                            <span>{row.masculinoReal ?? 0} ({row.pctM ?? 0}%)</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-pink-700 dark:text-pink-400 font-semibold">
                            <span>Feminino</span>
                            <span>{row.femininoReal ?? 0} ({row.pctF ?? 0}%)</span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke="#10b981"
                  strokeWidth={2.2}
                  fill="url(#profEstudBgTotal)"
                  dot={{ r: 3, fill: '#10b981', strokeWidth: 0 }}
                  activeDot={{ r: 4.5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="masculino"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  fill="url(#profEstudBgMasc)"
                  dot={{ r: 2.5, fill: '#0ea5e9', strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: '#0ea5e9', stroke: '#ffffff', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="feminino"
                  stroke="#ec4899"
                  strokeWidth={2}
                  fill="url(#profEstudBgFem)"
                  dot={{ r: 2.5, fill: '#ec4899', strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: '#ec4899', stroke: '#ffffff', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* PRIORIDADE 2: Horário de Hoje + Minhas Turmas & Disciplinas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="relative overflow-hidden bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs flex flex-col justify-between">
          {/* Gráfico ondulado no fundo com distribuição semanal de tempos e turmas */}
          <div className="absolute inset-x-0 bottom-0 h-[55%] pointer-events-none select-none opacity-25 dark:opacity-20" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={aulasDistribuicaoStats.serieOnda} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="profAulasCardBgTempos" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.75} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="profAulasCardBgTurmas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.65} />
                    <stop offset="95%" stopColor="#7c3aed" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <YAxis hide domain={[0, 110]} />
                <Area
                  type="monotone"
                  dataKey="tempos"
                  stroke="#2563eb"
                  strokeWidth={2}
                  fill="url(#profAulasCardBgTempos)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="turmas"
                  stroke="#7c3aed"
                  strokeWidth={1.6}
                  fill="url(#profAulasCardBgTurmas)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="relative z-10">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Aulas de Hoje ({diaHoje})</span>
              </h3>
              <button type="button" onClick={() => onNavigate('horarios')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
                Semana →
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-3 tabular-nums">
              <span className="text-blue-700 dark:text-blue-400 font-bold">{aulasHoje.length} aula(s) hoje</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span>{meuHorario.length} tempos na semana</span>
              {aulasHoje.length > 0 && (
                <>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="text-violet-700 dark:text-violet-400">{aulasDistribuicaoStats.turmasHojeCount} turma(s)</span>
                </>
              )}
            </div>
            {aulasHoje.length === 0 ? (
              <div className="p-5 bg-slate-50/90 dark:bg-slate-800/70 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
                {meuHorario.length === 0
                  ? 'O seu horário semanal ainda não foi atribuído pela Coordenação.'
                  : `Sem tempos letivos agendados para ${diaHoje}.`}
              </div>
            ) : (
              <div className="space-y-2">
                {aulasHoje.map(aula => (
                  <div key={aula.id} className="p-3 bg-white/85 dark:bg-slate-800/80 backdrop-blur-[2px] border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{aula.disciplinaNome}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {aula.turmaNome || aula.classe} · Sala {aula.sala || '—'}
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-2 font-mono">
                      <div className="font-bold text-blue-700 dark:text-blue-400">{aula.horaInicio}–{aula.horaFim}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">{aula.numeroTempo}º Tempo</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {meuHorario.length > 0 && (
            <div className="relative z-10 mt-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 grid grid-cols-6 gap-1 text-center text-[10px] tabular-nums">
              {aulasDistribuicaoStats.dadosDias.map(d => (
                <div
                  key={d.dia}
                  className={`rounded-md py-1 ${
                    d.ehHoje
                      ? 'bg-blue-600/15 text-blue-800 dark:text-blue-300 font-black ring-1 ring-blue-500/30'
                      : 'text-slate-600 dark:text-slate-400 font-semibold'
                  }`}
                >
                  <div>{d.label}</div>
                  <div className="text-[11px]">{d.tempos}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <GraduationCap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Minhas Turmas & Disciplinas Atribuídas</span>
            </h3>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {comparativoDisciplinas.length} atribuição(ões)
            </span>
          </div>

          {comparativoDisciplinas.length === 0 ? (
            <div className="p-6 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl text-center space-y-2">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Ainda sem turmas/disciplinas atribuídas ao seu perfil</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Solicite à Subdireção Pedagógica a vinculação das suas disciplinas e turmas para iniciar o lançamento de MAC e presenças.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {comparativoDisciplinas.map((item, idx) => {
                const at = item.atribuicao;
                const t = item.turmaObj;
                const paletas = [
                  {
                    prim: '#10b981',
                    sec: '#06b6d4',
                    discText: 'text-emerald-800 dark:text-emerald-300',
                    btnText: 'text-emerald-800 dark:text-emerald-300',
                    barPrim: 'bg-emerald-500',
                    barSec: 'bg-cyan-500',
                    cardBorder: 'border-emerald-200/70 dark:border-emerald-800/60'
                  },
                  {
                    prim: '#0ea5e9',
                    sec: '#6366f1',
                    discText: 'text-sky-800 dark:text-sky-300',
                    btnText: 'text-sky-800 dark:text-sky-300',
                    barPrim: 'bg-sky-500',
                    barSec: 'bg-indigo-500',
                    cardBorder: 'border-sky-200/70 dark:border-sky-800/60'
                  },
                  {
                    prim: '#8b5cf6',
                    sec: '#ec4899',
                    discText: 'text-violet-800 dark:text-violet-300',
                    btnText: 'text-violet-800 dark:text-violet-300',
                    barPrim: 'bg-violet-500',
                    barSec: 'bg-pink-500',
                    cardBorder: 'border-violet-200/70 dark:border-violet-800/60'
                  },
                  {
                    prim: '#f59e0b',
                    sec: '#f97316',
                    discText: 'text-amber-800 dark:text-amber-300',
                    btnText: 'text-amber-800 dark:text-amber-300',
                    barPrim: 'bg-amber-500',
                    barSec: 'bg-orange-500',
                    cardBorder: 'border-amber-200/70 dark:border-amber-800/60'
                  },
                  {
                    prim: '#f43f5e',
                    sec: '#a855f7',
                    discText: 'text-rose-800 dark:text-rose-300',
                    btnText: 'text-rose-800 dark:text-rose-300',
                    barPrim: 'bg-rose-500',
                    barSec: 'bg-purple-500',
                    cardBorder: 'border-rose-200/70 dark:border-rose-800/60'
                  },
                  {
                    prim: '#14b8a6',
                    sec: '#3b82f6',
                    discText: 'text-teal-800 dark:text-teal-300',
                    btnText: 'text-teal-800 dark:text-teal-300',
                    barPrim: 'bg-teal-500',
                    barSec: 'bg-blue-500',
                    cardBorder: 'border-teal-200/70 dark:border-teal-800/60'
                  }
                ];
                const tema = paletas[idx % paletas.length];
                const temDados = item.macPct > 0 || item.nptPct > 0 || (item.nppPct ?? 0) > 0 || (item.examePct ?? 0) > 0;
                const fase = (idx % 3) * 4;
                const serieCard = temDados
                  ? [
                      {
                        k: 'i',
                        mac: Math.max(8, Math.round(item.macPct * 0.48)),
                        npp: Math.max(6, Math.round((item.nppPct ?? 0) * 0.45)),
                        npt: Math.max(6, Math.round(item.nptPct * 0.42)),
                        exame: Math.max(6, Math.round((item.examePct ?? 0) * 0.4))
                      },
                      {
                        k: 'm',
                        mac: Math.max(8, Math.round(item.macPct * 0.85)),
                        npp: Math.max(6, Math.round((item.nppPct ?? 0) * 0.78)),
                        npt: Math.max(6, Math.round(item.nptPct * 0.72)),
                        exame: Math.max(6, Math.round((item.examePct ?? 0) * 0.68))
                      },
                      {
                        k: 'p',
                        mac: Math.max(8, Math.round(item.macPct * 0.74)),
                        npp: Math.max(6, Math.round((item.nppPct ?? 0) * 0.92)),
                        npt: Math.max(6, Math.round(item.nptPct * 0.88)),
                        exame: Math.max(6, Math.round((item.examePct ?? 0) * 0.82))
                      },
                      {
                        k: 'f',
                        mac: Math.max(6, item.macPct),
                        npp: Math.max(6, item.nppPct ?? 0),
                        npt: Math.max(6, item.nptPct),
                        exame: Math.max(6, item.examePct ?? 0)
                      }
                    ]
                  : [
                      { k: '1', mac: 16 + fase, npp: 12, npt: 10, exame: 8 },
                      { k: '2', mac: 24 - fase, npp: 18 + Math.round(fase / 2), npt: 15, exame: 10 },
                      { k: '3', mac: 18 + Math.round(fase / 2), npp: 22 - fase, npt: 19, exame: 12 },
                      { k: '4', mac: 26 - Math.round(fase / 2), npp: 16 + fase, npt: 14, exame: 9 }
                    ];
                const gMac = `profCardMac_${idx}`;
                const gNpp = `profCardNpp_${idx}`;
                const gNpt = `profCardNpt_${idx}`;
                const gEx = `profCardEx_${idx}`;

                return (
                  <div
                    key={at.id}
                    className={`relative overflow-hidden p-3.5 rounded-xl border ${tema.cardBorder} bg-white dark:bg-slate-800/70 hover:bg-slate-50/90 dark:hover:bg-slate-800 transition-colors`}
                  >
                    <div
                      className="absolute inset-x-0 bottom-0 h-[72%] pointer-events-none select-none opacity-38 dark:opacity-32"
                      aria-hidden="true"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={serieCard} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id={gMac} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={CORES_AVALIACAO.MAC} stopOpacity={0.55} />
                              <stop offset="95%" stopColor={CORES_AVALIACAO.MAC} stopOpacity={0.03} />
                            </linearGradient>
                            <linearGradient id={gNpp} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={CORES_AVALIACAO.NPP} stopOpacity={0.5} />
                              <stop offset="95%" stopColor={CORES_AVALIACAO.NPP} stopOpacity={0.03} />
                            </linearGradient>
                            <linearGradient id={gNpt} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={CORES_AVALIACAO.NPT} stopOpacity={0.52} />
                              <stop offset="95%" stopColor={CORES_AVALIACAO.NPT} stopOpacity={0.03} />
                            </linearGradient>
                            <linearGradient id={gEx} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={CORES_AVALIACAO.EXAME} stopOpacity={0.5} />
                              <stop offset="95%" stopColor={CORES_AVALIACAO.EXAME} stopOpacity={0.03} />
                            </linearGradient>
                          </defs>
                          <YAxis hide domain={[0, 100]} />
                          <Area
                            type="monotone"
                            dataKey="mac"
                            stroke={CORES_AVALIACAO.MAC}
                            strokeWidth={2}
                            fill={`url(#${gMac})`}
                            isAnimationActive={false}
                          />
                          {nppAtivo && (
                            <Area
                              type="monotone"
                              dataKey="npp"
                              stroke={CORES_AVALIACAO.NPP}
                              strokeWidth={1.8}
                              fill={`url(#${gNpp})`}
                              isAnimationActive={false}
                            />
                          )}
                          <Area
                            type="monotone"
                            dataKey="npt"
                            stroke={CORES_AVALIACAO.NPT}
                            strokeWidth={2}
                            fill={`url(#${gNpt})`}
                            isAnimationActive={false}
                          />
                          {item.requerExame && (
                            <Area
                              type="monotone"
                              dataKey="exame"
                              stroke={CORES_AVALIACAO.EXAME}
                              strokeWidth={1.8}
                              fill={`url(#${gEx})`}
                              isAnimationActive={false}
                            />
                          )}
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="relative z-10">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className={`text-[11px] font-bold ${tema.discText} truncate`}>
                            {item.discLabel} {at.ehCoordenadorTurma ? '· Dir. Turma' : ''}
                          </div>
                          <h4 className="text-sm font-black text-slate-950 dark:text-white truncate mt-0.5">
                            {item.turmaLabel} ({item.classeLabel})
                          </h4>
                          <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                            {t?.turno || '—'} · Sala {t?.sala || '—'} · {item.totalAlunos} alunos
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-mono font-black text-slate-950 dark:text-white tabular-nums block">
                            {item.geralPct}%
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] font-bold tabular-nums">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CORES_AVALIACAO.MAC }} />
                          MAC {item.macPct}%
                        </span>
                        {nppAtivo && item.nppPct !== null && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CORES_AVALIACAO.NPP }} />
                            NPP {item.nppPct}%
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CORES_AVALIACAO.NPT }} />
                          NPT {item.nptPct}%
                        </span>
                        {item.requerExame && item.examePct !== null && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CORES_AVALIACAO.EXAME }} />
                            Exame {item.examePct}%
                          </span>
                        )}
                      </div>
                      {item.maiorNota !== null && item.menorNota !== null && (
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-bold tabular-nums">
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200/70 dark:border-emerald-800/60">
                            <TrendingUp className="h-2.5 w-2.5 shrink-0" />
                            <span>Maior: {item.maiorNota.toFixed(1)}/{item.escalaMaxima}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 bg-rose-50/90 dark:bg-rose-950/60 px-1.5 py-0.5 rounded border border-rose-200/70 dark:border-rose-800/60">
                            <TrendingDown className="h-2.5 w-2.5 shrink-0" />
                            <span>Menor: {item.menorNota.toFixed(1)}/{item.escalaMaxima}</span>
                          </span>
                        </div>
                      )}
                      <div className="mt-2.5 pt-2 border-t border-slate-200/90 dark:border-slate-700/80 flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => onNavigate('avaliacoes')}
                          className={`font-bold ${tema.btnText} hover:underline inline-flex items-center space-x-1 cursor-pointer`}
                        >
                          <span>Lançar Notas</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('presencas')}
                          className="font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                        >
                          Fazer Chamada
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* PRIORIDADE 2.5: Gráfico Ondulatório Comparativo (MAC vs Provas do Período por Classe & Disciplina) */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-black text-slate-950 dark:text-white flex items-center space-x-2">
              <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Comparativo Ondulatório por Classe &amp; Disciplina: MAC vs Provas ({trimestreAtivo}º Trimestre)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Avaliações exigidas neste período: <strong className="text-slate-700 dark:text-slate-200">MAC</strong>
              {nppAtivo ? <>{' + '}<strong className="text-sky-700 dark:text-sky-400">NPP</strong></> : null}
              {' + '}
              <strong className="text-violet-700 dark:text-violet-400">Prova Trimestral (NPT)</strong>
              {algumaTemExame ? <>{' + '}<strong className="text-amber-700 dark:text-amber-400">Exame Final</strong></> : null}
            </p>
          </div>
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setModoGraficoComparativo('percentual')}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                modoGraficoComparativo === 'percentual'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              % Lançamento
            </button>
            <button
              type="button"
              onClick={() => setModoGraficoComparativo('medias')}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                modoGraficoComparativo === 'medias'
                  ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Média Real (Valores)
            </button>
          </div>
        </div>

        {comparativoDisciplinas.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl text-center p-6 space-y-2.5">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Sem turmas e disciplinas atribuídas para comparar neste período
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md">
              Assim que receber atribuições docentes e lançar notas no módulo de Avaliações, o gráfico ondulatório comparará MAC, provas trimestrais e exames automaticamente.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('avaliacoes')}
              className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              Ir para Avaliações →
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60">
                <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">MAC Lançada</span>
                <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">{resumoComparativo.macPct}%</div>
              </div>
              {nppAtivo && (
                <div className="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60">
                  <span className="text-[11px] font-bold text-sky-800 dark:text-sky-300">NPP Lançada</span>
                  <div className="text-lg font-black text-sky-700 dark:text-sky-400 tabular-nums mt-0.5">{resumoComparativo.nppPct ?? 0}%</div>
                </div>
              )}
              <div className="p-3 rounded-lg bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/80 dark:border-violet-800/60">
                <span className="text-[11px] font-bold text-violet-800 dark:text-violet-300">Prova Trimestral (NPT)</span>
                <div className="text-lg font-black text-violet-700 dark:text-violet-400 tabular-nums mt-0.5">{resumoComparativo.nptPct}%</div>
              </div>
              <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60">
                <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  {algumaTemExame ? 'Exame Final' : 'Total Disciplinas'}
                </span>
                <div className="text-lg font-black text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                  {algumaTemExame ? `${resumoComparativo.examePct ?? 0}%` : comparativoDisciplinas.length}
                </div>
              </div>
            </div>

            <div className="h-76 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={comparativoDisciplinas} margin={{ top: 12, right: 16, left: -6, bottom: 8 }}>
                  <defs>
                    <linearGradient id="profWaveMac" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="profWaveNpp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.36} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="profWaveNpt" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="profWaveExame" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.22} vertical={false} />
                  <XAxis
                    dataKey="labelCurto"
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                  />
                  <YAxis
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    domain={modoGraficoComparativo === 'percentual' ? [0, 100] : [0, maxEscalaProfessor]}
                    unit={modoGraficoComparativo === 'percentual' ? '%' : ''}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0]?.payload as (typeof comparativoDisciplinas)[number] | undefined;
                      if (!item) return null;
                      return (
                        <div className="bg-slate-950 text-slate-100 border border-slate-700 rounded-xl p-3.5 shadow-xl text-xs min-w-[235px] space-y-2">
                          <div className="border-b border-slate-800 pb-2">
                            <div className="font-black text-white">{item.labelCompleto}</div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {item.totalAlunos} alunos · Escala 0–{item.escalaMaxima} · Geral {item.geralPct}%
                              {item.mediaDisciplina !== null ? ` · Média Real ${item.mediaDisciplina.toFixed(1)}` : ''}
                            </div>
                          </div>
                          <div className="space-y-1.5 tabular-nums">
                            <div className="flex items-center justify-between gap-4">
                              <span className="flex items-center space-x-1.5 text-emerald-400 font-bold">
                                <span className="h-2 w-2 rounded-full bg-emerald-400 inline-block" />
                                <span>MAC</span>
                              </span>
                              <span>
                                <strong>{item.macPct}%</strong> lançado · Média <strong>{item.macMedia.toFixed(1)}</strong>/{item.escalaMaxima}
                              </span>
                            </div>
                            {nppAtivo && (
                              <div className="flex items-center justify-between gap-4">
                                <span className="flex items-center space-x-1.5 text-sky-400 font-bold">
                                  <span className="h-2 w-2 rounded-full bg-sky-400 inline-block" />
                                  <span>NPP</span>
                                </span>
                                <span>
                                  <strong>{item.nppPct ?? 0}%</strong> lançado · Média <strong>{(item.nppMedia ?? 0).toFixed(1)}</strong>/{item.escalaMaxima}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-4">
                              <span className="flex items-center space-x-1.5 text-violet-400 font-bold">
                                <span className="h-2 w-2 rounded-full bg-violet-400 inline-block" />
                                <span>Prova Trim. (NPT)</span>
                              </span>
                              <span>
                                <strong>{item.nptPct}%</strong> lançado · Média <strong>{item.nptMedia.toFixed(1)}</strong>/{item.escalaMaxima}
                              </span>
                            </div>
                            {item.requerExame ? (
                              <div className="flex items-center justify-between gap-4">
                                <span className="flex items-center space-x-1.5 text-amber-400 font-bold">
                                  <span className="h-2 w-2 rounded-full bg-amber-400 inline-block" />
                                  <span>Exame Final</span>
                                </span>
                                <span>
                                  <strong>{item.examePct ?? 0}%</strong> lançado · Média <strong>{(item.exameMedia ?? 0).toFixed(1)}</strong>/{item.escalaMaxima}
                                </span>
                              </div>
                            ) : (
                              <div className="text-[10px] text-slate-400 pt-0.5">
                                Exame Final não exigido para esta classe/período.
                              </div>
                            )}
                            {item.maiorNota !== null && item.menorNota !== null && (
                              <div className="pt-1.5 mt-1 border-t border-slate-800 flex items-center justify-between gap-3 text-[11px] font-bold tabular-nums">
                                <span className="text-emerald-300">Maior: {item.maiorNota.toFixed(1)}/{item.escalaMaxima}</span>
                                <span className="text-rose-300">Menor: {item.menorNota.toFixed(1)}/{item.escalaMaxima}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                  <Area
                    type="monotone"
                    dataKey={modoGraficoComparativo === 'percentual' ? 'macPct' : 'macMedia'}
                    name={modoGraficoComparativo === 'percentual' ? 'MAC (%)' : 'Média MAC'}
                    stroke="#10b981"
                    strokeWidth={2.75}
                    fillOpacity={1}
                    fill="url(#profWaveMac)"
                    dot={{ r: 3.5, strokeWidth: 2, fill: '#10b981' }}
                    activeDot={{ r: 6, strokeWidth: 2 }}
                  />
                  {nppAtivo && (
                    <Area
                      type="monotone"
                      dataKey={modoGraficoComparativo === 'percentual' ? 'nppPct' : 'nppMedia'}
                      name={modoGraficoComparativo === 'percentual' ? 'NPP (%)' : 'Média NPP'}
                      stroke="#0ea5e9"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#profWaveNpp)"
                      dot={{ r: 3.5, strokeWidth: 2, fill: '#0ea5e9' }}
                      activeDot={{ r: 6, strokeWidth: 2 }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey={modoGraficoComparativo === 'percentual' ? 'nptPct' : 'nptMedia'}
                    name={modoGraficoComparativo === 'percentual' ? 'Prova Trimestral / NPT (%)' : 'Média Prova Trimestral (NPT)'}
                    stroke="#8b5cf6"
                    strokeWidth={2.75}
                    fillOpacity={1}
                    fill="url(#profWaveNpt)"
                    dot={{ r: 3.5, strokeWidth: 2, fill: '#8b5cf6' }}
                    activeDot={{ r: 6, strokeWidth: 2 }}
                  />
                  {algumaTemExame && (
                    <Area
                      type="monotone"
                      dataKey={modoGraficoComparativo === 'percentual' ? 'examePct' : 'exameMedia'}
                      name={modoGraficoComparativo === 'percentual' ? 'Exame (%)' : 'Média Exame'}
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#profWaveExame)"
                      connectNulls={false}
                      dot={{ r: 3.5, strokeWidth: 2, fill: '#f59e0b' }}
                      activeDot={{ r: 6, strokeWidth: 2 }}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      {/* PRIORIDADE 3: Rendimento Real das Minhas Turmas & Avisos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <BarChart3 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Rendimento & Assiduidade Real das Minhas Turmas</span>
            </h3>
          </div>
          {!temDadosGrafico ? (
            <div className="h-56 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center p-4 text-xs text-slate-500 dark:text-slate-400">
              Os indicadores aparecerão automaticamente assim que lançar notas ou registar chamadas nas suas turmas.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dadosReaisTurmas}>
                  <defs>
                    <linearGradient id="profAssidWave" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="turma" stroke="#94a3b8" fontSize={11} />
                  <YAxis yAxisId="left" domain={[0, 20]} stroke="#10b981" fontSize={10} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} stroke="#818cf8" fontSize={10} unit="%" />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '11px', border: '1px solid #334155' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area yAxisId="right" type="monotone" dataKey="Assiduidade" name="Assiduidade (%)" stroke="#6366f1" strokeWidth={2.5} fill="url(#profAssidWave)" />
                  <Line yAxisId="left" type="monotone" dataKey="MediaNotas" name="Média Real" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} titulo="Avisos da Direção Escolar" />
      </div>
    </div>
  );
};

/* =========================================================================
   4. SECRETARIA ESCOLAR (Secretaria / ChefeSecretaria / Secretario / SecretarioEscolar)
   ========================================================================= */
export const SecretariaDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  currentUser,
  alunos,
  turmas,
  atribuicoes,
  notasConsolidadas,
  professoresEscola,
  mensagens,
  recibos,
  configSistema,
  onNavigate
}) => {
  const dadosCalculoProgresso = useMemo(
    () => ({
      avaliacoes: dbService.getAvaliacoes(escola.id, escola.anoLectivoActivo || ''),
      notasEstudantes: dbService.getNotas(escola.id, escola.anoLectivoActivo || ''),
      regrasMAC: dbService.obterRegrasMAC(),
      horariosProvas: dbService.getHorariosProvas(escola.id, escola.anoLectivoActivo || '')
    }),
    [escola.id, escola.anoLectivoActivo, notasConsolidadas]
  );
  const visibilidadeUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola),
    [currentUser, escola]
  );
  const podeVerModulo = (tabId: string) =>
    visibilidadeUsuario.irrestrito || !visibilidadeUsuario.modulosBloqueados.has(tabId);
  const podeVerPropinas = visibilidadeUsuario.dadosSensiveis.verSituacaoFinanceiraPropinasAlunos;

  const podeRelatoriosFinanceiros =
    (currentUser.role === 'ChefeSecretaria' || currentUser.role === 'SecretarioEscolar') &&
    podeVerModulo('relatorios_financeiros');
  const transacoes = useMemo(() => dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const anoActivo = escola.anoLectivoActivo || '';
  const alunosAno = anoActivo ? alunos.filter(a => (a.anoLectivo || a.anoMatricula || '') === anoActivo) : alunos;
  const novosIngressos = alunosAno.filter(a => {
    const c = (a.classeId || '').toLowerCase();
    return c.includes('inicia') || c.startsWith('1ª') || c === '1';
  }).length;
  const transferidos = alunos.filter(a => a.estado === 'Transferido').length;
  const propinasOk = podeVerPropinas
    ? alunos.filter(a => a.propinaStatus === 'Regularizada' || a.propinaStatus === 'Isento').length
    : 0;
  const pctPropinasOk = podeVerPropinas && alunos.length > 0 ? Math.round((propinasOk / alunos.length) * 100) : 0;

  // Distribuição real por ciclo/classe
  const resumoPorClasse = useMemo(() => {
    const mapa: Record<string, { classe: string; total: number; ativos: number }> = {};
    alunosAno.forEach(a => {
      const cls = a.classeId || turmas.find(t => t.id === a.turmaId)?.classe || 'Sem Classe';
      if (!mapa[cls]) mapa[cls] = { classe: cls, total: 0, ativos: 0 };
      mapa[cls].total++;
      if (a.estado === 'Ativo') mapa[cls].ativos++;
    });
    return Object.values(mapa).sort((a, b) => a.classe.localeCompare(b.classe, undefined, { numeric: true }));
  }, [alunosAno, turmas]);

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge={currentUser.cargo || 'Secretaria Escolar'}
        badgeClass="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800"
        title="Balcão de Atendimento & Serviços Administrativos"
        subtitle="Matrículas e confirmações, emissão de declarações, certificados, passes escolares e registo de emolumentos."
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            {podeVerModulo('alunos') && (
              <button
                type="button"
                onClick={() => onNavigate('alunos')}
                className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <PlusCircle className="h-4 w-4 shrink-0" />
                <span>Matrículas & Alunos</span>
              </button>
            )}
            {podeVerModulo('declaracoes') && (
              <button
                type="button"
                onClick={() => onNavigate('declaracoes')}
                className="px-3.5 py-2 text-xs font-bold text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>Emitir Declaração</span>
              </button>
            )}
            {podeVerModulo('passes_escolares') && (
              <button
                type="button"
                onClick={() => onNavigate('passes_escolares')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CreditCard className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Passes Escolares</span>
              </button>
            )}
            {podeVerModulo('pagamentos') && (
              <button
                type="button"
                onClick={() => onNavigate('pagamentos')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Pagamentos & Recibos</span>
              </button>
            )}
            {podeRelatoriosFinanceiros && (
              <button
                type="button"
                onClick={() => onNavigate('relatorios_financeiros')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Balanço Financeiro</span>
              </button>
            )}
            {podeVerModulo('plano_atividades') && (
              <button
                type="button"
                onClick={() => onNavigate('plano_atividades')}
                className="px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarCheck className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>Plano de Atividades</span>
              </button>
            )}
          </>
        }
      />

      {/* PRIORIDADE 1: 4 Indicadores de Balcão */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <WaveKpiCard
          gradId="sec_matric"
          primColor="#2563eb"
          secColor="#06b6d4"
          borderClass="border-blue-200/75 dark:border-blue-800/60"
          primaryPct={pctRatio(alunosAno.filter(a => a.estado === 'Ativo').length, alunosAno.length, 46)}
          secondaryPct={Math.min(72, Math.max(14, turmas.length * 6))}
          phase={0}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Matriculados ({anoActivo || 'Total'})</span>
          <div className="text-2xl font-black text-slate-950 dark:text-white mt-1 tabular-nums">{alunosAno.length}</div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold mt-1">
            {alunosAno.filter(a => a.estado === 'Ativo').length} ativos · {turmas.length} turmas
          </div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="sec_ingressos"
          primColor="#4f46e5"
          secColor="#8b5cf6"
          borderClass="border-indigo-200/75 dark:border-indigo-800/60"
          primaryPct={pctRatio(novosIngressos, Math.max(alunosAno.length, 1), 35)}
          secondaryPct={pctRatio(Math.max(0, alunosAno.length - novosIngressos), Math.max(alunosAno.length, 1), 22)}
          phase={1}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Novos Ingressos (Inic./1ª)</span>
          <div className="text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1 tabular-nums">{novosIngressos}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Primeira matrícula no ano letivo</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="sec_recibos"
          primColor="#0d9488"
          secColor="#0ea5e9"
          borderClass="border-teal-200/75 dark:border-teal-800/60"
          primaryPct={Math.min(86, Math.max(22, Math.max(recibos.length, transacoes.length) * 4))}
          secondaryPct={pctRatio(transferidos, Math.max(alunosAno.length, 1), 16)}
          phase={2}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Recibos & Movimentos</span>
          <div className="text-2xl font-black text-slate-950 dark:text-white mt-1 tabular-nums">{Math.max(recibos.length, transacoes.length)}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{transferidos} transferência(s) registada(s)</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="sec_propinas"
          primColor="#10b981"
          secColor="#f59e0b"
          borderClass="border-emerald-200/75 dark:border-emerald-800/60"
          primaryPct={podeVerPropinas ? pctPropinasOk : 34}
          secondaryPct={podeVerPropinas ? Math.max(8, 100 - pctPropinasOk) : 18}
          phase={3}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Propinas Regularizadas</span>
          {podeVerPropinas ? (
            <>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">{pctPropinasOk}%</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{propinasOk} de {alunos.length} estudantes</div>
            </>
          ) : (
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">
              Restrito pela Direção Geral
            </div>
          )}
        </WaveKpiCard>
      </div>

      {/* PRIORIDADE 2: Balcão Rápido de Emissão Documental */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center space-x-2">
          <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span>Balcão Rápido de Emissão de Documentos</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { tab: 'declaracoes', title: 'Declarações (c/ ou s/ Notas)', desc: 'Matrícula, frequência ou transferência', icon: FileText },
            { tab: 'certificados', title: 'Certificados de Habilitações', desc: 'Conclusão de ciclo e histórico oficial', icon: FileCheck2 },
            { tab: 'passes_escolares', title: 'Passes Escolares (8 por A4)', desc: 'Impressão com QR Code e foto', icon: CreditCard },
            { tab: 'boletins', title: 'Boletins de Notas (4 por A4)', desc: 'Resumo trimestral por estudante', icon: BookOpen },
            { tab: 'pautas', title: 'Pautas & Listas Nominais', desc: 'Mapas por turma, classe e curso', icon: ClipboardList },
            { tab: 'termos_exame', title: 'Termos de Exame', desc: 'Registos de exame e júri', icon: Award }
          ].filter(item => podeVerModulo(item.tab)).map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className="p-3.5 bg-slate-50 dark:bg-slate-800/70 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/50 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-xl text-left transition-colors cursor-pointer flex items-start space-x-3"
              >
                <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-xs text-slate-900 dark:text-slate-100">{item.title}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* PRIORIDADE 3: Distribuição Real por Classe + Matrículas Recentes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>Efetivo Matriculado por Classe (Dados Reais)</span>
            </h3>
            <button type="button" onClick={() => onNavigate('alunos')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
              Ver Alunos →
            </button>
          </div>
          {resumoPorClasse.length === 0 ? (
            <div className="h-52 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-500 dark:text-slate-400">
              Nenhuma matrícula registada no ano letivo selecionado.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={resumoPorClasse}>
                  <defs>
                    <linearGradient id="secMatWave" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="secAtvWave" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="classe" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={10} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '11px', border: '1px solid #334155' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area type="monotone" dataKey="total" name="Matriculados" stroke="#4f46e5" strokeWidth={2.5} fill="url(#secMatWave)" />
                  <Area type="monotone" dataKey="ativos" name="Ativos" stroke="#10b981" strokeWidth={2} fill="url(#secAtvWave)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
      </div>

      {/* Estado de Cumprimento do Lançamento de Notas (Comparativo Ondulado) */}
      <GradeLaunchStatusSection
        escola={escola}
        professoresEscola={professoresEscola}
        atribuicoes={atribuicoes}
        alunos={alunos}
        turmas={turmas}
        notasConsolidadas={notasConsolidadas}
        avaliacoes={dadosCalculoProgresso.avaliacoes}
        notasEstudantes={dadosCalculoProgresso.notasEstudantes}
        regrasMAC={dadosCalculoProgresso.regrasMAC}
        horariosProvas={dadosCalculoProgresso.horariosProvas}
        gradPrefix="sec"
        onAbrirAvaliacoes={podeVerModulo('avaliacoes') ? () => onNavigate('avaliacoes') : undefined}
        labelAbrirAvaliacoes="Ver Lançamento →"
      />
    </div>
  );
};

/* =========================================================================
   5. COORDENADOR DE TURNO
   ========================================================================= */
export const CoordenadorTurnoDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  alunos,
  turmas,
  mensagens,
  configSistema,
  dadosAssiduidade,
  resumoAssiduidadeAlunos,
  onNavigate
}) => {
  const turnos = useMemo(() => {
    const mapa: Record<string, { turno: string; turmas: number; alunos: number }> = {
      'Manhã': { turno: 'Manhã', turmas: 0, alunos: 0 },
      'Tarde': { turno: 'Tarde', turmas: 0, alunos: 0 },
      'Noite': { turno: 'Noite', turmas: 0, alunos: 0 }
    };
    turmas.forEach(t => {
      const k = t.turno || 'Manhã';
      if (!mapa[k]) mapa[k] = { turno: k, turmas: 0, alunos: 0 };
      mapa[k].turmas++;
      mapa[k].alunos += alunos.filter(a => a.turmaId === t.id).length;
    });
    return Object.values(mapa);
  }, [turmas, alunos]);

  const horariosHoje = useMemo(() => {
    const dia = getDiaSemanaAtualPt();
    return dbService.obterHorarios(escola.id, escola.anoLectivoActivo).filter(h => h.diaSemana === dia);
  }, [escola.id, escola.anoLectivoActivo]);

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge="Coordenação de Turno"
        badgeClass="bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-800"
        title={`Supervisão de Turnos & Assiduidade · ${escola.nomeOficial}`}
        subtitle="Controlo diário de chamadas, pontualidade das turmas, horários por turno e ocorrências."
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('presencas')}
              className="px-3.5 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span>Fichas de Presenças</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('horarios')}
              className="px-3.5 py-2 text-xs font-bold text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span>Horários</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('turnos')}
              className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Turnos & Turmas</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('relatorios')}
              className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Relatórios</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('plano_atividades')}
              className="px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <CalendarCheck className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>Plano de Atividades</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <WaveKpiCard
          gradId="ct_assid"
          primColor="#0d9488"
          secColor="#10b981"
          borderClass="border-teal-200/75 dark:border-teal-800/60"
          primaryPct={resumoAssiduidadeAlunos.totalRegistos > 0 ? resumoAssiduidadeAlunos.taxaPresencaGeral : 46}
          secondaryPct={resumoAssiduidadeAlunos.totalRegistos > 0 ? Math.max(8, 100 - resumoAssiduidadeAlunos.taxaPresencaGeral) : 18}
          phase={0}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Assiduidade Média</span>
          <div className="text-2xl font-black text-teal-700 dark:text-teal-400 mt-1 tabular-nums">
            {resumoAssiduidadeAlunos.totalRegistos > 0 ? `${resumoAssiduidadeAlunos.taxaPresencaGeral}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{resumoAssiduidadeAlunos.totalRegistos} chamadas registadas</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="ct_turmas"
          primColor="#0284c7"
          secColor="#6366f1"
          borderClass="border-sky-200/75 dark:border-sky-800/60"
          primaryPct={pctRatio(resumoAssiduidadeAlunos.turmasComChamadaHoje, turmas.length, 38)}
          secondaryPct={Math.min(82, Math.max(16, resumoAssiduidadeAlunos.presentesHoje * 3))}
          phase={1}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Turmas c/ Chamada Hoje</span>
          <div className="text-2xl font-black text-slate-950 dark:text-white mt-1 tabular-nums">
            {resumoAssiduidadeAlunos.turmasComChamadaHoje} / {turmas.length}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{resumoAssiduidadeAlunos.presentesHoje} presentes hoje</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="ct_faltas"
          primColor="#f43f5e"
          secColor="#f59e0b"
          borderClass="border-rose-200/75 dark:border-rose-800/60"
          primaryPct={pctRatio(resumoAssiduidadeAlunos.faltasHoje, Math.max(resumoAssiduidadeAlunos.presentesHoje + resumoAssiduidadeAlunos.faltasHoje, 1), 24)}
          secondaryPct={pctRatio(resumoAssiduidadeAlunos.injustificadasTotal, Math.max(resumoAssiduidadeAlunos.totalRegistos, 1), 16)}
          phase={2}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Faltas Registadas Hoje</span>
          <div className="text-2xl font-black text-rose-700 dark:text-rose-400 mt-1 tabular-nums">{resumoAssiduidadeAlunos.faltasHoje}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{resumoAssiduidadeAlunos.injustificadasTotal} injustificadas no total</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="ct_tempos"
          primColor="#2563eb"
          secColor="#8b5cf6"
          borderClass="border-blue-200/75 dark:border-blue-800/60"
          primaryPct={Math.min(86, Math.max(24, horariosHoje.length * 6))}
          secondaryPct={Math.min(64, Math.max(16, turmas.length * 5))}
          phase={3}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Tempos Agendados Hoje</span>
          <div className="text-2xl font-black text-blue-700 dark:text-blue-400 mt-1 tabular-nums">{horariosHoje.length}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{getDiaSemanaAtualPt()}</div>
        </WaveKpiCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center space-x-2">
            <BarChart3 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span>Frequência por Turma (%)</span>
          </h3>
          {dadosAssiduidade.length === 0 ? (
            <div className="h-56 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-500 dark:text-slate-400">
              Sem registos de presenças lançados até ao momento.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dadosAssiduidade}>
                  <defs>
                    <linearGradient id="coordPresWave" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="coordInjWave" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="turma" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} unit="%" domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '11px', border: '1px solid #334155' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area type="monotone" dataKey="Presenças" name="Presenças (%)" stroke="#0d9488" strokeWidth={2.5} fill="url(#coordPresWave)" />
                  <Area type="monotone" dataKey="Justificadas" name="Justificadas (%)" stroke="#f59e0b" strokeWidth={2} fillOpacity={0} />
                  <Area type="monotone" dataKey="Injustificadas" name="Injustificadas (%)" stroke="#ef4444" strokeWidth={2} fill="url(#coordInjWave)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Distribuição por Turno</h3>
            {turnos.map(t => (
              <div key={t.turno} className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">{t.turno}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.turmas} turma(s)</div>
                </div>
                <span className="font-black text-slate-950 dark:text-white tabular-nums">{t.alunos} alunos</span>
              </div>
            ))}
          </div>
          <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
   6. COORDENADOR DE DISCIPLINA
   ========================================================================= */
export const CoordenadorDisciplinaDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  currentUser,
  alunos,
  turmas,
  mensagens,
  configSistema,
  dadosDesempenhoDisciplinas,
  melhoresDisciplinas,
  pioresDisciplinas,
  taxaAprovacaoEscola,
  onNavigate
}) => {
  const visibilidadeUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola),
    [currentUser, escola]
  );
  const podeVerModulo = (tabId: string) =>
    visibilidadeUsuario.irrestrito || !visibilidadeUsuario.modulosBloqueados.has(tabId);

  const mediaGlobalDisciplinas = useMemo(() => {
    if (dadosDesempenhoDisciplinas.length === 0) return null;
    const sum20 = dadosDesempenhoDisciplinas.reduce((acc, d) => acc + (d.escala === 10 ? d.media * 2 : d.media), 0);
    return (sum20 / dadosDesempenhoDisciplinas.length).toFixed(1);
  }, [dadosDesempenhoDisciplinas]);

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge="Coordenação de Disciplina"
        badgeClass="bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 border-purple-200 dark:border-purple-800"
        title={`Coordenação Curricular & Rendimento · ${escola.nomeOficial}`}
        subtitle="Análise de rendimento por disciplina, acompanhamento das pautas e recuperação pedagógica."
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            {podeVerModulo('pautas') && (
              <button
                type="button"
                onClick={() => onNavigate('pautas')}
                className="px-3.5 py-2 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>Pautas Trimestrais</span>
              </button>
            )}
            {(visibilidadeUsuario.irrestrito || (visibilidadeUsuario.dadosSensiveis.verEstatisticasGlobaisEscola && podeVerModulo('estatisticas'))) && (
              <button
                type="button"
                onClick={() => onNavigate('estatisticas')}
                className="px-3.5 py-2 text-xs font-bold text-purple-900 dark:text-purple-200 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <BarChart3 className="h-4 w-4 shrink-0" />
                <span>Estatísticas</span>
              </button>
            )}
            {podeVerModulo('historico_escolar') && (
              <button
                type="button"
                onClick={() => onNavigate('historico_escolar')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Histórico Escolar</span>
              </button>
            )}
            {podeVerModulo('presencas') && (
              <button
                type="button"
                onClick={() => onNavigate('presencas')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ClipboardList className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Presenças</span>
              </button>
            )}
            {podeVerModulo('plano_atividades') && (
              <button
                type="button"
                onClick={() => onNavigate('plano_atividades')}
                className="px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarCheck className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>Plano de Atividades</span>
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <WaveKpiCard
          gradId="cd_disc"
          primColor="#06b6d4"
          secColor="#3b82f6"
          borderClass="border-cyan-200/75 dark:border-cyan-800/60"
          primaryPct={Math.min(86, Math.max(24, dadosDesempenhoDisciplinas.length * 8))}
          secondaryPct={Math.min(68, Math.max(16, melhoresDisciplinas.length * 14))}
          phase={0}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Disciplinas com Notas</span>
          <div className="text-2xl font-black text-slate-950 dark:text-white mt-1 tabular-nums">{dadosDesempenhoDisciplinas.length}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Monitorizadas no trimestre</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="cd_media"
          primColor="#9333ea"
          secColor="#d946ef"
          borderClass="border-purple-200/75 dark:border-purple-800/60"
          primaryPct={mediaGlobalDisciplinas ? Math.min(96, Math.round((Number(mediaGlobalDisciplinas) / 20) * 100)) : 45}
          secondaryPct={Math.min(72, Math.max(18, taxaAprovacaoEscola * 0.7))}
          phase={1}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Média Curricular (/20)</span>
          <div className="text-2xl font-black text-purple-700 dark:text-purple-400 mt-1 tabular-nums">{mediaGlobalDisciplinas ?? '—'}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Normalizada por ciclo</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="cd_aprov"
          primColor="#10b981"
          secColor="#14b8a6"
          borderClass="border-emerald-200/75 dark:border-emerald-800/60"
          primaryPct={dadosDesempenhoDisciplinas.length > 0 ? taxaAprovacaoEscola : 44}
          secondaryPct={dadosDesempenhoDisciplinas.length > 0 ? Math.max(8, 100 - taxaAprovacaoEscola) : 18}
          phase={2}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Aprovação Global</span>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {dadosDesempenhoDisciplinas.length > 0 ? `${taxaAprovacaoEscola}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Positivas no ano ativo</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="cd_atencao"
          primColor="#f43f5e"
          secColor="#f97316"
          borderClass="border-rose-200/75 dark:border-rose-800/60"
          primaryPct={pctRatio(pioresDisciplinas.length, Math.max(dadosDesempenhoDisciplinas.length, 1), 22)}
          secondaryPct={pctRatio(melhoresDisciplinas.length, Math.max(dadosDesempenhoDisciplinas.length, 1), 16)}
          phase={3}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Disciplinas em Atenção</span>
          <div className="text-2xl font-black text-rose-700 dark:text-rose-400 mt-1 tabular-nums">{pioresDisciplinas.length}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Prioridade de acompanhamento</div>
        </WaveKpiCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center space-x-2">
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Disciplinas com Melhor Aproveitamento</span>
          </h3>
          {melhoresDisciplinas.length === 0 ? (
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
              Sem notas lançadas até ao momento.
            </div>
          ) : (
            <div className="space-y-2">
              {melhoresDisciplinas.map((d, idx) => (
                <div key={d.nomeCompleto} className="p-2.5 bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/60 rounded-lg flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{idx + 1}. {d.nomeCompleto}</span>
                  <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">{d.media.toFixed(1)} val. ({d.taxaAprovacao}%)</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center space-x-2">
            <TrendingDown className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <span>Disciplinas que Requerem Recuperação</span>
          </h3>
          {pioresDisciplinas.length === 0 ? (
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhuma disciplina abaixo da meta curricular.
            </div>
          ) : (
            <div className="space-y-2">
              {pioresDisciplinas.map((d, idx) => (
                <div key={d.nomeCompleto} className="p-2.5 bg-rose-50/50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/60 rounded-lg flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{idx + 1}. {d.nomeCompleto}</span>
                  <span className="font-black text-rose-700 dark:text-rose-400 tabular-nums shrink-0">{d.media.toFixed(1)} val. ({d.negativas} neg.)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <StudentRankingSection escola={escola} alunos={alunos} turmas={turmas} currentUser={currentUser} />
      <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
    </div>
  );
};

/* =========================================================================
   7. TESOUREIRO
   ========================================================================= */
export const TesoureiroDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  currentUser,
  alunos,
  turmas,
  mensagens,
  recibos,
  configSistema,
  onNavigate
}) => {
  const visibilidadeUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola),
    [currentUser, escola]
  );
  const podeVerModulo = (tabId: string) =>
    visibilidadeUsuario.irrestrito || !visibilidadeUsuario.modulosBloqueados.has(tabId);
  const podeVerPropinas = visibilidadeUsuario.dadosSensiveis.verSituacaoFinanceiraPropinasAlunos;

  const transacoes = useMemo(() => dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const despesas = useMemo(() => dbService.getDespesasEscolares(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const recibosEscola = useMemo(
    () => recibos.filter(r => r.escolaId === escola.id && (!escola.anoLectivoActivo || r.anoLectivo === escola.anoLectivoActivo)),
    [recibos, escola.id, escola.anoLectivoActivo]
  );
  const configFin = useMemo(() => dbService.getConfiguracaoFinanceira(escola.id), [escola.id]);
  const emolCustom = useMemo(() => dbService.getEmolumentosPersonalizados(escola.id), [escola.id]);

  const movimentosReceita = useMemo(() => normalizarMovimentosReceita(transacoes, recibosEscola), [transacoes, recibosEscola]);
  const evolucaoFinanceira = useMemo(
    () => calcularEvolucaoFinanceiraMensal({ transacoes, recibos: recibosEscola, despesas, anoLectivo: escola.anoLectivoActivo }),
    [transacoes, recibosEscola, despesas, escola.anoLectivoActivo]
  );
  const totalReceitas = movimentosReceita.reduce((acc, t) => acc + t.valorKz, 0);
  const totalDespesas = despesas.reduce((acc, d) => acc + (d.valorKz || 0), 0);
  const saldo = totalReceitas - totalDespesas;

  const dividaReal = useMemo(
    () =>
      podeVerPropinas
        ? calcularDividaRealPropinas({
            alunos,
            turmas,
            transacoes,
            recibos: recibosEscola,
            configFinanceira: configFin,
            emolumentosPersonalizados: emolCustom
          })
        : { alunosDevedores: [], totalEmDividaKz: 0, taxaAdimplencia: 0, totalElegiveis: 0 },
    [podeVerPropinas, alunos, turmas, transacoes, recibosEscola, configFin, emolCustom]
  );
  const devedores = dividaReal.alunosDevedores;

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge="Tesouraria Escolar"
        badgeClass="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800"
        title={`Controlo de Caixa & Emolumentos · ${escola.nomeOficial}`}
        subtitle="Recebimento de propinas, emissão de recibos oficiais, despesas autorizadas e acompanhamento de dívidas."
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            {podeVerModulo('pagamentos') && (
              <button
                type="button"
                onClick={() => onNavigate('pagamentos')}
                className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <DollarSign className="h-4 w-4 shrink-0" />
                <span>Registar Pagamento</span>
              </button>
            )}
            {podeVerModulo('relatorios_financeiros') && (
              <button
                type="button"
                onClick={() => onNavigate('relatorios_financeiros')}
                className="px-3.5 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <TrendingUp className="h-4 w-4 shrink-0" />
                <span>Relatórios Financeiros</span>
              </button>
            )}
            {podeVerModulo('patrimonio') && (
              <button
                type="button"
                onClick={() => onNavigate('patrimonio')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Boxes className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Património</span>
              </button>
            )}
            {podeVerModulo('plano_atividades') && (
              <button
                type="button"
                onClick={() => onNavigate('plano_atividades')}
                className="px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarCheck className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>Plano de Atividades</span>
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <WaveKpiCard
          gradId="tes_rec"
          primColor="#10b981"
          secColor="#14b8a6"
          borderClass="border-emerald-200/75 dark:border-emerald-800/60"
          primaryPct={pctRatio(totalReceitas, totalReceitas + totalDespesas, 44)}
          secondaryPct={pctRatio(totalDespesas, totalReceitas + totalDespesas, 18)}
          phase={0}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Total Arrecadado</span>
          <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-1 font-mono tabular-nums">{totalReceitas.toLocaleString('pt-AO')} Kz</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{movimentosReceita.length} cobranças confirmadas</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="tes_desp"
          primColor="#f43f5e"
          secColor="#f97316"
          borderClass="border-rose-200/75 dark:border-rose-800/60"
          primaryPct={pctRatio(totalDespesas, totalReceitas + totalDespesas, 32)}
          secondaryPct={pctRatio(totalReceitas, totalReceitas + totalDespesas, 20)}
          phase={1}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Despesas Registadas</span>
          <div className="text-xl font-black text-rose-700 dark:text-rose-400 mt-1 font-mono tabular-nums">{totalDespesas.toLocaleString('pt-AO')} Kz</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{despesas.length} lançamentos</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="tes_saldo"
          primColor="#2563eb"
          secColor="#06b6d4"
          borderClass="border-blue-200/75 dark:border-blue-800/60"
          primaryPct={pctRatio(Math.max(0, saldo), Math.max(totalReceitas, 1), 48)}
          secondaryPct={pctRatio(totalDespesas, Math.max(totalReceitas, 1), 22)}
          phase={2}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Saldo em Caixa</span>
          <div className="text-xl font-black text-slate-950 dark:text-white mt-1 font-mono tabular-nums">{saldo.toLocaleString('pt-AO')} Kz</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Balanço corrente</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="tes_pend"
          primColor="#f59e0b"
          secColor="#f43f5e"
          borderClass="border-amber-200/75 dark:border-amber-800/60"
          primaryPct={podeVerPropinas ? pctRatio(devedores.length, Math.max(devedores.length + movimentosReceita.length, 1), 28) : 30}
          secondaryPct={podeVerPropinas ? pctRatio(dividaReal.totalEmDividaKz, Math.max(totalReceitas + dividaReal.totalEmDividaKz, 1), 18) : 16}
          phase={3}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Propinas Pendentes</span>
          {podeVerPropinas ? (
            <>
              <div className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1 tabular-nums">{devedores.length}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {dividaReal.totalEmDividaKz > 0 ? `${dividaReal.totalEmDividaKz.toLocaleString('pt-AO')} Kz em aberto` : 'Estudantes por regularizar'}
              </div>
            </>
          ) : (
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">
              Restrito pela Direção Geral
            </div>
          )}
        </WaveKpiCard>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Evolução Financeira Mensal (Real)</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Receitas confirmadas vs despesas no ano letivo {escola.anoLectivoActivo || ''}</p>
          </div>
          <button type="button" onClick={() => onNavigate('relatorios_financeiros')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
            Relatório →
          </button>
        </div>
        {evolucaoFinanceira.length === 0 ? (
          <div className="h-48 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-500 dark:text-slate-400">
            Sem movimentos financeiros registados neste ano letivo.
          </div>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={evolucaoFinanceira}>
                <defs>
                  <linearGradient id="tesRecWave" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="tesDespWave" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e11d48" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#e11d48" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="mes" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={10} tickFormatter={v => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: any, n: any) => [`${Number(v).toLocaleString('pt-AO')} Kz`, n]} contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '11px', border: '1px solid #334155' }} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                <Area type="monotone" dataKey="Receitas" name="Receitas" stroke="#10b981" strokeWidth={2.5} fill="url(#tesRecWave)" />
                <Area type="monotone" dataKey="Despesas" name="Despesas" stroke="#e11d48" strokeWidth={2.5} fill="url(#tesDespWave)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Últimos Recibos & Cobranças</h3>
            <button type="button" onClick={() => onNavigate('pagamentos')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
              Ver Caixa →
            </button>
          </div>
          {transacoes.filter(t => t.status !== 'Anulado').length === 0 && recibos.length === 0 ? (
            <div className="p-6 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
              Sem recibos emitidos neste ano letivo.
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              {(transacoes.filter(t => t.status !== 'Anulado').length > 0 ? transacoes.filter(t => t.status !== 'Anulado').slice(0, 6) : recibos.slice(0, 6)).map((item: any) => (
                <div key={item.id} className="p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{item.alunoNome}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">{item.numeroRecibo} · {item.tipo || item.mesReferencia || 'Propina'}</div>
                  </div>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0 ml-2">
                    {Number(item.valorTotalKz || item.valorKz || item.valorPagoKz || 0).toLocaleString('pt-AO')} Kz
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
      </div>
    </div>
  );
};

/* =========================================================================
   8. BIBLIOTECÁRIO
   ========================================================================= */
export const BibliotecarioDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  mensagens,
  configSistema,
  onNavigate
}) => {
  const livros = useMemo(() => dbService.getBiblioteca().filter(b => b.escolaId === escola.id), [escola.id]);
  const acessos = useMemo(() => dbService.getAcessosBiblioteca(escola.id), [escola.id]);
  const categoriasCount = new Set(livros.map(l => l.categoria).filter(Boolean)).size;
  const emprestimos = acessos.filter(a => a.tipoAcesso === 'Emprestimo_Livro').length;

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge="Biblioteca Escolar"
        badgeClass="bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800"
        title={`Acervo & Leitura · ${escola.nomeOficial}`}
        subtitle="Gestão de livros e materiais pedagógicos digitais, registo de empréstimos e consultas dos estudantes."
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('biblioteca')}
              className="px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Library className="h-4 w-4 shrink-0" />
              <span>Abrir Biblioteca</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('horarios')}
              className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Horários</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('comunicacao')}
              className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Comunicados</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <WaveKpiCard
          gradId="bib_obras"
          primColor="#d97706"
          secColor="#f59e0b"
          borderClass="border-amber-200/75 dark:border-amber-800/60"
          primaryPct={Math.min(86, Math.max(24, livros.length * 4))}
          secondaryPct={Math.min(68, Math.max(16, categoriasCount * 10))}
          phase={0}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Obras no Acervo</span>
          <div className="text-2xl font-black text-slate-950 dark:text-white mt-1 tabular-nums">{livros.length}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{categoriasCount} área(s) temáticas</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="bib_acessos"
          primColor="#10b981"
          secColor="#06b6d4"
          borderClass="border-emerald-200/75 dark:border-emerald-800/60"
          primaryPct={Math.min(88, Math.max(22, acessos.length * 4))}
          secondaryPct={pctRatio(emprestimos, Math.max(acessos.length, 1), 18)}
          phase={1}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Acessos & Consultas</span>
          <div className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1 tabular-nums">{acessos.length}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{emprestimos} empréstimo(s) registado(s)</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="bib_avisos"
          primColor="#2563eb"
          secColor="#6366f1"
          borderClass="border-blue-200/75 dark:border-blue-800/60"
          primaryPct={Math.min(82, Math.max(20, mensagens.length * 8))}
          secondaryPct={Math.min(58, Math.max(14, categoriasCount * 6))}
          phase={2}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Comunicados Recentes</span>
          <div className="text-2xl font-black text-blue-700 dark:text-blue-400 mt-1 tabular-nums">{mensagens.length}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Avisos escolares recebidos</div>
        </WaveKpiCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Documentos & Livros Recentes</h3>
            <button type="button" onClick={() => onNavigate('biblioteca')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
              Gerir Acervo →
            </button>
          </div>
          {livros.length === 0 ? (
            <div className="p-6 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhum livro ou documento carregado na biblioteca escolar.
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              {livros.slice(0, 5).map(l => (
                <div key={l.id} className="p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{l.titulo}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">{l.autor} · {l.categoria}</div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0 ml-2">{l.classe || 'Geral'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
      </div>
    </div>
  );
};

/* =========================================================================
   9. ESTAGIÁRIO
   ========================================================================= */
export const EstagiarioDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  currentUser,
  mensagens,
  configSistema,
  resumoAssiduidadeAlunos,
  onNavigate
}) => {
  const horarios = useMemo(() => dbService.obterHorarios(escola.id, escola.anoLectivoActivo), [escola.id, escola.anoLectivoActivo]);
  const diaHoje = getDiaSemanaAtualPt();
  const aulasHoje = horarios.filter(h => h.diaSemana === diaHoje);

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge="Estágio Pedagógico / Administrativo"
        badgeClass="bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 border-sky-200 dark:border-sky-800"
        title={`Bem-vindo(a), ${currentUser.nomeCompleto}`}
        subtitle="Acompanhamento de horários escolares, apoio às chamadas diárias, calendário e comunicados."
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('horarios')}
              className="px-3.5 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span>Horários</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('presencas')}
              className="px-3.5 py-2 text-xs font-bold text-sky-900 dark:text-sky-200 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span>Fichas de Presenças</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('calendario_escolar')}
              className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Calendário Escolar</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <WaveKpiCard
          gradId="est_aulas"
          primColor="#0284c7"
          secColor="#06b6d4"
          borderClass="border-sky-200/75 dark:border-sky-800/60"
          primaryPct={pctRatio(aulasHoje.length, Math.max(horarios.length, 1), 38)}
          secondaryPct={Math.min(72, Math.max(18, horarios.length * 2))}
          phase={0}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Aulas Hoje ({diaHoje})</span>
          <div className="text-2xl font-black text-sky-700 dark:text-sky-400 mt-1 tabular-nums">{aulasHoje.length}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{horarios.length} tempos semanais na escola</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="est_chamadas"
          primColor="#10b981"
          secColor="#14b8a6"
          borderClass="border-emerald-200/75 dark:border-emerald-800/60"
          primaryPct={Math.min(86, Math.max(24, resumoAssiduidadeAlunos.turmasComChamadaHoje * 12))}
          secondaryPct={Math.min(72, Math.max(16, resumoAssiduidadeAlunos.presentesHoje * 2))}
          phase={1}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Chamadas Registadas Hoje</span>
          <div className="text-2xl font-black text-slate-950 dark:text-white mt-1 tabular-nums">{resumoAssiduidadeAlunos.turmasComChamadaHoje}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{resumoAssiduidadeAlunos.presentesHoje} presenças registadas</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="est_avisos"
          primColor="#6366f1"
          secColor="#a855f7"
          borderClass="border-indigo-200/75 dark:border-indigo-800/60"
          primaryPct={Math.min(82, Math.max(20, mensagens.length * 8))}
          secondaryPct={Math.min(54, Math.max(14, aulasHoje.length * 6))}
          phase={2}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Avisos Recebidos</span>
          <div className="text-2xl font-black text-slate-950 dark:text-white mt-1 tabular-nums">{mensagens.length}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Comunicação institucional</div>
        </WaveKpiCard>
      </div>

      <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
    </div>
  );
};

/* =========================================================================
   10. TÉCNICO DE TI
   ========================================================================= */
export const TecnicoTIDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  currentUser,
  funcionarios,
  mensagens,
  configSistema,
  usuariosOnline,
  usuarios24Horas,
  statusBanco,
  onNavigate,
  onOpenUsuariosModal
}) => {
  const visibilidadeUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola),
    [currentUser, escola]
  );
  const podeVerModulo = (tabId: string) =>
    visibilidadeUsuario.irrestrito || !visibilidadeUsuario.modulosBloqueados.has(tabId);
  const podeVerAuditoria =
    visibilidadeUsuario.irrestrito ||
    (visibilidadeUsuario.dadosSensiveis.verLogsAuditoriaSistema && podeVerModulo('auditoria_logs'));

  const contasSuspensas = funcionarios.filter(f => f.statusConta === 'Suspensa' || !f.ativo).length;
  const solicitacoesApoio = useMemo(
    () => dbService.getSolicitacoesApoioTecnico(escola.id),
    [escola.id]
  );
  const apoioAberto = solicitacoesApoio.filter(s => {
    const st = String(s.status || s.estado || '').toLowerCase();
    return st === 'aberto' || st === 'pendente' || st === 'em_atendimento';
  }).length;
  const logsRecentes = useMemo(
    () => (podeVerAuditoria ? dbService.getAuditoria().filter(l => l.escolaId === escola.id).slice(0, 6) : []),
    [escola.id, podeVerAuditoria]
  );

  return (
    <div className="space-y-6">
      <RoleHeaderCard
        badge="Tecnologias de Informação (DTI)"
        badgeClass="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700"
        title={`Infraestrutura, Contas & Segurança · ${escola.nomeOficial}`}
        subtitle="Gestão de credenciais RBAC, cópias de segurança, sincronização offline-first e auditoria criptográfica."
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            {podeVerModulo('usuarios_perfis') && (
              <button
                type="button"
                onClick={() => onNavigate('usuarios_perfis')}
                className="px-3.5 py-2 text-xs font-bold text-white bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 dark:hover:bg-blue-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserCog className="h-4 w-4 shrink-0" />
                <span>Usuários & Perfis</span>
              </button>
            )}
            {podeVerModulo('apoio_tecnico') && (
              <button
                type="button"
                onClick={() => onNavigate('apoio_tecnico')}
                className="px-3.5 py-2 text-xs font-bold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LifeBuoy className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Apoio Técnico DTI</span>
              </button>
            )}
            {podeVerModulo('backup_restauro') && (
              <button
                type="button"
                onClick={() => onNavigate('backup_restauro')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Database className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Backup & Restauro</span>
              </button>
            )}
            {podeVerAuditoria && (
              <button
                type="button"
                onClick={() => onNavigate('auditoria_logs')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Auditoria AES-256</span>
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <WaveKpiCard
          gradId="ti_sessoes"
          primColor="#10b981"
          secColor="#06b6d4"
          borderClass="border-emerald-200/75 dark:border-emerald-800/60"
          primaryPct={pctRatio(usuariosOnline.length, Math.max(usuarios24Horas.length, 1), 40)}
          secondaryPct={Math.min(82, Math.max(18, usuarios24Horas.length * 6))}
          phase={0}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Sessões Online / 24h</span>
            <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-slate-950 dark:text-white tabular-nums">{usuariosOnline.length}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">/ {usuarios24Horas.length} em 24h</span>
          </div>
          <button type="button" onClick={onOpenUsuariosModal} className="text-[11px] font-bold text-blue-700 dark:text-blue-400 hover:underline mt-1 cursor-pointer">
            Auditar sessões →
          </button>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="ti_contas"
          primColor="#2563eb"
          secColor="#4f46e5"
          borderClass="border-blue-200/75 dark:border-blue-800/60"
          primaryPct={pctRatio(Math.max(0, funcionarios.length - contasSuspensas), funcionarios.length, 52)}
          secondaryPct={pctRatio(contasSuspensas, funcionarios.length, 14)}
          phase={1}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Contas de Utilizador</span>
          <div className="text-2xl font-black text-slate-950 dark:text-white mt-2 tabular-nums">{funcionarios.length}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{contasSuspensas} suspensa(s) / inativa(s)</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="ti_storage"
          primColor="#7c3aed"
          secColor="#a855f7"
          borderClass="border-violet-200/75 dark:border-violet-800/60"
          primaryPct={Math.min(88, Math.max(24, Math.round(statusBanco.totalRegistos / 12)))}
          secondaryPct={Math.min(62, Math.max(16, usuarios24Horas.length * 4))}
          phase={2}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Armazenamento Local</span>
          <div className="text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-2 font-mono tabular-nums">{statusBanco.tamanhoFormatado}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{statusBanco.totalRegistos} registos em cache offline</div>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="ti_apoio"
          primColor={apoioAberto > 0 ? '#f59e0b' : '#10b981'}
          secColor={apoioAberto > 0 ? '#f43f5e' : '#06b6d4'}
          borderClass={apoioAberto > 0 ? 'border-amber-200/75 dark:border-amber-800/60' : 'border-emerald-200/75 dark:border-emerald-800/60'}
          primaryPct={pctRatio(apoioAberto, solicitacoesApoio.length, 24)}
          secondaryPct={pctRatio(Math.max(0, solicitacoesApoio.length - apoioAberto), solicitacoesApoio.length, 46)}
          phase={3}
        >
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Chamados Apoio DTI</span>
          <div className={`text-2xl font-black mt-2 tabular-nums ${apoioAberto > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {apoioAberto}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{solicitacoesApoio.length} total registado</div>
        </WaveKpiCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {podeVerAuditoria ? (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Server className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Registos Recentes de Auditoria</span>
              </h3>
              <button type="button" onClick={() => onNavigate('auditoria_logs')} className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
                Ver Logs →
              </button>
            </div>
            {logsRecentes.length === 0 ? (
              <div className="p-6 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
                Sem registos de auditoria nesta escola.
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                {logsRecentes.map(l => (
                  <div key={l.id} className="p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{l.acao}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{l.utilizadorNome || l.usuarioNome} · {l.detalhe || l.detalhes}</div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">{(l.dataHora || '').slice(0, 16)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs flex items-center justify-center text-center">
            <div className="space-y-1">
              <ShieldCheck className="h-6 w-6 text-slate-400 mx-auto" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Registos de Auditoria Restritos</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Visualização reservada pela Direção Geral.</p>
            </div>
          </div>
        )}

        <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
      </div>
    </div>
  );
};

// ============================================================================
// 11. PAINEL DO AUXILIAR DE LIMPEZA
// ============================================================================
export const AuxiliarLimpezaDashboard: React.FC<SharedRoleDashboardProps> = ({
  escola,
  currentUser,
  mensagens,
  configSistema,
  onNavigate
}) => {
  const vis = useMemo(() => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola), [currentUser, escola]);
  const podeVerModulo = (tabId: string) => vis.irrestrito || !vis.modulosBloqueados.has(tabId);

  const materiais = useMemo(() => dbService.getMateriaisLimpeza(escola.id), [escola.id]);
  const movimentos = useMemo(
    () => dbService.getMovimentosLimpeza(escola.id).slice(0, 6),
    [escola.id]
  );
  const minhasFerias = useMemo(
    () =>
      dbService
        .getMapasFerias(escola.id)
        .filter((f) => f.funcionarioId === currentUser.id && f.estado !== 'Cancelada')
        .sort((a, b) => a.dataInicio.localeCompare(b.dataInicio)),
    [escola.id, currentUser.id]
  );

  const totalMateriais = materiais.length;
  const totalUnidades = materiais.reduce((acc, m) => acc + Number(m.quantidadeAtual || 0), 0);
  const materiaisAlerta = materiais.filter(
    (m) => Number(m.quantidadeAtual || 0) <= Number(m.quantidadeMinima || 0)
  );
  const proximaFerias = minhasFerias[0];

  return (
    <div className="space-y-5">
      <RoleHeaderCard
        badge={currentUser.cargo || 'Auxiliar de Limpeza'}
        badgeClass="bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-800"
        title={`Higiene, Manutenção & Estoque de Limpeza · ${escola.nomeOficial}`}
        subtitle="Consulte e movimente o estoque de materiais de limpeza, verifique alertas de reposição, acompanhe o seu mapa de férias e comunicados internos."
        configSistema={configSistema}
        escola={escola}
        actions={
          <>
            {podeVerModulo('estoque_limpeza') && (
              <button
                type="button"
                onClick={() => onNavigate('estoque_limpeza')}
                className="px-3.5 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <PackageCheck className="h-4 w-4 shrink-0" />
                <span>Movimentar Estoque</span>
              </button>
            )}
            {podeVerModulo('mapa_ferias') && (
              <button
                type="button"
                onClick={() => onNavigate('mapa_ferias')}
                className="px-3.5 py-2 text-xs font-bold text-purple-900 dark:text-purple-200 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarDays className="h-4 w-4 shrink-0" />
                <span>Mapa de Férias</span>
              </button>
            )}
            {podeVerModulo('calendario_escolar') && (
              <button
                type="button"
                onClick={() => onNavigate('calendario_escolar')}
                className="px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Calendário Escolar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('minhas_financas')}
              className="px-3.5 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Wallet className="h-4 w-4 shrink-0" />
              <span>Minhas Finanças</span>
            </button>
          </>
        }
      />

      {/* 4 Indicadores Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <WaveKpiCard
          gradId="limp_itens"
          primColor="#0d9488"
          secColor="#06b6d4"
          borderClass="border-teal-200/75 dark:border-teal-800/60"
          primaryPct={Math.min(86, Math.max(24, totalMateriais * 6))}
          secondaryPct={pctRatio(Math.max(0, totalMateriais - materiaisAlerta.length), totalMateriais, 40)}
          phase={0}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Itens no Catálogo</span>
            <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">{totalMateriais}</p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Materiais de limpeza registados</span>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="limp_unidades"
          primColor="#10b981"
          secColor="#84cc16"
          borderClass="border-emerald-200/75 dark:border-emerald-800/60"
          primaryPct={Math.min(88, Math.max(24, totalUnidades * 2))}
          secondaryPct={Math.min(62, Math.max(18, totalMateriais * 5))}
          phase={1}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Unidades Disponíveis</span>
            <PackageCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">{totalUnidades}</p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Stock físico atual na escola</span>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="limp_alerta"
          primColor={materiaisAlerta.length > 0 ? '#f43f5e' : '#10b981'}
          secColor={materiaisAlerta.length > 0 ? '#f59e0b' : '#14b8a6'}
          borderClass={materiaisAlerta.length > 0 ? 'border-rose-200/75 dark:border-rose-800/60' : 'border-emerald-200/75 dark:border-emerald-800/60'}
          primaryPct={pctRatio(materiaisAlerta.length, totalMateriais, 18)}
          secondaryPct={pctRatio(Math.max(0, totalMateriais - materiaisAlerta.length), totalMateriais, 52)}
          phase={2}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Alertas de Stock</span>
            <AlertTriangle className={`h-4 w-4 ${materiaisAlerta.length > 0 ? 'text-rose-600' : 'text-emerald-600'}`} />
          </div>
          <p className={`text-2xl font-black mt-1.5 tabular-nums ${materiaisAlerta.length > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
            {materiaisAlerta.length}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {materiaisAlerta.length > 0 ? 'Abaixo ou no stock mínimo' : 'Todos os níveis normais'}
          </span>
        </WaveKpiCard>

        <WaveKpiCard
          gradId="limp_ferias"
          primColor="#9333ea"
          secColor="#ec4899"
          borderClass="border-purple-200/75 dark:border-purple-800/60"
          primaryPct={proximaFerias ? 68 : 28}
          secondaryPct={proximaFerias ? 34 : 16}
          phase={3}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>As Minhas Férias</span>
            <CalendarDays className="h-4 w-4 text-purple-600 dark:text-purple-400" />
          </div>
          <p className="text-lg font-black text-purple-800 dark:text-purple-300 mt-1.5 truncate">
            {proximaFerias
              ? `${proximaFerias.dataInicio.split('-').reverse().join('/')} → ${proximaFerias.dataFim.split('-').reverse().join('/')}`
              : 'Sem escala definida'}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {proximaFerias ? `Estado: ${proximaFerias.estado.replace('_', ' ')}` : 'Consulte o Mapa de Férias'}
          </span>
        </WaveKpiCard>
      </div>

      {/* Painéis Inferiores */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <PackageCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>Últimas Movimentações & Materiais em Atenção</span>
            </h3>
            {podeVerModulo('estoque_limpeza') && (
              <button
                type="button"
                onClick={() => onNavigate('estoque_limpeza')}
                className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Abrir Estoque →
              </button>
            )}
          </div>

          {materiaisAlerta.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-1.5">
              <p className="text-xs font-bold text-rose-800 dark:text-rose-200 flex items-center space-x-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Materiais a necessitar reposição:</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {materiaisAlerta.slice(0, 6).map((m) => (
                  <span
                    key={m.id}
                    className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-700 text-[11px] font-bold text-rose-800 dark:text-rose-200"
                  >
                    {m.nome}: {m.quantidadeAtual} {m.unidade}
                  </span>
                ))}
              </div>
            </div>
          )}

          {movimentos.length === 0 ? (
            <div className="p-6 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs text-slate-500 dark:text-slate-400">
              Ainda não foram registadas movimentações no estoque de limpeza.
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              {movimentos.map((mov) => (
                <div
                  key={mov.id}
                  className="p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between gap-2"
                >
                  <div className="flex items-center space-x-2 min-w-0">
                    {mov.tipo === 'Entrada' ? (
                      <ArrowDownCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <ArrowUpCircle className="h-4 w-4 text-amber-600 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {mov.materialNome} · {mov.tipo} ({mov.quantidade} {mov.unidade})
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        Por: {mov.responsavelNome} {mov.motivo ? `· ${mov.motivo}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                    {mov.data.split('-').reverse().join('/')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <RecentNoticesCard mensagens={mensagens} onNavigateComunicacao={() => onNavigate('comunicacao')} />
      </div>
    </div>
  );
};
