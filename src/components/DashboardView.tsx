import React, { useState, useEffect, useMemo } from 'react';
import { 
  Building2, 
  Users, 
  Award, 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  Gavel, 
  ArrowUpRight, 
  BarChart3, 
  ShieldAlert, 
  Server, 
  Activity, 
  HeartHandshake,
  FileSpreadsheet,
  Key,
  FileText,
  CheckCircle2,
  UserCheck,
  Calendar,
  ShieldCheck,
  BookOpen,
  Unlock,
  Radio,
  Database,
  Cpu,
  Lock,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Wallet,
  X,
  Eye,
  EyeOff,
  Search,
  CheckSquare,
  CalendarCheck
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
  UserRole,
  ComissaoJuri,
  SessaoAtivaUsuario
} from '../types';
import { dbService } from '../services/storage';
import { securityEngine, AlertaSegurancaVisual } from '../services/securityEngine';
import { InsigniaAngola } from '../constants/insignia';
import { StudentRankingSection } from './StudentRankingSection';
import { SchoolTrimesterProgressionChart } from './SchoolTrimesterProgressionChart';

const ParentStudentReportView = React.lazy(() =>
  import('./ParentStudentReportView').then((m) => ({ default: m.ParentStudentReportView }))
);
import { downloadExcelFile, downloadJsonFile } from '../utils/curriculoAngola';
import {
  obterInformacaoEscala,
  calcularAproveitamentoPautaGeralAlunos,
  calcularMediaGeralDaClasse,
  calcularValorDisciplinaPeriodo,
  calcularMACEstudante,
  calcularNotaTrimestralDinamica,
  obterDisciplinasDaClasseComCurso,
  normalizarNomeDisc,
  isPeriodoGenuinamenteFechado,
  extrairNumeroPeriodo,
  EstadoComponentesPeriodoTurma
} from '../services/macEngine';
import {
  calcularEvolucaoFinanceiraMensal,
  calcularDividaRealPropinas,
  normalizarMovimentosReceita
} from '../utils/financialAnalytics';
import {
  normalizarClasse,
  TODAS_CLASSES_OFICIAIS_MED,
  resolverDisciplinaCanonicalNoContexto,
  normalizarNomeSimplesDisciplina,
  isSegundoCiclo
} from '../services/academicHierarchyService';
import { ordenarClassesMED } from '../utils/enrollmentProgression';
import { calcularProgressoLancamentoDocente } from '../utils/teacherProgressHelper';
import { DocumentExpiryBanner } from './DocumentExpiryBanner';
import { avaliarEstadoDocumento, getDataValidadeAluno } from '../utils/documentExpiryHelper';
import {
  SharedRoleDashboardProps,
  SubdiretorPedagogicoDashboard,
  SubdiretorAdministrativoDashboard,
  ProfessorDashboard,
  SecretariaDashboard,
  CoordenadorTurnoDashboard,
  CoordenadorDisciplinaDashboard,
  TesoureiroDashboard,
  BibliotecarioDashboard,
  EstagiarioDashboard,
  TecnicoTIDashboard,
  AuxiliarLimpezaDashboard,
  WaveKpiCard,
  pctRatio
} from './RoleDashboards';

interface DashboardViewProps {
  escola: Escola;
  escolas?: Escola[];
  currentUser: Funcionario;
  alunos: Aluno[];
  funcionarios: Funcionario[];
  turmas: Turma[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  onNavigate: (tab: any) => void;
  onOpenSecurityModal?: () => void;
  onOpenTour?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  escola,
  escolas: propsEscolas,
  currentUser,
  alunos,
  funcionarios,
  turmas,
  notasConsolidadas,
  onNavigate,
  onOpenSecurityModal,
  onOpenTour
}) => {
  const [syncTick, setSyncTick] = useState(0);

  // Lista de todas as escolas (apenas AdminGeral lê dados globais de toda a rede; demais perfis lêem escopo estrito da escola e ano ativo)
  const isAdminGeralRole = currentUser.role === 'AdminGeral';
  const anoAtivoDash = (escola.anoLectivoActivo || '').trim();
  const todasEscolas = useMemo(() => propsEscolas || dbService.getEscolas(), [propsEscolas, syncTick]);
  const todosAlunos = useMemo(
    () => (isAdminGeralRole ? dbService.getAlunos() : alunos),
    [isAdminGeralRole, alunos, syncTick]
  );
  const todosFuncionarios = useMemo(
    () => (isAdminGeralRole ? dbService.getFuncionarios() : funcionarios),
    [isAdminGeralRole, funcionarios, syncTick]
  );
  const todasTurmas = useMemo(
    () => (isAdminGeralRole ? dbService.getTurmas() : turmas),
    [isAdminGeralRole, turmas, syncTick]
  );
  const todasNotasConsolidadas = useMemo(
    () => (isAdminGeralRole ? dbService.getNotasConsolidadas() : notasConsolidadas),
    [isAdminGeralRole, notasConsolidadas, syncTick]
  );
  const atribuicoes = useMemo(
    () => dbService.getAtribuicoes(escola.id, anoAtivoDash),
    [escola.id, anoAtivoDash, syncTick]
  );
  const mensagens = useMemo(
    () => dbService.getMensagens(escola.id, anoAtivoDash),
    [escola.id, anoAtivoDash, syncTick]
  );
  const recibos = useMemo(
    () => dbService.getRecibos(escola.id, anoAtivoDash),
    [escola.id, anoAtivoDash, syncTick]
  );
  const configSistema = useMemo(() => dbService.getConfiguracaoSistema(), [syncTick]);

  const [avisoSucesso, setAvisoSucesso] = useState<string | null>(null);
  const [avisoErro, setAvisoErro] = useState<string | null>(null);
  const [educandoSelecionadoId, setEducandoSelecionadoId] = useState<string>('');

  // Modal de Alteração de Senha de Diretores (Exclusivo Admin Geral)
  const [modalSenhaDiretorOpen, setModalSenhaDiretorOpen] = useState(false);
  const [diretorSelecionado, setDiretorSelecionado] = useState<Funcionario | null>(null);
  const [escolaDoDiretor, setEscolaDoDiretor] = useState<Escola | null>(null);
  const [novaSenhaDiretor, setNovaSenhaDiretor] = useState('');
  const [mostrarSenhaDiretor, setMostrarSenhaDiretor] = useState(false);
  const [salvandoSenha, setSalvandoSenha] = useState(false);

  // Modal / Input de Desbloqueio Rápido de Credenciais
  const [identificadorDesbloqueioRapido, setIdentificadorDesbloqueioRapido] = useState('');
  const [statusBanco] = useState(() => dbService.verificarIntegridadeBanco());

  // Filtros do painel "Resumo Geral" (Exclusivo Admin Geral)
  const [resumoBusca, setResumoBusca] = useState('');
  const [resumoProvincia, setResumoProvincia] = useState('TODAS');
  const [resumoApenasPendencias, setResumoApenasPendencias] = useState(false);

  const [uiDesignMode, setUiDesignMode] = useState<'classico' | 'moderno_hub'>(() => dbService.getUiDesignMode());
  const [hubCorDestaque, setHubCorDestaque] = useState<string>(() => dbService.getHubCorDestaque());

  useEffect(() => {
    const refreshLiveData = () => {
      setSyncTick(t => t + 1);
      setUiDesignMode(dbService.getUiDesignMode());
      setHubCorDestaque(dbService.getHubCorDestaque());
    };
    window.addEventListener('sge_dados_atualizados_remoto', refreshLiveData);
    window.addEventListener('sge_ano_lectivo_alterado', refreshLiveData);
    window.addEventListener('storage', refreshLiveData);
    window.addEventListener('sge_presencas_atualizadas', refreshLiveData);
    window.addEventListener('sge_ui_design_changed', refreshLiveData);
    window.addEventListener('sge_configuracao_sistema_atualizada', refreshLiveData);
    return () => {
      window.removeEventListener('sge_dados_atualizados_remoto', refreshLiveData);
      window.removeEventListener('sge_ano_lectivo_alterado', refreshLiveData);
      window.removeEventListener('storage', refreshLiveData);
      window.removeEventListener('sge_presencas_atualizadas', refreshLiveData);
      window.removeEventListener('sge_ui_design_changed', refreshLiveData);
      window.removeEventListener('sge_configuracao_sistema_atualizada', refreshLiveData);
    };
  }, []);

  // Monitorização em tempo real de falhas de login pelo securityEngine (Exclusivo Admin Geral)
  const [alertasSeguranca, setAlertasSeguranca] = useState<AlertaSegurancaVisual[]>(() => {
    return currentUser.role === 'AdminGeral' ? securityEngine.obterAlertasDashboard() : [];
  });

  useEffect(() => {
    if (currentUser.role !== 'AdminGeral') {
      setAlertasSeguranca([]);
      return;
    }
    // Subscrever métricas do securityEngine
    const unsubscribe = securityEngine.subscrever((metrics) => {
      setAlertasSeguranca(metrics.alertasVisuais || []);
    });

    const handleSecurityEvent = () => {
      setAlertasSeguranca(securityEngine.obterAlertasDashboard());
    };

    window.addEventListener('sge_security_alert', handleSecurityEvent);
    window.addEventListener('sge_security_alert_cleared', handleSecurityEvent);

    return () => {
      unsubscribe();
      window.removeEventListener('sge_security_alert', handleSecurityEvent);
      window.removeEventListener('sge_security_alert_cleared', handleSecurityEvent);
    };
  }, [currentUser.role]);

  const handleDesbloquearConta = (identificador: string) => {
    dbService.desbloquearContaUtilizador(identificador, `${currentUser.nomeCompleto} (${currentUser.role})`);
    setAlertasSeguranca(securityEngine.obterAlertasDashboard());
    setAvisoSucesso(`Conta de "${identificador}" desbloqueada com sucesso.`);
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  const handleResolverAlerta = (alertaId: string) => {
    securityEngine.resolverAlertaDashboard(alertaId, `${currentUser.nomeCompleto} (${currentUser.role})`);
    setAlertasSeguranca(securityEngine.obterAlertasDashboard());
  };

  const handleSimularFalhasTeste = () => {
    // Simula 3 tentativas falhadas de autenticação para teste instantâneo
    dbService.registarTentativaLogin('diretor.teste@med.gov.ao', false, '197.234.12.89');
    dbService.registarTentativaLogin('diretor.teste@med.gov.ao', false, '197.234.12.89');
    dbService.registarTentativaLogin('diretor.teste@med.gov.ao', false, '197.234.12.89');
    setAlertasSeguranca(securityEngine.obterAlertasDashboard());
  };

  const handleAbrirModalSenhaDiretor = (esc: Escola) => {
    const diretor = dbService.encontrarDiretorDaEscola(esc, todosFuncionarios);
    if (diretor) {
      setDiretorSelecionado(diretor);
      setEscolaDoDiretor(esc);
      setNovaSenhaDiretor(diretor.password || 'Dir2026!');
      setModalSenhaDiretorOpen(true);
    } else {
      setAvisoErro(`Nenhum Diretor Geral associado a "${esc.nomeOficial}". Aceda à "Rede de Escolas" para nomear o titular.`);
      setTimeout(() => setAvisoErro(null), 5000);
    }
  };

  const handleSalvarSenhaDiretor = async () => {
    if (!diretorSelecionado || !novaSenhaDiretor.trim()) return;
    setSalvandoSenha(true);
    try {
      await dbService.alterarSenhaPorOperador(diretorSelecionado.id, novaSenhaDiretor.trim(), currentUser);
      securityEngine.resetarBloqueioCredenciais(diretorSelecionado.email || diretorSelecionado.id, currentUser.nomeCompleto);
      setModalSenhaDiretorOpen(false);
      setAvisoSucesso(`Palavra-passe de ${diretorSelecionado.nomeCompleto} atualizada com cifragem AES-256 e acesso desbloqueado!`);
      setTimeout(() => setAvisoSucesso(null), 4500);
    } catch (err: any) {
      setAvisoErro(err?.message || 'Falha ao atualizar a palavra-passe do Diretor.');
      setTimeout(() => setAvisoErro(null), 5000);
    } finally {
      setSalvandoSenha(false);
    }
  };

  const gerarSenhaForteDiretor = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let pass = 'Dir';
    for (let i = 0; i < 6; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    pass += '!';
    setNovaSenhaDiretor(pass);
  };

  const handleDesbloqueioRapidoManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!identificadorDesbloqueioRapido.trim()) return;
    dbService.desbloquearContaUtilizador(identificadorDesbloqueioRapido.trim(), `${currentUser.nomeCompleto} (${currentUser.role})`);
    securityEngine.resetarBloqueioCredenciais(identificadorDesbloqueioRapido.trim(), currentUser.nomeCompleto);
    setAlertasSeguranca(securityEngine.obterAlertasDashboard());
    setAvisoSucesso(`Bloqueio de "${identificadorDesbloqueioRapido.trim()}" resetado com sucesso. O utilizador pode tentar entrar novamente.`);
    setIdentificadorDesbloqueioRapido('');
    setTimeout(() => setAvisoSucesso(null), 4500);
  };

  // Perfis (cobertura completa dos 18 papéis do sistema)
  const role: UserRole = currentUser.role;
  const isAdminGeral = role === 'AdminGeral';
  const isDiretor = role === 'DiretorGeral';
  const isSubdiretorPedagogico = role === 'SubdiretorPedagogico' || role === 'CoordenadorPedagogico';
  const isSubdiretorAdministrativo = role === 'SubdiretorAdministrativo' || role === 'SubdirectorAdministrativo';
  const isProfessor = role === 'Professor';
  const isSecretaria = role === 'Secretaria' || role === 'ChefeSecretaria' || role === 'Secretario' || role === 'SecretarioEscolar';
  const isCoordenadorTurno = role === 'CoordenadorTurno';
  const isCoordenadorDisciplina = role === 'CoordenadorDisciplina';
  const isTesoureiro = role === 'Tesoureiro';
  const isBibliotecario = role === 'Bibliotecario';
  const isEstagiario = role === 'Estagiario';
  const isTecnicoTI = role === 'TecnicoTI';
  const isAuxiliarLimpeza = role === 'AuxiliarLimpeza';
  const isEncarregado = role === 'Encarregado';

  const visibilidadeUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola),
    [currentUser, escola]
  );
  const podeVerModuloDash = (tabId: string) =>
    visibilidadeUsuario.irrestrito || !visibilidadeUsuario.modulosBloqueados.has(tabId);

  const isClassePrimariaDash = (classeStr?: string): boolean => {
    const norm = (classeStr || '').trim().toLowerCase();
    return norm.includes('inicia') || ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª', '1a', '2a', '3a', '4a', '5a', '6a', '1', '2', '3', '4', '5', '6'].includes(norm);
  };

  // Métricas do Painel do Aluno e Rendimento (100% Reais com motor MAC/MED e ausentes = 0)
  const alunosComNota = useMemo(() => {
    const anoRef = (escola.anoLectivoActivo || '').trim();
    const presencasAlunos = dbService.obterPresencasAlunos(undefined, undefined, escola.id, anoRef);
    const notasIndividuais = dbService.getNotas(escola.id, anoRef);
    const avaliacoes = dbService.getAvaliacoes(escola.id, anoRef);
    const disciplinasAno = dbService.getDisciplinas(escola.id, anoRef);
    const regrasMAC = dbService.obterRegrasMAC();
    const regimePeriodos = dbService.getRegimePeriodosAtivo(escola.id, anoRef);
    const periodosConfig = dbService.getPeriodosLetivos(escola.id, anoRef);
    const nppAtivo = escola.nppAtivo !== false;

    const turmasById = new Map<string, Turma>(turmas.map(t => [t.id, t]));
    const notasConsAno = anoRef ? notasConsolidadas.filter(n => n.anoLectivo === anoRef) : notasConsolidadas;
    const notasConsPorTurma = new Map<string, NotaTrimestralConsolidada[]>();
    notasConsAno.forEach(n => {
      const tId = n.turmaId || alunos.find(a => a.id === n.alunoId)?.turmaId || '';
      if (!tId) return;
      const arr = notasConsPorTurma.get(tId) || [];
      arr.push(n);
      notasConsPorTurma.set(tId, arr);
    });

    const avsEscola = avaliacoes.filter(av => av.escolaId === escola.id && (!anoRef || av.anoLectivo === anoRef));
    const avEscolaIds = new Set(avsEscola.map(av => av.id));

    return alunos
      .filter(a => a.estado !== 'Desistente' && a.estado !== 'Transferido')
      .map(aluno => {
        const turmaAluno = turmasById.get(aluno.turmaId);
        const classeEfetiva = turmaAluno?.classe || aluno.classeId || '7ª';
        const cursoEfetivo = isSegundoCiclo(classeEfetiva) ? turmaAluno?.curso : undefined;
        const escalaInfo = obterInformacaoEscala(classeEfetiva, turmaAluno?.nivelEnsino);
        const regra =
          regrasMAC.find(r => r.escolaId === escola.id && (r.classe || '').toLowerCase() === classeEfetiva.toLowerCase()) ||
          regrasMAC.find(r => r.escolaId === escola.id && turmaAluno?.nivelEnsino && r.nivelEnsino === turmaAluno.nivelEnsino) ||
          regrasMAC[0];

        const notasDoAluno = notasConsAno.filter(n => n.alunoId === aluno.id);
        const notasTurma = aluno.turmaId ? (notasConsPorTurma.get(aluno.turmaId) || []) : [];
        let mediaGeral = 0;
        let faltasNotas = 0;

        if (notasDoAluno.length > 0 || notasTurma.length > 0) {
          const porDisc = new Map<string, NotaTrimestralConsolidada[]>();
          notasDoAluno.forEach(n => {
            const discCanon = resolverDisciplinaCanonicalNoContexto({
              disciplinas: disciplinasAno,
              disciplinaId: n.disciplinaId,
              disciplinaNome: n.disciplinaNome,
              classe: classeEfetiva,
              curso: cursoEfetivo,
              escolaId: escola.id,
              anoLectivo: anoRef
            });
            const k = (discCanon?.id || n.disciplinaId || normalizarNomeDisc(n.disciplinaNome)).trim();
            if (!k) return;
            const list = porDisc.get(k) || [];
            list.push(n);
            porDisc.set(k, list);
          });

          const maxPeriodReg = (regimePeriodos === 'Semestral' ? 2 : 3) as 1 | 2 | 3;
          const finalFechadoDash = isPeriodoGenuinamenteFechado(maxPeriodReg, periodosConfig, notasTurma, regimePeriodos);
          const obrigatorias =
            finalFechadoDash && turmaAluno
              ? obterDisciplinasDaClasseComCurso(disciplinasAno, classeEfetiva, [turmaAluno])
              : [];
          const discKeys = new Set<string>(Array.from(porDisc.keys()));
          obrigatorias.forEach(d => { if (d.id) discKeys.add(d.id); });
          notasTurma.forEach(n => {
            const discCanon = resolverDisciplinaCanonicalNoContexto({
              disciplinas: disciplinasAno,
              disciplinaId: n.disciplinaId,
              disciplinaNome: n.disciplinaNome,
              classe: classeEfetiva,
              curso: cursoEfetivo,
              escolaId: escola.id,
              anoLectivo: anoRef
            });
            const k = (discCanon?.id || n.disciplinaId || normalizarNomeDisc(n.disciplinaNome)).trim();
            if (k) discKeys.add(k);
          });

          if (discKeys.size === 0) return null;

          const valoresDisc: number[] = [];
          discKeys.forEach(k => {
            const recs = porDisc.get(k) || [];
            if (recs.length === 0) {
              if (notasTurma.length > 0) valoresDisc.push(0);
              return;
            }
            const compPeriodo = new Map<1 | 2 | 3, EstadoComponentesPeriodoTurma>();
            ([1, 2, 3] as Array<1 | 2 | 3>).forEach((p) => {
              const recsPeriodoTurma = notasTurma.filter(nt => {
                const ntK = (resolverDisciplinaCanonicalNoContexto({
                  disciplinas: disciplinasAno,
                  disciplinaId: nt.disciplinaId,
                  disciplinaNome: nt.disciplinaNome,
                  classe: classeEfetiva,
                  curso: cursoEfetivo,
                  escolaId: escola.id,
                  anoLectivo: anoRef
                })?.id || nt.disciplinaId || normalizarNomeDisc(nt.disciplinaNome)).trim();
                const pn = extrairNumeroPeriodo(nt.trimestre) || 1;
                return ntK === k && (regimePeriodos === 'Semestral' && pn === 3 ? 2 : pn) === p;
              });
              if (recsPeriodoTurma.length > 0) {
                const hasNpp = nppAtivo && recsPeriodoTurma.some(r => typeof r.npp === 'number' && !isNaN(r.npp));
                const hasNpt = recsPeriodoTurma.some(r => (typeof r.npt === 'number' && !isNaN(r.npt)) || (typeof r.provaTrimestral === 'number' && !isNaN(r.provaTrimestral)));
                const hasMac = recsPeriodoTurma.some(r => typeof r.mac === 'number' && !isNaN(r.mac) && (r.mac > 0 || (!hasNpp && !hasNpt)));
                const triFech = isPeriodoGenuinamenteFechado(p, periodosConfig, notasTurma, regimePeriodos);
                compPeriodo.set(p, {
                  mac: hasMac,
                  npp: hasNpp,
                  npt: hasNpt,
                  fecharTotal: triFech || (hasMac && (!nppAtivo || hasNpp) && hasNpt)
                });
              }
            });
            const val = calcularValorDisciplinaPeriodo(
              recs,
              'anual',
              classeEfetiva,
              regra,
              nppAtivo,
              regimePeriodos,
              periodosConfig,
              undefined,
              false,
              compPeriodo
            );
            valoresDisc.push(val !== null && !isNaN(val) ? val : 0);
          });

          if (valoresDisc.length === 0) return null;
          mediaGeral = valoresDisc.reduce((acc, v) => acc + v, 0) / valoresDisc.length;
          faltasNotas = notasDoAluno.reduce((acc, curr) => acc + (curr.faltas || 0), 0);
        } else {
          const avsTurma = avsEscola.filter(av => av.turmaId === aluno.turmaId);
          const avsTurmaAtivas = avsTurma.filter(av =>
            notasIndividuais.some(ni => ni.avaliacaoId === av.id && typeof ni.valorNota === 'number')
          );
          if (avsTurmaAtivas.length > 0 && regra) {
            const resMac = calcularMACEstudante(
              aluno.id,
              avsTurmaAtivas,
              notasIndividuais,
              regra,
              turmaAluno?.nivelEnsino || 'ICiclo',
              classeEfetiva
            );
            mediaGeral = resMac.macCalculada;
          } else {
            const macAluno = notasIndividuais
              .filter(ni => ni.alunoId === aluno.id && avEscolaIds.has(ni.avaliacaoId))
              .map(ni => ni.valorNota ?? (ni as any).valor)
              .filter((v): v is number => typeof v === 'number' && !isNaN(v) && v >= 0);
            if (macAluno.length === 0) return null;
            mediaGeral = macAluno.reduce((acc, v) => acc + v, 0) / macAluno.length;
          }
        }

        const faltasFolha = presencasAlunos.filter(
          p => p.alunoId === aluno.id && (p.estado === 'Falta_Injustificada' || p.estado === 'Falta_Justificada')
        ).length;
        const faltasTotal = Math.max(faltasNotas, faltasFolha);

        const escala = escalaInfo.escalaMaxima;
        const notaAprov = regra?.notaMinimaAprovacao ?? (escala === 10 ? 5.0 : 9.5);
        const isAprovado = mediaGeral >= notaAprov;

        return {
          aluno,
          media: Math.round(mediaGeral * 10) / 10,
          faltas: faltasTotal,
          escala,
          isAprovado
        };
      })
      .filter((a): a is NonNullable<typeof a> => a !== null);
  }, [alunos, notasConsolidadas, turmas, escola.id, escola.anoLectivoActivo, escola.nppAtivo, syncTick]);

  // Quadro de Honra: estritamente alunos APROVADOS e com < 3 faltas
  const melhoresAlunos = useMemo(() => {
    return [...alunosComNota]
      .filter(a => a.isAprovado && a.faltas < 3)
      .sort((a, b) => (b.media / b.escala) - (a.media / a.escala))
      .slice(0, 5);
  }, [alunosComNota]);

  // Atenção Especial: estritamente abaixo da média ou >= 3 faltas, SEM sobreposição ao Quadro de Honra
  const alunosEmRisco = useMemo(() => {
    const melhoresIds = new Set(melhoresAlunos.map(m => m.aluno.id));
    return alunosComNota
      .filter(a => !melhoresIds.has(a.aluno.id) && (a.faltas >= 3 || !a.isAprovado))
      .sort((a, b) => (a.media / a.escala) - (b.media / b.escala));
  }, [alunosComNota, melhoresAlunos]);

  const regrasMACDash = useMemo(() => dbService.obterRegrasMAC(), [syncTick]);
  const jurisTodasDash = useMemo(
    () => isAdminGeral ? dbService.getJuris() : dbService.getJuris(escola.id, escola.anoLectivoActivo),
    [isAdminGeral, escola.id, escola.anoLectivoActivo, syncTick]
  );
  const avaliacoesTodasDash = useMemo(
    () => isAdminGeral ? dbService.getAvaliacoes() : dbService.getAvaliacoes(escola.id, escola.anoLectivoActivo),
    [isAdminGeral, escola.id, escola.anoLectivoActivo, syncTick]
  );
  const notasIndividuaisTodasDash = useMemo(
    () => isAdminGeral ? dbService.getNotas() : dbService.getNotas(escola.id, escola.anoLectivoActivo),
    [isAdminGeral, escola.id, escola.anoLectivoActivo, syncTick]
  );
  const horariosProvasDash = useMemo(
    () => dbService.getHorariosProvas(escola.id, escola.anoLectivoActivo),
    [escola.id, escola.anoLectivoActivo, syncTick]
  );

  const disciplinasEscolaDash = useMemo(
    () => dbService.getDisciplinas(escola.id, escola.anoLectivoActivo),
    [escola.id, escola.anoLectivoActivo, syncTick]
  );
  const regimePeriodosDash = useMemo(
    () => dbService.getRegimePeriodosAtivo(escola.id, escola.anoLectivoActivo),
    [escola.id, escola.anoLectivoActivo, syncTick]
  );
  const periodosConfigDash = useMemo(
    () => dbService.getPeriodosLetivos(escola.id, escola.anoLectivoActivo),
    [escola.id, escola.anoLectivoActivo, syncTick]
  );

  const resumoPautaEscola = useMemo(() => {
    return calcularAproveitamentoPautaGeralAlunos({
      alunos,
      notasConsolidadas,
      avaliacoes: avaliacoesTodasDash,
      notas: notasIndividuaisTodasDash,
      turmas,
      disciplinas: disciplinasEscolaDash,
      regrasMAC: regrasMACDash,
      juris: jurisTodasDash,
      trimestreFiltro: 'anual',
      anoLectivo: escola.anoLectivoActivo || 'todos',
      nppAtivo: escola.nppAtivo !== false,
      regimePeriodos: regimePeriodosDash,
      periodosConfig: periodosConfigDash,
      escolaId: escola.id
    });
  }, [alunos, notasConsolidadas, avaliacoesTodasDash, notasIndividuaisTodasDash, turmas, disciplinasEscolaDash, regrasMACDash, jurisTodasDash, escola.anoLectivoActivo, escola.nppAtivo, regimePeriodosDash, periodosConfigDash, escola.id]);

  const taxaAprovacaoEscola = resumoPautaEscola.taxaAprovacao;

  // Estatísticas Nacionais Reais para o Administrador Geral (coerente com as Pautas Gerais)
  const estatisticasNacionaisAproveitamento = useMemo(() => {
    if ((!todasNotasConsolidadas || todasNotasConsolidadas.length === 0) && avaliacoesTodasDash.length === 0) {
      return {
        mediaNacional: '—',
        taxaAprovacao: '0%',
        temDados: false,
        totalLancamentos: 0
      };
    }

    let somaMedias = 0;
    let totalAvaliados = 0;
    let totalAprovados = 0;

    todasEscolas.forEach(esc => {
      const anoEsc = (esc.anoLectivoActivo || '').trim();
      const alunosEsc = todosAlunos.filter(a => a.escolaId === esc.id && (!anoEsc || (a.anoLectivo || a.anoMatricula) === anoEsc));
      const turmasEsc = todasTurmas.filter(t => t.escolaId === esc.id && (!anoEsc || t.anoLectivo === anoEsc));
      const resEsc = calcularAproveitamentoPautaGeralAlunos({
        alunos: alunosEsc,
        notasConsolidadas: todasNotasConsolidadas,
        avaliacoes: avaliacoesTodasDash,
        notas: notasIndividuaisTodasDash,
        turmas: turmasEsc,
        disciplinas: dbService.getDisciplinas(esc.id, esc.anoLectivoActivo),
        regrasMAC: regrasMACDash,
        juris: jurisTodasDash,
        trimestreFiltro: 'anual',
        anoLectivo: esc.anoLectivoActivo || 'todos',
        nppAtivo: esc.nppAtivo !== false,
        regimePeriodos: dbService.getRegimePeriodosAtivo(esc.id, esc.anoLectivoActivo),
        periodosConfig: dbService.getPeriodosLetivos(esc.id, esc.anoLectivoActivo),
        escolaId: esc.id
      });
      if (resEsc.totalAvaliados > 0) {
        totalAvaliados += resEsc.totalAvaliados;
        totalAprovados += resEsc.aprovados;
        somaMedias += resEsc.mediaNotas * resEsc.totalAvaliados;
      }
    });

    if (totalAvaliados === 0) {
      return {
        mediaNacional: '—',
        taxaAprovacao: '0%',
        temDados: false,
        totalLancamentos: 0
      };
    }

    const media = (somaMedias / totalAvaliados).toFixed(1);
    const taxa = `${Math.round((totalAprovados / totalAvaliados) * 100)}%`;

    return {
      mediaNacional: media,
      taxaAprovacao: taxa,
      temDados: true,
      totalLancamentos: totalAvaliados
    };
  }, [todasEscolas, todosAlunos, todasTurmas, todasNotasConsolidadas, avaliacoesTodasDash, notasIndividuaisTodasDash, regrasMACDash, jurisTodasDash]);

  // RESUMO GERAL CONSOLIDADO DA REDE ESCOLAR (Exclusivo Administrador Geral — Todas as Escolas sem navegação individual)
  const resumoGeralRede = useMemo(() => {
    if (currentUser.role !== 'AdminGeral') {
      return null;
    }

    const presencasAlunosAll = dbService.obterPresencasAlunos();
    const presencasFuncsAll = dbService.getPresencas();
    const solicitacoesNotaAll = dbService.getSolicitacoesNota();
    const solicitacoesApoioAll = dbService.getSolicitacoesApoioTecnico();
    const anosConfigsAll = dbService.getAnosLectivosConfigs();

    const alunosMap = new Map<string, Aluno>();
    todosAlunos.forEach(a => alunosMap.set(a.id, a));
    const turmasMap = new Map<string, Turma>();
    todasTurmas.forEach(t => turmasMap.set(t.id, t));
    const placeholdersDir = new Set(['não atribuído', 'nao atribuido', 'pendente de nomeação', 'pendente de nomeacao', 'pendente', 'a designar', '']);

    let somaNorm20Rede = 0;
    let totalNotasRede = 0;
    let totalPositivasRede = 0;
    let totalPresencasPositivasRede = 0;
    let totalPresencasRegistosRede = 0;

    const escolasDetalhe = todasEscolas.map((esc) => {
      const anoEsc = (esc.anoLectivoActivo || '').trim();
      const alunosEsc = todosAlunos.filter(a => a.escolaId === esc.id && (!anoEsc || (a.anoLectivo || a.anoMatricula) === anoEsc));
      const alunosIdsSet = new Set(alunosEsc.map(a => a.id));
      const turmasEsc = todasTurmas.filter(t => t.escolaId === esc.id && (!anoEsc || t.anoLectivo === anoEsc));
      const turmasIdsSet = new Set(turmasEsc.map(t => t.id));
      const funcsEsc = todosFuncionarios.filter(f => f.escolaId === esc.id && f.role !== 'AdminGeral');

      const alunosAtivos = alunosEsc.filter(a => a.estado !== 'Desistente' && a.estado !== 'Transferido').length;
      const alunosDesistentes = alunosEsc.filter(a => a.estado === 'Desistente').length;
      const alunosM = alunosEsc.filter(a => a.genero === 'M').length;
      const alunosF = alunosEsc.filter(a => a.genero === 'F').length;

      // Diretor
      const dir = dbService.encontrarDiretorDaEscola(esc, todosFuncionarios);
      const dirNomeBruto = (dir?.nomeCompleto || esc.diretorGeralNome || '').trim();
      const temDiretor = Boolean(dir || (dirNomeBruto && !placeholdersDir.has(dirNomeBruto.toLowerCase())));
      const diretorNome = temDiretor ? dirNomeBruto : 'Sem Diretor Nomeado';

      // Ano Letivo Ativo
      const anosDaEsc = anosConfigsAll.filter(c => c.escolaId === esc.id);
      const temAnoAtivo = Boolean(
        (esc.anoLectivoActivo && esc.anoLectivoActivo !== 'Não Definido' && esc.anoLectivoActivo.trim() !== '') ||
        anosDaEsc.some(c => c.estado === 'Aberto')
      );

      // Notas da escola alinhadas 100% com as Pautas Gerais
      const resEscPauta = calcularAproveitamentoPautaGeralAlunos({
        alunos: alunosEsc,
        notasConsolidadas: todasNotasConsolidadas,
        avaliacoes: avaliacoesTodasDash,
        notas: notasIndividuaisTodasDash,
        turmas: turmasEsc,
        disciplinas: dbService.getDisciplinas(esc.id, esc.anoLectivoActivo),
        regrasMAC: regrasMACDash,
        juris: jurisTodasDash,
        trimestreFiltro: 'anual',
        anoLectivo: esc.anoLectivoActivo || 'todos',
        nppAtivo: esc.nppAtivo !== false,
        regimePeriodos: dbService.getRegimePeriodosAtivo(esc.id, esc.anoLectivoActivo),
        periodosConfig: dbService.getPeriodosLetivos(esc.id, esc.anoLectivoActivo),
        escolaId: esc.id
      });
      const countEscNotas = resEscPauta.totalAvaliados;
      const posEsc = resEscPauta.aprovados;
      const somaEsc20 = resEscPauta.mediaNotas * resEscPauta.totalAvaliados;

      somaNorm20Rede += somaEsc20;
      totalNotasRede += countEscNotas;
      totalPositivasRede += posEsc;

      const mediaEscola20 = countEscNotas > 0 ? Number(resEscPauta.mediaNotas.toFixed(1)) : null;
      const taxaAprovacaoEscola = countEscNotas > 0 ? resEscPauta.taxaAprovacao : null;

      // Assiduidade da escola (Alunos + Funcionários do ano ativo da escola)
      const presAlEsc = presencasAlunosAll.filter(
        p => (p.escolaId === esc.id || turmasIdsSet.has(p.turmaId) || alunosIdsSet.has(p.alunoId)) && (!anoEsc || p.anoLectivo === anoEsc)
      );
      const presAlOk = presAlEsc.filter(p => p.estado === 'Presente').length;
      const presFuncEsc = presencasFuncsAll.filter(p => p.escolaId === esc.id && (!anoEsc || p.anoLectivo === anoEsc));
      const presFuncOk = presFuncEsc.filter(p => p.estado === 'Presente').length;

      const totalPresEsc = presAlEsc.length + presFuncEsc.length;
      const okPresEsc = presAlOk + presFuncOk;
      totalPresencasPositivasRede += okPresEsc;
      totalPresencasRegistosRede += totalPresEsc;

      const taxaAssiduidadeEscola = totalPresEsc > 0 ? Number(((okPresEsc / totalPresEsc) * 100).toFixed(1)) : null;
      const taxaAssiduidadeAlunos = presAlEsc.length > 0 ? Number(((presAlOk / presAlEsc.length) * 100).toFixed(1)) : null;

      // Pendências da escola
      const notasPendentes = solicitacoesNotaAll.filter(s => s.escolaId === esc.id && s.estado === 'Pendente' && (!anoEsc || s.anoLectivo === anoEsc)).length;
      const apoioPendente = solicitacoesApoioAll.filter(s => {
        if (s.escolaId !== esc.id) return false;
        const st = String(s.status || s.estado || '').toLowerCase();
        return st === 'aberto' || st === 'pendente' || st === 'em_atendimento' || st === 'em atendimento';
      }).length;
      const semAnoOuTurmas = !temAnoAtivo || turmasEsc.length === 0;
      const pendenciasLista: string[] = [];
      if (!temDiretor) pendenciasLista.push('Sem Diretor');
      if (notasPendentes > 0) pendenciasLista.push(`${notasPendentes} ped. nota`);
      if (apoioPendente > 0) pendenciasLista.push(`${apoioPendente} apoio DTI`);
      if (!temAnoAtivo) pendenciasLista.push('Sem Ano Ativo');
      else if (turmasEsc.length === 0) pendenciasLista.push('Sem Turmas');

      const totalPendenciasEscola = notasPendentes + apoioPendente + (!temDiretor ? 1 : 0) + (semAnoOuTurmas ? 1 : 0);

      return {
        escola: esc,
        diretorNome,
        temDiretor,
        temAnoAtivo,
        totalAlunos: alunosEsc.length,
        alunosAtivos,
        alunosDesistentes,
        alunosM,
        alunosF,
        turmasCount: turmasEsc.length,
        funcionariosCount: funcsEsc.length,
        mediaEscola20,
        taxaAprovacaoEscola,
        totalNotasCount: countEscNotas,
        taxaAssiduidadeEscola,
        taxaAssiduidadeAlunos,
        totalPresencasCount: totalPresEsc,
        notasPendentes,
        apoioPendente,
        semAnoOuTurmas,
        pendenciasLista,
        totalPendenciasEscola
      };
    });

    const totalAlunosRede = escolasDetalhe.reduce((s, e) => s + e.totalAlunos, 0);
    const totalAtivosRede = escolasDetalhe.reduce((s, e) => s + e.alunosAtivos, 0);
    const totalDesistentesRede = escolasDetalhe.reduce((s, e) => s + e.alunosDesistentes, 0);
    const totalMRede = escolasDetalhe.reduce((s, e) => s + e.alunosM, 0);
    const totalFRede = escolasDetalhe.reduce((s, e) => s + e.alunosF, 0);
    const totalNotasPendentes = escolasDetalhe.reduce((s, e) => s + e.notasPendentes, 0);
    const totalApoioPendente = escolasDetalhe.reduce((s, e) => s + e.apoioPendente, 0);
    const escolasSemDiretor = escolasDetalhe.filter(e => !e.temDiretor).length;
    const escolasSemEstrutura = escolasDetalhe.filter(e => e.semAnoOuTurmas).length;
    const totalPendencias = escolasDetalhe.reduce((s, e) => s + e.totalPendenciasEscola, 0);

    const mediaGlobal20 = totalNotasRede > 0 ? Number((somaNorm20Rede / totalNotasRede).toFixed(1)) : null;
    const taxaAprovacaoGlobal = totalNotasRede > 0 ? Math.round((totalPositivasRede / totalNotasRede) * 100) : null;
    const taxaAssiduidadeGlobal = totalPresencasRegistosRede > 0
      ? Number(((totalPresencasPositivasRede / totalPresencasRegistosRede) * 100).toFixed(1))
      : null;

    const provincias = Array.from(new Set(todasEscolas.map(e => (e.provincia || 'Não Definida').trim()))).sort();

    return {
      escolasDetalhe,
      provincias,
      totais: {
        totalEscolas: todasEscolas.length,
        escolasAtivas: todasEscolas.filter(e => e.ativo && e.estadoEscola !== 'Suspensa').length,
        totalAlunosRede,
        totalAtivosRede,
        totalDesistentesRede,
        totalMRede,
        totalFRede,
        mediaGlobal20,
        taxaAprovacaoGlobal,
        totalNotasRede,
        taxaAssiduidadeGlobal,
        totalPresencasRegistosRede,
        totalPendencias,
        totalNotasPendentes,
        totalApoioPendente,
        escolasSemDiretor,
        escolasSemEstrutura
      }
    };
  }, [currentUser.role, todasEscolas, todosAlunos, todasTurmas, todosFuncionarios, todasNotasConsolidadas, syncTick]);

  const escolasResumoFiltradas = useMemo(() => {
    if (!resumoGeralRede) return [];
    const termo = resumoBusca.trim().toLowerCase();
    return resumoGeralRede.escolasDetalhe.filter(item => {
      if (resumoProvincia !== 'TODAS' && (item.escola.provincia || 'Não Definida').trim() !== resumoProvincia) {
        return false;
      }
      if (resumoApenasPendencias && item.totalPendenciasEscola === 0) {
        return false;
      }
      if (termo) {
        const match =
          (item.escola.nomeOficial || '').toLowerCase().includes(termo) ||
          (item.escola.codigoEscola || '').toLowerCase().includes(termo) ||
          (item.escola.municipio || '').toLowerCase().includes(termo) ||
          item.diretorNome.toLowerCase().includes(termo);
        if (!match) return false;
      }
      return true;
    });
  }, [resumoGeralRede, resumoBusca, resumoProvincia, resumoApenasPendencias]);

  const handleExportarResumoGeralRedeExcel = async () => {
    if (!resumoGeralRede) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const linhasEscolas = resumoGeralRede.escolasDetalhe.map((item, idx) => ({
      'Nº': idx + 1,
      'Código': item.escola.codigoEscola || '—',
      'Instituição de Ensino': item.escola.nomeOficial,
      'Província': item.escola.provincia || '—',
      'Município': item.escola.municipio || '—',
      'Diretor Geral': item.diretorNome,
      'Ano Letivo': item.escola.anoLectivoActivo || 'Não Definido',
      'Turmas': item.turmasCount,
      'Total Alunos': item.totalAlunos,
      'Ativos': item.alunosAtivos,
      'Masculino': item.alunosM,
      'Feminino': item.alunosF,
      'Média Global (/20)': item.mediaEscola20 !== null ? item.mediaEscola20 : 'Sem Pautas',
      'Taxa Aprovação (%)': item.taxaAprovacaoEscola !== null ? `${item.taxaAprovacaoEscola}%` : '—',
      'Assiduidade (%)': item.taxaAssiduidadeEscola !== null ? `${item.taxaAssiduidadeEscola}%` : 'Sem Chamada',
      'Total Pendências': item.totalPendenciasEscola,
      'Detalhe das Pendências': item.pendenciasLista.length > 0 ? item.pendenciasLista.join('; ') : 'Sem pendências'
    }));
    const ws = XLSX.utils.json_to_sheet(linhasEscolas);
    XLSX.utils.book_append_sheet(wb, ws, 'Resumo_Geral_Escolas');
    XLSX.writeFile(wb, `Resumo_Geral_Rede_Escolar_${new Date().toISOString().split('T')[0]}.xlsx`);
    setAvisoSucesso('Resumo Geral consolidado de todas as escolas exportado em Excel (.xlsx)!');
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  // Distribuição Nacional Real por Nível de Ensino (MED Angola)
  const distribuicaoNacionalPorNivel = useMemo(() => {
    const totalAlunos = todosAlunos.length;
    if (totalAlunos === 0) {
      return [
        {
          nivel: 'Ensino Primário (1ª à 6ª Classe)',
          total: 0,
          percent: 0,
          cor: 'bg-emerald-600',
          fundo: 'bg-emerald-50',
          borda: 'border-emerald-200',
          meta: 'Primário'
        },
        {
          nivel: 'Iº Ciclo do Ensino Secundário (7ª à 9ª Classe)',
          total: 0,
          percent: 0,
          cor: 'bg-blue-600',
          fundo: 'bg-blue-50',
          borda: 'border-blue-200',
          meta: 'Iº Ciclo'
        },
        {
          nivel: 'IIº Ciclo Secundário Geral (PUNIV 10ª à 12ª)',
          total: 0,
          percent: 0,
          cor: 'bg-indigo-600',
          fundo: 'bg-indigo-50',
          borda: 'border-indigo-200',
          meta: 'IIº Ciclo'
        },
        {
          nivel: 'Ensino Técnico-Profissional & Magistério',
          total: 0,
          percent: 0,
          cor: 'bg-amber-500',
          fundo: 'bg-amber-50',
          borda: 'border-amber-200',
          meta: 'Técnico/Magistério'
        }
      ];
    }

    let primarioCount = 0;
    let icicloCount = 0;
    let iicicloCount = 0;
    let tecnicoCount = 0;

    todosAlunos.forEach(al => {
      const turma = todasTurmas.find(t => t.id === al.turmaId);
      const classeNome = (al.classeId || turma?.classe || '').toLowerCase();
      const cursoNome = (al.curso || turma?.curso || '').toLowerCase();

      const isTecnico = cursoNome.includes('técnico') || 
                        cursoNome.includes('tecnico') || 
                        cursoNome.includes('informática') || 
                        cursoNome.includes('informatica') || 
                        cursoNome.includes('gestão') || 
                        cursoNome.includes('gestao') || 
                        cursoNome.includes('magistério') || 
                        cursoNome.includes('magisterio') || 
                        cursoNome.includes('saúde') ||
                        classeNome.includes('13');

      if (isTecnico) {
        tecnicoCount++;
      } else if (classeNome.includes('10') || classeNome.includes('11') || classeNome.includes('12')) {
        iicicloCount++;
      } else if (classeNome.includes('7') || classeNome.includes('8') || classeNome.includes('9')) {
        icicloCount++;
      } else {
        primarioCount++;
      }
    });

    const calcPercent = (count: number) => totalAlunos > 0 ? Math.round((count / totalAlunos) * 100) : 0;

    return [
      {
        nivel: 'Ensino Primário (1ª à 6ª Classe)',
        total: primarioCount,
        percent: calcPercent(primarioCount),
        cor: 'bg-emerald-600',
        fundo: 'bg-emerald-50',
        borda: 'border-emerald-200',
        meta: 'Primário'
      },
      {
        nivel: 'Iº Ciclo do Ensino Secundário (7ª à 9ª Classe)',
        total: icicloCount,
        percent: calcPercent(icicloCount),
        cor: 'bg-blue-600',
        fundo: 'bg-blue-50',
        borda: 'border-blue-200',
        meta: 'Iº Ciclo'
      },
      {
        nivel: 'IIº Ciclo Secundário Geral (PUNIV 10ª à 12ª)',
        total: iicicloCount,
        percent: calcPercent(iicicloCount),
        cor: 'bg-indigo-600',
        fundo: 'bg-indigo-50',
        borda: 'border-indigo-200',
        meta: 'IIº Ciclo'
      },
      {
        nivel: 'Ensino Técnico-Profissional & Magistério',
        total: tecnicoCount,
        percent: calcPercent(tecnicoCount),
        cor: 'bg-amber-500',
        fundo: 'bg-amber-50',
        borda: 'border-amber-200',
        meta: 'Técnico/Magistério'
      }
    ];
  }, [todosAlunos, todasTurmas]);

  // Professores da Escola Ativa
  const professoresEscola = useMemo(
    () => funcionarios.filter(f => f.escolaId === escola.id && (f.ehProfessor || f.role === 'Professor')),
    [funcionarios, escola.id]
  );

  // Estados para Modal de Utilizadores Online e Histórico 24h
  const [modalUsuariosOnlineOpen, setModalUsuariosOnlineOpen] = useState(false);
  const [filtroSessoesPapel, setFiltroSessoesPapel] = useState<string>('TODOS');

  // Monitorização de Utilizadores Online e 24h
  const usuariosOnline = useMemo(() => {
    return isAdminGeral 
      ? dbService.getUsuariosOnline() 
      : dbService.getUsuariosOnline(escola.id);
  }, [isAdminGeral, escola.id]);

  const usuarios24Horas = useMemo(() => {
    return isAdminGeral 
      ? dbService.getUsuariosUltimas24Horas() 
      : dbService.getUsuariosUltimas24Horas(escola.id);
  }, [isAdminGeral, escola.id]);

  // Gráfico 1: Performance Académica por Disciplina Chave (Recharts + Melhores & Piores Disciplinas)
  const dadosDesempenhoDisciplinas = useMemo(() => {
    const anoRef = (escola.anoLectivoActivo || '').trim();
    const alunosIdsEscola = new Set(alunos.map(a => a.id));
    const turmasIdsEscola = new Set(turmas.map(t => t.id));
    const turmasById = new Map(turmas.map(t => [t.id, t]));
    const alunosAtivosById = new Map(
      alunos
        .filter(a => a.estado !== 'Desistente' && a.estado !== 'Transferido')
        .map(a => [a.id, a])
    );

    const notasEscola = notasConsolidadas.filter(n => {
      const pertenceEscola = (n as any).escolaId === escola.id || alunosIdsEscola.has(n.alunoId) || turmasIdsEscola.has(n.turmaId);
      if (!pertenceEscola) return false;
      if (anoRef && n.anoLectivo !== anoRef) return false;
      return true;
    });

    const disciplinasAno = dbService.getDisciplinas(escola.id, anoRef);
    const disciplinasCatalogo = disciplinasAno;
    const regrasMAC = dbService.obterRegrasMAC();
    const regimePeriodos = dbService.getRegimePeriodosAtivo(escola.id, anoRef);
    const periodosConfig = dbService.getPeriodosLetivos(escola.id, anoRef);
    const nppAtivo = escola.nppAtivo !== false;
    const avaliacoesEscola = avaliacoesTodasDash.filter(av => av.escolaId === escola.id && (!anoRef || av.anoLectivo === anoRef));
    const notasIndividuais = notasIndividuaisTodasDash.filter(n => !anoRef || n.anoLectivo === anoRef);

    const resolverContextoDisc = (discId?: string, discNome?: string, turmaIdRef?: string, alunoIdRef?: string) => {
      const alObj = alunoIdRef ? alunosAtivosById.get(alunoIdRef) : undefined;
      const turmaRef = (turmaIdRef ? turmasById.get(turmaIdRef) : undefined) || (alObj?.turmaId ? turmasById.get(alObj.turmaId) : undefined);
      const classeRef = turmaRef?.classe || alObj?.classeId || '';
      const cursoRef = isSegundoCiclo(classeRef) ? (turmaRef?.curso || alObj?.curso) : undefined;
      const discObj = resolverDisciplinaCanonicalNoContexto({
        disciplinas: disciplinasCatalogo,
        disciplinaId: discId,
        disciplinaNome: discNome,
        classe: classeRef,
        curso: cursoRef,
        escolaId: escola.id,
        anoLectivo: anoRef
      });

      const escalaInfo = obterInformacaoEscala(classeRef || discObj?.classe, discObj?.nivelEnsino || turmaRef?.nivelEnsino);
      const nomeCanonico = (discObj?.nome || discNome || '').trim();
      const idCanonico = (discObj?.id || discId || normalizarNomeDisc(nomeCanonico)).trim();
      return { discObj, nomeCanonico, idCanonico, escalaInfo, turmaRef, classeRef };
    };

    const map: Record<string, {
      disciplinaId: string;
      nomeBase: string;
      totalNotas: number;
      soma: number;
      positivas: number;
      negativas: number;
      escala: 10 | 20;
      limiar: number;
    }> = {};

    const registarNotaDisciplina = (discId: string, discNome: string, val: number, turmaIdRef?: string, alunoIdRef?: string) => {
      if (typeof val !== 'number' || isNaN(val) || val < 0) return;
      const ctx = resolverContextoDisc(discId, discNome, turmaIdRef, alunoIdRef);
      if (!ctx.nomeCanonico) return;

      const bucketKey = `${normalizarNomeSimplesDisciplina(ctx.nomeCanonico) || ctx.idCanonico}::${ctx.escalaInfo.escalaMaxima}`;
      if (!map[bucketKey]) {
        map[bucketKey] = {
          disciplinaId: ctx.idCanonico,
          nomeBase: ctx.nomeCanonico,
          totalNotas: 0,
          soma: 0,
          positivas: 0,
          negativas: 0,
          escala: ctx.escalaInfo.escalaMaxima,
          limiar: ctx.escalaInfo.notaAprovacao
        };
      }
      map[bucketKey].totalNotas++;
      map[bucketKey].soma += val;
      if (val >= ctx.escalaInfo.notaAprovacao) map[bucketKey].positivas++;
      else map[bucketKey].negativas++;
    };

    // Agrupar notas consolidadas por (aluno, disciplina canónica, turma)
    const gruposCons = new Map<string, {
      alunoId: string;
      turmaId: string;
      discId: string;
      discNome: string;
      recs: NotaTrimestralConsolidada[];
    }>();
    const turmasComDiscNotas = new Map<string, Map<string, { id: string; nome: string }>>();

    notasEscola.forEach(n => {
      const alunoAl = alunosAtivosById.get(n.alunoId);
      const tId = n.turmaId || alunoAl?.turmaId || '';
      const ctx = resolverContextoDisc(n.disciplinaId, (n as any).disciplinaNome, tId, n.alunoId);
      if (!ctx.nomeCanonico) return;
      const keyDisc = ctx.idCanonico;
      const key = `${n.alunoId}::${keyDisc}`;
      const cur = gruposCons.get(key) || { alunoId: n.alunoId, turmaId: tId, discId: keyDisc, discNome: ctx.nomeCanonico, recs: [] };
      cur.recs.push(n);
      gruposCons.set(key, cur);
      if (tId && keyDisc) {
        const mapD = turmasComDiscNotas.get(tId) || new Map<string, { id: string; nome: string }>();
        mapD.set(keyDisc, { id: keyDisc, nome: ctx.nomeCanonico });
        turmasComDiscNotas.set(tId, mapD);
      }
    });

    const turmasDiscEstadoComp = new Map<string, Map<1 | 2 | 3, EstadoComponentesPeriodoTurma>>();
    gruposCons.forEach(item => {
      if (!item.turmaId) return;
      const keyTD = `${item.turmaId}::${item.discId}`;
      let mapaP = turmasDiscEstadoComp.get(keyTD);
      if (!mapaP) {
        mapaP = new Map();
        turmasDiscEstadoComp.set(keyTD, mapaP);
      }
      item.recs.forEach(rec => {
        const pRaw = extrairNumeroPeriodo(rec.trimestre) || 1;
        const pNorm = (regimePeriodos === 'Semestral' && pRaw === 3 ? 2 : pRaw) as 1 | 2 | 3;
        const cur = mapaP!.get(pNorm) || { mac: false, npp: false, npt: false, fecharTotal: false };
        const hasNpp = nppAtivo && typeof rec.npp === 'number' && !isNaN(rec.npp);
        const hasNpt = (typeof rec.npt === 'number' && !isNaN(rec.npt)) || (typeof rec.provaTrimestral === 'number' && !isNaN(rec.provaTrimestral));
        const hasMac = typeof rec.mac === 'number' && !isNaN(rec.mac) && (rec.mac > 0 || (!hasNpp && !hasNpt));
        if (hasMac) cur.mac = true;
        if (hasNpp) cur.npp = true;
        if (hasNpt) cur.npt = true;
        const triFech = isPeriodoGenuinamenteFechado(pNorm, periodosConfig, notasEscola, regimePeriodos);
        cur.fecharTotal = triFech || (cur.mac && (!nppAtivo || cur.npp) && cur.npt);
        mapaP!.set(pNorm, cur);
      });
    });

    gruposCons.forEach(item => {
      const turmaRef = turmasById.get(item.turmaId) || turmasById.get(alunosAtivosById.get(item.alunoId)?.turmaId || '');
      const classeAl = turmaRef?.classe || alunosAtivosById.get(item.alunoId)?.classeId || '7ª';
      const regra =
        regrasMAC.find(r => r.escolaId === escola.id && (r.classe || '').toLowerCase() === classeAl.toLowerCase()) ||
        regrasMAC.find(r => r.escolaId === escola.id && turmaRef?.nivelEnsino && r.nivelEnsino === turmaRef.nivelEnsino) ||
        regrasMAC[0];
      const compMap = item.turmaId ? turmasDiscEstadoComp.get(`${item.turmaId}::${item.discId}`) : undefined;
      const val = calcularValorDisciplinaPeriodo(item.recs, 'anual', classeAl, regra, nppAtivo, regimePeriodos, periodosConfig, undefined, false, compMap);
      if (val !== null && !isNaN(val)) {
        registarNotaDisciplina(item.discId, item.discNome, val, item.turmaId, item.alunoId);
      }
    });

    // Alunos ativos sem lançamento em disciplinas já consolidadas da sua turma recebem 0
    turmasComDiscNotas.forEach((discInfos, tId) => {
      const turmaRef = turmasById.get(tId);
      const alunosTurma = alunos.filter(a => a.turmaId === tId && a.estado !== 'Desistente' && a.estado !== 'Transferido');
      discInfos.forEach((info, dId) => {
        alunosTurma.forEach(al => {
          if (!gruposCons.has(`${al.id}::${dId}`)) {
            registarNotaDisciplina(info.id, info.nome, 0, turmaRef?.id || tId, al.id);
          }
        });
      });
    });

    // Avaliações contínuas (MAC) em disciplinas/turmas ainda sem pauta trimestral consolidada
    const avGrupos = new Map<string, { turmaId: string; discId: string; discNome: string; avs: typeof avaliacoesEscola; escala: 10 | 20 }>();
    avaliacoesEscola.forEach(av => {
      if (!av.turmaId) return;
      const temNotasAv = notasIndividuais.some(ni => ni.avaliacaoId === av.id && typeof ni.valorNota === 'number');
      if (!temNotasAv) return;
      const ctx = resolverContextoDisc(av.disciplinaId, (av as any).disciplinaNome, av.turmaId);
      if (!ctx.nomeCanonico) return;
      if (turmasComDiscNotas.get(av.turmaId)?.has(ctx.idCanonico)) return;
      const gk = `${av.turmaId}::${ctx.idCanonico}`;
      const g = avGrupos.get(gk) || {
        turmaId: av.turmaId,
        discId: ctx.idCanonico,
        discNome: ctx.nomeCanonico,
        avs: [],
        escala: ctx.escalaInfo.escalaMaxima
      };
      g.avs.push(av);
      avGrupos.set(gk, g);
    });

    avGrupos.forEach(g => {
      const turmaRef = turmasById.get(g.turmaId);
      const classeAl = turmaRef?.classe || '7ª';
      const nivelAl = turmaRef?.nivelEnsino || 'ICiclo';
      const regra =
        regrasMAC.find(r => r.escolaId === escola.id && (r.classe || '').toLowerCase() === classeAl.toLowerCase()) ||
        regrasMAC.find(r => r.escolaId === escola.id && turmaRef?.nivelEnsino && r.nivelEnsino === turmaRef.nivelEnsino) ||
        regrasMAC[0] || ({
          id: 'regra-dash-fallback',
          escolaId: escola.id,
          nivelEnsino: nivelAl,
          classe: classeAl,
          formulaTipo: 'ARITMETICA_SIMPLES',
          minAvaliacoesExigidas: 1,
          notaMinimaAprovacao: 9.5,
          notaMinimaExameRecurso: 7,
          descartarMenorNota: false,
          arredondamentoCasas: 1
        } as any);
      const alunosTurma = alunos.filter(a => a.turmaId === g.turmaId && a.estado !== 'Desistente' && a.estado !== 'Transferido');
      alunosTurma.forEach(al => {
        if (gruposCons.has(`${al.id}::${g.discId}`)) return;
        const resMac = calcularMACEstudante(al.id, g.avs, notasIndividuais, regra, nivelAl, classeAl);
        registarNotaDisciplina(g.discId, g.discNome, resMac.macCalculada, g.turmaId, al.id);
      });
    });

    // Detetar se há disciplinas com o mesmo nome em escalas diferentes (Primário 0-10 e Secundário 0-20)
    const contagemPorNome = new Map<string, number>();
    Object.values(map).forEach(d => {
      const nKey = normalizarNomeSimplesDisciplina(d.nomeBase);
      contagemPorNome.set(nKey, (contagemPorNome.get(nKey) || 0) + 1);
    });

    const entries = Object.values(map).map((d) => {
      const ambiguaEscala = (contagemPorNome.get(normalizarNomeSimplesDisciplina(d.nomeBase)) || 0) > 1;
      const nomeExibido = ambiguaEscala
        ? `${d.nomeBase} (${d.escala === 10 ? 'Primário' : 'Secundário'})`
        : d.nomeBase;
      return {
        disciplinaId: d.disciplinaId,
        disciplina: nomeExibido.length > 16 ? nomeExibido.slice(0, 14) + '..' : nomeExibido,
        nomeCompleto: nomeExibido,
        media: Number((d.soma / (d.totalNotas || 1)).toFixed(1)),
        positivas: d.positivas,
        negativas: d.negativas,
        totalNotas: d.totalNotas,
        escala: d.escala,
        limiar: d.limiar,
        taxaAprovacao: Number(((d.positivas / (d.totalNotas || 1)) * 100).toFixed(0))
      };
    });

    return entries.sort((a, b) => (b.media / b.escala) - (a.media / a.escala));
  }, [notasConsolidadas, avaliacoesTodasDash, notasIndividuaisTodasDash, escola.id, escola.anoLectivoActivo, escola.nppAtivo, alunos, turmas, syncTick]);

  const melhoresDisciplinasDashboard = useMemo(() => {
    return dadosDesempenhoDisciplinas.filter(d => d.media >= d.limiar).slice(0, 5);
  }, [dadosDesempenhoDisciplinas]);

  const pioresDisciplinasDashboard = useMemo(() => {
    const melhoresNomes = new Set(melhoresDisciplinasDashboard.map(m => m.nomeCompleto));
    return dadosDesempenhoDisciplinas
      .filter(d => d.media < d.limiar || !melhoresNomes.has(d.nomeCompleto))
      .sort((a, b) => (a.media / a.escala) - (b.media / b.escala))
      .slice(0, 5);
  }, [dadosDesempenhoDisciplinas, melhoresDisciplinasDashboard]);

  // Gráfico 2 e Resumo Real: Assiduidade Escolar dos Alunos por Turma / Dia (dbService.obterPresencasAlunos)
  const { dadosAssiduidade, resumoAssiduidadeAlunos } = useMemo(() => {
    const anoRefDash = (escola.anoLectivoActivo || '').trim();
    const todasPresencasAlunos = dbService.obterPresencasAlunos(undefined, undefined, escola.id, anoRefDash);
    const turmasIdsSet = new Set(turmas.map(t => t.id));
    const alunosIdsSet = new Set(alunos.map(a => a.id));

    const presencasEscola = todasPresencasAlunos.filter(
      p => (p.escolaId === escola.id || turmasIdsSet.has(p.turmaId) || alunosIdsSet.has(p.alunoId)) &&
        (!anoRefDash || p.anoLectivo === anoRefDash)
    );

    const hojeIso = new Date().toISOString().split('T')[0];
    let presentesTotal = 0;
    let justificadasTotal = 0;
    let injustificadasTotal = 0;
    let presentesHoje = 0;
    let faltasHoje = 0;
    const turmasHojeSet = new Set<string>();

    const turmasGroup: Record<string, { presentes: number; justificadas: number; injustificadas: number }> = {};

    presencasEscola.forEach(p => {
      const tNome = turmas.find(t => t.id === p.turmaId)?.nome || p.turmaId || 'Turma';
      if (!turmasGroup[tNome]) turmasGroup[tNome] = { presentes: 0, justificadas: 0, injustificadas: 0 };

      if (p.estado === 'Presente') {
        turmasGroup[tNome].presentes++;
        presentesTotal++;
        if (p.data === hojeIso) presentesHoje++;
      } else if (p.estado === 'Falta_Justificada') {
        turmasGroup[tNome].justificadas++;
        justificadasTotal++;
        if (p.data === hojeIso) faltasHoje++;
      } else {
        turmasGroup[tNome].injustificadas++;
        injustificadasTotal++;
        if (p.data === hojeIso) faltasHoje++;
      }

      if (p.data === hojeIso && p.turmaId) {
        turmasHojeSet.add(p.turmaId);
      }
    });

    const totalRegistos = presencasEscola.length;
    const registosHoje = presentesHoje + faltasHoje;
    const taxaPresencaGeral = totalRegistos > 0 ? Number(((presentesTotal / totalRegistos) * 100).toFixed(1)) : 0;
    const pctJustificadasGeral = totalRegistos > 0 ? Number(((justificadasTotal / totalRegistos) * 100).toFixed(1)) : 0;
    const pctInjustificadasGeral = totalRegistos > 0 ? Number(((injustificadasTotal / totalRegistos) * 100).toFixed(1)) : 0;

    const dadosGrafico = Object.entries(turmasGroup).map(([turma, d]) => {
      const total = d.presentes + d.justificadas + d.injustificadas || 1;
      return {
        turma: turma.length > 12 ? turma.slice(0, 10) + '..' : turma,
        nomeCompleto: turma,
        Presenças: Number(((d.presentes / total) * 100).toFixed(1)),
        Justificadas: Number(((d.justificadas / total) * 100).toFixed(1)),
        Injustificadas: Number(((d.injustificadas / total) * 100).toFixed(1)),
        totalPresentes: d.presentes,
        totalFaltas: d.justificadas + d.injustificadas
      };
    });

    return {
      dadosAssiduidade: dadosGrafico,
      resumoAssiduidadeAlunos: {
        totalRegistos,
        presentesTotal,
        justificadasTotal,
        injustificadasTotal,
        presentesHoje,
        faltasHoje,
        registosHoje,
        taxaPresencaGeral,
        pctJustificadasGeral,
        pctInjustificadasGeral,
        turmasComChamadaHoje: turmasHojeSet.size
      }
    };
  }, [escola.id, escola.anoLectivoActivo, turmas, alunos, syncTick]);

  // Gráficos do Administrador Geral (Nacional)
  const dadosEscolasPorProvincia = useMemo(() => {
    const provs: Record<string, number> = {};
    todasEscolas.forEach(e => {
      const p = e.provincia || 'Luanda';
      provs[p] = (provs[p] || 0) + 1;
    });
    return Object.entries(provs).map(([provincia, total]) => ({
      provincia: provincia.length > 10 ? provincia.slice(0, 9) + '.' : provincia,
      nomeCompleto: provincia,
      total
    })).sort((a, b) => b.total - a.total).slice(0, 8);
  }, [todasEscolas]);

  const dadosStatusEscolas = useMemo(() => {
    const ativas = todasEscolas.filter(e => e.ativo && e.estadoEscola !== 'Suspensa').length;
    const suspensas = todasEscolas.length - ativas;
    return [
      { name: 'Regulares / Ativas', value: ativas, color: '#10b981' },
      { name: 'Suspensas / Intervenção', value: Math.max(suspensas, 0), color: '#ef4444' }
    ];
  }, [todasEscolas]);

  const dadosApoioTecnicoStatus = useMemo(() => {
    const solicitacoes = dbService.getSolicitacoesApoioTecnico();
    const abertos = solicitacoes.filter(s => {
      const st = String(s.status || s.estado || '').toLowerCase();
      return st === 'aberto' || st === 'pendente';
    }).length;
    const emAtendimento = solicitacoes.filter(s => {
      const st = String(s.status || s.estado || '').toLowerCase();
      return st === 'em_atendimento' || st === 'em atendimento';
    }).length;
    const concluidos = solicitacoes.filter(s => {
      const st = String(s.status || s.estado || '').toLowerCase();
      return st === 'concluido' || st === 'concluído' || st === 'resolvido' || st === 'encerrado';
    }).length;
    return [
      { name: 'Abertos', value: abertos, color: '#ef4444' },
      { name: 'Em Atendimento', value: emAtendimento, color: '#f59e0b' },
      { name: 'Concluídos', value: concluidos, color: '#10b981' }
    ];
  }, [syncTick]);

  // Atribuições do Professor Logado
  const minhasAtribuicoes = atribuicoes.filter(a => a.professorId === currentUser.id);

  // Detecção de Comissões de Júri Ativas para o Utilizador Atual (ou Direção - AdminGeral não vê júri)
  const jurisAtivos = useMemo(() => {
    if (currentUser.role === 'AdminGeral') return [];
    const todosJuris = dbService.obterJuris(escola.id, escola.anoLectivoActivo);
    const hoje = new Date().toISOString().split('T')[0];
    return todosJuris.filter(j => {
      if (j.escolaId !== escola.id) return false;
      if (j.estado === 'Encerrada') return false;
      if (j.dataFim && j.dataFim < hoje) return false;
      
      // DiretorGeral ou SubdiretorPedagogico visualizam sessões ativas da sua escola
      if (currentUser.role === 'DiretorGeral' || currentUser.role === 'SubdiretorPedagogico') {
        return true;
      }
      
      // Para docentes, secretários e membros específicos:
      const ehMembro = j.membros?.some(m => m.usuarioId === currentUser.id);
      const ehPresidente = j.presidenteId === currentUser.id || j.presidenteJuriId === currentUser.id;
      const ehSecretario = j.secretarioId === currentUser.id;
      const ehVogal = j.vogal1Id === currentUser.id || j.vogal2Id === currentUser.id;
      return ehMembro || ehPresidente || ehSecretario || ehVogal;
    });
  }, [escola.id, escola.anoLectivoActivo, currentUser, syncTick]);

  // Ações de Relatório Nacional (Admin Geral)
  const handleDescarregarRelatorioNacional = () => {
    try {
      dbService.descarregarRelatorioEstatisticoNacionalExcel();
      setAvisoSucesso('Balanço Estatístico Nacional do MED descarregado com sucesso!');
      setTimeout(() => setAvisoSucesso(null), 4500);
    } catch (e: any) {
      console.error(e);
    }
  };

  // Subaba de visualização das Estatísticas Oficiais MED
  const [visaoEstatistica, setVisaoEstatistica] = useState<'escola' | 'niveis' | 'classes'>('escola');

  // 1. Estatísticas Completas por Classe (Matriculados, Avaliados, Aprovados, Reprovados, Desistentes e Médias por Disciplina Necessária)
  const estatisticasPorClasse = useMemo(() => {
    const anoAtivo = (escola.anoLectivoActivo || '').trim();
    const classesCfg = dbService.getClassesConfigs(escola.id, anoAtivo).filter(c => c.ativa !== false).map(c => normalizarClasse(c.nome));
    const classesTurmas = turmas.map(t => normalizarClasse(t.classe)).filter(Boolean);
    const classesNomes = ordenarClassesMED([...TODAS_CLASSES_OFICIAIS_MED, ...classesCfg, ...classesTurmas]);
    const disciplinasDoAno = dbService.getDisciplinas(escola.id, anoAtivo);
    const regrasMAC = dbService.obterRegrasMAC();
    const juris = dbService.getJuris(escola.id, anoAtivo);
    const regimePeriodos = dbService.getRegimePeriodosAtivo(escola.id, anoAtivo);
    const periodosConfig = dbService.getPeriodosLetivos(escola.id, anoAtivo);

    return classesNomes.map(cls => {
      const clsNorm = normalizarClasse(cls);
      const turmasDestaClasse = turmas.filter(t => normalizarClasse(t.classe) === clsNorm);
      const alunosDestaClasse = alunos.filter(
        a => normalizarClasse(a.classeId) === clsNorm || turmasDestaClasse.some(t => t.id === a.turmaId)
      );
      const matriculados = alunosDestaClasse.length;
      const desistentes = alunosDestaClasse.filter(a => a.estado === 'Desistente' || a.estado === 'Transferido').length;

      const resumoClasse = calcularAproveitamentoPautaGeralAlunos({
        alunos: alunosDestaClasse,
        notasConsolidadas,
        avaliacoes: avaliacoesTodasDash,
        notas: notasIndividuaisTodasDash,
        turmas: turmasDestaClasse,
        disciplinas: disciplinasDoAno,
        regrasMAC,
        juris,
        trimestreFiltro: 'anual',
        anoLectivo: anoAtivo || undefined,
        nppAtivo: escola.nppAtivo !== false,
        regimePeriodos,
        periodosConfig,
        escolaId: escola.id
      });

      const avaliados = resumoClasse.totalAvaliados;
      const aprovados = resumoClasse.aprovados;
      const reprovados = resumoClasse.recurso + resumoClasse.reprovados;
      const percAvaliados = matriculados > 0 ? Math.round((avaliados / matriculados) * 100) : 0;
      const percAprovados = avaliados > 0 ? Math.round((aprovados / avaliados) * 100) : 0;
      const percReprovados = avaliados > 0 ? Math.round((reprovados / avaliados) * 100) : 0;
      const percDesistentes = matriculados > 0 ? Math.round((desistentes / matriculados) * 100) : 0;

      const masc = alunosDestaClasse.filter(a => a.genero === 'M').length;
      const fem = alunosDestaClasse.filter(a => a.genero === 'F').length;

      // Média Geral da Classe calculada a partir das médias de todas as disciplinas necessárias da classe (ausentes = 0)
      const resMedia = calcularMediaGeralDaClasse({
        classe: cls,
        turmasDaClasse: turmasDestaClasse,
        alunosDaClasse: alunosDestaClasse,
        disciplinas: disciplinasDoAno,
        notasConsolidadas,
        avaliacoes: avaliacoesTodasDash,
        notas: notasIndividuaisTodasDash,
        regrasMAC,
        juris,
        trimestreFiltro: 'anual',
        anoLectivo: anoAtivo || undefined,
        nppAtivo: escola.nppAtivo !== false,
        regimePeriodos,
        periodosConfig,
        escolaId: escola.id
      });
      const mediaRealClasse = resMedia.mediaGeral !== null ? resMedia.mediaGeral.toFixed(1) : '—';

      return {
        classe: cls,
        numTurmas: turmasDestaClasse.length,
        totalAlunos: matriculados,
        matriculados,
        masculino: masc,
        feminino: fem,
        avaliados,
        aprovados,
        reprovados,
        desistentes,
        percAvaliados,
        percAprovados,
        percReprovados,
        percDesistentes,
        taxaAprovacao: percAprovados,
        mediaGeral: mediaRealClasse,
        disciplinasComNotas: resMedia.disciplinasComNotas,
        totalDisciplinasNecessarias: resMedia.totalDisciplinasNecessarias
      };
    }).filter(c => c.matriculados > 0 || c.numTurmas > 0);
  }, [alunos, turmas, notasConsolidadas, avaliacoesTodasDash, notasIndividuaisTodasDash, escola.id, escola.anoLectivoActivo, escola.nppAtivo, syncTick]);

  // 2. Estatísticas Completas por Nível de Ensino
  const estatisticasPorNivel = useMemo(() => {
    const niveisDef = [
      { id: 'Primario', nome: 'Ensino Primário', classes: ['Iniciação', '1ª', '2ª', '3ª', '4ª', '5ª', '6ª'] },
      { id: 'ICiclo', nome: 'Iº Ciclo do Ensino Secundário Geral', classes: ['7ª', '8ª', '9ª'] },
      { id: 'IICicloGeral', nome: 'IIº Ciclo do Ensino Secundário Geral', classes: ['10ª', '11ª', '12ª'] },
      { id: 'Tecnico', nome: 'Ensino Técnico-Profissional / Pedagógico', classes: ['10ª', '11ª', '12ª', '13ª'] }
    ];

    return niveisDef.map(nv => {
      const classesDoNivel = estatisticasPorClasse.filter(c => nv.classes.includes(c.classe));
      const matriculados = classesDoNivel.reduce((acc, c) => acc + c.matriculados, 0);
      const desistentes = classesDoNivel.reduce((acc, c) => acc + c.desistentes, 0);
      const avaliados = classesDoNivel.reduce((acc, c) => acc + c.avaliados, 0);
      const aprovados = classesDoNivel.reduce((acc, c) => acc + c.aprovados, 0);
      const reprovados = classesDoNivel.reduce((acc, c) => acc + c.reprovados, 0);
      const numTurmas = classesDoNivel.reduce((acc, c) => acc + c.numTurmas, 0);

      const percAvaliados = matriculados > 0 ? Math.round((avaliados / matriculados) * 100) : 0;
      const percAprovados = avaliados > 0 ? Math.round((aprovados / avaliados) * 100) : 0;
      const percReprovados = avaliados > 0 ? Math.round((reprovados / avaliados) * 100) : 0;
      const percDesistentes = matriculados > 0 ? Math.round((desistentes / matriculados) * 100) : 0;

      return {
        id: nv.id,
        nivel: nv.nome,
        numTurmas,
        matriculados,
        avaliados,
        aprovados,
        reprovados,
        desistentes,
        percAvaliados,
        percAprovados,
        percReprovados,
        percDesistentes
      };
    }).filter(n => n.matriculados > 0 || n.numTurmas > 0);
  }, [estatisticasPorClasse]);

  // 3. Estatísticas Globais da Escola
  const estatisticasEscolaGlobal = useMemo(() => {
    const anoAtivo = (escola.anoLectivoActivo || '').trim();
    const disciplinasDoAno = dbService.getDisciplinas(escola.id, anoAtivo);
    const regimePeriodos = dbService.getRegimePeriodosAtivo(escola.id, anoAtivo);
    const periodosConfig = dbService.getPeriodosLetivos(escola.id, anoAtivo);

    const resumoGlobal = calcularAproveitamentoPautaGeralAlunos({
      alunos,
      notasConsolidadas,
      avaliacoes: avaliacoesTodasDash,
      notas: notasIndividuaisTodasDash,
      turmas,
      disciplinas: disciplinasDoAno,
      regrasMAC: regrasMACDash,
      juris: jurisTodasDash,
      trimestreFiltro: 'anual',
      anoLectivo: anoAtivo || undefined,
      nppAtivo: escola.nppAtivo !== false,
      regimePeriodos,
      periodosConfig,
      escolaId: escola.id
    });

    const matriculados = resumoGlobal.totalMatriculados;
    const avaliados = resumoGlobal.totalAvaliados;
    const aprovados = resumoGlobal.aprovados;
    const reprovados = resumoGlobal.recurso + resumoGlobal.reprovados;
    const desistentes = resumoGlobal.desistentesOuTransferidos;
    const percAvaliados = matriculados > 0 ? Math.round((avaliados / matriculados) * 100) : 0;
    const percAprovados = avaliados > 0 ? Math.round((aprovados / avaliados) * 100) : 0;
    const percReprovados = avaliados > 0 ? Math.round((reprovados / avaliados) * 100) : 0;
    const percDesistentes = matriculados > 0 ? Math.round((desistentes / matriculados) * 100) : 0;

    return {
      matriculados,
      avaliados,
      aprovados,
      reprovados,
      desistentes,
      percAvaliados,
      percAprovados,
      percReprovados,
      percDesistentes
    };
  }, [alunos, turmas, notasConsolidadas, avaliacoesTodasDash, notasIndividuaisTodasDash, escola.id, escola.anoLectivoActivo, escola.nppAtivo, regrasMACDash, jurisTodasDash]);

  // 2. Estatísticas Completas por Turma
  const estatisticasPorTurma = useMemo(() => {
    const anoAtivo = (escola.anoLectivoActivo || '').trim();
    const disciplinasDoAno = dbService.getDisciplinas(escola.id, anoAtivo);
    const regimePeriodos = dbService.getRegimePeriodosAtivo(escola.id, anoAtivo);
    const periodosConfig = dbService.getPeriodosLetivos(escola.id, anoAtivo);

    return turmas.map(t => {
      const alunosDaTurma = alunos.filter(a => a.turmaId === t.id);
      const masc = alunosDaTurma.filter(a => a.genero === 'M').length;
      const fem = alunosDaTurma.filter(a => a.genero === 'F').length;
      const resTurma = calcularAproveitamentoPautaGeralAlunos({
        alunos: alunosDaTurma,
        notasConsolidadas,
        avaliacoes: avaliacoesTodasDash,
        notas: notasIndividuaisTodasDash,
        turmas: [t],
        disciplinas: disciplinasDoAno,
        regrasMAC: regrasMACDash,
        juris: jurisTodasDash,
        trimestreFiltro: 'anual',
        anoLectivo: anoAtivo || undefined,
        nppAtivo: escola.nppAtivo !== false,
        regimePeriodos,
        periodosConfig,
        escolaId: t.escolaId || escola.id
      });
      const avaliados = resTurma.totalAvaliados;
      const aprovados = resTurma.aprovados;
      const reprovados = resTurma.recurso + resTurma.reprovados;
      const taxa = avaliados > 0 ? Math.round((aprovados / avaliados) * 100) : 0;

      return {
        id: t.id,
        nome: t.nome,
        classe: t.classe,
        turno: t.turno || 'Manhã',
        sala: t.sala || '01',
        curso: t.curso || 'Ensino Geral',
        total: alunosDaTurma.length,
        masculino: masc,
        feminino: fem,
        aprovados,
        reprovados,
        taxaSucesso: taxa,
        capacidade: t.capacidade || 45,
        ocupacao: Math.min(100, Math.round((alunosDaTurma.length / (t.capacidade || 45)) * 100))
      };
    });
  }, [turmas, alunos, notasConsolidadas, avaliacoesTodasDash, notasIndividuaisTodasDash, escola.id, escola.anoLectivoActivo, escola.nppAtivo, regrasMACDash, jurisTodasDash]);

  // 3. Estatísticas Completas por Curso
  const estatisticasPorCurso = useMemo(() => {
    const anoAtivo = (escola.anoLectivoActivo || '').trim();
    const disciplinasDoAno = dbService.getDisciplinas(escola.id, anoAtivo);
    const regimePeriodos = dbService.getRegimePeriodosAtivo(escola.id, anoAtivo);
    const periodosConfig = dbService.getPeriodosLetivos(escola.id, anoAtivo);
    const cursosMap = new Map<string, { nome: string; turmasCount: number; alunosCount: number; masc: number; fem: number }>();

    turmas.forEach(t => {
      const cNome = t.curso || 'Ensino Secundário Geral';
      if (!cursosMap.has(cNome)) {
        cursosMap.set(cNome, { nome: cNome, turmasCount: 0, alunosCount: 0, masc: 0, fem: 0 });
      }
      const entry = cursosMap.get(cNome)!;
      entry.turmasCount++;
    });

    alunos.forEach(a => {
      const t = turmas.find(tm => tm.id === a.turmaId);
      const cNome = a.curso || t?.curso || 'Ensino Secundário Geral';
      if (!cursosMap.has(cNome)) {
        cursosMap.set(cNome, { nome: cNome, turmasCount: 1, alunosCount: 0, masc: 0, fem: 0 });
      }
      const entry = cursosMap.get(cNome)!;
      entry.alunosCount++;
      if (a.genero === 'M') entry.masc++;
      else entry.fem++;
    });

    return Array.from(cursosMap.values()).map(c => {
      const turmasDoCurso = turmas.filter(t => (t.curso || 'Ensino Secundário Geral').toLowerCase() === c.nome.toLowerCase());
      const alunosDoCurso = alunos.filter(a => {
        const t = turmas.find(tm => tm.id === a.turmaId);
        return (a.curso || t?.curso || 'Ensino Secundário Geral').toLowerCase() === c.nome.toLowerCase();
      });
      const resCurso = calcularAproveitamentoPautaGeralAlunos({
        alunos: alunosDoCurso,
        notasConsolidadas,
        avaliacoes: avaliacoesTodasDash,
        notas: notasIndividuaisTodasDash,
        turmas: turmasDoCurso.length > 0 ? turmasDoCurso : turmas,
        disciplinas: disciplinasDoAno,
        regrasMAC: regrasMACDash,
        juris: jurisTodasDash,
        trimestreFiltro: 'anual',
        anoLectivo: anoAtivo || undefined,
        nppAtivo: escola.nppAtivo !== false,
        regimePeriodos,
        periodosConfig,
        escolaId: escola.id
      });
      return {
        ...c,
        aproveitamento: resCurso.taxaAprovacao
      };
    });
  }, [turmas, alunos, notasConsolidadas, avaliacoesTodasDash, notasIndividuaisTodasDash, escola.id, escola.anoLectivoActivo, escola.nppAtivo, regrasMACDash, jurisTodasDash]);

  // Handlers de Download de Todos os Tipos de Dados
  const handleBaixarEstatisticaCompletaXLSX = async () => {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();

    const wsClasses = XLSX.utils.json_to_sheet(estatisticasPorClasse.map(c => ({
      'Classe': c.classe,
      'Nº de Turmas': c.numTurmas,
      'Total Alunos': c.totalAlunos,
      'Masculino': c.masculino,
      'Feminino': c.feminino,
      'Aprovados': c.aprovados,
      'Reprovados': c.reprovados,
      'Taxa de Sucesso': `${c.taxaAprovacao}%`,
      'Média Geral Estimada': c.mediaGeral
    })));
    XLSX.utils.book_append_sheet(wb, wsClasses, 'Estatistica_Classes');

    const wsTurmas = XLSX.utils.json_to_sheet(estatisticasPorTurma.map(t => ({
      'Turma': t.nome,
      'Classe': t.classe,
      'Turno': t.turno,
      'Sala': t.sala,
      'Curso': t.curso,
      'Matriculados': t.total,
      'Masculino': t.masculino,
      'Feminino': t.feminino,
      'Aprovados': t.aprovados,
      'Reprovados': t.reprovados,
      'Taxa Sucesso': `${t.taxaSucesso}%`,
      'Capacidade': t.capacidade,
      'Ocupação': `${t.ocupacao}%`
    })));
    XLSX.utils.book_append_sheet(wb, wsTurmas, 'Estatistica_Turmas');

    const wsCursos = XLSX.utils.json_to_sheet(estatisticasPorCurso.map(c => ({
      'Curso': c.nome,
      'Turmas': c.turmasCount,
      'Total Alunos': c.alunosCount,
      'Masculino': c.masc,
      'Feminino': c.fem,
      'Aproveitamento': `${c.aproveitamento}%`
    })));
    XLSX.utils.book_append_sheet(wb, wsCursos, 'Estatistica_Cursos');

    XLSX.writeFile(wb, `Estatisticas_Gerais_${escola.sigla || 'MED'}.xlsx`);
    setAvisoSucesso('Folha completa de estatísticas baixada em formato Excel (.xlsx)!');
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  const handleBaixarTodosAlunosXLSX = () => {
    const podeDocAluno = visibilidadeUsuario.dadosSensiveis.verDocumentosIdentificacaoAlunos;
    const podeContactoAluno = visibilidadeUsuario.dadosSensiveis.verContactosAlunosEncarregados;
    const dados = alunos.map((a, i) => {
      const t = turmas.find(tm => tm.id === a.turmaId);
      return {
        'Nº': i + 1,
        'Nº Matrícula': a.codigoMatricula,
        'Nº Processo': a.numeroProcesso || a.codigoMatricula,
        'Nome Completo': a.nomeCompleto,
        'Gênero': a.genero === 'M' ? 'Masculino' : 'Feminino',
        'Bilhete de Identidade': podeDocAluno ? (a.numeroDocumento || a.numeroBI || '—') : 'Restrito pela Direção',
        'Data Nascimento': a.dataNascimento,
        'Naturalidade': a.naturalidade,
        'Província Origem': a.provinciaOrigem,
        'Classe': a.classeId || t?.classe || '',
        'Turma': t?.nome || '',
        'Turno': t?.turno || a.periodo || 'Manhã',
        'Curso': a.curso || t?.curso || 'Ensino Geral',
        'Estado': a.estado,
        'Encarregado': a.nomeEncarregado || a.encarregadoNome || '—',
        'Telefone Encarregado': podeContactoAluno ? (a.telefoneEncarregado || a.telefone || '—') : 'Restrito pela Direção'
      };
    });
    downloadExcelFile('Alunos_Todos', dados, `Estudantes_Todos_${escola.sigla || 'MED'}.xlsx`);
    setAvisoSucesso('Dados integrais de todos os alunos baixados com sucesso!');
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  const handleBaixarTodasTurmasXLSX = () => {
    const dados = turmas.map((t, i) => ({
      'Nº': i + 1,
      'Turma': t.nome,
      'Classe': t.classe,
      'Turno': t.turno || 'Manhã',
      'Sala': t.sala || '01',
      'Capacidade': t.capacidade || 45,
      'Curso': t.curso || 'Ensino Geral',
      'Ano Lectivo': t.anoLectivo || escola.anoLectivoActivo,
      'Total Alunos': alunos.filter(a => a.turmaId === t.id).length
    }));
    downloadExcelFile('Turmas_Todas', dados, `Turmas_${escola.sigla || 'MED'}.xlsx`);
    setAvisoSucesso('Lista e configuração de todas as turmas baixada!');
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  const handleBaixarTodosFuncionariosXLSX = () => {
    const dados = todosFuncionarios.map((f, i) => {
      const podeVerFunc = visibilidadeUsuario.dadosSensiveis.verDadosSensiveisFuncionarios || f.id === currentUser.id;
      return {
        'Nº': i + 1,
        'Nome Completo': f.nomeCompleto,
        'Gênero': f.genero === 'M' ? 'Masculino' : 'Feminino',
        'Bilhete de Identidade': podeVerFunc ? f.numeroBI : 'Restrito',
        'Cargo': f.cargo,
        'Perfil Role': f.role,
        'Grau Académico': f.grauAcademico || '—',
        'Especialidade': f.especialidade || f.habilitacoes || '—',
        'Categoria Profissional': f.categoriaProfissional || '—',
        'Nº Mecanográfico / Agente': f.numeroAgente || '—',
        'Telefone': podeVerFunc ? f.telefone : 'Restrito',
        'Email': podeVerFunc ? f.email : 'Restrito',
        'Banco': podeVerFunc ? (f.banco || '—') : 'Restrito',
        'IBAN': podeVerFunc ? (f.iban || '—') : 'Restrito',
        'INSS': podeVerFunc ? (f.numeroSegurancaSocial || '—') : 'Restrito',
        'Estado': f.statusConta || 'Ativa'
      };
    });
    downloadExcelFile('Funcionarios_Todos', dados, `Funcionarios_${escola.sigla || 'MED'}.xlsx`);
    setAvisoSucesso('Dossier completo de todos os funcionários baixado!');
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  const handleBaixarTodasNotasXLSX = () => {
    const disciplinasExport = dbService.getDisciplinas(escola.id, escola.anoLectivoActivo);
    const dados = notasConsolidadas.map((n, i) => {
      const al = alunos.find(a => a.id === n.alunoId);
      const tm = turmas.find(t => t.id === (n.turmaId || al?.turmaId));
      const discCanon = resolverDisciplinaCanonicalNoContexto({
        disciplinas: disciplinasExport,
        disciplinaId: n.disciplinaId,
        disciplinaNome: (n as any).disciplinaNome,
        classe: tm?.classe || al?.classeId,
        curso: isSegundoCiclo(tm?.classe || al?.classeId) ? (tm?.curso || al?.curso) : undefined,
        escolaId: escola.id,
        anoLectivo: n.anoLectivo || escola.anoLectivoActivo
      });
      return {
        'Nº': i + 1,
        'Nº Matrícula': al?.codigoMatricula || '—',
        'Nome do Aluno': al?.nomeCompleto || '—',
        'Turma': tm?.nome || '—',
        'Classe': tm?.classe || '—',
        'Disciplina': discCanon?.nome || (n as any).disciplinaNome || n.disciplinaId,
        'Trimestre': n.trimestre,
        'MAC': n.mac ?? '—',
        'NPP': n.npp ?? '—',
        'NPT': n.npt ?? n.provaTrimestral ?? '—',
        'Média Trimestral': n.mediaTrimestral ?? n.notaFinal ?? '—',
        'Faltas': n.faltas || 0
      };
    });
    downloadExcelFile('Notas_Todas', dados, `Pauta_Geral_Notas_${escola.sigla || 'MED'}.xlsx`);
    setAvisoSucesso('Pauta geral consolidada de todas as notas baixada!');
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  const handleBaixarBackupIntegralJSON = () => {
    const backup = {
      escola,
      dataExportacao: new Date().toISOString(),
      versaoSistema: 'SGE-NG Angola 2026',
      totalAlunos: alunos.length,
      totalTurmas: turmas.length,
      totalFuncionarios: todosFuncionarios.length,
      totalNotas: notasConsolidadas.length,
      alunos,
      turmas,
      funcionarios: todosFuncionarios,
      notasConsolidadas,
      estatisticas: {
        classes: estatisticasPorClasse,
        turmas: estatisticasPorTurma,
        cursos: estatisticasPorCurso
      }
    };
    downloadJsonFile(backup, `Backup_Completo_SGE_${escola.sigla || 'MED'}_${new Date().toISOString().split('T')[0]}.json`);
    setAvisoSucesso('Backup integral com todos os dados do sistema exportado em JSON!');
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  const handleEnviarLembreteNotas = () => {
    dbService.enviarMensagem({
      id: `msg-${Date.now()}`,
      escolaId: escola.id,
      remetenteId: currentUser.id,
      remetenteNome: currentUser.nomeCompleto,
      remetentePapel: currentUser.cargo || currentUser.role,
      tipo: 'GERAL',
      titulo: 'Urgente: Conclusão do Lançamento de Notas do Trimestre',
      conteudo: 'A Direção solicita a todos os docentes a conclusão e conferência das notas da Avaliação Contínua (MAC) e Provas no sistema até o final desta semana para homologação das pautas.',
      dataHora: new Date().toISOString().replace('T', ' ').substring(0, 19)
    });
    setAvisoSucesso('Lembrete institucional enviado para todos os professores!');
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  const solicitacoesPendentesDiretor = useMemo(
    () => dbService.getSolicitacoesNota(escola.id, escola.anoLectivoActivo).filter(s => s.estado === 'Pendente'),
    [escola.id, escola.anoLectivoActivo, syncTick]
  );

  const sharedRoleProps: SharedRoleDashboardProps = {
    escola,
    currentUser,
    alunos,
    funcionarios,
    turmas,
    notasConsolidadas,
    atribuicoes,
    mensagens,
    recibos,
    configSistema,
    professoresEscola,
    alunosComNotaCount: alunosComNota.length,
    taxaAprovacaoEscola,
    dadosDesempenhoDisciplinas,
    melhoresDisciplinas: melhoresDisciplinasDashboard,
    pioresDisciplinas: pioresDisciplinasDashboard,
    dadosAssiduidade,
    resumoAssiduidadeAlunos,
    alunosEmRiscoCount: alunosEmRisco.length,
    usuariosOnline,
    usuarios24Horas,
    statusBanco,
    onNavigate,
    onOpenUsuariosModal: () => setModalUsuariosOnlineOpen(true),
    onEnviarLembreteNotas: handleEnviarLembreteNotas
  };

  return (
    <div className="space-y-6">
      {/* Notificação Temporária de Sucesso */}
      {avisoSucesso && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center justify-between space-x-2">
          <div className="flex items-center space-x-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{avisoSucesso}</span>
          </div>
          <button type="button" onClick={() => setAvisoSucesso(null)} className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-100 cursor-pointer shrink-0">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Notificação Temporária de Erro / Alerta */}
      {avisoErro && (
        <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 rounded-xl text-xs font-bold text-red-900 dark:text-red-200 flex items-center justify-between space-x-2">
          <div className="flex items-center space-x-2 min-w-0">
            <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{avisoErro}</span>
          </div>
          <button type="button" onClick={() => setAvisoErro(null)} className="text-red-700 dark:text-red-300 hover:text-red-900 dark:hover:text-red-100 cursor-pointer shrink-0">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Alerta Automático de Documentos Caducados / Prestes a Caducar */}
      {!isEncarregado && (
        <DocumentExpiryBanner
          escola={escola}
          currentUser={currentUser}
          alunos={alunos}
          funcionarios={funcionarios}
          onNavigate={onNavigate}
        />
      )}

      {/* ========================================================================= */}
      {/* SEÇÃO OFICIAL 2: ACESSO À COMISSÃO DE JÚRI NO PAINEL PRINCIPAL           */}
      {/* ========================================================================= */}
      {jurisAtivos.length > 0 && (
        <div className="space-y-3">
          {jurisAtivos.map((juri) => {
            const membroInfo = juri.membros?.find(m => m.usuarioId === currentUser.id);
            const funcaoNome = membroInfo?.funcao || 
              (juri.presidenteId === currentUser.id || juri.presidenteJuriId === currentUser.id ? 'Presidente' :
               juri.secretarioId === currentUser.id ? 'Secretário' :
               currentUser.role === 'DiretorGeral' ? 'Presidente Nato / Supervisor' :
               currentUser.role === 'SubdiretorPedagogico' ? 'Presidente Delegado' : 'Membro Convocado');

            return (
              <div 
                key={`dash-juri-${juri.id}`}
                className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white rounded-2xl p-5 shadow-xl border-2 border-amber-500/40 relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 -mt-6 -mr-6 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
                
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-amber-400 text-slate-950 font-black text-[11px] uppercase tracking-wider px-3 py-1 rounded-md flex items-center gap-1.5 shadow-sm">
                        <Gavel className="h-3.5 w-3.5" />
                        COMISSÃO DE JÚRI
                      </span>
                      <span className="bg-blue-900/60 border border-blue-400/30 text-blue-200 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                        {juri.numeroSessao || 'Sessão Oficial'}
                      </span>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                        juri.estado === 'Validada' ? 'bg-emerald-950 text-emerald-300 border-emerald-500/40' :
                        juri.estado === 'Encerrada' ? 'bg-gray-800 text-gray-300 border-gray-600' :
                        'bg-amber-950/80 text-amber-300 border-amber-500/40'
                      }`}>
                        Estado: {juri.estado || 'Aberta'}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                        {juri.nomeJuri}
                      </h3>
                      <p className="text-xs text-blue-200/90 mt-0.5">
                        Ano Letivo: <strong>{juri.anoLectivo || escola.anoLectivoActivo}</strong> · Período: <strong>{juri.periodoTrimestre || 'III Trimestre'}</strong> · Classe: <strong>{juri.classe}</strong>
                        {juri.turmasAbrangidas && juri.turmasAbrangidas.length > 0 && ` · Turmas: ${juri.turmasAbrangidas.join(', ')}`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                      <span className="inline-flex items-center gap-1 bg-white/10 text-white text-[11px] font-semibold px-2.5 py-1 rounded-lg">
                        Função na Sessão: <strong className="text-amber-300">{funcaoNome}</strong>
                      </span>
                      {juri.dataFim && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-blue-200 bg-white/5 px-2.5 py-1 rounded-lg">
                          Vigência até: <strong>{juri.dataFim}</strong>
                        </span>
                      )}
                      <span className="text-[11px] text-blue-300/80">
                        {juri.membros?.length || 0} membros convocados · {juri.criterios?.length || 0} critérios configurados
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center shrink-0 pt-2 lg:pt-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('comissao_juri')}
                      className="w-full sm:w-auto inline-flex items-center justify-center space-x-2 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-slate-950 font-black text-xs sm:text-sm px-5 py-3 rounded-xl shadow-lg hover:shadow-amber-500/30 transition-all transform hover:-translate-y-0.5 cursor-pointer uppercase tracking-wider"
                    >
                      <Gavel className="h-4 w-4 text-slate-950 shrink-0" />
                      <span>ENTRAR NA COMISSÃO</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ALERTA VISUAL EM TEMPO REAL: 3 TENTATIVAS FALHADAS DE LOGIN DETETADAS   */}
      {/* ========================================================================= */}
      {isAdminGeral && alertasSeguranca.length > 0 && (
        <div className="space-y-3 animate-in fade-in slide-in-from-top-3">
          {alertasSeguranca.map((alerta) => (
            <div 
              key={alerta.id}
              className="bg-red-50 dark:bg-red-950/40 border-2 border-red-500 dark:border-red-700 rounded-2xl p-4 sm:p-5 shadow-lg relative overflow-hidden transition-all"
            >
              {/* Faixa Superior de Alerta */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-red-200 dark:border-red-800/70">
                <div className="flex items-center space-x-3">
                  <div className="h-10 w-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-md">
                    <ShieldAlert className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-red-600 text-white rounded-md shadow-xs">
                        Alerta Crítico de Segurança
                      </span>
                      <span className="text-xs text-red-700 dark:text-red-300 font-mono font-bold flex items-center">
                        <Radio className="w-3 h-3 text-red-600 dark:text-red-400 inline mr-1" />
                        Detetado em Tempo Real
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-black text-red-950 dark:text-red-100 mt-0.5">
                      3 Tentativas Falhadas de Login Detectadas: Acesso Bloqueado
                    </h2>
                  </div>
                </div>

                <div className="flex items-center space-x-2 shrink-0">
                  <span className="px-3 py-1 bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200 text-xs font-bold rounded-lg border border-red-300 dark:border-red-700">
                    Penalidade Preventiva: 15 Minutos
                  </span>
                </div>
              </div>

              {/* Detalhes do Incidente */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 py-3 text-xs">
                <div className="bg-white/90 dark:bg-slate-900/80 p-3 rounded-xl border border-red-200 dark:border-red-800/60 min-w-0">
                  <span className="text-gray-500 dark:text-slate-400 block text-[11px] font-semibold">Utilizador Alvo / Conta</span>
                  <span className="text-red-950 dark:text-red-200 font-mono font-bold text-sm truncate block mt-0.5" title={alerta.identificador}>
                    {alerta.identificador}
                  </span>
                </div>

                <div className="bg-white/90 dark:bg-slate-900/80 p-3 rounded-xl border border-red-200 dark:border-red-800/60">
                  <span className="text-gray-500 dark:text-slate-400 block text-[11px] font-semibold">Tentativas Registadas</span>
                  <span className="text-red-950 dark:text-red-200 font-bold text-sm block mt-0.5">
                    {alerta.tentativas} de 3 (Limite Excedido)
                  </span>
                </div>

                <div className="bg-white/90 dark:bg-slate-900/80 p-3 rounded-xl border border-red-200 dark:border-red-800/60">
                  <span className="text-gray-500 dark:text-slate-400 block text-[11px] font-semibold">Endereço IP Registado</span>
                  <span className="text-red-950 dark:text-red-200 font-mono font-bold text-sm block mt-0.5">
                    {alerta.origemIP || '197.234.12.89'}
                  </span>
                </div>

                <div className="bg-white/90 dark:bg-slate-900/80 p-3 rounded-xl border border-red-200 dark:border-red-800/60">
                  <span className="text-gray-500 dark:text-slate-400 block text-[11px] font-semibold">Hora da Ocorrência</span>
                  <span className="text-red-950 dark:text-red-200 font-bold text-sm block mt-0.5">
                    {alerta.timestamp}
                  </span>
                </div>
              </div>

              <p className="text-xs text-red-900 dark:text-red-200 bg-red-100/70 dark:bg-red-900/40 p-2.5 rounded-xl border border-red-200 dark:border-red-800/60 mb-3">
                <strong>Proteção Ministerial NIST SP 800-63B:</strong> O motor de segurança interrompeu tentativas consecutivas de intrusão com credenciais inválidas para proteger a integridade do sistema. Os dados confidenciais continuam blindados sob encriptação AES-256.
              </p>

              {/* Botões de Ação Imediata */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-red-200 dark:border-red-800/70">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleDesbloquearConta(alerta.identificador)}
                    className="px-3.5 py-1.5 bg-red-700 hover:bg-red-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Desbloquear Utilizador Imediatamente</span>
                  </button>

                  {onOpenSecurityModal && (
                    <button
                      onClick={onOpenSecurityModal}
                      className="px-3.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-slate-700 text-red-800 dark:text-red-200 border border-red-300 dark:border-red-700 text-xs font-bold rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                      <span>Ver Enclave AES-256 & Telemetria</span>
                    </button>
                  )}
                </div>

                <button
                  onClick={() => handleResolverAlerta(alerta.id)}
                  className="px-3 py-1.5 text-xs text-red-700 dark:text-red-300 hover:text-red-900 dark:hover:text-red-100 hover:underline font-semibold flex items-center space-x-1 cursor-pointer"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Marcar Alerta como Analisado</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. PAINEL DO ADMINISTRADOR GERAL DO SISTEMA (MED ANGOLA - MACRO OPERAÇÃO) */}
      {/* ========================================================================= */}
      {isAdminGeral && (
        <div className="space-y-6">
          {/* Cabeçalho Ministerial Executivo */}
          <div
            style={uiDesignMode === 'moderno_hub' ? { borderTop: `3px solid ${hubCorDestaque}` } : undefined}
            className={`text-white rounded-2xl p-6 shadow-md border ${
              uiDesignMode === 'moderno_hub'
                ? 'bg-[#081028] border-slate-800'
                : 'bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 border-blue-800'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center space-x-4">
                <div className="p-2.5 rounded-2xl bg-white/10 border border-white/20 shrink-0 shadow-inner flex items-center justify-center">
                  <InsigniaAngola 
                    size={56} 
                    customUrl={configSistema.insigniaNacionalUrl} 
                    className="object-contain" 
                  />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30">
                      República de Angola · Ministério da Educação (MED)
                    </span>
                    <span className="text-[11px] text-blue-300 font-semibold">
                      Direcção Nacional do Ensino Geral / DTI
                    </span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-black tracking-tight mt-1 text-white">
                    {configSistema.nomeSistema || 'SGE-NG'} — Centro de Comando & Controlo Geral
                  </h1>
                  <p className="text-xs sm:text-sm text-blue-200 mt-0.5 max-w-3xl">
                    Supervisão executiva da rede nacional de instituições de ensino, nomeação de Diretores Gerais, auditoria operacional e homologação de pautas.
                  </p>
                </div>
              </div>

              {/* Menus Rápidos Prioritários */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('admin_escolas')}
                  className="px-4 py-2.5 text-xs font-black text-blue-950 bg-amber-400 hover:bg-amber-300 rounded-xl shadow-xs transition-colors flex items-center space-x-2 cursor-pointer whitespace-nowrap shrink-0"
                  title="Gestão da Rede de Instituições e Nomeação de Diretores Gerais"
                >
                  <Building2 className="h-4 w-4 text-blue-950 shrink-0" />
                  <span>Rede de Escolas & Diretores</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('apoio_tecnico')}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-600 rounded-xl shadow-xs transition-colors flex items-center space-x-2 cursor-pointer whitespace-nowrap shrink-0"
                  title="Abrir Central de Apoio Técnico Ministerial"
                >
                  <HeartHandshake className="h-4 w-4 shrink-0" />
                  <span>Central de Apoio Técnico</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('plano_atividades')}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-xs transition-colors flex items-center space-x-2 cursor-pointer whitespace-nowrap shrink-0"
                  title="Aceder ao Plano de Atividades e Eventos das Escolas"
                >
                  <CalendarCheck className="h-4 w-4 shrink-0" />
                  <span>Plano de Atividades</span>
                </button>
                <button
                  type="button"
                  onClick={handleDescarregarRelatorioNacional}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-xs transition-colors flex items-center space-x-2 cursor-pointer whitespace-nowrap shrink-0"
                  title="Descarregar folha de cálculo oficial com todos os dados consolidados do país"
                >
                  <FileSpreadsheet className="h-4 w-4 shrink-0" />
                  <span>Balanço Nacional (.xlsx)</span>
                </button>
              </div>
            </div>
          </div>


          {/* ========================================================================= */}
          {/* PAINEL RESUMO GERAL DE TODAS AS ESCOLAS (SEM NAVEGAÇÃO INDIVIDUAL)       */}
          {/* ========================================================================= */}
          {resumoGeralRede && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-blue-200 dark:border-blue-800/70 shadow-sm overflow-hidden">
              <div className="bg-gradient-to-r from-slate-50 via-blue-50/70 to-indigo-50/60 dark:from-slate-900 dark:via-slate-800/80 dark:to-indigo-950/50 p-4 sm:p-5 border-b border-blue-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider bg-blue-700 text-white rounded-md">
                      Resumo Geral da Rede
                    </span>
                    <span className="text-xs font-bold text-blue-900 dark:text-blue-300">
                      Visão Agregada de {resumoGeralRede.totais.totalEscolas} Escola(s)
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1">
                    Consolidação Executiva: Alunos, Notas, Assiduidade e Pendências
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Indicadores agregados em tempo real de todas as escolas cadastradas, sem necessidade de aceder individualmente a cada instituição.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportarResumoGeralRedeExcel}
                    className="px-3.5 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Exportar Resumo (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('estatisticas')}
                    className="px-3.5 py-2 text-xs font-bold text-blue-800 dark:text-blue-200 bg-blue-100/80 dark:bg-blue-950/60 hover:bg-blue-200/80 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer"
                  >
                    <TrendingUp className="h-3.5 w-3.5" />
                    <span>Estatísticas Globais</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('relatorios')}
                    className="px-3.5 py-2 text-xs font-bold text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Relatórios de Acontecimentos</span>
                  </button>
                </div>
              </div>

              {/* 4 Cartões Síntese do Resumo Geral */}
              <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 border-b border-slate-100 dark:border-slate-800">
                <WaveKpiCard
                  gradId="adm_res_alunos"
                  primColor="#2563eb"
                  secColor="#10b981"
                  borderClass="border-blue-200/80 dark:border-blue-800/60"
                  primaryPct={pctRatio(resumoGeralRede.totais.totalAtivosRede, resumoGeralRede.totais.totalAlunosRede, 48)}
                  secondaryPct={pctRatio(resumoGeralRede.totais.totalDesistentesRede, resumoGeralRede.totais.totalAlunosRede, 16)}
                  phase={0}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-blue-900 dark:text-blue-300">
                    <span>Total de Alunos na Rede</span>
                    <Users className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  </div>
                  <div className="mt-2 flex items-baseline space-x-2">
                    <span className="text-2xl font-black text-slate-950 dark:text-white tabular-nums">{resumoGeralRede.totais.totalAlunosRede}</span>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{resumoGeralRede.totais.totalAtivosRede} ativos</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between tabular-nums">
                    <span>M: {resumoGeralRede.totais.totalMRede} · F: {resumoGeralRede.totais.totalFRede}</span>
                    <span className="text-amber-700 dark:text-amber-400 font-semibold">{resumoGeralRede.totais.totalDesistentesRede} desist.</span>
                  </div>
                </WaveKpiCard>

                <WaveKpiCard
                  gradId="adm_res_media"
                  primColor="#f59e0b"
                  secColor="#10b981"
                  borderClass="border-amber-200/80 dark:border-amber-800/60"
                  primaryPct={resumoGeralRede.totais.mediaGlobal20 !== null ? Math.min(96, Math.round((resumoGeralRede.totais.mediaGlobal20 / 20) * 100)) : 44}
                  secondaryPct={resumoGeralRede.totais.taxaAprovacaoGlobal !== null ? resumoGeralRede.totais.taxaAprovacaoGlobal : 28}
                  phase={1}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-amber-950 dark:text-amber-300">
                    <span>Média Global de Notas</span>
                    <Award className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                  </div>
                  <div className="mt-2 flex items-baseline space-x-2">
                    <span className="text-2xl font-black text-slate-950 dark:text-white tabular-nums">
                      {resumoGeralRede.totais.mediaGlobal20 !== null ? `${resumoGeralRede.totais.mediaGlobal20}` : '—'}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">/ 20 val. (normalizada)</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between tabular-nums">
                    <span>
                      Aprovação: <strong className="text-emerald-700 dark:text-emerald-400">{resumoGeralRede.totais.taxaAprovacaoGlobal !== null ? `${resumoGeralRede.totais.taxaAprovacaoGlobal}%` : '—'}</strong>
                    </span>
                    <span>{resumoGeralRede.totais.totalNotasRede} pautas</span>
                  </div>
                </WaveKpiCard>

                <WaveKpiCard
                  gradId="adm_res_assid"
                  primColor="#10b981"
                  secColor="#06b6d4"
                  borderClass="border-emerald-200/80 dark:border-emerald-800/60"
                  primaryPct={resumoGeralRede.totais.taxaAssiduidadeGlobal !== null ? resumoGeralRede.totais.taxaAssiduidadeGlobal : 42}
                  secondaryPct={resumoGeralRede.totais.taxaAssiduidadeGlobal !== null ? Math.max(8, 100 - resumoGeralRede.totais.taxaAssiduidadeGlobal) : 18}
                  phase={2}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-950 dark:text-emerald-300">
                    <span>Assiduidade Global</span>
                    <CheckSquare className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                  </div>
                  <div className="mt-2 flex items-baseline space-x-2">
                    <span className="text-2xl font-black text-slate-950 dark:text-white tabular-nums">
                      {resumoGeralRede.totais.taxaAssiduidadeGlobal !== null ? `${resumoGeralRede.totais.taxaAssiduidadeGlobal}%` : '—'}
                    </span>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">frequência média</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                    {resumoGeralRede.totais.totalPresencasRegistosRede > 0
                      ? `${resumoGeralRede.totais.totalPresencasRegistosRede} registos de chamada (alunos e pessoal)`
                      : 'Aguardando chamadas registadas nas escolas'}
                  </div>
                </WaveKpiCard>

                <WaveKpiCard
                  gradId="adm_res_pend"
                  primColor={resumoGeralRede.totais.totalPendencias > 0 ? '#ef4444' : '#64748b'}
                  secColor={resumoGeralRede.totais.totalPendencias > 0 ? '#f59e0b' : '#94a3b8'}
                  borderClass={
                    resumoGeralRede.totais.totalPendencias > 0
                      ? 'border-red-200 dark:border-red-800/60'
                      : 'border-slate-200 dark:border-slate-700'
                  }
                  primaryPct={Math.min(88, Math.max(18, resumoGeralRede.totais.totalPendencias * 6))}
                  secondaryPct={Math.min(64, Math.max(14, resumoGeralRede.totais.totalNotasPendentes * 8))}
                  phase={3}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-red-950 dark:text-red-200">
                    <span>Pendências Consolidadas</span>
                    <AlertTriangle className={`h-4 w-4 ${resumoGeralRede.totais.totalPendencias > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-400 dark:text-slate-500'}`} />
                  </div>
                  <div className="mt-2 flex items-baseline space-x-2">
                    <span className="text-2xl font-black text-slate-950 dark:text-white tabular-nums">{resumoGeralRede.totais.totalPendencias}</span>
                    <span className="text-xs font-bold text-red-700 dark:text-red-400">ocorrências pendentes</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5">
                    <div>
                      {resumoGeralRede.totais.totalNotasPendentes} notas · {resumoGeralRede.totais.totalApoioPendente} apoio DTI · {resumoGeralRede.totais.escolasSemDiretor} s/ diretor · {resumoGeralRede.totais.escolasSemEstrutura} s/ ano ou turmas
                    </div>
                  </div>
                </WaveKpiCard>
              </div>

              {/* Filtros do Resumo Geral por Escola */}
              <div className="px-4 sm:px-5 py-3 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={resumoBusca}
                      onChange={(e) => setResumoBusca(e.target.value)}
                      placeholder="Filtrar escola, município ou diretor..."
                      className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <select
                    value={resumoProvincia}
                    onChange={(e) => setResumoProvincia(e.target.value)}
                    className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="TODAS">Todas as Províncias ({resumoGeralRede.provincias.length})</option>
                    {resumoGeralRede.provincias.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <label className="inline-flex items-center space-x-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none bg-white dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">
                    <input
                      type="checkbox"
                      checked={resumoApenasPendencias}
                      onChange={(e) => setResumoApenasPendencias(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Apenas escolas com pendências</span>
                  </label>
                </div>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  A apresentar {escolasResumoFiltradas.length} de {resumoGeralRede.escolasDetalhe.length} instituições
                </span>
              </div>

              {/* Tabela Consolidada do Resumo Geral por Escola */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700 uppercase">
                    <tr>
                      <th className="py-2.5 px-4">Instituição / Província</th>
                      <th className="py-2.5 px-4">Diretor Geral</th>
                      <th className="py-2.5 px-4 text-center">Alunos (Ativos)</th>
                      <th className="py-2.5 px-4 text-center">Média / Aprov.</th>
                      <th className="py-2.5 px-4 text-center">Assiduidade</th>
                      <th className="py-2.5 px-4">Pendências Identificadas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {escolasResumoFiltradas.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-500 dark:text-slate-400 italic">
                          Nenhuma escola encontrada para os filtros aplicados no Resumo Geral.
                        </td>
                      </tr>
                    ) : (
                      escolasResumoFiltradas.map(item => (
                        <tr key={`resumo-${item.escola.id}`} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/60 transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-slate-100">{item.escola.nomeOficial}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.escola.codigoEscola || 'MED'} · {item.escola.provincia || '—'}{item.escola.municipio ? `, ${item.escola.municipio}` : ''} · {item.turmasCount} turmas
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={item.temDiretor ? 'font-semibold text-slate-800 dark:text-slate-200' : 'font-bold text-amber-700 dark:text-amber-400'}>
                              {item.diretorNome}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-center tabular-nums">
                            <div className="font-black text-slate-900 dark:text-white">{item.totalAlunos}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">{item.alunosAtivos} ativos · M:{item.alunosM} F:{item.alunosF}</div>
                          </td>
                          <td className="py-2.5 px-4 text-center tabular-nums">
                            {item.mediaEscola20 !== null ? (
                              <div>
                                <span className={`font-black ${item.mediaEscola20 >= 10 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                                  {item.mediaEscola20} / 20
                                </span>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">{item.taxaAprovacaoEscola}% aprov.</div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">Sem notas</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-center tabular-nums">
                            {item.taxaAssiduidadeEscola !== null ? (
                              <div>
                                <span className={`font-black ${item.taxaAssiduidadeEscola >= 80 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                                  {item.taxaAssiduidadeEscola}%
                                </span>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">{item.totalPresencasCount} reg.</div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">Sem reg.</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            {item.pendenciasLista.length === 0 ? (
                              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Sem pendências</span>
                            ) : (
                              <span className="text-[11px] font-semibold text-red-700 dark:text-red-400">
                                {item.pendenciasLista.join(' · ')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4 INDICADORES OPERACIONAIS DA REDE NACIONAL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <WaveKpiCard
              gradId="adm_net_escolas"
              primColor="#2563eb"
              secColor="#10b981"
              borderClass="border-blue-200/75 dark:border-blue-800/60"
              primaryPct={pctRatio(todasEscolas.filter(e => e.ativo && e.estadoEscola !== 'Suspensa').length, todasEscolas.length, 48)}
              secondaryPct={pctRatio(todasEscolas.filter(e => !e.ativo || e.estadoEscola === 'Suspensa').length, todasEscolas.length, 14)}
              phase={0}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-600 dark:text-slate-300">Rede de Escolas Cadastradas</span>
                <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Building2 className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-gray-950 dark:text-white tabular-nums">{todasEscolas.length}</span>
                <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                  {todasEscolas.filter(e => e.ativo && e.estadoEscola !== 'Suspensa').length} ativas
                </span>
              </div>
              <div className="mt-1 text-[11px] text-gray-500 dark:text-slate-400 flex items-center justify-between">
                <span className="tabular-nums">{todasEscolas.filter(e => !e.ativo || e.estadoEscola === 'Suspensa').length} suspensas</span>
                <button
                  type="button"
                  onClick={() => onNavigate('admin_escolas')}
                  className="text-blue-700 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                >
                  Gerir instituições →
                </button>
              </div>
            </WaveKpiCard>

            <WaveKpiCard
              gradId="adm_net_rh"
              primColor="#4f46e5"
              secColor="#8b5cf6"
              borderClass="border-indigo-200/75 dark:border-indigo-800/60"
              primaryPct={pctRatio(todosFuncionarios.filter(f => f.ehProfessor).length, todosFuncionarios.length, 46)}
              secondaryPct={pctRatio(todosFuncionarios.filter(f => !f.ehProfessor).length, todosFuncionarios.length, 22)}
              phase={1}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-600 dark:text-slate-300">Corpo Docente & RH Global</span>
                <div className="h-8 w-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <UserCheck className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-gray-950 dark:text-white tabular-nums">{todosFuncionarios.length}</span>
                <span className="text-xs text-indigo-700 dark:text-indigo-400 font-bold tabular-nums">
                  {todosFuncionarios.filter(f => f.ehProfessor).length} professores
                </span>
              </div>
              <div className="mt-1 text-[11px] text-gray-500 dark:text-slate-400">
                Diretores, subdiretores, docentes e técnicos
              </div>
            </WaveKpiCard>

            <WaveKpiCard
              gradId="adm_net_online"
              primColor="#10b981"
              secColor="#06b6d4"
              borderClass="border-emerald-300 dark:border-emerald-700"
              primaryPct={pctRatio(usuariosOnline.length, Math.max(usuarios24Horas.length, 1), 38)}
              secondaryPct={Math.min(72, Math.max(16, usuariosOnline.length * 8))}
              phase={2}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-700 dark:text-slate-200">Utilizadores Online</span>
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </div>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-gray-950 dark:text-white tabular-nums">{usuariosOnline.length}</span>
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold uppercase tracking-wider">Em Direto</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px]">
                <span className="text-gray-500 dark:text-slate-400">Toda a rede SGE</span>
                <button
                  type="button"
                  onClick={() => setModalUsuariosOnlineOpen(true)}
                  className="text-blue-700 dark:text-blue-400 font-bold hover:underline cursor-pointer"
                >
                  Ver Lista →
                </button>
              </div>
            </WaveKpiCard>

            <WaveKpiCard
              gradId="adm_net_24h"
              primColor="#0284c7"
              secColor="#6366f1"
              borderClass="border-sky-200/75 dark:border-sky-800/60"
              primaryPct={pctRatio(usuarios24Horas.length, Math.max(todosFuncionarios.length, 1), 40)}
              secondaryPct={Math.min(76, Math.max(18, todasEscolas.length * 8))}
              phase={3}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-600 dark:text-slate-300">Acessos 24 Horas</span>
                <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Activity className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-gray-950 dark:text-white tabular-nums">{usuarios24Horas.length}</span>
                <span className="text-xs text-blue-700 dark:text-blue-400 font-bold">ativos</span>
              </div>
              <div className="mt-1 text-[11px] text-gray-500 dark:text-slate-400 flex items-center justify-between">
                <span className="tabular-nums">{todasEscolas.length} instituições</span>
                <button
                  type="button"
                  onClick={() => setModalUsuariosOnlineOpen(true)}
                  className="text-blue-700 dark:text-blue-400 font-bold hover:underline cursor-pointer"
                >
                  Auditar →
                </button>
              </div>
            </WaveKpiCard>
          </div>

          {/* GRÁFICOS E DETALHES DE ESTADO DO SISTEMA NACIONAL */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Gráfico 1: Distribuição de Alunos por Nível de Ensino */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs lg:col-span-3 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center space-x-2">
                    <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span>Distribuição Nacional por Nível de Ensino (MED Angola)</span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Contingente discente matriculado e taxa de ocupação por subsistema de ensino.
                  </p>
                </div>
                <span className="text-[11px] font-bold text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1 rounded-full border border-blue-200 dark:border-blue-800 self-start sm:self-auto tabular-nums">
                  {todosAlunos.length} Alunos Totais
                </span>
              </div>

              {/* Barras de Distribuição Real */}
              <div className="space-y-3.5 pt-1">
                {todosAlunos.length === 0 ? (
                  <div className="py-6 px-4 bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl text-center space-y-2">
                    <BookOpen className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Sem alunos cadastrados no sistema nacional</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      A distribuição e percentagens por subsistema de ensino serão calculadas automaticamente e em tempo real assim que as instituições registarem turmas e matrículas.
                    </p>
                  </div>
                ) : (
                  distribuicaoNacionalPorNivel.map((item, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-bold text-gray-800 dark:text-slate-200">{item.nivel}</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${item.fundo} ${item.borda} text-gray-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300`}>
                            {item.meta}
                          </span>
                        </div>
                        <div className="text-right font-mono shrink-0 tabular-nums">
                          <strong className="text-gray-950 dark:text-white font-bold">{item.total}</strong>
                          <span className="text-gray-500 dark:text-slate-400 ml-1">({item.percent}%)</span>
                        </div>
                      </div>
                      <div className="w-full bg-gray-100 dark:bg-slate-800 rounded-full h-3 overflow-hidden p-0.5 border border-gray-200/60 dark:border-slate-700">
                        <div 
                          className={`h-full rounded-full ${item.cor} transition-all duration-700`}
                          style={{ width: `${item.percent}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Gráfico 2: Fluxo Semanal de Autenticações & Segurança */}
              <div className="pt-4 border-t border-gray-100 dark:border-slate-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                  <div className="text-xs font-bold text-gray-800 dark:text-slate-200 flex items-center space-x-1.5">
                    <Activity className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Fluxo Semanal de Autenticações & Segurança (NIST SP 800-63B)</span>
                  </div>
                  <div className="flex items-center space-x-3 text-[10px]">
                    <span className="flex items-center space-x-1 text-blue-700 dark:text-blue-400 font-semibold">
                      <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                      <span>Acessos Válidos</span>
                    </span>
                    <span className="flex items-center space-x-1 text-red-600 dark:text-red-400 font-semibold">
                      <span className="w-2.5 h-2.5 rounded-xs bg-red-500 inline-block" />
                      <span>Tentativas Bloqueadas</span>
                    </span>
                  </div>
                </div>

                {(() => {
                  const logs = typeof dbService.obterLogs === 'function' ? dbService.obterLogs() : [];
                  const alertas = securityEngine.obterAlertasDashboard();
                  const diasLabels = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
                  const mapaVal: Record<string, number> = { 'Seg': 0, 'Ter': 0, 'Qua': 0, 'Qui': 0, 'Sex': 0, 'Sáb': 0, 'Dom': 0 };
                  const mapaErr: Record<string, number> = { 'Seg': 0, 'Ter': 0, 'Qua': 0, 'Qui': 0, 'Sex': 0, 'Sáb': 0, 'Dom': 0 };
                  const diasSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

                  logs.forEach((l: any) => {
                    try {
                      const d = new Date(l.dataHora || l.timestamp);
                      if (!isNaN(d.getTime())) {
                        const diaNome = diasSemana[d.getDay()];
                        if (mapaVal[diaNome] !== undefined) mapaVal[diaNome]++;
                      }
                    } catch {}
                  });

                  alertas.forEach((t: any) => {
                    try {
                      const d = new Date(t.timestamp);
                      if (!isNaN(d.getTime())) {
                        const diaNome = diasSemana[d.getDay()];
                        if (mapaErr[diaNome] !== undefined) mapaErr[diaNome]++;
                      }
                    } catch {}
                  });

                  const bars = diasLabels.map(dia => ({
                    dia,
                    val: mapaVal[dia] || 0,
                    err: mapaErr[dia] || 0
                  }));

                  const maxVal = Math.max(...bars.map(b => b.val), ...bars.map(b => b.err), 5);

                  return (
                    <div className="h-32 w-full pt-2 flex items-end justify-between gap-2 px-1">
                      {bars.map((bar, bIdx) => {
                        const hVal = bar.val > 0 ? Math.max(Math.round((bar.val / maxVal) * 85), 6) : 0;
                        const hErr = bar.err > 0 ? Math.max(Math.round((bar.err / maxVal) * 85), 6) : 0;

                        return (
                          <div key={bIdx} className="flex-1 flex flex-col items-center gap-1 group">
                            <div className="w-full flex items-end justify-center gap-1 h-24">
                              {bar.val > 0 ? (
                                <div 
                                  className="w-full max-w-[20px] bg-blue-600 hover:bg-blue-700 rounded-t-sm transition-all"
                                  style={{ height: `${hVal}%` }}
                                  title={`${bar.val} acessos autorizados`}
                                />
                              ) : (
                                <div className="w-full max-w-[20px] bg-gray-100 dark:bg-slate-800 rounded-t-sm h-1" />
                              )}
                              {bar.err > 0 && (
                                <div 
                                  className="w-full max-w-[12px] bg-red-500 hover:bg-red-600 rounded-t-sm transition-all"
                                  style={{ height: `${hErr}%` }}
                                  title={`${bar.err} tentativas bloqueadas`}
                                />
                              )}
                            </div>
                            <span className="text-[10px] font-bold text-gray-500 dark:text-slate-400 group-hover:text-gray-900 dark:group-hover:text-white">
                              {bar.dia}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>

          </div>

          {/* PAINEL DE GRÁFICOS RECHARTS DO ADMINISTRADOR GERAL (MED ANGOLA) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Gráfico A: Escolas por Província */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-2xs min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center space-x-2">
                    <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">Rede Escolar por Província</span>
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-slate-400">Distribuição de instituições em território nacional</p>
                </div>
                <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded-full tabular-nums shrink-0">
                  {todasEscolas.length} Escolas
                </span>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dadosEscolasPorProvincia}>
                    <XAxis dataKey="provincia" stroke="#94a3b8" fontSize={10} />
                    <YAxis stroke="#94a3b8" fontSize={10} allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }} />
                    <Bar dataKey="total" name="N.º de Escolas" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Gráfico B: Estado da Rede (Ativas vs Suspensas) */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-2xs flex flex-col justify-between min-w-0">
              <div>
                <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center space-x-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Estado Operacional das Escolas</span>
                </h4>
                <p className="text-xs text-gray-500 dark:text-slate-400">Conformidade e regularidade institucional</p>
                <div className="h-44 w-full mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dadosStatusEscolas}
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={65}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {dadosStatusEscolas.map((entry, index) => (
                          <Cell key={`cell-status-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100 dark:border-slate-800 text-center text-xs">
                {dadosStatusEscolas.map(item => (
                  <div key={item.name} className="p-1.5 rounded-lg bg-gray-50 dark:bg-slate-800/70">
                    <span className="h-2 w-2 rounded-full inline-block mr-1" style={{ backgroundColor: item.color }} />
                    <span className="font-bold text-gray-800 dark:text-slate-200 text-[11px]">{item.name}</span>
                    <div className="font-black text-gray-950 dark:text-white mt-0.5 tabular-nums">{item.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Gráfico C: Chamados de Apoio Técnico Ministerial */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-2xs min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center space-x-2">
                    <HeartHandshake className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="truncate">Apoio Técnico aos Diretores</span>
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-slate-400">Pedidos formais de intervenção recebidos</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('apoio_tecnico')}
                  className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                >
                  Central →
                </button>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dadosApoioTecnicoStatus}>
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
                    <YAxis stroke="#94a3b8" fontSize={10} allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }} />
                    <Bar dataKey="value" name="Chamados">
                      {dadosApoioTecnicoStatus.map((entry, index) => (
                        <Cell key={`cell-status-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Tabela de Visão Geral das Escolas e Diretores Nomeados */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center space-x-2">
                  <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>Quadro Geral das Instituições de Ensino da Rede</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Estado administrativo, Diretores Gerais em exercício e contingente escolar.
                </p>
              </div>
              <button
                onClick={() => onNavigate('admin_escolas')}
                className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer self-start sm:self-auto"
              >
                <span>Abrir Gestão de Escolas & Diretores</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-gray-50 dark:bg-slate-800 text-[11px] font-bold text-gray-600 dark:text-slate-300 border-b border-gray-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Código / Província</th>
                    <th className="py-2.5 px-4">Nome da Instituição</th>
                    <th className="py-2.5 px-4">Diretor Geral Titular</th>
                    <th className="py-2.5 px-4">Alunos / Turmas</th>
                    <th className="py-2.5 px-4">Estado Operacional</th>
                    <th className="py-2.5 px-4 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                  {todasEscolas.map((esc) => {
                    const isSusp = esc.estadoEscola === 'Suspensa' || !esc.ativo;
                    const alunosDestaEscola = todosAlunos.filter(a => a.escolaId === esc.id);
                    const turmasDestaEscola = todasTurmas.filter(t => t.escolaId === esc.id);
                    const diretor = dbService.encontrarDiretorDaEscola(esc, todosFuncionarios);
                    const nomeDiretorRegistado =
                      diretor?.nomeCompleto ||
                      (esc.diretorGeralNome &&
                      esc.diretorGeralNome.trim() !== '' &&
                      esc.diretorGeralNome !== 'Não Atribuído' &&
                      esc.diretorGeralNome !== 'Pendente de Nomeação'
                        ? esc.diretorGeralNome
                        : '');

                    return (
                      <tr key={esc.id} className="hover:bg-gray-50/80 dark:hover:bg-slate-800/60 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-gray-700 dark:text-slate-300">
                          <div>{esc.codigoEscola || 'MED-ESC'}</div>
                          <div className="text-[10px] text-gray-500 dark:text-slate-400 font-sans font-normal">{esc.provincia || 'Luanda'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-gray-900 dark:text-white">{esc.nomeOficial}</div>
                          <div className="text-[11px] text-gray-500 dark:text-slate-400">{esc.municipio || ''} · {esc.anoLectivoActivo}</div>
                        </td>
                        <td className="py-3 px-4">
                          {diretor ? (
                            <div>
                              <div className="font-bold text-gray-900 dark:text-slate-100">{diretor.nomeCompleto}</div>
                              <div className="text-[10px] text-gray-500 dark:text-slate-400 font-mono">
                                {diretor.numeroBI ? `BI: ${diretor.numeroBI}` : (diretor.email || 'Diretor Registado')}
                              </div>
                            </div>
                          ) : nomeDiretorRegistado ? (
                            <div>
                              <div className="font-bold text-gray-900 dark:text-slate-100">{nomeDiretorRegistado}</div>
                              <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                                {esc.diretorGeralEmail || 'Diretor Registado na Escola'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                              Pendente de Nomeação
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-medium text-gray-700 dark:text-slate-300 tabular-nums">
                          <span>{alunosDestaEscola.length} alunos</span>
                          <span className="text-gray-400 dark:text-slate-500 mx-1">·</span>
                          <span>{turmasDestaEscola.length} turmas</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            isSusp 
                              ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800' 
                              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          }`}>
                            {isSusp ? 'Suspensa' : 'Ativa & Homologada'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end space-x-1.5">
                            {diretor && (
                              <button
                                onClick={() => handleAbrirModalSenhaDiretor(esc)}
                                className="px-2 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 rounded-lg transition-colors flex items-center space-x-1 cursor-pointer shadow-2xs"
                                title={`Alterar Palavra-passe do Diretor Geral (${diretor.nomeCompleto})`}
                              >
                                <Key className="h-3 w-3" />
                                <span className="hidden sm:inline">Alterar Senha</span>
                              </button>
                            )}
                            <button
                              onClick={() => onNavigate('admin_escolas')}
                              className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 hover:underline px-2 py-1 cursor-pointer"
                            >
                              Inspecionar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>


          {/* INFRAESTRUTURA TÉCNICA, AUDITORIA & RESET DE BLOQUEIOS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 dark:border-slate-800 pb-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center space-x-2">
                  <Server className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Auditoria, Integridade & Infraestrutura Global</span>
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('auditoria_logs')}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer self-start sm:self-auto"
                >
                  Ver registos de auditoria completos →
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">Tamanho Local</span>
                  <strong className="text-slate-900 dark:text-white text-sm font-mono font-bold block mt-0.5 tabular-nums">
                    {statusBanco.tamanhoFormatado}
                  </strong>
                  <span className="text-[9.5px] text-emerald-700 dark:text-emerald-400 font-semibold">IndexedDB Ativo</span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">Registos Ativos</span>
                  <strong className="text-slate-900 dark:text-white text-sm font-mono font-bold block mt-0.5 tabular-nums">
                    {statusBanco.totalRegistos}
                  </strong>
                  <span className="text-[9.5px] text-blue-700 dark:text-blue-400 font-semibold">Coleções OK</span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">Cifra Central</span>
                  <strong className="text-indigo-900 dark:text-indigo-300 text-xs font-mono font-bold block mt-0.5">
                    AES-256-GCM
                  </strong>
                  <span className="text-[9.5px] text-indigo-700 dark:text-indigo-400 font-semibold">PBKDF2 100k</span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">Mitigação Força Bruta</span>
                  <strong className="text-emerald-900 dark:text-emerald-300 text-xs font-mono font-bold block mt-0.5">
                    Regra 3 Tentativas
                  </strong>
                  <span className="text-[9.5px] text-emerald-700 dark:text-emerald-400 font-semibold">Zero-Bypass</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="font-semibold text-slate-700 dark:text-slate-200">Modo de Operação Offline</div>
                  <div className="text-sm font-black text-emerald-700 dark:text-emerald-400 mt-1 flex items-center space-x-1">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>IndexedDB + Journal Ativo</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Sem perda de dados mesmo sem conexão</div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="font-semibold text-slate-700 dark:text-slate-200">Sincronização Central</div>
                  <div className="text-sm font-black text-blue-700 dark:text-blue-400 mt-1 flex items-center space-x-1">
                    <Activity className="h-4 w-4 shrink-0" />
                    <span>Conectado ao Cloud Hub</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Replicação periódica com controle de versão</div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="font-semibold text-slate-700 dark:text-slate-200">Controle de Credenciais</div>
                  <div className="text-sm font-black text-indigo-700 dark:text-indigo-400 mt-1 flex items-center space-x-1">
                    <Key className="h-4 w-4 shrink-0" />
                    <span>RBAC Estrito MED</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Admin Geral, Diretores e Professores segregados</div>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white p-5 rounded-xl border border-indigo-800 shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center space-x-2 text-amber-400">
                  <Unlock className="w-4 h-4" />
                  <h4 className="text-xs font-black uppercase tracking-wider">
                    Reset Executivo de Bloqueio (3 Falhas)
                  </h4>
                </div>
                <p className="text-[11px] text-slate-300">
                  Se um utilizador for bloqueado preventivamente por exceder as 3 tentativas erradas de senha, o Administrador Geral pode resetar o bloqueio aqui imediatamente:
                </p>
              </div>

              <form onSubmit={handleDesbloqueioRapidoManual} className="space-y-2.5 pt-2">
                <input
                  type="text"
                  value={identificadorDesbloqueioRapido}
                  onChange={(e) => setIdentificadorDesbloqueioRapido(e.target.value)}
                  placeholder="E-mail ou BI do utilizador bloqueado..."
                  className="w-full px-3 py-2 text-xs bg-black/50 border border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400 text-white placeholder-slate-500 font-mono"
                />
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-xs transition-colors flex items-center space-x-1 cursor-pointer shadow-xs"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Resetar Bloqueio</span>
                  </button>

                  {onOpenSecurityModal && (
                    <button
                      type="button"
                      onClick={onOpenSecurityModal}
                      className="text-[11px] text-indigo-300 hover:text-white underline cursor-pointer"
                    >
                      Painel Cripto →
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. PAINEL DO DIRETOR GERAL (GESTÃO GLOBAL E EXECUTIVA DA ESCOLA)          */}
      {/* ========================================================================= */}
      {isDiretor && (
        <div className="space-y-6">
          {/* Banner da Direção Escolar */}
          <div
            style={uiDesignMode === 'moderno_hub' ? { borderTop: `3px solid ${hubCorDestaque}`, borderColor: `${hubCorDestaque}40` } : undefined}
            className={`rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 border ${
              uiDesignMode === 'moderno_hub'
                ? 'bg-white dark:bg-[#0f172a]'
                : 'bg-white dark:bg-slate-900 border-2 border-blue-600 dark:border-blue-500/80'
            }`}
          >
            <div className="flex items-start sm:items-center space-x-4 min-w-0">
              <div
                style={uiDesignMode === 'moderno_hub' ? { borderColor: `${hubCorDestaque}50` } : undefined}
                className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 shadow-2xs flex items-center justify-center"
              >
                <InsigniaAngola 
                  size={48} 
                  customUrl={configSistema.insigniaNacionalUrl} 
                  className="object-contain" 
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    style={uiDesignMode === 'moderno_hub' ? { backgroundColor: `${hubCorDestaque}18`, color: hubCorDestaque, borderColor: `${hubCorDestaque}45` } : undefined}
                    className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800"
                  >
                    {currentUser.cargo || 'Diretor Geral'}
                  </span>
                  <span className="text-xs text-gray-500 dark:text-slate-400 font-semibold truncate">{escola.nomeOficial}</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white mt-1">
                  Gabinete da Direção Geral · {escola.nomeOficial}
                </h1>
                <p className="text-xs sm:text-sm text-gray-600 dark:text-slate-300 mt-0.5">
                  Ano Lectivo {escola.anoLectivoActivo} · {escola.trimestreActivo}º Trimestre · Despacho MED: {escola.codigoEscola || '1045'}
                </p>
              </div>
            </div>

            {/* Ações Executivas Prioritárias do Diretor Geral */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('direcao')}
                style={uiDesignMode === 'moderno_hub' ? { backgroundColor: hubCorDestaque } : undefined}
                className="px-3.5 py-2 text-xs font-black text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4 text-amber-300 shrink-0" />
                <span>Direção & Homologação</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('pautas')}
                className="px-3.5 py-2 text-xs font-bold text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>Pautas Gerais</span>
              </button>
              {(visibilidadeUsuario.irrestrito || (visibilidadeUsuario.dadosSensiveis.verEstatisticasGlobaisEscola && podeVerModuloDash('estatisticas'))) && (
                <button
                  type="button"
                  onClick={() => onNavigate('estatisticas')}
                  className="px-3.5 py-2 text-xs font-bold text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BarChart3 className="h-4 w-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                  <span>Estatísticas</span>
                </button>
              )}
              {podeVerModuloDash('relatorios') && (
                <button
                  type="button"
                  onClick={() => onNavigate('relatorios')}
                  className="px-3.5 py-2 text-xs font-bold text-gray-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="h-4 w-4 text-slate-700 dark:text-slate-300 shrink-0" />
                  <span>Relatórios</span>
                </button>
              )}
              {podeVerModuloDash('plano_atividades') && (
                <button
                  type="button"
                  onClick={() => onNavigate('plano_atividades')}
                  className="px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CalendarCheck className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>Plano de Atividades</span>
                </button>
              )}
              {podeVerModuloDash('pagamentos') && (
                <button
                  type="button"
                  onClick={() => onNavigate('pagamentos')}
                  className="px-3.5 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <DollarSign className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>Pagamentos</span>
                </button>
              )}
            </div>
          </div>

          {/* ALERTA PRIORITÁRIO: Solicitações de Alteração de Notas Pendentes */}
          {solicitacoesPendentesDiretor.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start space-x-3">
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-xs font-black text-amber-950 dark:text-amber-200 uppercase tracking-wide">
                    {solicitacoesPendentesDiretor.length} Solicitação(ões) de Alteração de Nota Aguardando Decisão
                  </h3>
                  <p className="text-xs text-amber-900 dark:text-amber-300/90 mt-0.5">
                    Existem pedidos submetidos por docentes para retificação ou lançamento extraordinário de notas pendentes de aprovação na Coordenação.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('coordenacao')}
                className="px-3.5 py-2 text-xs font-black text-amber-950 bg-amber-300 hover:bg-amber-400 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Analisar na Coordenação →
              </button>
            </div>
          )}

          {/* 4 KPIs EXECUTIVOS PRINCIPAIS DA ESCOLA */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {(() => {
              const anoActivo = escola.anoLectivoActivo || '';
              const alunosAno = anoActivo
                ? alunos.filter(a => (a.anoLectivo || a.anoMatricula || '') === anoActivo)
                : alunos;
              const rapazes = alunosAno.filter(a => a.genero === 'M').length;
              const raparigas = alunosAno.filter(a => a.genero === 'F').length;
              const pctRapazes = alunosAno.length > 0 ? Math.round((rapazes / alunosAno.length) * 100) : 0;
              const pctRaparigas = alunosAno.length > 0 ? Math.round((raparigas / alunosAno.length) * 100) : 0;

              return (
                <WaveKpiCard
                  gradId="dir_matric"
                  primColor="#2563eb"
                  secColor="#f43f5e"
                  borderClass="border-blue-200/75 dark:border-blue-800/60"
                  primaryPct={pctRapazes > 0 ? pctRapazes : 46}
                  secondaryPct={pctRaparigas > 0 ? pctRaparigas : 32}
                  phase={0}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-600 dark:text-slate-300">Matriculados ({anoActivo || 'Ativo'})</span>
                    <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="mt-2 flex items-baseline space-x-2">
                    <span className="text-2xl font-black text-gray-950 dark:text-white tabular-nums">{alunosAno.length}</span>
                    <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                      {alunosAno.filter(a => a.estado === 'Ativo').length} ativos · {turmas.length} turmas
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-semibold tabular-nums">
                    <span className="text-blue-800 dark:text-blue-400">M: {rapazes} ({pctRapazes}%)</span>
                    <span className="text-rose-700 dark:text-rose-400">F: {raparigas} ({pctRaparigas}%)</span>
                  </div>
                  <div className="mt-1 w-full bg-rose-200 dark:bg-rose-950/70 h-1.5 rounded-full overflow-hidden flex">
                    <div className="bg-blue-600 h-full transition-all" style={{ width: `${pctRapazes}%` }} />
                    <div className="bg-rose-500 h-full transition-all" style={{ width: `${pctRaparigas}%` }} />
                  </div>
                </WaveKpiCard>
              );
            })()}

            <WaveKpiCard
              gradId="dir_aprov"
              primColor="#10b981"
              secColor="#f43f5e"
              borderClass="border-emerald-200/75 dark:border-emerald-800/60"
              primaryPct={alunosComNota.length > 0 ? taxaAprovacaoEscola : 44}
              secondaryPct={pctRatio(alunosEmRisco.length, Math.max(alunosComNota.length, 1), 16)}
              phase={1}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-600 dark:text-slate-300">Taxa de Aproveitamento</span>
                <div className="h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Award className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {alunosComNota.length > 0 ? `${taxaAprovacaoEscola}%` : '—'}
                </span>
                <span className="text-xs text-gray-500 dark:text-slate-400 font-semibold">Positivos</span>
              </div>
              <div className="mt-1.5 text-[11px] text-gray-500 dark:text-slate-400 flex items-center justify-between">
                <span>
                  {alunosComNota.length > 0 && melhoresAlunos.length > 0
                    ? `Melhor média: ${melhoresAlunos[0].media} val.`
                    : 'Aguardando pautas da escola'}
                </span>
                <span className="text-red-600 dark:text-red-400 font-bold tabular-nums">{alunosEmRisco.length} em alerta</span>
              </div>
            </WaveKpiCard>

            <WaveKpiCard
              gradId="dir_assid"
              primColor="#0d9488"
              secColor="#06b6d4"
              borderClass="border-teal-300 dark:border-teal-700"
              primaryPct={resumoAssiduidadeAlunos.totalRegistos > 0 ? resumoAssiduidadeAlunos.taxaPresencaGeral : 45}
              secondaryPct={resumoAssiduidadeAlunos.totalRegistos > 0 ? resumoAssiduidadeAlunos.pctInjustificadasGeral + resumoAssiduidadeAlunos.pctJustificadasGeral : 18}
              phase={2}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-700 dark:text-slate-200">Assiduidade Diária</span>
                <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Calendar className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-teal-700 dark:text-teal-400 tabular-nums">
                  {resumoAssiduidadeAlunos.totalRegistos > 0 ? `${resumoAssiduidadeAlunos.taxaPresencaGeral}%` : '—'}
                </span>
                <span className="text-xs text-gray-500 dark:text-slate-400 font-semibold tabular-nums">
                  {resumoAssiduidadeAlunos.registosHoje > 0
                    ? `${resumoAssiduidadeAlunos.presentesHoje} pres. hoje`
                    : `${resumoAssiduidadeAlunos.presentesTotal} presenças`}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span className="text-gray-500 dark:text-slate-400 tabular-nums">
                  {resumoAssiduidadeAlunos.totalRegistos > 0
                    ? `${resumoAssiduidadeAlunos.injustificadasTotal + resumoAssiduidadeAlunos.justificadasTotal} faltas`
                    : 'Sem chamadas registadas'}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('presencas')}
                  className="text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                >
                  Ver Mapa →
                </button>
              </div>
            </WaveKpiCard>

            <WaveKpiCard
              gradId="dir_docentes"
              primColor="#4f46e5"
              secColor="#10b981"
              borderClass="border-indigo-200/75 dark:border-indigo-800/60"
              primaryPct={Math.min(86, Math.max(24, professoresEscola.length * 6))}
              secondaryPct={pctRatio(usuariosOnline.length, Math.max(usuarios24Horas.length, 1), 22)}
              phase={3}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-600 dark:text-slate-300">Docentes & Sessões Ativas</span>
                <div className="h-8 w-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <UserCheck className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-gray-950 dark:text-white tabular-nums">{professoresEscola.length}</span>
                <span className="text-xs text-indigo-700 dark:text-indigo-400 font-semibold tabular-nums">
                  docentes · {usuariosOnline.length} online
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() => setModalUsuariosOnlineOpen(true)}
                  className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline cursor-pointer tabular-nums"
                >
                  {usuarios24Horas.length} sessões (24h)
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('professores')}
                  className="text-blue-700 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                >
                  Gerir RH →
                </button>
              </div>
            </WaveKpiCard>
          </div>

          {/* CONTROLO ACADÉMICO IMEDIATO: FECHO DE PAUTAS POR PROFESSOR */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xs p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center space-x-2">
                  <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>Estado de Cumprimento do Lançamento de Notas (Trimestre {escola.trimestreActivo})</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Contabilização completa de todas as avaliações e provas confirmadas ({escola.nppAtivo !== false ? 'MAC + NPP + NPT' : 'MAC + NPT · NPP desativada nas configurações'}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('avaliacoes')}
                className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer self-start sm:self-auto"
              >
                Ir para Lançamento de Notas →
              </button>
            </div>

            {professoresEscola.length === 0 ? (
              <div className="p-5 bg-slate-50 dark:bg-slate-800/50 border border-dashed border-gray-200 dark:border-slate-700 rounded-xl text-center text-xs text-gray-500 dark:text-slate-400">
                Nenhum professor registado nesta escola até ao momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {professoresEscola.map((prof, idx) => {
                  const prog = calcularProgressoLancamentoDocente({
                    professor: prof,
                    escola,
                    atribuicoes,
                    alunos,
                    turmas,
                    notasConsolidadas,
                    avaliacoes: avaliacoesTodasDash,
                    notasEstudantes: notasIndividuaisTodasDash,
                    regrasMAC: regrasMACDash,
                    horariosProvas: horariosProvasDash
                  });

                  return (
                    <div key={`${prof.id}-${prof.escolaId || ''}-${idx}`} className="p-3.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50/70 dark:bg-slate-800/60">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">{prof.nomeCompleto}</h4>
                          <p className="text-[11px] text-gray-500 dark:text-slate-400 truncate">{prof.cargo || 'Professor'}</p>
                        </div>
                        <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${
                          prog.status === 'Concluído'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                            : prog.status === 'Em Andamento'
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                              : 'bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-slate-300 border-gray-300 dark:border-slate-600'
                        }`}>
                          {prog.status}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-[11px] text-gray-600 dark:text-slate-400 tabular-nums">
                        <span>Atribuições: {prog.atribuicoesCount}</span>
                        <span className="font-semibold text-gray-900 dark:text-white">{prog.geralPct}% Lançado</span>
                      </div>
                      <div className="w-full bg-gray-200 dark:bg-slate-700 h-1.5 rounded-full mt-1.5 overflow-hidden">
                        <div
                          className={`h-full ${prog.status === 'Concluído' ? 'bg-emerald-600' : prog.geralPct > 0 ? 'bg-amber-500' : 'bg-gray-300 dark:bg-slate-600'} rounded-full`}
                          style={{ width: `${prog.geralPct}%` }}
                        />
                      </div>
                      {prog.atribuicoesCount > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold tabular-nums text-gray-600 dark:text-slate-300">
                          <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700">MAC {prog.macPct}%</span>
                          {prog.nppAtivo && prog.nppPct !== null && (
                            <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700">NPP {prog.nppPct}%</span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700">NPT {prog.nptPct}%</span>
                          {prog.examePct !== null && (
                            <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700">Exame {prog.examePct}%</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* DESTAQUE PEDAGÓGICO: MELHORES VS PIORES DISCIPLINAS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-800/70 p-5 shadow-2xs min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center space-x-2 min-w-0">
                  <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 shrink-0">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-black text-gray-900 dark:text-white truncate">Disciplinas em Destaque (Melhores Notas)</h4>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400">Disciplinas com maior média e taxa de aprovação</p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 tabular-nums shrink-0">
                  Top {melhoresDisciplinasDashboard.length}
                </span>
              </div>

              {melhoresDisciplinasDashboard.length === 0 ? (
                <div className="p-5 bg-slate-50 dark:bg-slate-800/50 border border-dashed border-gray-200 dark:border-slate-700 rounded-xl text-center text-xs text-gray-500 dark:text-slate-400">
                  Ainda sem disciplinas com notas positivas consolidadas ou contínuas.
                </div>
              ) : (
                <div className="space-y-2">
                  {melhoresDisciplinasDashboard.map((disc, idx) => (
                    <div key={disc.nomeCompleto} className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/60 text-xs">
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white font-black text-[11px] shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-gray-900 dark:text-white truncate">{disc.nomeCompleto}</div>
                          <div className="text-[10px] text-gray-500 dark:text-slate-400 tabular-nums">
                            {disc.positivas} positivas em {disc.totalNotas} avaliações ({disc.taxaAprovacao}% aprovação)
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-xs shrink-0 ml-2 tabular-nums">
                        {disc.media.toFixed(1)} val.
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-800/70 p-5 shadow-2xs min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center space-x-2 min-w-0">
                  <div className="p-2 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 shrink-0">
                    <TrendingDown className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-black text-gray-900 dark:text-white truncate">Disciplinas com Menor Rendimento (Piores Notas)</h4>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400">Áreas curriculares que exigem intervenção pedagógica</p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 px-2.5 py-0.5 rounded-full border border-rose-200 dark:border-rose-800 tabular-nums shrink-0">
                  Atenção ({pioresDisciplinasDashboard.length})
                </span>
              </div>

              {pioresDisciplinasDashboard.length === 0 ? (
                <div className="p-5 bg-slate-50 dark:bg-slate-800/50 border border-dashed border-gray-200 dark:border-slate-700 rounded-xl text-center text-xs text-gray-500 dark:text-slate-400">
                  Nenhuma disciplina com rendimento negativo identificada até ao momento.
                </div>
              ) : (
                <div className="space-y-2">
                  {pioresDisciplinasDashboard.map((disc, idx) => (
                    <div key={disc.nomeCompleto} className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/60 text-xs">
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-rose-600 text-white font-black text-[11px] shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-gray-900 dark:text-white truncate">{disc.nomeCompleto}</div>
                          <div className="text-[10px] text-rose-800 dark:text-rose-300 tabular-nums">
                            {disc.negativas} negativa(s) · {disc.taxaAprovacao}% aprovação ({disc.totalNotas} notas)
                          </div>
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-lg font-black text-xs shrink-0 ml-2 tabular-nums ${
                        disc.media < disc.limiar ? 'bg-rose-600 text-white' : 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700'
                      }`}>
                        {disc.media.toFixed(1)} val.
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ========================================================================= */}
          {/* RESUMO FINANCEIRO EXECUTIVO DA DIREÇÃO ESCOLAR (PROPINAS, DESPESAS, SALDO) */}
          {/* ========================================================================= */}
          {(() => {
            const anoRefFin = (escola.anoLectivoActivo || '').trim();
            const transacoes = dbService.getTransacoesFinanceiras ? dbService.getTransacoesFinanceiras(escola.id, anoRefFin) : [];
            const despesas = dbService.getDespesasEscolares ? dbService.getDespesasEscolares(escola.id, anoRefFin) : [];
            const recibosEscola = recibos.filter(
              r => r.escolaId === escola.id && (!anoRefFin || r.anoLectivo === anoRefFin)
            );
            const configFin = dbService.getConfiguracaoFinanceira(escola.id);
            const emolCustom = dbService.getEmolumentosPersonalizados(escola.id);

            const receitasReais = normalizarMovimentosReceita(transacoes, recibosEscola);
            const totalReceitas = receitasReais.reduce((acc, t) => acc + t.valorKz, 0);
            const totalDespesas = despesas.reduce((acc, d) => acc + (d.valorKz || 0), 0);
            const saldoCaixa = totalReceitas - totalDespesas;

            const dividaReal = calcularDividaRealPropinas({
              alunos,
              turmas,
              transacoes,
              recibos: recibosEscola,
              configFinanceira: configFin,
              emolumentosPersonalizados: emolCustom
            });
            const alunosDevedores = dividaReal.alunosDevedores;
            const taxaAdimplencia = dividaReal.taxaAdimplencia;

            // Evolução Financeira Mensal 100% Real (com base nas datas/meses de referência dos lançamentos confirmados)
            const dadosFinanceiro = calcularEvolucaoFinanceiraMensal({
              transacoes,
              recibos: recibosEscola,
              despesas,
              anoLectivo: anoRefFin
            });

            const disciplinasAnoFin = dbService.getDisciplinas(escola.id, anoRefFin);
            const regimePeriodosFin = dbService.getRegimePeriodosAtivo(escola.id, anoRefFin);
            const periodosConfigFin = dbService.getPeriodosLetivos(escola.id, anoRefFin);
            const dadosAproveitamentoTurmas = turmas.slice(0, 6).map(t => {
              const alunosTurma = alunos.filter(a => a.turmaId === t.id);
              const resT = calcularAproveitamentoPautaGeralAlunos({
                alunos: alunosTurma,
                notasConsolidadas,
                avaliacoes: avaliacoesTodasDash,
                notas: notasIndividuaisTodasDash,
                turmas: [t],
                disciplinas: disciplinasAnoFin,
                regrasMAC: regrasMACDash,
                juris: jurisTodasDash,
                trimestreFiltro: 'anual',
                anoLectivo: anoRefFin || undefined,
                nppAtivo: escola.nppAtivo !== false,
                regimePeriodos: regimePeriodosFin,
                periodosConfig: periodosConfigFin,
                escolaId: t.escolaId || escola.id
              });
              return {
                turma: t.nome,
                Aprovados: resT.aprovados,
                Recurso: resT.recurso,
                Reprovados: resT.reprovados
              };
            });

            const dadosTurnos = [
              { name: 'Manhã', value: alunos.filter(a => (turmas.find(t => t.id === a.turmaId)?.turno === 'Manhã') || a.periodo === 'Matinal').length, color: '#2563eb' },
              { name: 'Tarde', value: alunos.filter(a => (turmas.find(t => t.id === a.turmaId)?.turno === 'Tarde') || a.periodo === 'Vespertino').length, color: '#10b981' },
              { name: 'Noite', value: alunos.filter(a => (turmas.find(t => t.id === a.turmaId)?.turno === 'Noite') || a.periodo === 'Noturno').length, color: '#f59e0b' }
            ];

            return (
              <div className="space-y-6">
                {/* 1. Indicadores Financeiros Resumidos */}
                <div className="bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-blue-900">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-blue-800/60 pb-4">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                          Balanço Real do Ano Letivo
                        </span>
                        <span className="text-xs text-blue-300">Moeda Oficial: Kwanzas (AOA)</span>
                      </div>
                      <h3 className="text-lg font-black text-white mt-1 flex items-center space-x-2">
                        <Wallet className="h-5 w-5 text-emerald-400" />
                        <span>Resumo Financeiro da Direcção Escolar</span>
                      </h3>
                    </div>

                    <button
                      onClick={() => onNavigate('financeiro')}
                      className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl transition-colors cursor-pointer"
                    >
                      <span>Ver Caixa & Livro Completo</span>
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
                    <div className="bg-white/10 p-3.5 rounded-xl border border-white/10">
                      <div className="flex items-center justify-between text-xs text-blue-200">
                        <span>Total Arrecadado</span>
                        <TrendingUp className="h-4 w-4 text-emerald-400" />
                      </div>
                      <div className="text-xl font-black text-emerald-300 mt-1 font-mono tabular-nums">
                        {totalReceitas.toLocaleString('pt-AO')} Kz
                      </div>
                      <div className="text-[10px] text-blue-300 mt-1">
                        {receitasReais.length} lançamentos confirmados
                      </div>
                    </div>

                    <div className="bg-white/10 p-3.5 rounded-xl border border-white/10">
                      <div className="flex items-center justify-between text-xs text-blue-200">
                        <span>Despesas Pagas</span>
                        <TrendingDown className="h-4 w-4 text-rose-400" />
                      </div>
                      <div className="text-xl font-black text-rose-300 mt-1 font-mono tabular-nums">
                        {totalDespesas.toLocaleString('pt-AO')} Kz
                      </div>
                      <div className="text-[10px] text-blue-300 mt-1">
                        {despesas.length} despesas registadas
                      </div>
                    </div>

                    <div className="bg-white/10 p-3.5 rounded-xl border border-white/10">
                      <div className="flex items-center justify-between text-xs text-blue-200">
                        <span>Saldo Líquido</span>
                        <CheckCircle2 className="h-4 w-4 text-blue-400" />
                      </div>
                      <div className="text-xl font-black text-white mt-1 font-mono tabular-nums">
                        {saldoCaixa.toLocaleString('pt-AO')} Kz
                      </div>
                      <div className={`text-[10px] mt-1 font-bold ${saldoCaixa >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {saldoCaixa > 0 ? 'Superávit operacional positivo' : saldoCaixa === 0 ? 'Equilíbrio de caixa' : 'Défice operacional'}
                      </div>
                    </div>

                    {visibilidadeUsuario.dadosSensiveis.verSituacaoFinanceiraPropinasAlunos && (
                      <div className="bg-white/10 p-3.5 rounded-xl border border-white/10">
                        <div className="flex items-center justify-between text-xs text-blue-200">
                          <span>Taxa de Adimplência</span>
                          <AlertTriangle className="h-4 w-4 text-amber-400" />
                        </div>
                        <div className="text-xl font-black text-amber-300 mt-1 font-mono tabular-nums">
                          {taxaAdimplencia}%
                        </div>
                        <div className="text-[10px] text-amber-200 mt-1 tabular-nums">
                          {alunosDevedores.length} alunos pendentes{dividaReal.totalEmDividaKz > 0 ? ` · ${dividaReal.totalEmDividaKz.toLocaleString('pt-AO')} Kz` : ''}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Gráficos Analíticos de Gestão para o Diretor */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Gráfico 1: Receitas vs Despesas Mensais Reais */}
                  <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-2xs min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div className="min-w-0">
                        <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center space-x-2">
                          <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          <span>Evolução Financeira Mensal (Receitas vs Despesas)</span>
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-slate-400">Agrupamento real por mês dos recebimentos confirmados e despesas</p>
                      </div>
                      <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-2.5 py-0.5 rounded-md shrink-0">
                        Dados Reais · Kz
                      </span>
                    </div>

                    {dadosFinanceiro.length === 0 ? (
                      <div className="h-64 flex flex-col items-center justify-center text-center bg-slate-50 dark:bg-slate-800/50 border border-dashed border-gray-200 dark:border-slate-700 rounded-xl p-6">
                        <Wallet className="h-8 w-8 text-gray-300 dark:text-slate-600 mb-2" />
                        <p className="text-xs font-bold text-gray-700 dark:text-slate-300">
                          Sem movimentações financeiras registadas neste ano letivo
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-1 max-w-md">
                          Os valores mensais de receitas e despesas serão exibidos conforme os pagamentos e despesas reais forem lançados.
                        </p>
                      </div>
                    ) : (
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={dadosFinanceiro}>
                            <defs>
                              <linearGradient id="dashFinRecWave" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#2563eb" stopOpacity={0.38} />
                                <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                              </linearGradient>
                              <linearGradient id="dashFinDespWave" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.32} />
                                <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis dataKey="mes" stroke="#94a3b8" fontSize={11} />
                            <YAxis stroke="#94a3b8" fontSize={10} tickFormatter={(val) => `${Math.round(val / 1000)}k`} />
                            <Tooltip
                              formatter={(value: any, name: any) => [`${Number(value).toLocaleString('pt-AO')} Kz`, name]}
                              contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }}
                            />
                            <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                            <Area type="monotone" dataKey="Receitas" name="Receitas" stroke="#2563eb" strokeWidth={2.5} fill="url(#dashFinRecWave)" />
                            <Area type="monotone" dataKey="Despesas" name="Despesas" stroke="#f43f5e" strokeWidth={2.5} fill="url(#dashFinDespWave)" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  {/* Gráfico 2: Distribuição de Alunos por Turno */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-2xs flex flex-col justify-between min-w-0">
                    <div>
                      <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center space-x-2">
                        <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Distribuição por Turno</span>
                      </h4>
                      <p className="text-xs text-gray-500 dark:text-slate-400">Proporção de matrículas nos períodos letivos</p>

                      <div className="h-48 w-full mt-2">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={dadosTurnos}
                              cx="50%"
                              cy="50%"
                              innerRadius={45}
                              outerRadius={70}
                              paddingAngle={4}
                              dataKey="value"
                            >
                              {dadosTurnos.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 pt-3 border-t border-gray-100 dark:border-slate-800 text-center text-xs">
                      {dadosTurnos.map(item => (
                        <div key={item.name} className="p-1.5 rounded-lg bg-gray-50 dark:bg-slate-800/70">
                          <span className="h-2 w-2 rounded-full inline-block mr-1" style={{ backgroundColor: item.color }} />
                          <span className="font-bold text-gray-800 dark:text-slate-200 text-[11px]">{item.name}</span>
                          <div className="font-black text-gray-950 dark:text-white mt-0.5 tabular-nums">{item.value}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Gráfico Recharts: Progressão das Médias da Escola por Trimestre (Ano Letivo Ativo) */}
                <SchoolTrimesterProgressionChart
                  escola={escola}
                  alunos={alunos}
                  turmas={turmas}
                  notasConsolidadas={notasConsolidadas}
                  onNavigatePautas={() => onNavigate('pautas')}
                />

                {/* Gráfico 3: Rendimento Académico por Turma */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-2xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                    <div>
                      <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center space-x-2">
                        <Award className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Aproveitamento Académico por Turma (Aprovados vs Recurso vs Reprovados)</span>
                      </h4>
                      <p className="text-xs text-gray-500 dark:text-slate-400">Métricas pedagógicas calculadas pelo motor MAC MED Angola</p>
                    </div>
                    <button
                      onClick={() => onNavigate('pautas')}
                      className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer self-start sm:self-auto"
                    >
                      Ver Pautas Completas →
                    </button>
                  </div>

                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dadosAproveitamentoTurmas}>
                        <XAxis dataKey="turma" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={10} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }} />
                        <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                        <Bar dataKey="Aprovados" fill="#10b981" stackId="a" />
                        <Bar dataKey="Recurso" fill="#f59e0b" stackId="a" />
                        <Bar dataKey="Reprovados" fill="#ef4444" stackId="a" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* GRÁFICOS SOLICITADOS: PERFORMANCE ACADÉMICA & ASSIDUIDADE COM RECHARTS */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Gráfico 4: Performance Académica por Disciplina Chave (Recharts) */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-2xs min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center space-x-2">
                          <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <span>Performance Académica por Disciplina (Médias Oficiais)</span>
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-slate-400">Média das disciplinas lançadas (pautas e avaliações contínuas)</p>
                      </div>
                      <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 rounded-full border border-indigo-200 dark:border-indigo-800 tabular-nums shrink-0">
                        {dadosDesempenhoDisciplinas.length} Disciplina(s)
                      </span>
                    </div>

                    {dadosDesempenhoDisciplinas.length === 0 ? (
                      <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-gray-200 dark:border-slate-700">
                        <BarChart3 className="h-8 w-8 text-gray-300 dark:text-slate-600 mb-2" />
                        <p className="text-xs font-bold text-gray-600 dark:text-slate-300">Sem notas ou avaliações lançadas</p>
                        <p className="text-[11px] text-gray-400 dark:text-slate-400 mt-1 max-w-xs">As médias trimestrais e estatísticas de rendimento serão apresentadas aqui assim que os docentes lançarem as primeiras notas.</p>
                      </div>
                    ) : (
                      <>
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={dadosDesempenhoDisciplinas.slice(0, 8)}>
                              <defs>
                                <linearGradient id="dashDiscWave" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.35} />
                                  <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.03} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                              <XAxis dataKey="disciplina" stroke="#94a3b8" fontSize={10} />
                              <YAxis yAxisId="left" stroke="#4f46e5" fontSize={10} domain={[0, 20]} />
                              <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={10} unit="%" domain={[0, 100]} />
                              <Tooltip
                                formatter={(val: any, name: any) => [
                                  name === 'Positivas (%)' ? `${Number(val)}%` : `${Number(val).toFixed(1)} val`,
                                  name
                                ]}
                                labelFormatter={(label, payload) => payload?.[0]?.payload?.nomeCompleto || label}
                                contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }}
                              />
                              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                              <Area yAxisId="left" type="monotone" dataKey="media" name="Média" stroke="#4f46e5" strokeWidth={2.5} fill="url(#dashDiscWave)" />
                              <Line yAxisId="right" type="monotone" dataKey="taxaAprovacao" name="Positivas (%)" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                            </ComposedChart>
                          </ResponsiveContainer>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-gray-100 dark:border-slate-800 text-center text-xs">
                          {dadosDesempenhoDisciplinas.slice(0, 4).map(d => (
                            <div key={d.nomeCompleto} className="p-2 rounded-lg bg-gray-50 dark:bg-slate-800/70 border border-gray-100 dark:border-slate-700">
                              <span className="text-[10px] text-gray-500 dark:text-slate-400 truncate block">{d.disciplina}</span>
                              <span className={`text-xs font-black tabular-nums ${d.media >= d.limiar ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                                {d.media.toFixed(1)} val.
                              </span>
                              <span className="text-[9px] text-gray-400 dark:text-slate-400 block tabular-nums">{d.taxaAprovacao}% Positivas</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Gráfico 5: Assiduidade Escolar dos Alunos (Presenças vs Faltas) (Recharts) */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-2xs min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center space-x-2">
                          <Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Assiduidade dos Alunos (% Presenças vs Faltas)</span>
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-slate-400">
                          {resumoAssiduidadeAlunos.totalRegistos > 0
                            ? `${resumoAssiduidadeAlunos.totalRegistos} chamadas registadas · Hoje: ${resumoAssiduidadeAlunos.presentesHoje} presentes, ${resumoAssiduidadeAlunos.faltasHoje} faltas`
                            : 'Taxa de frequência diária aferida pelos docentes nas turmas'}
                        </p>
                      </div>
                      <div className="flex items-center space-x-2 shrink-0">
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800 tabular-nums">
                          {resumoAssiduidadeAlunos.totalRegistos > 0 ? `${resumoAssiduidadeAlunos.taxaPresencaGeral}% Média` : 'Sem registos'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate('presencas')}
                          className="text-[11px] font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Gerir →
                        </button>
                      </div>
                    </div>

                    {dadosAssiduidade.length === 0 ? (
                      <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-gray-200 dark:border-slate-700">
                        <Clock className="h-8 w-8 text-gray-300 dark:text-slate-600 mb-2" />
                        <p className="text-xs font-bold text-gray-600 dark:text-slate-300">Sem registos de assiduidade de alunos</p>
                        <p className="text-[11px] text-gray-400 dark:text-slate-400 mt-1 max-w-xs">As taxas de presenças e faltas serão calculadas em tempo real após o registo da chamada pelos professores.</p>
                        <button
                          type="button"
                          onClick={() => onNavigate('presencas')}
                          className="mt-3 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Abrir Mapa de Assiduidade
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={dadosAssiduidade}>
                              <XAxis dataKey="turma" stroke="#94a3b8" fontSize={10} />
                              <YAxis stroke="#94a3b8" fontSize={10} unit="%" domain={[0, 100]} />
                              <Tooltip 
                                formatter={(val: any) => [`${val}%`, '']}
                                labelFormatter={(label, payload) => payload?.[0]?.payload?.nomeCompleto || label}
                                contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }} 
                              />
                              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                              <Bar dataKey="Presenças" fill="#10b981" stackId="a" />
                              <Bar dataKey="Justificadas" name="Faltas Justificadas" fill="#f59e0b" stackId="a" />
                              <Bar dataKey="Injustificadas" name="Faltas Injustificadas" fill="#ef4444" stackId="a" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-gray-100 dark:border-slate-800 text-center text-xs">
                          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border border-emerald-100 dark:border-emerald-900/60">
                            <span className="text-[10px] font-bold block text-emerald-700 dark:text-emerald-400">Presença Global</span>
                            <span className="text-sm font-black tabular-nums">
                              {`${resumoAssiduidadeAlunos.taxaPresencaGeral}%`}
                            </span>
                            <span className="text-[10px] block text-emerald-700/80 dark:text-emerald-300/80 tabular-nums">{resumoAssiduidadeAlunos.presentesTotal} registos</span>
                          </div>
                          <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-100 dark:border-amber-900/60">
                            <span className="text-[10px] font-bold block text-amber-700 dark:text-amber-400">Faltas Justificadas</span>
                            <span className="text-sm font-black tabular-nums">
                              {`${resumoAssiduidadeAlunos.pctJustificadasGeral}%`}
                            </span>
                            <span className="text-[10px] block text-amber-700/80 dark:text-amber-300/80 tabular-nums">{resumoAssiduidadeAlunos.justificadasTotal} faltas</span>
                          </div>
                          <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 border border-red-100 dark:border-red-900/60">
                            <span className="text-[10px] font-bold block text-red-700 dark:text-red-400">Faltas Injustificadas</span>
                            <span className="text-sm font-black tabular-nums">
                              {`${resumoAssiduidadeAlunos.pctInjustificadasGeral}%`}
                            </span>
                            <span className="text-[10px] block text-red-700/80 dark:text-red-300/80 tabular-nums">{resumoAssiduidadeAlunos.injustificadasTotal} faltas</span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

              </div>
            );
          })()}

          {/* ========================================================================= */}
          {/* RANKING OFICIAL DO PAINEL DO DIRETOR: 5 MELHORES & 5 PIORES ALUNOS         */}
          {/* ========================================================================= */}
          <StudentRankingSection 
            escola={escola} 
            alunos={alunos} 
            turmas={turmas}
            funcionarios={funcionarios}
            currentUser={currentUser}
            isDiretorPanel={true} 
          />

          {/* ========================================================================= */}
          {/* ESTATÍSTICAS COMPLETAS: ESCOLA, NÍVEL E CADA CLASSE (MED ANGOLA)          */}
          {/* ========================================================================= */}
          {(visibilidadeUsuario.irrestrito || (visibilidadeUsuario.dadosSensiveis.verEstatisticasGlobaisEscola && podeVerModuloDash('estatisticas'))) && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-indigo-100 dark:border-indigo-900/70 shadow-sm p-4 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white flex items-center space-x-2">
                  <BarChart3 className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>Estatísticas Oficiais de Rendimento Escolar (MED Angola)</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                  Quadro pedagógico completo: matriculados, avaliados, aprovados, reprovados e desistentes por escola, nível e classe.
                </p>
              </div>

              {/* Botões de Filtro de Visão */}
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-gray-100 dark:bg-slate-800 rounded-xl self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setVisaoEstatistica('escola')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${visaoEstatistica === 'escola' ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs' : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'}`}
                >
                  Visão Global da Escola
                </button>
                <button
                  type="button"
                  onClick={() => setVisaoEstatistica('niveis')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${visaoEstatistica === 'niveis' ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs' : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'}`}
                >
                  Por Nível de Ensino
                </button>
                <button
                  type="button"
                  onClick={() => setVisaoEstatistica('classes')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${visaoEstatistica === 'classes' ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs' : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'}`}
                >
                  Por Cada Classe
                </button>
              </div>
            </div>

            {/* 1. VISÃO GLOBAL DA ESCOLA */}
            {visaoEstatistica === 'escola' && (
              <div className="space-y-6">
                {/* 5 Cards com Cores Diferentes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  {/* Total Matriculados (Azul) */}
                  <div className="p-4 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border-2 border-blue-200 dark:border-blue-800/70 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase text-blue-900 dark:text-blue-200">Total Matriculados</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-200 dark:bg-blue-900/70 text-blue-800 dark:text-blue-200">100%</span>
                    </div>
                    <div className="text-2xl font-black text-blue-700 dark:text-blue-300 font-mono tabular-nums">
                      {estatisticasEscolaGlobal.matriculados}
                    </div>
                    <p className="text-[10px] text-blue-800/80 dark:text-blue-300/80">Efetivo geral inscrito na instituição</p>
                  </div>

                  {/* Total Avaliados (Índigo) */}
                  <div className="p-4 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/30 border-2 border-indigo-200 dark:border-indigo-800/70 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase text-indigo-900 dark:text-indigo-200">Total Avaliados</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-200 dark:bg-indigo-900/70 text-indigo-800 dark:text-indigo-200 tabular-nums">
                        {estatisticasEscolaGlobal.percAvaliados}%
                      </span>
                    </div>
                    <div className="text-2xl font-black text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
                      {estatisticasEscolaGlobal.avaliados}
                    </div>
                    <p className="text-[10px] text-indigo-800/80 dark:text-indigo-300/80">Alunos com notas e assiduidade ativa</p>
                  </div>

                  {/* Total Aprovados (Verde) */}
                  <div className="p-4 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border-2 border-emerald-200 dark:border-emerald-800/70 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase text-emerald-900 dark:text-emerald-200">Total Aprovados</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 tabular-nums">
                        {estatisticasEscolaGlobal.percAprovados}%
                      </span>
                    </div>
                    <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                      {estatisticasEscolaGlobal.aprovados}
                    </div>
                    <p className="text-[10px] text-emerald-800/80 dark:text-emerald-300/80">Média &ge; 9.5 valores (Positivos)</p>
                  </div>

                  {/* Total Reprovados (Vermelho) */}
                  <div className="p-4 rounded-xl bg-red-50/80 dark:bg-red-950/30 border-2 border-red-200 dark:border-red-800/70 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase text-red-900 dark:text-red-200">Total Reprovados</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-200 dark:bg-red-900/70 text-red-800 dark:text-red-200 tabular-nums">
                        {estatisticasEscolaGlobal.percReprovados}%
                      </span>
                    </div>
                    <div className="text-2xl font-black text-red-600 dark:text-red-400 font-mono tabular-nums">
                      {estatisticasEscolaGlobal.reprovados}
                    </div>
                    <p className="text-[10px] text-red-800/80 dark:text-red-300/80">Média &lt; 9.5 valores (Negativos)</p>
                  </div>

                  {/* Total Desistentes (Âmbar/Laranja) */}
                  <div className="p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border-2 border-amber-200 dark:border-amber-800/70 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase text-amber-900 dark:text-amber-200">Total Desistentes</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200 tabular-nums">
                        {estatisticasEscolaGlobal.percDesistentes}%
                      </span>
                    </div>
                    <div className="text-2xl font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                      {estatisticasEscolaGlobal.desistentes}
                    </div>
                    <p className="text-[10px] text-amber-800/80 dark:text-amber-300/80">Abandono escolar / Não avaliados</p>
                  </div>
                </div>

                {/* Barra de Distribuição Proporcional */}
                <div className="p-4 bg-gray-50 dark:bg-slate-800/60 rounded-xl border border-gray-200 dark:border-slate-700 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-gray-800 dark:text-slate-200">
                    <span>Distribuição Visual Global do Efetivo Escolar</span>
                    <span className="tabular-nums">Total: {estatisticasEscolaGlobal.matriculados} estudantes</span>
                  </div>
                  <div className="w-full h-4 bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden flex shadow-inner">
                    <div 
                      className="bg-emerald-500 h-full transition-all" 
                      style={{ width: `${(estatisticasEscolaGlobal.aprovados / (estatisticasEscolaGlobal.matriculados || 1)) * 100}%` }}
                      title={`Aprovados: ${estatisticasEscolaGlobal.aprovados} (${Math.round((estatisticasEscolaGlobal.aprovados / (estatisticasEscolaGlobal.matriculados || 1)) * 100)}%)`}
                    />
                    <div 
                      className="bg-red-500 h-full transition-all" 
                      style={{ width: `${(estatisticasEscolaGlobal.reprovados / (estatisticasEscolaGlobal.matriculados || 1)) * 100}%` }}
                      title={`Reprovados: ${estatisticasEscolaGlobal.reprovados} (${Math.round((estatisticasEscolaGlobal.reprovados / (estatisticasEscolaGlobal.matriculados || 1)) * 100)}%)`}
                    />
                    <div 
                      className="bg-amber-400 h-full transition-all" 
                      style={{ width: `${(estatisticasEscolaGlobal.desistentes / (estatisticasEscolaGlobal.matriculados || 1)) * 100}%` }}
                      title={`Desistentes: ${estatisticasEscolaGlobal.desistentes} (${Math.round((estatisticasEscolaGlobal.desistentes / (estatisticasEscolaGlobal.matriculados || 1)) * 100)}%)`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 pt-1 text-[11px] text-gray-700 dark:text-slate-300">
                    <span className="flex items-center space-x-1.5">
                      <span className="h-3 w-3 rounded-full bg-emerald-500" />
                      <span>Aprovados ({Math.round((estatisticasEscolaGlobal.aprovados / (estatisticasEscolaGlobal.matriculados || 1)) * 100)}%)</span>
                    </span>
                    <span className="flex items-center space-x-1.5">
                      <span className="h-3 w-3 rounded-full bg-red-500" />
                      <span>Reprovados ({Math.round((estatisticasEscolaGlobal.reprovados / (estatisticasEscolaGlobal.matriculados || 1)) * 100)}%)</span>
                    </span>
                    <span className="flex items-center space-x-1.5">
                      <span className="h-3 w-3 rounded-full bg-amber-400" />
                      <span>Desistentes ({estatisticasEscolaGlobal.percDesistentes}%)</span>
                    </span>
                  </div>
                </div>

                {/* Gráfico Comparativo em Barras */}
                <div className="bg-gray-50/50 dark:bg-slate-800/40 rounded-xl p-4 border border-gray-200 dark:border-slate-700 space-y-2">
                  <h4 className="font-bold text-gray-900 dark:text-white text-xs">Comparativo Oficial em Barras com Cores Distintas</h4>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={[
                        { categoria: 'Matriculados', total: estatisticasEscolaGlobal.matriculados, fill: '#2563eb' },
                        { categoria: 'Avaliados', total: estatisticasEscolaGlobal.avaliados, fill: '#6366f1' },
                        { categoria: 'Aprovados', total: estatisticasEscolaGlobal.aprovados, fill: '#10b981' },
                        { categoria: 'Reprovados', total: estatisticasEscolaGlobal.reprovados, fill: '#ef4444' },
                        { categoria: 'Desistentes', total: estatisticasEscolaGlobal.desistentes, fill: '#f59e0b' }
                      ]}>
                        <XAxis dataKey="categoria" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} />
                        <Tooltip 
                          formatter={(value: any) => [`${value} estudantes`, 'Total']} 
                          contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }} 
                        />
                        <Bar dataKey="total" radius={[6, 6, 0, 0]}>
                          {[
                            { fill: '#2563eb' },
                            { fill: '#6366f1' },
                            { fill: '#10b981' },
                            { fill: '#ef4444' },
                            { fill: '#f59e0b' }
                          ].map((entry, index) => (
                            <Cell key={`bar-${index}`} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {/* 2. VISÃO POR NÍVEL DE ENSINO */}
            {visaoEstatistica === 'niveis' && (
              <div className="space-y-6">
                <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-slate-700">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-gray-100 dark:bg-slate-800 text-gray-800 dark:text-slate-200 font-bold border-b border-gray-200 dark:border-slate-700 text-[11px]">
                        <th className="p-3">Nível de Ensino</th>
                        <th className="p-3 text-center">Turmas</th>
                        <th className="p-3 text-center bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 border-x border-blue-200 dark:border-blue-800/70">Matriculados</th>
                        <th className="p-3 text-center bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 border-r border-indigo-200 dark:border-indigo-800/70">Avaliados (%)</th>
                        <th className="p-3 text-center bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border-r border-emerald-200 dark:border-emerald-800/70">Aprovados (%)</th>
                        <th className="p-3 text-center bg-red-50 dark:bg-red-950/50 text-red-900 dark:text-red-200 border-r border-red-200 dark:border-red-800/70">Reprovados (%)</th>
                        <th className="p-3 text-center bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200">Desistentes (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-slate-800 font-semibold">
                      {estatisticasPorNivel.map((nv) => (
                        <tr key={nv.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/60 transition-colors">
                          <td className="p-3 font-bold text-gray-900 dark:text-white">{nv.nivel}</td>
                          <td className="p-3 text-center font-mono text-gray-600 dark:text-slate-300 tabular-nums">{nv.numTurmas}</td>
                          <td className="p-3 text-center font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-50/50 dark:bg-blue-950/30 border-x border-blue-200 dark:border-blue-800/60 tabular-nums">
                            {nv.matriculados}
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/50 dark:bg-indigo-950/30 border-r border-indigo-200 dark:border-indigo-800/60 tabular-nums">
                            {nv.avaliados} <span className="text-[10px] text-indigo-500 dark:text-indigo-400">({nv.percAvaliados}%)</span>
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30 border-r border-emerald-200 dark:border-emerald-800/60 tabular-nums">
                            {nv.aprovados} <span className="text-[10px] text-emerald-600 dark:text-emerald-400">({nv.percAprovados}%)</span>
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-red-700 dark:text-red-300 bg-red-50/50 dark:bg-red-950/30 border-r border-red-200 dark:border-red-800/60 tabular-nums">
                            {nv.reprovados} <span className="text-[10px] text-red-600 dark:text-red-400">({nv.percReprovados}%)</span>
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-950/30 tabular-nums">
                            {nv.desistentes} <span className="text-[10px] text-amber-600 dark:text-amber-400">({nv.percDesistentes}%)</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Gráfico Comparativo Ondulado entre Níveis de Ensino */}
                <div className="bg-gray-50/50 dark:bg-slate-800/40 rounded-xl p-4 border border-gray-200 dark:border-slate-700 space-y-2">
                  <h4 className="font-bold text-gray-900 dark:text-white text-xs">Curva Comparativa de Rendimento por Nível de Ensino (Ondulada)</h4>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={estatisticasPorNivel.map(n => ({
                        nivel: n.nivel.replace('do Ensino Secundário Geral', '').replace('Ensino ', ''),
                        Matriculados: n.matriculados,
                        Avaliados: n.avaliados,
                        Aprovados: n.aprovados,
                        Reprovados: n.reprovados
                      }))}>
                        <defs>
                          <linearGradient id="nivelMatWave" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563eb" stopOpacity={0.32} />
                            <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="nivelAprWave" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="nivelRepWave" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#ef4444" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="nivel" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }} />
                        <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                        <Area type="monotone" dataKey="Matriculados" stroke="#2563eb" strokeWidth={2.5} fill="url(#nivelMatWave)" />
                        <Area type="monotone" dataKey="Aprovados" stroke="#10b981" strokeWidth={2.5} fill="url(#nivelAprWave)" />
                        <Area type="monotone" dataKey="Reprovados" stroke="#ef4444" strokeWidth={2} fill="url(#nivelRepWave)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {/* 3. VISÃO POR CADA CLASSE */}
            {visaoEstatistica === 'classes' && (
              <div className="space-y-6">
                <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-slate-700">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-gray-100 dark:bg-slate-800 text-gray-800 dark:text-slate-200 font-bold border-b border-gray-200 dark:border-slate-700 text-[11px]">
                        <th className="p-3">Classe</th>
                        <th className="p-3 text-center">Turmas</th>
                        <th className="p-3 text-center bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 border-x border-blue-200 dark:border-blue-800/70">Matriculados</th>
                        <th className="p-3 text-center bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 border-r border-indigo-200 dark:border-indigo-800/70">Avaliados (%)</th>
                        <th className="p-3 text-center bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border-r border-emerald-200 dark:border-emerald-800/70">Aprovados (%)</th>
                        <th className="p-3 text-center bg-red-50 dark:bg-red-950/50 text-red-900 dark:text-red-200 border-r border-red-200 dark:border-red-800/70">Reprovados (%)</th>
                        <th className="p-3 text-center bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border-r border-amber-200 dark:border-amber-800/70">Desistentes (%)</th>
                        <th className="p-3 text-center">Média Geral</th>
                        <th className="p-3 text-center">Distribuição Visual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-slate-800 font-semibold">
                      {estatisticasPorClasse.map((c) => (
                        <tr key={c.classe} className="hover:bg-gray-50 dark:hover:bg-slate-800/60 transition-colors">
                          <td className="p-3 font-bold text-gray-900 dark:text-white">{c.classe} Classe</td>
                          <td className="p-3 text-center font-mono text-gray-600 dark:text-slate-300 tabular-nums">{c.numTurmas}</td>
                          <td className="p-3 text-center font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-50/50 dark:bg-blue-950/30 border-x border-blue-200 dark:border-blue-800/60 tabular-nums">
                            {c.matriculados}
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/50 dark:bg-indigo-950/30 border-r border-indigo-200 dark:border-indigo-800/60 tabular-nums">
                            {c.avaliados} <span className="text-[10px] text-indigo-500 dark:text-indigo-400">({c.percAvaliados}%)</span>
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30 border-r border-emerald-200 dark:border-emerald-800/60 tabular-nums">
                            {c.aprovados} <span className="text-[10px] text-emerald-600 dark:text-emerald-400">({c.percAprovados}%)</span>
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-red-700 dark:text-red-300 bg-red-50/50 dark:bg-red-950/30 border-r border-red-200 dark:border-red-800/60 tabular-nums">
                            {c.reprovados} <span className="text-[10px] text-red-600 dark:text-red-400">({c.percReprovados}%)</span>
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-950/30 border-r border-amber-200 dark:border-amber-800/60 tabular-nums">
                            {c.desistentes} <span className="text-[10px] text-amber-600 dark:text-amber-400">({c.percDesistentes}%)</span>
                          </td>
                          <td className="p-3 text-center font-mono font-bold text-gray-800 dark:text-slate-100 tabular-nums">
                            <div>{c.mediaGeral}</div>
                            {c.totalDisciplinasNecessarias > 0 && (
                              <div className="text-[10px] font-medium text-gray-500 dark:text-slate-400">
                                {c.disciplinasComNotas}/{c.totalDisciplinasNecessarias} disc.
                              </div>
                            )}
                          </td>
                          <td className="p-3 w-40">
                            <div className="w-full h-2.5 bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden flex">
                              <div className="bg-emerald-500 h-full" style={{ width: `${(c.aprovados / (c.matriculados || 1)) * 100}%` }} title={`Aprovados: ${c.aprovados}`} />
                              <div className="bg-red-500 h-full" style={{ width: `${(c.reprovados / (c.matriculados || 1)) * 100}%` }} title={`Reprovados: ${c.reprovados}`} />
                              <div className="bg-amber-400 h-full" style={{ width: `${(c.desistentes / (c.matriculados || 1)) * 100}%` }} title={`Desistentes: ${c.desistentes}`} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Gráfico Comparativo por Classe */}
                <div className="bg-gray-50/50 dark:bg-slate-800/40 rounded-xl p-4 border border-gray-200 dark:border-slate-700 space-y-2">
                  <h4 className="font-bold text-gray-900 dark:text-white text-xs">Comparativo de Aprovados e Reprovados por Classe</h4>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={estatisticasPorClasse.map(c => ({
                        classe: c.classe,
                        Aprovados: c.aprovados,
                        Reprovados: c.reprovados,
                        Desistentes: c.desistentes
                      }))}>
                        <XAxis dataKey="classe" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', border: '1px solid #334155', fontSize: '11px' }} />
                        <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                        <Bar dataKey="Aprovados" fill="#10b981" />
                        <Bar dataKey="Reprovados" fill="#ef4444" />
                        <Bar dataKey="Desistentes" fill="#f59e0b" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}
          </div>
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. PAINÉIS DEDICADOS POR PERFIL PROFISSIONAL (COBERTURA COMPLETA 18 ROLES) */}
      {/* ========================================================================= */}
      {isSubdiretorPedagogico && <SubdiretorPedagogicoDashboard {...sharedRoleProps} />}
      {isSubdiretorAdministrativo && <SubdiretorAdministrativoDashboard {...sharedRoleProps} />}
      {isProfessor && <ProfessorDashboard {...sharedRoleProps} />}
      {isSecretaria && <SecretariaDashboard {...sharedRoleProps} />}
      {isCoordenadorTurno && <CoordenadorTurnoDashboard {...sharedRoleProps} />}
      {isCoordenadorDisciplina && <CoordenadorDisciplinaDashboard {...sharedRoleProps} />}
      {isTesoureiro && <TesoureiroDashboard {...sharedRoleProps} />}
      {isBibliotecario && <BibliotecarioDashboard {...sharedRoleProps} />}
      {isEstagiario && <EstagiarioDashboard {...sharedRoleProps} />}
      {isTecnicoTI && <TecnicoTIDashboard {...sharedRoleProps} />}
      {isAuxiliarLimpeza && <AuxiliarLimpezaDashboard {...sharedRoleProps} />}

      {/* ========================================================================= */}
      {/* 4. PAINEL DO ENCARREGADO DE EDUCAÇÃO (PORTAL DOS PAIS)                     */}
      {/* ========================================================================= */}
      {isEncarregado && (
        <div className="space-y-6">
          {(() => {
            const alunoIdPorSufixo = currentUser.id.startsWith('enc-') ? currentUser.id.replace('enc-', '') : null;
            const nomeEncNorm = (currentUser.nomeCompleto || '').trim().toLowerCase();
            const telEncNorm = (currentUser.telefone || '').replace(/\s+/g, '');

            const baseAlunos = alunos.length > 0 ? alunos : todosAlunos.filter(a => a.escolaId === escola.id);
            const educandosVinculados = baseAlunos.filter((a) => {
              if (alunoIdPorSufixo && a.id === alunoIdPorSufixo) return true;
              const nA = (a.nomeEncarregado || a.encarregadoNome || '').trim().toLowerCase();
              if (nomeEncNorm && nA && nA === nomeEncNorm) return true;
              const tA = (a.telefoneEncarregado || a.encarregadoTelefone || '').replace(/\s+/g, '');
              if (telEncNorm && tA && tA === telEncNorm) return true;
              return false;
            });

            const listaFinal = educandosVinculados.length > 0
              ? educandosVinculados
              : (alunoIdPorSufixo
                  ? todosAlunos.filter(a => a.id === alunoIdPorSufixo)
                  : (baseAlunos[0] ? [baseAlunos[0]] : []));

            if (listaFinal.length === 0) {
              return (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-8 text-center text-sm text-gray-500 dark:text-slate-400">
                  Nenhum educando associado encontrado no registo desta instituição de ensino.
                </div>
              );
            }

            const alunoDoEncarregado = listaFinal.find(a => a.id === educandoSelecionadoId) || listaFinal[0];
            const turmaDoAluno = turmas.find(t => t.id === alunoDoEncarregado.turmaId) || todasTurmas.find(t => t.id === alunoDoEncarregado.turmaId);

            return (
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800">
                        Encarregado de Educação
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">{escola.nomeOficial}</span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                      Portal de Acompanhamento Familiar · {currentUser.nomeCompleto}
                    </h2>
                    {listaFinal.length > 1 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1.5">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Educandos vinculados:</span>
                        {listaFinal.map((ed) => (
                          <button
                            key={ed.id}
                            type="button"
                            onClick={() => setEducandoSelecionadoId(ed.id)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                              alunoDoEncarregado.id === ed.id
                                ? 'bg-blue-700 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {ed.nomeCompleto}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {(() => {
                  const educandosEmAlerta = listaFinal
                    .map((ed) => ({
                      ed,
                      av: avaliarEstadoDocumento(getDataValidadeAluno(ed))
                    }))
                    .filter((item) => item.av.estado === 'caducado' || item.av.estado === 'a_caducar');

                  if (educandosEmAlerta.length === 0) return null;
                  const temCaducado = educandosEmAlerta.some((i) => i.av.estado === 'caducado');
                  return (
                    <div
                      className={`rounded-2xl border p-4 shadow-xs space-y-2 ${
                        temCaducado
                          ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-950 dark:text-red-100'
                          : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <AlertTriangle className={`w-5 h-5 shrink-0 ${temCaducado ? 'text-red-600' : 'text-amber-600'}`} />
                        <h3 className="text-xs sm:text-sm font-black uppercase tracking-wide">
                          Aviso de Documento de Identificação ({educandosEmAlerta.length})
                        </h3>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        {educandosEmAlerta.map(({ ed, av }) => (
                          <div key={`enc-doc-${ed.id}`} className="flex flex-wrap items-center justify-between gap-2 bg-white/70 dark:bg-slate-900/60 px-3 py-2 rounded-xl border border-black/5">
                            <div>
                              <strong>{ed.nomeCompleto}</strong> · {ed.tipoDocumento || 'BI'}:{' '}
                              <span className="font-mono">{ed.numeroBI || ed.numeroDocumento || '—'}</span> · Validade:{' '}
                              <strong>{av.dataFormatada}</strong>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                av.estado === 'caducado' ? 'bg-red-600 text-white' : 'bg-amber-400 text-slate-950'
                              }`}
                            >
                              {av.badgeLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] opacity-90">
                        Solicita-se a renovação do documento junto do Balcão Único/Arquivo de Identificação e entrega de cópia atualizada na Secretaria da escola.
                      </p>
                    </div>
                  );
                })()}

                <React.Suspense
                  fallback={
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      A carregar boletim do educando...
                    </div>
                  }
                >
                  <ParentStudentReportView
                    aluno={alunoDoEncarregado}
                    escola={escola}
                    turma={turmaDoAluno}
                    notas={notasConsolidadas}
                  />
                </React.Suspense>
              </div>
            );
          })()}
        </div>
      )}

      {/* MODAL DE ALTERAÇÃO DE PALAVRA-PASSE DO DIRETOR (ADMIN GERAL) */}
      {modalSenhaDiretorOpen && diretorSelecionado && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-gray-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            {/* Cabeçalho do Modal */}
            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-blue-950 p-5 text-white flex items-center justify-between">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="p-2.5 bg-white/10 rounded-xl border border-white/20 shrink-0">
                  <Key className="h-6 w-6 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-black text-base text-white">Alterar Palavra-passe do Diretor Geral</h3>
                  <p className="text-xs text-blue-200 truncate max-w-xs">
                    {escolaDoDiretor?.nomeOficial || 'Instituição de Ensino'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalSenhaDiretorOpen(false)}
                className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Conteúdo */}
            <div className="p-6 space-y-4">
              {/* Cartão de Identificação do Diretor */}
              <div className="bg-gray-50 dark:bg-slate-800/70 rounded-xl p-4 border border-gray-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider">Diretor Nomeado</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800">
                    Direção Geral
                  </span>
                </div>
                <div className="flex items-center space-x-3">
                  <div className="h-10 w-10 rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200 flex items-center justify-center font-black text-sm border border-blue-200 dark:border-blue-800 shrink-0">
                    {diretorSelecionado.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('')}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-gray-900 dark:text-white text-sm truncate">{diretorSelecionado.nomeCompleto}</h4>
                    <p className="text-xs text-gray-600 dark:text-slate-400 font-mono truncate">{diretorSelecionado.email}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-gray-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 dark:text-slate-400">
                  <span>Nº de BI: <strong className="font-mono text-gray-800 dark:text-slate-200">{diretorSelecionado.numeroBI}</strong></span>
                  <span>Escola: <strong className="text-gray-800 dark:text-slate-200">{escolaDoDiretor?.sigla || escolaDoDiretor?.nomeOficial}</strong></span>
                </div>
              </div>

              {/* Campo Nova Senha */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-800 dark:text-slate-200 flex items-center space-x-1.5">
                    <Lock className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Nova Palavra-passe de Acesso</span>
                  </label>
                  <button
                    type="button"
                    onClick={gerarSenhaForteDiretor}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center space-x-1 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Gerar Senha Forte</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={mostrarSenhaDiretor ? 'text' : 'password'}
                    value={novaSenhaDiretor}
                    onChange={(e) => setNovaSenhaDiretor(e.target.value)}
                    placeholder="Mínimo 6 caracteres (Ex: Dir2026!)"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-xl text-sm font-mono text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 pr-10 shadow-2xs"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenhaDiretor(!mostrarSenhaDiretor)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {mostrarSenhaDiretor ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-slate-400">
                  Palavra-passe recomendada com letras maiúsculas, minúsculas, números e caractere especial.
                </p>
              </div>

              {/* Informação de Segurança & Desbloqueio */}
              <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl p-3 flex items-start space-x-2.5 text-xs text-blue-900 dark:text-blue-200">
                <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                <p className="leading-relaxed">
                  <strong>Segurança Ativa:</strong> A nova palavra-passe é gravada e protegida com enclave cifrado. Caso a conta esteja temporariamente bloqueada por 3 ou mais tentativas falhadas, o bloqueio será imediatamente cancelado e os contadores de intrusão resetados.
                </p>
              </div>
            </div>

            {/* Ações do Rodapé */}
            <div className="p-4 bg-gray-50 dark:bg-slate-800/70 border-t border-gray-200 dark:border-slate-700 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => setModalSenhaDiretorOpen(false)}
                className="px-4 py-2 text-xs font-bold text-gray-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarSenhaDiretor}
                disabled={salvandoSenha || !novaSenhaDiretor.trim()}
                className="px-4 py-2 text-xs font-bold text-white bg-indigo-700 hover:bg-indigo-800 disabled:bg-indigo-300 dark:disabled:bg-indigo-900/50 rounded-xl shadow-xs transition-colors flex items-center space-x-2 cursor-pointer disabled:cursor-not-allowed"
              >
                {salvandoSenha ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Guardar Nova Palavra-passe</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: MONITORIZAÇÃO DE UTILIZADORES ONLINE E ACESSOS NAS ÚLTIMAS 24 HORAS */}
      {modalUsuariosOnlineOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[90vh] shadow-2xl border border-gray-200 dark:border-slate-700 flex flex-col overflow-hidden">
            {/* Cabeçalho */}
            <div className="p-5 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex items-center justify-between gap-2">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="p-2.5 bg-emerald-500/20 text-emerald-300 rounded-xl border border-emerald-400/30 shrink-0">
                  <Activity className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-white flex flex-wrap items-center gap-2">
                    <span>Auditório de Utilizadores em Direto & 24 Horas</span>
                    <span className="flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-bold text-emerald-300 tabular-nums">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 inline-block" />
                      <span>{usuariosOnline.length} Online</span>
                    </span>
                  </h3>
                  <p className="text-xs text-blue-200 truncate">
                    {isAdminGeral 
                      ? 'Visão macro ministerial de acessos em todas as escolas da República de Angola'
                      : `Sessões autenticadas na ${escola.nomeOficial}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalUsuariosOnlineOpen(false)}
                className="p-1.5 text-gray-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Filtros de Papel / Estado */}
            <div className="p-4 bg-gray-50 dark:bg-slate-800/70 border-b border-gray-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'TODOS', label: `Todos (${usuarios24Horas.length})` },
                  { id: 'ONLINE', label: `Online Agora (${usuariosOnline.length})` },
                  { id: 'Professor', label: 'Professores' },
                  { id: 'DiretorGeral', label: 'Diretores' },
                  { id: 'Secretaria', label: 'Secretaria' },
                  ...(isAdminGeral ? [{ id: 'AdminGeral', label: 'Admin Geral' }] : [])
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroSessoesPapel(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filtroSessoesPapel === f.id
                        ? 'bg-blue-700 text-white shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-200 border border-gray-200 dark:border-slate-700 hover:bg-gray-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="text-xs text-gray-500 dark:text-slate-400 font-semibold tabular-nums">
                Total registrado nas últimas 24h: <strong className="text-gray-800 dark:text-white">{usuarios24Horas.length}</strong>
              </div>
            </div>

            {/* Tabela de Utilizadores */}
            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
              {(() => {
                const sessoesExibidas = usuarios24Horas.filter(s => {
                  if (!isAdminGeral && (s.userRole === 'AdminGeral' || (s as any).role === 'AdminGeral')) return false;
                  if (filtroSessoesPapel === 'ONLINE') return s.online;
                  if (filtroSessoesPapel !== 'TODOS') return s.userRole === filtroSessoesPapel;
                  return true;
                });

                if (sessoesExibidas.length === 0) {
                  return (
                    <div className="p-8 text-center bg-gray-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-gray-200 dark:border-slate-700">
                      <Users className="h-8 w-8 text-gray-400 dark:text-slate-500 mx-auto mb-2" />
                      <p className="text-xs font-bold text-gray-700 dark:text-slate-200">Nenhum utilizador encontrado para este filtro</p>
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">As sessões expiram automaticamente após inatividade prolongada.</p>
                    </div>
                  );
                }

                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-gray-200 dark:border-slate-700 text-gray-500 dark:text-slate-300 font-bold uppercase text-[10px] bg-gray-50/50 dark:bg-slate-800/80">
                          <th className="py-2.5 px-3">Utilizador & Cargo</th>
                          <th className="py-2.5 px-3">Escola</th>
                          <th className="py-2.5 px-3">Endereço IP</th>
                          <th className="py-2.5 px-3">Início da Sessão</th>
                          <th className="py-2.5 px-3">Última Atividade</th>
                          <th className="py-2.5 px-3 text-right">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                        {sessoesExibidas.map(sess => {
                          const diffMinutos = Math.round((Date.now() - sess.ultimoAcesso) / (1000 * 60));
                          const estaRealmenteOnline = sess.online && diffMinutos <= 25;

                          return (
                            <tr key={sess.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/60 transition-colors">
                              <td className="py-2.5 px-3">
                                <div className="flex items-center space-x-2.5">
                                  <div className="h-7 w-7 rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200 font-black text-[11px] flex items-center justify-center shrink-0">
                                    {sess.userName.split(' ').map(n => n[0]).slice(0, 2).join('')}
                                  </div>
                                  <div>
                                    <strong className="text-gray-900 dark:text-white block">{sess.userName}</strong>
                                    <span className="text-[10px] text-gray-500 dark:text-slate-400">{sess.cargo || sess.userRole}</span>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-gray-700 dark:text-slate-300 max-w-[160px] truncate">
                                {sess.escolaNome || 'Escola SGE'}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-gray-600 dark:text-slate-300 text-[11px]">
                                {sess.ip}
                              </td>
                              <td className="py-2.5 px-3 text-gray-600 dark:text-slate-300 tabular-nums">
                                {new Date(sess.loginTime).toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })}
                              </td>
                              <td className="py-2.5 px-3 text-gray-600 dark:text-slate-300 tabular-nums">
                                {diffMinutos <= 1 ? 'Agora mesmo' : `Há ${diffMinutos} min`}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {estaRealmenteOnline ? (
                                  <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                    <span>Online Agora</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border border-gray-200 dark:border-slate-700">
                                    Offline ({diffMinutos < 60 ? `${diffMinutos}m` : `${Math.round(diffMinutos/60)}h`})
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>

            {/* Rodapé do Modal */}
            <div className="p-3 bg-gray-50 dark:bg-slate-800/70 border-t border-gray-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
              <span className="text-gray-500 dark:text-slate-400 text-[11px]">
                Sessões sincronizadas com motor de batimento cardíaco (Heartbeat Engine)
              </span>
              <button
                type="button"
                onClick={() => setModalUsuariosOnlineOpen(false)}
                className="px-4 py-1.5 text-xs font-bold text-gray-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
