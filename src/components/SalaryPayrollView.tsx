import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Download,
  Edit2,
  FileSpreadsheet,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
  X,
  Lock,
  ShieldCheck,
  TrendingUp,
  Sliders,
  RefreshCw,
  WifiOff,
  Save,
  Eye,
  AlertTriangle
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import * as XLSX from 'xlsx';
import {
  ConfiguracaoSalarialEscola,
  DespesaEscolar,
  Escola,
  Funcionario,
  MetodoPagamentoEscolar,
  PresencaFuncionario,
  RegistoSalario
} from '../types';
import { dbService } from '../services/storage';
import { formatarDataAngolana } from '../utils/dateFormat';
import { downloadElementAsPdf, imprimirElementoDiretamente } from '../utils/pdfGenerator';
import { InsigniaAngola } from '../constants/insignia';
import { OfficialQrCode, gerarPayloadQrDocumento } from '../utils/qrCodeUtils';
import { obterNomeDiretorGeral, obterTituloDiretorSimples } from '../utils/directorHelper';
import { resolverOrientacaoPdfDocumento } from '../utils/documentTemplateResolver';
import { ExpensePasswordWidget } from './ExpensePasswordWidget';

interface SalaryPayrollViewProps {
  escola: Escola;
  currentUser: Funcionario;
  funcionarios: Funcionario[];
  initialTab?: 'gestao' | 'relatorio';
}

const CARGOS_CONFIG_SALARIAL: { role: string; label: string }[] = [
  { role: 'DiretorGeral', label: 'Diretor Geral' },
  { role: 'SubdiretorPedagogico', label: 'Subdiretor Pedagógico' },
  { role: 'SubdiretorAdministrativo', label: 'Subdiretor Administrativo' },
  { role: 'CoordenadorPedagogico', label: 'Coordenador Pedagógico' },
  { role: 'CoordenadorTurno', label: 'Coordenador de Turno' },
  { role: 'CoordenadorDisciplina', label: 'Coordenador de Disciplina' },
  { role: 'Professor', label: 'Professor / Docente' },
  { role: 'ChefeSecretaria', label: 'Chefe de Secretaria' },
  { role: 'Secretaria', label: 'Secretaria' },
  { role: 'SecretarioEscolar', label: 'Secretário Escolar' },
  { role: 'Tesoureiro', label: 'Tesoureiro / Finanças' },
  { role: 'Bibliotecario', label: 'Bibliotecário' },
  { role: 'TecnicoTI', label: 'Técnico de Informática (TI)' },
  { role: 'Estagiario', label: 'Estagiário' },
  { role: 'AuxiliarLimpeza', label: 'Auxiliar de Limpeza' }
];

export const SalaryPayrollView: React.FC<SalaryPayrollViewProps> = ({
  escola,
  currentUser,
  funcionarios,
  initialTab = 'gestao'
}) => {
  const interinidadeAtiva = useMemo(
    () => dbService.getInterinidadeAtivaUsuario(currentUser.id, escola.id),
    [currentUser.id, escola.id]
  );

  const podeGerirSalarios = useMemo(() => {
    const rolesGestao = new Set([
      'AdminGeral',
      'DiretorGeral',
      'SubdiretorAdministrativo',
      'SubdirectorAdministrativo',
      'ChefeSecretaria',
      'Tesoureiro',
      'SecretarioEscolar'
    ]);
    if (rolesGestao.has(currentUser.role)) return true;
    const roleDel = String(interinidadeAtiva?.cargoDelegadoRole || interinidadeAtiva?.delegadoPorRole || '');
    return rolesGestao.has(roleDel);
  }, [currentUser.role, interinidadeAtiva]);

  const podeConfigurarSalarios = useMemo(() => {
    const rolesConfig = new Set([
      'AdminGeral',
      'DiretorGeral',
      'SubdiretorAdministrativo',
      'SubdirectorAdministrativo'
    ]);
    if (rolesConfig.has(currentUser.role)) return true;
    const roleDel = String(interinidadeAtiva?.cargoDelegadoRole || interinidadeAtiva?.delegadoPorRole || '');
    return rolesConfig.has(roleDel);
  }, [currentUser.role, interinidadeAtiva]);

  const [abaAtiva, setAbaAtiva] = useState<'gestao' | 'relatorio' | 'configuracao'>(
    initialTab === 'relatorio' && podeGerirSalarios ? 'relatorio' : 'gestao'
  );
  useEffect(() => {
    if (!podeGerirSalarios) {
      setAbaAtiva('gestao');
      return;
    }
    setAbaAtiva(initialTab === 'relatorio' ? 'relatorio' : 'gestao');
  }, [initialTab, podeGerirSalarios]);

  const [mesReferencia, setMesReferencia] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [verTodosMesesPessoal, setVerTodosMesesPessoal] = useState<boolean>(true);
  const [registos, setRegistos] = useState<RegistoSalario[]>(() =>
    dbService.getRegistosSalarios(escola.id, escola.anoLectivoActivo)
  );
  const [configSalarial, setConfigSalarial] = useState<ConfiguracaoSalarialEscola>(() =>
    dbService.getConfiguracaoSalarial(escola.id)
  );
  const [presencasFuncs, setPresencasFuncs] = useState<PresencaFuncionario[]>(() =>
    dbService.getPresencas(escola.id, escola.anoLectivoActivo)
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<'TODOS' | 'Pago' | 'Pendente'>('TODOS');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [editModal, setEditModal] = useState<RegistoSalario | null>(null);
  const [editBase, setEditBase] = useState<number>(0);
  const [editSubsidios, setEditSubsidios] = useState<number>(0);
  const [editDescontos, setEditDescontos] = useState<number>(0);
  const [editMetodo, setEditMetodo] = useState<MetodoPagamentoEscolar>('Transferência Bancária');
  const [editObs, setEditObs] = useState('');

  const [reciboSalario, setReciboSalario] = useState<RegistoSalario | null>(null);
  const [perspetivaGrafico, setPerspetivaGrafico] = useState<'mensal' | 'anual'>('mensal');
  const [mostrarGraficosGestao, setMostrarGraficosGestao] = useState<boolean>(true);
  const [isExportingFolhaPdf, setIsExportingFolhaPdf] = useState(false);

  // Autorização por Senha Individual de Despesas antes de debitar salários
  const [alvosPagamentoSenha, setAlvosPagamentoSenha] = useState<RegistoSalario[] | null>(null);
  const [senhaDespInput, setSenhaDespInput] = useState('');
  const [mostrarGestorSenhaModal, setMostrarGestorSenhaModal] = useState(false);
  const [erroSenhaPag, setErroSenhaPag] = useState<string | null>(null);

  const recarregar = () => {
    setRegistos(dbService.getRegistosSalarios(escola.id, escola.anoLectivoActivo));
    setConfigSalarial(dbService.getConfiguracaoSalarial(escola.id));
    setPresencasFuncs(dbService.getPresencas(escola.id, escola.anoLectivoActivo));
  };

  useEffect(() => {
    recarregar();
  }, [escola.id, escola.anoLectivoActivo]);

  useEffect(() => {
    const onRemote = () => recarregar();
    const onNet = () => setIsOnline(navigator.onLine);
    window.addEventListener('sge_dados_atualizados_remoto', onRemote);
    window.addEventListener('sge_ano_lectivo_alterado', onRemote);
    window.addEventListener('sge_presencas_atualizadas', onRemote);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      window.removeEventListener('sge_dados_atualizados_remoto', onRemote);
      window.removeEventListener('sge_ano_lectivo_alterado', onRemote);
      window.removeEventListener('sge_presencas_atualizadas', onRemote);
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, [escola.id, escola.anoLectivoActivo]);

  const notificar = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 5000);
  };

  const funcionariosElegiveis = useMemo(
    () =>
      funcionarios
        .filter(
          (f) => f.role !== 'AdminGeral' && f.role !== 'Encarregado' && (f.escolaId === escola.id || !f.escolaId)
        )
        .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, 'pt', { sensitivity: 'base' })),
    [funcionarios, escola.id]
  );

  const calcularValoresFuncionarioMes = (
    func: Funcionario,
    mesRef: string,
    cfg: ConfiguracaoSalarialEscola
  ): {
    base: number;
    subsidios: number;
    descontos: number;
    liquido: number;
    faltasInjust: number;
    faltasJust: number;
    atrasos: number;
    resumoCalculo: string;
  } => {
    const roleAlias =
      func.role === 'SubdirectorAdministrativo' ? 'SubdiretorAdministrativo' : func.role;

    const baseInd = cfg.salarioBasePorFuncionario?.[func.id];
    const baseCargo =
      cfg.salarioBasePorCargo?.[func.role] ?? cfg.salarioBasePorCargo?.[roleAlias];
    const base = Math.max(
      0,
      Number(
        baseInd !== undefined && baseInd > 0
          ? baseInd
          : baseCargo !== undefined && baseCargo > 0
            ? baseCargo
            : (func as any).salarioBaseKz || 0
      )
    );

    const subsPadrao =
      Number(cfg.subsidioAlimentacaoPadraoKz || 0) +
      Number(cfg.subsidioTransportePadraoKz || 0) +
      Number(cfg.subsidioComunicacaoPadraoKz || 0) +
      Number(cfg.outrosSubsidiosPadraoKz || 0);
    const subExtra =
      Number(
        cfg.subsidiosPorFuncionario?.[func.id] ??
          cfg.subsidiosPorCargo?.[func.role] ??
          cfg.subsidiosPorCargo?.[roleAlias] ??
          0
      ) || 0;
    const subsidios = Math.max(0, Math.round((subsPadrao + subExtra) * 100) / 100);

    const presMes = presencasFuncs.filter(
      (p) => p.funcionarioId === func.id && String(p.data || '').startsWith(mesRef)
    );
    const faltasInjust = presMes.filter((p) => p.estado === 'Falta_Injustificada').length;
    const faltasJust = presMes.filter((p) => p.estado === 'Falta_Justificada').length;
    const atrasos = presMes.filter((p) => String(p.estado) === 'Atraso').length;

    let descFaltas = 0;
    if (cfg.aplicarDescontoFaltasAutomatico !== false) {
      if (cfg.modoDescontoFalta === 'percentagem_base') {
        const pctInj = Number(cfg.descontoFaltaInjustificadaPercentual || 0);
        const pctJust = Number(cfg.descontoFaltaJustificadaPercentual || 0);
        descFaltas += faltasInjust * base * (pctInj / 100);
        descFaltas += faltasJust * base * (pctJust / 100);
      } else {
        const valInj = Number(cfg.descontoFaltaInjustificadaValorKz || 0);
        const valJust = Number(cfg.descontoFaltaJustificadaValorKz || 0);
        descFaltas += faltasInjust * valInj;
        descFaltas += faltasJust * valJust;
      }
      descFaltas += atrasos * Number(cfg.descontoAtrasoValorKz || 0);
    }

    const descINSS = base * (Number(cfg.taxaINSSPercentual || 0) / 100);
    const descIRT = base * (Number(cfg.taxaIRTPercentual || 0) / 100);
    const descontos = Math.max(0, Math.round((descFaltas + descINSS + descIRT) * 100) / 100);
    const liquido = Math.max(0, Math.round((base + subsidios - descontos) * 100) / 100);

    const detalhes: string[] = [];
    if (faltasInjust > 0) detalhes.push(`${faltasInjust} F.Injust.`);
    if (faltasJust > 0) detalhes.push(`${faltasJust} F.Just.`);
    if (atrasos > 0) detalhes.push(`${atrasos} Atraso(s)`);
    if (Number(cfg.taxaINSSPercentual || 0) > 0) detalhes.push(`INSS ${cfg.taxaINSSPercentual}%`);
    if (Number(cfg.taxaIRTPercentual || 0) > 0) detalhes.push(`IRT ${cfg.taxaIRTPercentual}%`);

    return {
      base,
      subsidios,
      descontos,
      liquido,
      faltasInjust,
      faltasJust,
      atrasos,
      resumoCalculo: detalhes.length > 0 ? detalhes.join(' · ') : 'Sem deduções registadas'
    };
  };

  const handleGerarFolhaMes = () => {
    if (!podeGerirSalarios || !mesReferencia) return;
    let criados = 0;
    const existentesMes = registos.filter((r) => r.mesReferencia === mesReferencia);
    funcionariosElegiveis.forEach((f) => {
      const jaExiste = existentesMes.some((r) => r.funcionarioId === f.id);
      if (jaExiste) return;
      const calc = calcularValoresFuncionarioMes(f, mesReferencia, configSalarial);
      const novo: RegistoSalario = {
        id: `sal-${escola.id}-${mesReferencia}-${f.id}-${Date.now()}`,
        escolaId: escola.id,
        anoLectivo: escola.anoLectivoActivo || String(new Date().getFullYear()),
        mesReferencia,
        funcionarioId: f.id,
        funcionarioNome: f.nomeCompleto,
        cargo: f.cargo || f.role,
        role: f.role,
        salarioBaseKz: calc.base,
        subsidiosKz: calc.subsidios,
        descontosKz: calc.descontos,
        liquidoKz: calc.liquido,
        statusPagamento: 'Pendente',
        observacoes: calc.resumoCalculo,
        registadoPorNome: currentUser.nomeCompleto,
        criadoEm: new Date().toISOString()
      };
      dbService.salvarRegistoSalario(novo);
      criados++;
    });
    recarregar();
    notificar(
      criados > 0
        ? `Folha salarial de ${mesReferencia} gerada para ${criados} colaborador(es) com subsídios, impostos e descontos por faltas.`
        : `Todos os colaboradores já possuem lançamento para ${mesReferencia}.`
    );
  };

  const handleRecalcularPendentesMes = () => {
    if (!podeGerirSalarios || !mesReferencia) return;
    const pendentesMes = registos.filter(
      (r) => r.mesReferencia === mesReferencia && r.statusPagamento === 'Pendente'
    );
    let atualizados = 0;
    pendentesMes.forEach((r) => {
      const func = funcionariosElegiveis.find((f) => f.id === r.funcionarioId);
      if (!func) return;
      const calc = calcularValoresFuncionarioMes(func, mesReferencia, configSalarial);
      dbService.salvarRegistoSalario({
        ...r,
        salarioBaseKz: calc.base,
        subsidiosKz: calc.subsidios,
        descontosKz: calc.descontos,
        liquidoKz: calc.liquido,
        observacoes: calc.resumoCalculo,
        atualizadoEm: new Date().toISOString()
      });
      atualizados++;
    });
    recarregar();
    notificar(
      atualizados > 0
        ? `${atualizados} lançamento(s) pendente(s) de ${mesReferencia} recalculado(s) com base na tabela salarial e faltas.`
        : `Não existem salários pendentes em ${mesReferencia} para recalcular.`
    );
  };

  const handleSalvarConfiguracaoSalarial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeConfigurarSalarios) return;
    dbService.salvarConfiguracaoSalarial(escola.id, configSalarial, currentUser);
    recarregar();
    notificar('Configurações salariais, subsídios e regras de desconto por falta guardadas com sucesso!');
  };

  const handleAbrirEdicao = (r: RegistoSalario) => {
    if (!podeGerirSalarios) return;
    setEditModal(r);
    setEditBase(r.salarioBaseKz);
    setEditSubsidios(r.subsidiosKz);
    setEditDescontos(r.descontosKz);
    setEditMetodo(r.metodoPagamento || 'Transferência Bancária');
    setEditObs(r.observacoes || '');
  };

  const handleSalvarEdicao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeGerirSalarios || !editModal) return;
    const base = Math.max(0, Number(editBase) || 0);
    const sub = Math.max(0, Number(editSubsidios) || 0);
    const desc = Math.max(0, Number(editDescontos) || 0);
    const liquido = Math.max(0, Math.round((base + sub - desc) * 100) / 100);
    dbService.salvarRegistoSalario({
      ...editModal,
      salarioBaseKz: base,
      subsidiosKz: sub,
      descontosKz: desc,
      liquidoKz: liquido,
      metodoPagamento: editMetodo,
      observacoes: editObs.trim() || undefined,
      atualizadoEm: new Date().toISOString()
    });
    recarregar();
    setEditModal(null);
    notificar(`Vencimento de ${editModal.funcionarioNome} atualizado (${liquido.toLocaleString('pt-AO')} Kz líquido).`);
  };

  const executarPagamentoAutorizado = (itens: RegistoSalario[]) => {
    let pagos = 0;
    const despesasAtuais = dbService.getDespesasEscolares(escola.id, escola.anoLectivoActivo);

    itens.forEach((r) => {
      if (r.liquidoKz <= 0 || r.statusPagamento === 'Pago') return;
      const numeroRecibo =
        r.numeroRecibo ||
        `SAL-${r.mesReferencia.replace(/[^0-9]/g, '')}-${String(Math.floor(100 + Math.random() * 899))}`;
      const atualizado: RegistoSalario = {
        ...r,
        statusPagamento: 'Pago',
        dataPagamento: new Date().toISOString().split('T')[0],
        metodoPagamento: r.metodoPagamento || 'Transferência Bancária',
        numeroRecibo,
        registadoPorNome: currentUser.nomeCompleto,
        atualizadoEm: new Date().toISOString()
      };
      dbService.salvarRegistoSalario(atualizado);

      const jaLancado = despesasAtuais.some((d) => d.observacao?.includes(r.id));
      if (!jaLancado) {
        const novaDesp: DespesaEscolar = {
          id: `desp-sal-${r.id}`,
          escolaId: escola.id,
          anoLectivo: escola.anoLectivoActivo,
          descricao: `Pagamento de Salário (${r.mesReferencia}) — ${r.funcionarioNome}`,
          categoria: 'Salários & Subsídios',
          valorKz: r.liquidoKz,
          dataHora: new Date().toISOString(),
          beneficiario: r.funcionarioNome,
          metodoPagamento: atualizado.metodoPagamento || 'Transferência Bancária',
          numeroComprovativo: numeroRecibo,
          registadoPorNome: currentUser.nomeCompleto,
          observacao: `Ref. Folha Salarial [${r.id}]`
        };
        dbService.salvarDespesaEscolar(novaDesp);
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        dbService.registarFinanceiroOfflinePendente({
          docId: atualizado.id,
          entidade: 'registos_salarios',
          tipo: 'Salário',
          descricao: `Salário (${atualizado.mesReferencia}) — ${atualizado.funcionarioNome}`,
          valorKz: atualizado.liquidoKz,
          criadoEm: atualizado.atualizadoEm || new Date().toISOString()
        });
      }
      pagos++;
    });

    recarregar();
    if (pagos === 1) {
      const unico = itens[0];
      notificar(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? `Pagamento de ${unico.liquidoKz.toLocaleString('pt-AO')} Kz guardado OFFLINE. ATENÇÃO: sincronize imediatamente quando regressar a internet para não perder este dado sensível!`
          : `Pagamento de ${unico.liquidoKz.toLocaleString('pt-AO')} Kz autorizado e confirmado para ${unico.funcionarioNome}.`
      );
    } else if (pagos > 1) {
      notificar(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? `${pagos} pagamentos salariais guardados OFFLINE. ATENÇÃO: sincronize os dados quando a internet regressar para evitar perda definitiva.`
          : `${pagos} pagamentos salariais autorizados e debitados dos fundos da escola.`
      );
    }
  };

  const handleMarcarPago = (r: RegistoSalario) => {
    if (!podeGerirSalarios) return;
    if (r.liquidoKz <= 0) {
      notificar('Defina primeiro o salário líquido (> 0 Kz) antes de marcar como pago.');
      handleAbrirEdicao(r);
      return;
    }
    setSenhaDespInput('');
    setMostrarGestorSenhaModal(false);
    setErroSenhaPag(null);
    setAlvosPagamentoSenha([r]);
  };

  const handlePagarPendentesLote = () => {
    if (!podeGerirSalarios) return;
    const pendentes = listaFiltrada.filter((r) => r.statusPagamento === 'Pendente' && r.liquidoKz > 0);
    if (pendentes.length === 0) {
      notificar('Não existem salários pendentes com valor líquido maior que zero nesta vista.');
      return;
    }
    setSenhaDespInput('');
    setMostrarGestorSenhaModal(false);
    setErroSenhaPag(null);
    setAlvosPagamentoSenha(pendentes);
  };

  const handleConfirmarPagamentoComSenha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeGerirSalarios || !alvosPagamentoSenha || alvosPagamentoSenha.length === 0) return;
    setErroSenhaPag(null);

    const temSenha = dbService.escolaTemSenhaDespesas(escola.id, currentUser.id);
    if (!temSenha) {
      setErroSenhaPag(
        'Crie primeiro a sua senha individual de despesas (mín. 10 caracteres) utilizando o formulário abaixo.'
      );
      setMostrarGestorSenhaModal(true);
      return;
    }

    const senhaValida = await dbService.verificarSenhaDespesasUsuario(
      escola.id,
      senhaDespInput,
      currentUser.id
    );
    if (!senhaValida) {
      setErroSenhaPag(
        'Senha de autorização de despesas incorreta. Caso tenha esquecido totalmente, redefina abaixo utilizando a sua senha de login.'
      );
      return;
    }

    executarPagamentoAutorizado(alvosPagamentoSenha);
    setAlvosPagamentoSenha(null);
  };

  const handleEliminar = (id: string) => {
    if (!podeGerirSalarios) return;
    dbService.eliminarRegistoSalario(id);
    recarregar();
    notificar('Registo salarial removido.');
  };

  // Base isolada: se for funcionário comum sem gestão salarial, mostra ESTRITAMENTE os seus próprios registos
  const registosVisiveisUsuario = useMemo(() => {
    if (podeGerirSalarios) return registos;
    return registos.filter((r) => r.funcionarioId === currentUser.id);
  }, [registos, podeGerirSalarios, currentUser.id]);

  const listaFiltrada = useMemo(() => {
    const termo = busca.toLowerCase().trim();
    return registosVisiveisUsuario
      .filter((r) => {
        if (!podeGerirSalarios && verTodosMesesPessoal) {
          // Mostra todos os meses do próprio funcionário
        } else if (abaAtiva === 'gestao' && mesReferencia && r.mesReferencia !== mesReferencia) {
          return false;
        }
        if (filtroStatus !== 'TODOS' && r.statusPagamento !== filtroStatus) return false;
        if (termo && podeGerirSalarios) {
          const bate =
            r.funcionarioNome.toLowerCase().includes(termo) ||
            (r.cargo || '').toLowerCase().includes(termo) ||
            (r.numeroRecibo || '').toLowerCase().includes(termo);
          if (!bate) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (!podeGerirSalarios) {
          return (b.mesReferencia || '').localeCompare(a.mesReferencia || '');
        }
        return (a.funcionarioNome || '')
          .trim()
          .localeCompare((b.funcionarioNome || '').trim(), 'pt', { sensitivity: 'base' });
      });
  }, [registosVisiveisUsuario, podeGerirSalarios, verTodosMesesPessoal, abaAtiva, mesReferencia, filtroStatus, busca]);

  const totais = useMemo(() => {
    const base =
      abaAtiva === 'gestao' && podeGerirSalarios
        ? registosVisiveisUsuario.filter((r) => !mesReferencia || r.mesReferencia === mesReferencia)
        : listaFiltrada;
    const totalLiquido = base.reduce((acc, r) => acc + (r.liquidoKz || 0), 0);
    const totalPago = base
      .filter((r) => r.statusPagamento === 'Pago')
      .reduce((acc, r) => acc + (r.liquidoKz || 0), 0);
    const totalPendente = base
      .filter((r) => r.statusPagamento === 'Pendente')
      .reduce((acc, r) => acc + (r.liquidoKz || 0), 0);
    const pendentesPagaveis = base.filter((r) => r.statusPagamento === 'Pendente' && r.liquidoKz > 0).length;
    return {
      totalLiquido,
      totalPago,
      totalPendente,
      pendentesPagaveis,
      qtd: base.length
    };
  }, [registosVisiveisUsuario, listaFiltrada, abaAtiva, podeGerirSalarios, mesReferencia]);

  const meuResumoConfigurado = useMemo(
    () => calcularValoresFuncionarioMes(currentUser, mesReferencia, configSalarial),
    [currentUser, mesReferencia, configSalarial, presencasFuncs]
  );

  const dadosEvolucaoSalarial = useMemo(() => {
    if (!podeGerirSalarios) return [];
    const fonte =
      perspetivaGrafico === 'anual' ? dbService.getRegistosSalarios(escola.id) : registos;
    const map = new Map<
      string,
      { periodo: string; Base: number; Subsidios: number; Descontos: number; Liquido: number }
    >();
    fonte.forEach((r) => {
      const key =
        perspetivaGrafico === 'anual'
          ? r.anoLectivo || r.mesReferencia.slice(0, 4) || String(new Date().getFullYear())
          : r.mesReferencia || 'Sem Mês';
      const cur = map.get(key) || { periodo: key, Base: 0, Subsidios: 0, Descontos: 0, Liquido: 0 };
      cur.Base += Number(r.salarioBaseKz || 0);
      cur.Subsidios += Number(r.subsidiosKz || 0);
      cur.Descontos += Number(r.descontosKz || 0);
      cur.Liquido += Number(r.liquidoKz || 0);
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.periodo.localeCompare(b.periodo));
  }, [podeGerirSalarios, escola.id, registos, perspetivaGrafico]);

  const dadosPorCargo = useMemo(() => {
    if (!podeGerirSalarios) return [];
    const fonte =
      abaAtiva === 'gestao'
        ? registos.filter((r) => !mesReferencia || r.mesReferencia === mesReferencia)
        : listaFiltrada;
    const map = new Map<string, { cargo: string; Liquido: number; Pago: number; Pendente: number }>();
    fonte.forEach((r) => {
      const label = (r.cargo || r.role || 'Outro').trim();
      const cur = map.get(label) || { cargo: label, Liquido: 0, Pago: 0, Pendente: 0 };
      cur.Liquido += Number(r.liquidoKz || 0);
      if (r.statusPagamento === 'Pago') cur.Pago += Number(r.liquidoKz || 0);
      else cur.Pendente += Number(r.liquidoKz || 0);
      map.set(label, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.Liquido - a.Liquido).slice(0, 8);
  }, [podeGerirSalarios, registos, listaFiltrada, abaAtiva, mesReferencia]);

  const handleExportarExcel = () => {
    if (!podeGerirSalarios) return;
    const dados = listaFiltrada.map((r, i) => ({
      'Nº': i + 1,
      'Mês': r.mesReferencia,
      'Colaborador': r.funcionarioNome,
      'Cargo': r.cargo,
      'Salário Base (Kz)': r.salarioBaseKz,
      'Subsídios (Kz)': r.subsidiosKz,
      'Descontos (Kz)': r.descontosKz,
      'Líquido (Kz)': r.liquidoKz,
      'Estado': r.statusPagamento,
      'Recibo': r.numeroRecibo || '—',
      'Data Pagamento': r.dataPagamento ? formatarDataAngolana(r.dataPagamento, 'curto') : '—'
    }));
    const ws = XLSX.utils.json_to_sheet(dados);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Folha_Salarial');
    XLSX.writeFile(wb, `Folha_Salarial_${escola.sigla || 'SGE'}_${mesReferencia || escola.anoLectivoActivo}.xlsx`);
  };

  const configSistema = dbService.getConfiguracaoSistema();
  const localidadeData = `${escola.municipio || escola.provincia || 'Luanda'}, ${formatarDataAngolana(new Date(), 'extenso')}`;

  return (
    <div className="space-y-6 pb-12">
      {!isOnline && podeGerirSalarios && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-2 border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-100 px-4 py-3 rounded-2xl flex items-start gap-3 text-xs shadow-xs">
          <WifiOff className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
          <div>
            <p className="font-black uppercase tracking-wide">Modo Offline Detetado — Dados Salariais Sensíveis</p>
            <p className="mt-0.5 font-semibold">
              Se autorizar pagamentos de salários sem internet, os lançamentos ficam guardados apenas neste dispositivo até à sincronização. Sincronize imediatamente ao voltar a ficar online para evitar perda definitiva dos dados.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-bold shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Cabeçalho */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
            <Wallet className="w-4 h-4" />
            <span>
              {podeGerirSalarios
                ? `Recursos Humanos & Contabilidade · ${escola.nomeOficial} (${escola.anoLectivoActivo})`
                : `Portal Pessoal de Vencimentos · ${escola.nomeOficial}`}
            </span>
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white mt-0.5">
            {!podeGerirSalarios
              ? 'O Meu Salário & Recibos Mensais'
              : abaAtiva === 'configuracao'
                ? 'Configuração Salarial, Subsídios & Faltas'
                : abaAtiva === 'relatorio'
                  ? 'Relatório Salarial Consolidado'
                  : 'Gestão de Salários & Folha Mensal'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {!podeGerirSalarios
              ? 'Visualização pessoal em modo só de leitura. Alterações salariais são feitas exclusivamente pelo Diretor Geral ou Subdiretor Administrativo.'
              : 'Processamento automático de vencimentos, subsídios e descontos por faltas sincronizado com as despesas da escola.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {podeGerirSalarios ? (
            <>
              <button
                type="button"
                onClick={() => setAbaAtiva('gestao')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  abaAtiva === 'gestao'
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Folha Mensal
              </button>
              <button
                type="button"
                onClick={() => setAbaAtiva('relatorio')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  abaAtiva === 'relatorio'
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Relatório Salarial
              </button>
              {podeConfigurarSalarios && (
                <button
                  type="button"
                  onClick={() => setAbaAtiva('configuracao')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                    abaAtiva === 'configuracao'
                      ? 'bg-indigo-700 text-white'
                      : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Configurar Salários</span>
                </button>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Eye className="w-3.5 h-3.5 text-blue-600" />
              <span>Modo Somente Leitura</span>
            </span>
          )}
        </div>
      </div>

      {/* ABA CONFIGURAÇÃO SALARIAL (Exclusiva Diretor Geral / Subdiretor Administrativo / Interino) */}
      {abaAtiva === 'configuracao' && podeConfigurarSalarios ? (
        <form onSubmit={handleSalvarConfiguracaoSalarial} className="space-y-6">
          {/* Subsídios Padrão & Retenções Fiscais */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  1. Subsídios Mensais Padrão & Retenções Legais (%)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Estes subsídios e taxas são aplicados automaticamente ao gerar ou recalcular a folha mensal.
                </p>
              </div>
              {configSalarial.atualizadaEm && (
                <span className="text-[11px] font-semibold text-slate-500">
                  Última alteração: {configSalarial.atualizadaPorNome} · {formatarDataAngolana(configSalarial.atualizadaEm, 'curto')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Subsídio de Alimentação (Kz)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={configSalarial.subsidioAlimentacaoPadraoKz ?? 0}
                  onChange={(e) =>
                    setConfigSalarial((p) => ({ ...p, subsidioAlimentacaoPadraoKz: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Subsídio de Transporte (Kz)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={configSalarial.subsidioTransportePadraoKz ?? 0}
                  onChange={(e) =>
                    setConfigSalarial((p) => ({ ...p, subsidioTransportePadraoKz: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Subsídio de Comunicação (Kz)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={configSalarial.subsidioComunicacaoPadraoKz ?? 0}
                  onChange={(e) =>
                    setConfigSalarial((p) => ({ ...p, subsidioComunicacaoPadraoKz: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Outros Subsídios Padrão (Kz)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={configSalarial.outrosSubsidiosPadraoKz ?? 0}
                  onChange={(e) =>
                    setConfigSalarial((p) => ({ ...p, outrosSubsidiosPadraoKz: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Taxa INSS (% do Base)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={configSalarial.taxaINSSPercentual ?? 3}
                  onChange={(e) =>
                    setConfigSalarial((p) => ({ ...p, taxaINSSPercentual: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Taxa IRT (% do Base)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={configSalarial.taxaIRTPercentual ?? 0}
                  onChange={(e) =>
                    setConfigSalarial((p) => ({ ...p, taxaIRTPercentual: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-bold"
                />
              </div>
            </div>
          </div>

          {/* Regras de Desconto por Faltas e Atrasos */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  2. Regras de Desconto por Falta & Atraso
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Escolha entre desconto em valor fixo (Kz) ou percentagem (%) sobre o salário base por cada falta registada no controlo de presenças.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={configSalarial.aplicarDescontoFaltasAutomatico !== false}
                  onChange={(e) =>
                    setConfigSalarial((p) => ({ ...p, aplicarDescontoFaltasAutomatico: e.target.checked }))
                  }
                  className="rounded text-indigo-600"
                />
                <span>Desconto automático na folha</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Modo de Cálculo das Faltas</label>
                <select
                  value={configSalarial.modoDescontoFalta}
                  onChange={(e) =>
                    setConfigSalarial((p) => ({
                      ...p,
                      modoDescontoFalta: e.target.value as 'valor_fixo' | 'percentagem_base'
                    }))
                  }
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-bold"
                >
                  <option value="valor_fixo">Valor Fixo por Falta (Kz)</option>
                  <option value="percentagem_base">% do Salário Base por Falta</option>
                </select>
              </div>

              {configSalarial.modoDescontoFalta === 'percentagem_base' ? (
                <>
                  <div>
                    <label className="block font-bold text-rose-700 dark:text-rose-300 mb-1">Falta Injustificada (% / dia)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={configSalarial.descontoFaltaInjustificadaPercentual ?? 0}
                      onChange={(e) =>
                        setConfigSalarial((p) => ({
                          ...p,
                          descontoFaltaInjustificadaPercentual: Math.max(0, Number(e.target.value) || 0)
                        }))
                      }
                      className="w-full p-2.5 border border-rose-300 dark:border-rose-800 rounded-xl bg-white dark:bg-slate-800 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-amber-700 dark:text-amber-300 mb-1">Falta Justificada (% / dia)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={configSalarial.descontoFaltaJustificadaPercentual ?? 0}
                      onChange={(e) =>
                        setConfigSalarial((p) => ({
                          ...p,
                          descontoFaltaJustificadaPercentual: Math.max(0, Number(e.target.value) || 0)
                        }))
                      }
                      className="w-full p-2.5 border border-amber-300 dark:border-amber-800 rounded-xl bg-white dark:bg-slate-800 font-bold"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block font-bold text-rose-700 dark:text-rose-300 mb-1">Falta Injustificada (Kz / dia)</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={configSalarial.descontoFaltaInjustificadaValorKz ?? 0}
                      onChange={(e) =>
                        setConfigSalarial((p) => ({
                          ...p,
                          descontoFaltaInjustificadaValorKz: Math.max(0, Number(e.target.value) || 0)
                        }))
                      }
                      className="w-full p-2.5 border border-rose-300 dark:border-rose-800 rounded-xl bg-white dark:bg-slate-800 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-amber-700 dark:text-amber-300 mb-1">Falta Justificada (Kz / dia)</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={configSalarial.descontoFaltaJustificadaValorKz ?? 0}
                      onChange={(e) =>
                        setConfigSalarial((p) => ({
                          ...p,
                          descontoFaltaJustificadaValorKz: Math.max(0, Number(e.target.value) || 0)
                        }))
                      }
                      className="w-full p-2.5 border border-amber-300 dark:border-amber-800 rounded-xl bg-white dark:bg-slate-800 font-bold"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Desconto por Atraso (Kz)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={configSalarial.descontoAtrasoValorKz ?? 0}
                  onChange={(e) =>
                    setConfigSalarial((p) => ({
                      ...p,
                      descontoAtrasoValorKz: Math.max(0, Number(e.target.value) || 0)
                    }))
                  }
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 font-bold"
                />
              </div>
            </div>
          </div>

          {/* Tabela Salarial por Cargo */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                3. Tabela de Salário Base & Subsídio Específico por Cargo (Kz)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Defina os valores padrão por categoria funcional. Pode opcionalmente personalizar um funcionário específico abaixo.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {CARGOS_CONFIG_SALARIAL.map((c) => (
                <div
                  key={c.role}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-2"
                >
                  <div className="font-bold text-slate-900 dark:text-white">{c.label}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Base (Kz)</label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={configSalarial.salarioBasePorCargo?.[c.role] ?? 0}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          setConfigSalarial((p) => ({
                            ...p,
                            salarioBasePorCargo: { ...(p.salarioBasePorCargo || {}), [c.role]: v }
                          }));
                        }}
                        className="w-full p-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Subs. Extra (Kz)</label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={configSalarial.subsidiosPorCargo?.[c.role] ?? 0}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          setConfigSalarial((p) => ({
                            ...p,
                            subsidiosPorCargo: { ...(p.subsidiosPorCargo || {}), [c.role]: v }
                          }));
                        }}
                        className="w-full p-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Valores Individuais por Funcionário */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                4. Definição Individual por Funcionário (Opcional — Sobrepõe Tabela do Cargo)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Deixe em 0 ou vazio para utilizar o salário padrão do cargo desse colaborador.
              </p>
            </div>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700 sticky top-0">
                  <tr>
                    <th className="p-2.5">Colaborador</th>
                    <th className="p-2.5">Cargo / Função</th>
                    <th className="p-2.5 text-right">Salário Base Individual (Kz)</th>
                    <th className="p-2.5 text-right">Subsídio Individual Extra (Kz)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {funcionariosElegiveis.map((f) => (
                    <tr key={f.id}>
                      <td className="p-2.5 font-bold text-slate-900 dark:text-white">{f.nomeCompleto}</td>
                      <td className="p-2.5 text-slate-600 dark:text-slate-300">{f.cargo || f.role}</td>
                      <td className="p-2.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder={String(configSalarial.salarioBasePorCargo?.[f.role] ?? 0)}
                          value={configSalarial.salarioBasePorFuncionario?.[f.id] ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setConfigSalarial((p) => {
                              const next = { ...(p.salarioBasePorFuncionario || {}) };
                              if (raw === '' || Number(raw) <= 0) delete next[f.id];
                              else next[f.id] = Number(raw);
                              return { ...p, salarioBasePorFuncionario: next };
                            });
                          }}
                          className="w-36 p-1.5 text-right border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                        />
                      </td>
                      <td className="p-2.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder={String(configSalarial.subsidiosPorCargo?.[f.role] ?? 0)}
                          value={configSalarial.subsidiosPorFuncionario?.[f.id] ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setConfigSalarial((p) => {
                              const next = { ...(p.subsidiosPorFuncionario || {}) };
                              if (raw === '' || Number(raw) <= 0) delete next[f.id];
                              else next[f.id] = Number(raw);
                              return { ...p, subsidiosPorFuncionario: next };
                            });
                          }}
                          className="w-36 p-1.5 text-right border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Save className="w-4 h-4" />
                <span>Guardar Configurações Salariais</span>
              </button>
            </div>
          </div>
        </form>
      ) : (
        <>
          {/* Painel informativo só de leitura para funcionários sem permissão de gestão */}
          {!podeGerirSalarios && (
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-black text-blue-950 dark:text-blue-100 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>Enquadramento Salarial Configurado ({currentUser.cargo || currentUser.role})</span>
                </div>
                <p className="text-blue-900 dark:text-blue-200">
                  Base Previsto: <strong>{meuResumoConfigurado.base.toLocaleString('pt-AO')} Kz</strong> · Subsídios: <strong>+{meuResumoConfigurado.subsidios.toLocaleString('pt-AO')} Kz</strong> · Regra de Falta Injustificada:{' '}
                  <strong>
                    {configSalarial.modoDescontoFalta === 'percentagem_base'
                      ? `${configSalarial.descontoFaltaInjustificadaPercentual || 0}% do base/falta`
                      : `${(configSalarial.descontoFaltaInjustificadaValorKz || 0).toLocaleString('pt-AO')} Kz/falta`}
                  </strong>{' '}
                  · Faltas registadas no mês ({mesReferencia}):{' '}
                  <strong>{meuResumoConfigurado.faltasInjust} injust. / {meuResumoConfigurado.faltasJust} just.</strong>
                </p>
              </div>
              <span className="text-[11px] font-bold text-blue-800 dark:text-blue-300 shrink-0">
                INSS: {configSalarial.taxaINSSPercentual ?? 3}% · IRT: {configSalarial.taxaIRTPercentual ?? 0}%
              </span>
            </div>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-slate-500">
                {podeGerirSalarios ? 'Colaboradores na Folha' : 'Lançamentos do Meu Salário'}
              </span>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{totais.qtd}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-blue-600">
                {podeGerirSalarios ? 'Total Líquido Previsto' : 'Total Líquido (Período)'}
              </span>
              <p className="text-2xl font-black text-blue-700 dark:text-blue-400 mt-1 tabular-nums">
                {totais.totalLiquido.toLocaleString('pt-AO')} Kz
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-emerald-600">Total Pago</span>
              <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                {totais.totalPago.toLocaleString('pt-AO')} Kz
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-amber-600">Pendente de Pagamento</span>
              <p className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
                {totais.totalPendente.toLocaleString('pt-AO')} Kz
              </p>
            </div>
          </div>

          {/* Barra de Controlo */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {!podeGerirSalarios ? (
                <>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={verTodosMesesPessoal}
                      onChange={(e) => setVerTodosMesesPessoal(e.target.checked)}
                      className="rounded text-blue-600"
                    />
                    <span>Todos os Meses</span>
                  </label>
                  {!verTodosMesesPessoal && (
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-blue-600" />
                      <input
                        type="month"
                        value={mesReferencia}
                        onChange={(e) => setMesReferencia(e.target.value)}
                        className="p-2 text-xs font-bold border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </>
              ) : (
                <>
                  {abaAtiva === 'gestao' && (
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-blue-600" />
                      <input
                        type="month"
                        value={mesReferencia}
                        onChange={(e) => setMesReferencia(e.target.value)}
                        className="p-2 text-xs font-bold border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  )}

                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={busca}
                      onChange={(e) => setBusca(e.target.value)}
                      placeholder="Pesquisar colaborador, cargo ou recibo..."
                      className="pl-9 pr-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white w-56"
                    />
                  </div>
                </>
              )}

              <select
                value={filtroStatus}
                onChange={(e) => setFiltroStatus(e.target.value as any)}
                className="p-2 text-xs font-bold border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="TODOS">Todos os Estados</option>
                <option value="Pago">Pagos</option>
                <option value="Pendente">Pendentes</option>
              </select>
            </div>

            {podeGerirSalarios && (
              <div className="flex flex-wrap items-center gap-2">
                {abaAtiva === 'gestao' && (
                  <>
                    <button
                      type="button"
                      onClick={handleGerarFolhaMes}
                      className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Gerar Folha do Mês</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRecalcularPendentesMes}
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      title="Recalcula os lançamentos Pendentes com a tabela salarial, subsídios e faltas"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Recalcular Pendentes</span>
                    </button>
                  </>
                )}
                {totais.pendentesPagaveis > 0 && (
                  <button
                    type="button"
                    onClick={handlePagarPendentesLote}
                    className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Pagar Pendentes ({totais.pendentesPagaveis})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportarExcel}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingFolhaPdf}
                  onClick={async () => {
                    const oriFolha = resolverOrientacaoPdfDocumento(
                      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'folha_salarios'),
                      'landscape'
                    );
                    setIsExportingFolhaPdf(true);
                    try {
                      await downloadElementAsPdf(
                        'folha-salarial-imprimivel',
                        `Folha_Salarial_${escola.sigla || 'SGE'}_${mesReferencia}`,
                        {
                          orientation: oriFolha,
                          format: 'a4'
                        }
                      );
                    } finally {
                      setIsExportingFolhaPdf(false);
                    }
                  }}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExportingFolhaPdf ? 'A gerar PDF...' : 'Baixar Folha PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('folha-salarial-imprimivel');
                    const oriFolha = resolverOrientacaoPdfDocumento(
                      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'folha_salarios'),
                      'landscape'
                    );
                    if (el) {
                      imprimirElementoDiretamente(el, `Folha_Salarial_${mesReferencia}`, {
                        orientation: oriFolha,
                        format: 'a4'
                      });
                    }
                  }}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir A4</span>
                </button>
              </div>
            )}
          </div>

          {/* Gráficos Salariais (Exclusivos de Gestão) */}
          {podeGerirSalarios && (abaAtiva === 'relatorio' || mostrarGraficosGestao) && (
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-600" />
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Análise & Curva Salarial ({perspetivaGrafico === 'mensal' ? 'Evolução Mensal' : 'Perspetiva Anual'})
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Comparativo ondulado entre salário base, subsídios, descontos e valor líquido por cargo
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setPerspetivaGrafico('mensal')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        perspetivaGrafico === 'mensal' ? 'bg-indigo-700 text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Mensal
                    </button>
                    <button
                      type="button"
                      onClick={() => setPerspetivaGrafico('anual')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        perspetivaGrafico === 'anual' ? 'bg-indigo-700 text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Anual
                    </button>
                  </div>
                  {abaAtiva === 'gestao' && (
                    <button
                      type="button"
                      onClick={() => setMostrarGraficosGestao(false)}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Ocultar
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 h-56 border border-slate-100 dark:border-slate-800 rounded-xl p-3">
                  {dadosEvolucaoSalarial.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      Gere a folha salarial para visualizar a evolução ondulada de vencimentos.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dadosEvolucaoSalarial}>
                        <defs>
                          <linearGradient id="salWaveLiq" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="salWaveSub" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="periodo" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                        <Tooltip
                          formatter={(v: any, n: any) => [`${Number(v).toLocaleString('pt-AO')} Kz`, n]}
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            color: '#fff',
                            borderRadius: '10px',
                            border: '1px solid #334155',
                            fontSize: '11px'
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Area type="monotone" dataKey="Liquido" name="Líquido Total" stroke="#4f46e5" strokeWidth={2.5} fill="url(#salWaveLiq)" />
                        <Area type="monotone" dataKey="Subsidios" name="Subsídios" stroke="#10b981" strokeWidth={2} fill="url(#salWaveSub)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div className="lg:col-span-5 h-56 border border-slate-100 dark:border-slate-800 rounded-xl p-3">
                  {dadosPorCargo.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      Sem dados por cargo para exibir.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dadosPorCargo}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="cargo" stroke="#94a3b8" fontSize={10} />
                        <YAxis stroke="#94a3b8" fontSize={10} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                        <Tooltip
                          formatter={(v: any, n: any) => [`${Number(v).toLocaleString('pt-AO')} Kz`, n]}
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            color: '#fff',
                            borderRadius: '10px',
                            border: '1px solid #334155',
                            fontSize: '11px'
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="Pago" name="Pago" stackId="s" fill="#10b981" radius={[0, 0, 0, 0]} />
                        <Bar dataKey="Pendente" name="Pendente" stackId="s" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>
          )}

          {podeGerirSalarios && abaAtiva === 'gestao' && !mostrarGraficosGestao && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setMostrarGraficosGestao(true)}
                className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer flex items-center gap-1"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Mostrar Gráficos Salariais</span>
              </button>
            </div>
          )}

          {/* Tabela */}
          <div id="folha-salarial-imprimivel" className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="hidden print:block text-center space-y-1 border-b border-slate-300 pb-3">
              <p className="text-[11px] font-black uppercase">República de Angola · Ministério da Educação</p>
              <p className="text-xs font-bold">{escola.nomeOficial}</p>
              <p className="text-sm font-black uppercase">
                Mapa Oficial de Vencimentos e Folha Salarial ({abaAtiva === 'gestao' ? mesReferencia : escola.anoLectivoActivo})
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px] border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">Mês</th>
                    <th className="py-2.5 px-3">Colaborador / Cargo</th>
                    <th className="py-2.5 px-3 text-right">Salário Base</th>
                    <th className="py-2.5 px-3 text-right">Subsídios</th>
                    <th className="py-2.5 px-3 text-right">Descontos</th>
                    <th className="py-2.5 px-3 text-right">Líquido (Kz)</th>
                    <th className="py-2.5 px-3 text-center">Estado</th>
                    <th className="py-2.5 px-3 text-right no-print">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {listaFiltrada.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        {podeGerirSalarios
                          ? `Nenhum lançamento salarial encontrado. Clique em "Gerar Folha do Mês" para iniciar a folha de ${mesReferencia}.`
                          : 'Ainda não existem lançamentos salariais emitidos para a sua conta.'}
                      </td>
                    </tr>
                  ) : (
                    listaFiltrada.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-700 dark:text-slate-300">{r.mesReferencia}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900 dark:text-slate-100">{r.funcionarioNome}</div>
                          <div className="text-[10px] text-slate-500">
                            {r.cargo}
                            {r.observacoes ? ` · ${r.observacoes}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{r.salarioBaseKz.toLocaleString('pt-AO')} Kz</td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                          +{r.subsidiosKz.toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-rose-700 dark:text-rose-400">
                          -{r.descontosKz.toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="py-2.5 px-3 text-right font-black tabular-nums text-blue-700 dark:text-blue-400">
                          {r.liquidoKz.toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.statusPagamento === 'Pago' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {r.statusPagamento}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right no-print whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {podeGerirSalarios && (
                              <button
                                type="button"
                                onClick={() => handleAbrirEdicao(r)}
                                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 cursor-pointer"
                                title="Editar valores do salário"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {r.statusPagamento === 'Pendente' ? (
                              podeGerirSalarios ? (
                                <button
                                  type="button"
                                  onClick={() => handleMarcarPago(r)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Banknote className="w-3.5 h-3.5" />
                                  <span>Pagar</span>
                                </button>
                              ) : (
                                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                  Aguardando pagamento
                                </span>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => setReciboSalario(r)}
                                className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Recibo</span>
                              </button>
                            )}
                            {podeGerirSalarios && (
                              <button
                                type="button"
                                onClick={() => handleEliminar(r.id)}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                title="Eliminar lançamento"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="hidden print:block text-center font-bold pt-4 text-xs">{localidadeData}</div>
          </div>
        </>
      )}

      {/* Modal de Edição (Apenas Gestão) */}
      {editModal && podeGerirSalarios && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Processamento Salarial</h3>
                <p className="text-xs text-slate-500">
                  {editModal.funcionarioNome} · {editModal.mesReferencia}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarEdicao} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Salário Base (Kz)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={editBase}
                  onChange={(e) => setEditBase(Number(e.target.value))}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Subsídios / Bónus (Kz)</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editSubsidios}
                    onChange={(e) => setEditSubsidios(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Descontos / Faltas (Kz)</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editDescontos}
                    onChange={(e) => setEditDescontos(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Modo de Pagamento</label>
                <select
                  value={editMetodo}
                  onChange={(e) => setEditMetodo(e.target.value as MetodoPagamentoEscolar)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-bold"
                >
                  <option value="Transferência Bancária">Transferência Bancária</option>
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="Multicaixa / TPA">Multicaixa / TPA</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Observações</label>
                <input
                  type="text"
                  value={editObs}
                  onChange={(e) => setEditObs(e.target.value)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
                />
              </div>

              <div className="p-3 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-xl flex justify-between items-center">
                <span className="font-bold text-blue-900 dark:text-blue-200">Líquido a Receber:</span>
                <span className="text-base font-black text-blue-700 dark:text-blue-300 tabular-nums">
                  {Math.max(0, editBase + editSubsidios - editDescontos).toLocaleString('pt-AO')} Kz
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditModal(null)}
                  className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer"
                >
                  Guardar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Recibo de Salário */}
      {reciboSalario && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2 no-print">
              <span className="text-xs font-black text-emerald-700">Recibo de Vencimento Salarial</span>
              <button
                type="button"
                onClick={() => setReciboSalario(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div id="recibo-salario-modal" className="p-5 border-2 border-slate-300 rounded-xl space-y-3 text-xs bg-slate-50">
              <div className="text-center space-y-0.5">
                <div className="flex justify-center mb-1">
                  {configSistema.insigniaNacionalUrl ? (
                    <img src={configSistema.insigniaNacionalUrl} alt="Insígnia" className="h-10 w-10 object-contain" />
                  ) : (
                    <InsigniaAngola size={42} />
                  )}
                </div>
                <p className="text-[10px] font-black uppercase tracking-widest">República de Angola</p>
                <p className="font-bold text-slate-900">{escola.nomeOficial}</p>
                <p className="text-[10px] font-mono font-bold text-blue-800">
                  Recibo N.º {reciboSalario.numeroRecibo || reciboSalario.id}
                </p>
              </div>

              <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-1">
                <div className="flex justify-between">
                  <span>Colaborador:</span>
                  <strong>{reciboSalario.funcionarioNome}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Cargo:</span>
                  <strong>{reciboSalario.cargo}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Mês de Referência:</span>
                  <strong>{reciboSalario.mesReferencia}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Salário Base:</span>
                  <span>{reciboSalario.salarioBaseKz.toLocaleString('pt-AO')} Kz</span>
                </div>
                <div className="flex justify-between">
                  <span>Subsídios:</span>
                  <span className="text-emerald-700">+{reciboSalario.subsidiosKz.toLocaleString('pt-AO')} Kz</span>
                </div>
                <div className="flex justify-between">
                  <span>Descontos:</span>
                  <span className="text-rose-700">-{reciboSalario.descontosKz.toLocaleString('pt-AO')} Kz</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 font-black text-sm">
                  <span>LÍQUIDO PAGO:</span>
                  <span className="text-emerald-700">{reciboSalario.liquidoKz.toLocaleString('pt-AO')} Kz</span>
                </div>
              </div>

              <div className="text-center font-bold pt-2 text-[11px]">{localidadeData}</div>

              <div className="flex items-end justify-between pt-2">
                <div className="text-center flex-1">
                  <span className="text-[9px] uppercase font-bold">{obterTituloDiretorSimples(escola)}</span>
                  <div className="w-40 mx-auto border-b border-black my-4" />
                  <span className="text-[9px] font-bold">{obterNomeDiretorGeral(escola)}</span>
                </div>
                <OfficialQrCode
                  value={gerarPayloadQrDocumento({
                    docType: 'RECIBO_SALARIO',
                    escolaId: escola.id,
                    docRef: reciboSalario.numeroRecibo || reciboSalario.id,
                    alunoNome: reciboSalario.funcionarioNome,
                    anoLectivo: escola.anoLectivoActivo
                  })}
                  size={50}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReciboSalario(null)}
                className="px-4 py-2 bg-slate-100 rounded-lg text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  const cfg = dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'folha_salarios');
                  const oriRec = cfg?.disposicao?.orientacao ? resolverOrientacaoPdfDocumento(cfg, 'portrait') : 'portrait';
                  downloadElementAsPdf('recibo-salario-modal', `Recibo_Salario_${reciboSalario.funcionarioNome}`, {
                    orientation: oriRec,
                    format: 'a4'
                  });
                }}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('recibo-salario-modal');
                  const cfg = dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'folha_salarios');
                  const oriRec = cfg?.disposicao?.orientacao ? resolverOrientacaoPdfDocumento(cfg, 'portrait') : 'portrait';
                  if (el)
                    imprimirElementoDiretamente(el, `Recibo_Salario_${reciboSalario.funcionarioNome}`, {
                      orientation: oriRec,
                      format: 'a4'
                    });
                }}
                className="px-4 py-2 bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Senha Individual de Autorização para Débito Salarial */}
      {alvosPagamentoSenha && alvosPagamentoSenha.length > 0 && podeGerirSalarios && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 border border-amber-300 shadow-2xl space-y-4 my-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-amber-700">
                <ShieldCheck className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Autorizar Pagamento Salarial</h3>
                  <p className="text-[11px] text-slate-500">
                    {alvosPagamentoSenha.length === 1
                      ? `${alvosPagamentoSenha[0].funcionarioNome} · ${alvosPagamentoSenha[0].liquidoKz.toLocaleString('pt-AO')} Kz`
                      : `${alvosPagamentoSenha.length} colaboradores · Total ${alvosPagamentoSenha
                          .reduce((s, i) => s + i.liquidoKz, 0)
                          .toLocaleString('pt-AO')} Kz`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAlvosPagamentoSenha(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!isOnline && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/60 border border-amber-300 rounded-xl flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Atenção (Sem Internet):</strong> Este pagamento será registado offline. Sincronize assim que tiver ligação para evitar perda de registos financeiros.
                </span>
              </div>
            )}

            <form onSubmit={handleConfirmarPagamentoComSenha} className="space-y-3 text-xs">
              {erroSenhaPag && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-bold">
                  {erroSenhaPag}
                </div>
              )}

              {dbService.escolaTemSenhaDespesas(escola.id, currentUser.id) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                      <span>Sua Senha Individual de Despesas *</span>
                    </label>
                    {dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id) && (
                      <button
                        type="button"
                        onClick={() => setMostrarGestorSenhaModal((v) => !v)}
                        className="text-[11px] font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {mostrarGestorSenhaModal ? 'Ocultar gestão de senha' : 'Alterar / Esqueci a senha'}
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    value={senhaDespInput}
                    onChange={(e) => setSenhaDespInput(e.target.value)}
                    placeholder="Introduza a sua senha de despesas (mín. 10 caracteres)"
                    className="w-full p-2.5 border border-amber-300 rounded-xl bg-amber-50/40 dark:bg-slate-800 font-bold"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAlvosPagamentoSenha(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer flex items-center gap-1.5"
                >
                  <Banknote className="w-4 h-4" />
                  <span>Confirmar Pagamento</span>
                </button>
              </div>
            </form>

            {(!dbService.escolaTemSenhaDespesas(escola.id, currentUser.id) || mostrarGestorSenhaModal) &&
              dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id) && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <ExpensePasswordWidget
                    escola={escola}
                    currentUser={currentUser}
                    compact
                    onUpdated={() => {
                      setMostrarGestorSenhaModal(false);
                      setErroSenhaPag(null);
                      recarregar();
                    }}
                  />
                </div>
              )}

            {!dbService.escolaTemSenhaDespesas(escola.id, currentUser.id) &&
              !dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id) && (
                <p className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 font-bold text-xs">
                  A senha de autorização de despesas ainda não foi definida pela Direção em Configurações.
                </p>
              )}
          </div>
        </div>
      )}
    </div>
  );
};
