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
  Users,
  Wallet,
  X,
  Lock,
  ShieldCheck,
  TrendingUp,
  KeyRound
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
import { DespesaEscolar, Escola, Funcionario, MetodoPagamentoEscolar, RegistoSalario } from '../types';
import { dbService } from '../services/storage';
import { formatarDataAngolana } from '../utils/dateFormat';
import { downloadElementAsPdf, imprimirElementoDiretamente } from '../utils/pdfGenerator';
import { InsigniaAngola } from '../constants/insignia';
import { OfficialQrCode, gerarPayloadQrDocumento } from '../utils/qrCodeUtils';
import { obterNomeDiretorGeral, obterTituloDiretorSimples } from '../utils/directorHelper';
import { resolverOrientacaoPdfDocumento } from '../utils/documentTemplateResolver';

interface SalaryPayrollViewProps {
  escola: Escola;
  currentUser: Funcionario;
  funcionarios: Funcionario[];
  initialTab?: 'gestao' | 'relatorio';
}

export const SalaryPayrollView: React.FC<SalaryPayrollViewProps> = ({
  escola,
  currentUser,
  funcionarios,
  initialTab = 'gestao'
}) => {
  const [abaAtiva, setAbaAtiva] = useState<'gestao' | 'relatorio'>(initialTab);
  useEffect(() => {
    setAbaAtiva(initialTab);
  }, [initialTab]);

  const [mesReferencia, setMesReferencia] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [registos, setRegistos] = useState<RegistoSalario[]>(() =>
    dbService.getRegistosSalarios(escola.id, escola.anoLectivoActivo)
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

  // Autorização por Senha de Despesas antes de debitar salários
  const [alvosPagamentoSenha, setAlvosPagamentoSenha] = useState<RegistoSalario[] | null>(null);
  const [senhaDespInput, setSenhaDespInput] = useState('');
  const [novaSenhaInline, setNovaSenhaInline] = useState('');
  const [confSenhaInline, setConfSenhaInline] = useState('');
  const [erroSenhaPag, setErroSenhaPag] = useState<string | null>(null);

  const recarregar = () => {
    setRegistos(dbService.getRegistosSalarios(escola.id, escola.anoLectivoActivo));
  };

  useEffect(() => {
    recarregar();
  }, [escola.id, escola.anoLectivoActivo]);

  useEffect(() => {
    const onRemote = () => recarregar();
    window.addEventListener('sge_dados_atualizados_remoto', onRemote);
    window.addEventListener('sge_ano_lectivo_alterado', onRemote);
    return () => {
      window.removeEventListener('sge_dados_atualizados_remoto', onRemote);
      window.removeEventListener('sge_ano_lectivo_alterado', onRemote);
    };
  }, [escola.id, escola.anoLectivoActivo]);

  const notificar = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const funcionariosElegiveis = useMemo(
    () =>
      funcionarios.filter(
        f => f.role !== 'AdminGeral' && f.role !== 'Encarregado' && (f.escolaId === escola.id || !f.escolaId)
      ),
    [funcionarios, escola.id]
  );

  const handleGerarFolhaMes = () => {
    if (!mesReferencia) return;
    let criados = 0;
    const existentesMes = registos.filter(r => r.mesReferencia === mesReferencia);
    funcionariosElegiveis.forEach(f => {
      const jaExiste = existentesMes.some(r => r.funcionarioId === f.id);
      if (jaExiste) return;
      const base = Number((f as any).salarioBaseKz || 0);
      const novo: RegistoSalario = {
        id: `sal-${escola.id}-${mesReferencia}-${f.id}-${Date.now()}`,
        escolaId: escola.id,
        anoLectivo: escola.anoLectivoActivo || String(new Date().getFullYear()),
        mesReferencia,
        funcionarioId: f.id,
        funcionarioNome: f.nomeCompleto,
        cargo: f.cargo || f.role,
        role: f.role,
        salarioBaseKz: base,
        subsidiosKz: 0,
        descontosKz: 0,
        liquidoKz: base,
        statusPagamento: 'Pendente',
        registadoPorNome: currentUser.nomeCompleto,
        criadoEm: new Date().toISOString()
      };
      dbService.salvarRegistoSalario(novo);
      criados++;
    });
    recarregar();
    notificar(
      criados > 0
        ? `Folha salarial de ${mesReferencia} gerada para ${criados} colaborador(es).`
        : `Todos os colaboradores já possuem lançamento para ${mesReferencia}.`
    );
  };

  const handleAbrirEdicao = (r: RegistoSalario) => {
    setEditModal(r);
    setEditBase(r.salarioBaseKz);
    setEditSubsidios(r.subsidiosKz);
    setEditDescontos(r.descontosKz);
    setEditMetodo(r.metodoPagamento || 'Transferência Bancária');
    setEditObs(r.observacoes || '');
  };

  const handleSalvarEdicao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;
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

    itens.forEach(r => {
      if (r.liquidoKz <= 0 || r.statusPagamento === 'Pago') return;
      const numeroRecibo = r.numeroRecibo || `SAL-${r.mesReferencia.replace(/[^0-9]/g, '')}-${String(Math.floor(100 + Math.random() * 899))}`;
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

      const jaLancado = despesasAtuais.some(d => d.observacao?.includes(r.id));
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
      pagos++;
    });

    recarregar();
    if (pagos === 1) {
      const unico = itens[0];
      notificar(`Pagamento de ${unico.liquidoKz.toLocaleString('pt-AO')} Kz autorizado e confirmado para ${unico.funcionarioNome}.`);
    } else if (pagos > 1) {
      notificar(`${pagos} pagamentos salariais autorizados e debitados dos fundos da escola.`);
    }
  };

  const handleMarcarPago = (r: RegistoSalario) => {
    if (r.liquidoKz <= 0) {
      notificar('Defina primeiro o salário líquido (> 0 Kz) antes de marcar como pago.');
      handleAbrirEdicao(r);
      return;
    }
    setSenhaDespInput('');
    setNovaSenhaInline('');
    setConfSenhaInline('');
    setErroSenhaPag(null);
    setAlvosPagamentoSenha([r]);
  };

  const handlePagarPendentesLote = () => {
    const pendentes = listaFiltrada.filter(r => r.statusPagamento === 'Pendente' && r.liquidoKz > 0);
    if (pendentes.length === 0) {
      notificar('Não existem salários pendentes com valor líquido maior que zero nesta vista.');
      return;
    }
    setSenhaDespInput('');
    setNovaSenhaInline('');
    setConfSenhaInline('');
    setErroSenhaPag(null);
    setAlvosPagamentoSenha(pendentes);
  };

  const handleConfirmarPagamentoComSenha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alvosPagamentoSenha || alvosPagamentoSenha.length === 0) return;
    setErroSenhaPag(null);

    const temSenha = dbService.escolaTemSenhaDespesas(escola.id);
    const podeGerir = dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id);

    if (!temSenha) {
      if (!podeGerir) {
        setErroSenhaPag('A senha de despesas ainda não foi criada pelo Diretor, Subdiretor Administrativo ou Interino em Configurações.');
        return;
      }
      if (novaSenhaInline.trim().length < 4) {
        setErroSenhaPag('Defina uma senha com pelo menos 4 caracteres.');
        return;
      }
      if (novaSenhaInline !== confSenhaInline) {
        setErroSenhaPag('A confirmação da senha não coincide.');
        return;
      }
      await dbService.definirSenhaDespesasEscola(escola.id, novaSenhaInline.trim(), currentUser);
    } else {
      const senhaValida = await dbService.verificarSenhaDespesasEscola(escola.id, senhaDespInput);
      if (!senhaValida) {
        setErroSenhaPag('Senha de autorização de despesas incorreta. Apenas Diretor, Subdiretor Administrativo ou Interino autorizado podem liberar pagamentos.');
        return;
      }
    }

    executarPagamentoAutorizado(alvosPagamentoSenha);
    setAlvosPagamentoSenha(null);
  };

  const handleEliminar = (id: string) => {
    dbService.eliminarRegistoSalario(id);
    recarregar();
    notificar('Registo salarial removido.');
  };

  const listaFiltrada = useMemo(() => {
    const termo = busca.toLowerCase().trim();
    return registos
      .filter(r => {
        if (abaAtiva === 'gestao' && mesReferencia && r.mesReferencia !== mesReferencia) return false;
        if (filtroStatus !== 'TODOS' && r.statusPagamento !== filtroStatus) return false;
        if (termo) {
          const bate =
            r.funcionarioNome.toLowerCase().includes(termo) ||
            (r.cargo || '').toLowerCase().includes(termo) ||
            (r.numeroRecibo || '').toLowerCase().includes(termo);
          if (!bate) return false;
        }
        return true;
      })
      .sort((a, b) =>
        (a.funcionarioNome || '').trim().localeCompare((b.funcionarioNome || '').trim(), 'pt', { sensitivity: 'base' })
      );
  }, [registos, abaAtiva, mesReferencia, filtroStatus, busca]);

  const totais = useMemo(() => {
    const base = abaAtiva === 'gestao'
      ? registos.filter(r => !mesReferencia || r.mesReferencia === mesReferencia)
      : listaFiltrada;
    const totalLiquido = base.reduce((acc, r) => acc + (r.liquidoKz || 0), 0);
    const totalPago = base.filter(r => r.statusPagamento === 'Pago').reduce((acc, r) => acc + (r.liquidoKz || 0), 0);
    const totalPendente = base.filter(r => r.statusPagamento === 'Pendente').reduce((acc, r) => acc + (r.liquidoKz || 0), 0);
    const pendentesPagaveis = base.filter(r => r.statusPagamento === 'Pendente' && r.liquidoKz > 0).length;
    return {
      totalLiquido,
      totalPago,
      totalPendente,
      pendentesPagaveis,
      qtd: base.length
    };
  }, [registos, listaFiltrada, abaAtiva, mesReferencia]);

  const dadosEvolucaoSalarial = useMemo(() => {
    const fonte = perspetivaGrafico === 'anual' ? dbService.getRegistosSalarios(escola.id) : registos;
    const map = new Map<string, { periodo: string; Base: number; Subsidios: number; Descontos: number; Liquido: number }>();
    fonte.forEach(r => {
      const key = perspetivaGrafico === 'anual'
        ? (r.anoLectivo || r.mesReferencia.slice(0, 4) || String(new Date().getFullYear()))
        : (r.mesReferencia || 'Sem Mês');
      const cur = map.get(key) || { periodo: key, Base: 0, Subsidios: 0, Descontos: 0, Liquido: 0 };
      cur.Base += Number(r.salarioBaseKz || 0);
      cur.Subsidios += Number(r.subsidiosKz || 0);
      cur.Descontos += Number(r.descontosKz || 0);
      cur.Liquido += Number(r.liquidoKz || 0);
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.periodo.localeCompare(b.periodo));
  }, [escola.id, registos, perspetivaGrafico]);

  const dadosPorCargo = useMemo(() => {
    const fonte = abaAtiva === 'gestao'
      ? registos.filter(r => !mesReferencia || r.mesReferencia === mesReferencia)
      : listaFiltrada;
    const map = new Map<string, { cargo: string; Liquido: number; Pago: number; Pendente: number }>();
    fonte.forEach(r => {
      const label = (r.cargo || r.role || 'Outro').trim();
      const cur = map.get(label) || { cargo: label, Liquido: 0, Pago: 0, Pendente: 0 };
      cur.Liquido += Number(r.liquidoKz || 0);
      if (r.statusPagamento === 'Pago') cur.Pago += Number(r.liquidoKz || 0);
      else cur.Pendente += Number(r.liquidoKz || 0);
      map.set(label, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.Liquido - a.Liquido).slice(0, 8);
  }, [registos, listaFiltrada, abaAtiva, mesReferencia]);

  const handleExportarExcel = () => {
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
      {feedback && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-bold shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Cabeçalho */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
            <Wallet className="w-4 h-4" />
            <span>Recursos Humanos & Contabilidade · {escola.nomeOficial} ({escola.anoLectivoActivo})</span>
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white mt-0.5">
            {abaAtiva === 'gestao' ? 'Gestão de Salários & Folha Mensal' : 'Relatório Salarial Consolidado'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Processamento de vencimentos do corpo docente e pessoal administrativo sincronizado com despesas da escola.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAbaAtiva('gestao')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              abaAtiva === 'gestao'
                ? 'bg-blue-700 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            Gestão de Salários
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
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-slate-500">Colaboradores na Folha</span>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{totais.qtd}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-blue-600">Total Líquido Previsto</span>
          <p className="text-2xl font-black text-blue-700 dark:text-blue-400 mt-1 tabular-nums">{totais.totalLiquido.toLocaleString('pt-AO')} Kz</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-emerald-600">Total Pago</span>
          <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">{totais.totalPago.toLocaleString('pt-AO')} Kz</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-amber-600">Pendente de Pagamento</span>
          <p className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1 tabular-nums">{totais.totalPendente.toLocaleString('pt-AO')} Kz</p>
        </div>
      </div>

      {/* Barra de Controlo */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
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

        <div className="flex flex-wrap items-center gap-2">
          {abaAtiva === 'gestao' && (
            <button
              type="button"
              onClick={handleGerarFolhaMes}
              className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Gerar Folha do Mês</span>
            </button>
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
                await downloadElementAsPdf('folha-salarial-imprimivel', `Folha_Salarial_${escola.sigla || 'SGE'}_${mesReferencia}`, {
                  orientation: oriFolha,
                  format: 'a4'
                });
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
              if (el) imprimirElementoDiretamente(el, `Folha_Salarial_${mesReferencia}`, { orientation: oriFolha, format: 'a4' });
            }}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir A4</span>
          </button>
        </div>
      </div>

      {/* Gráficos Salariais (Curva Ondulada & Distribuição por Cargo) */}
      {(abaAtiva === 'relatorio' || mostrarGraficosGestao) && (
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
                      contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '10px', border: '1px solid #334155', fontSize: '11px' }}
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
                      contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '10px', border: '1px solid #334155', fontSize: '11px' }}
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
      {abaAtiva === 'gestao' && !mostrarGraficosGestao && (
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
          <p className="text-sm font-black uppercase">Mapa Oficial de Vencimentos e Folha Salarial ({abaAtiva === 'gestao' ? mesReferencia : escola.anoLectivoActivo})</p>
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
                    Nenhum lançamento salarial encontrado. Clique em &quot;Gerar Folha do Mês&quot; para iniciar a folha de {mesReferencia}.
                  </td>
                </tr>
              ) : (
                listaFiltrada.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-700 dark:text-slate-300">{r.mesReferencia}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900 dark:text-slate-100">{r.funcionarioNome}</div>
                      <div className="text-[10px] text-slate-500">{r.cargo}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{r.salarioBaseKz.toLocaleString('pt-AO')} Kz</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">+{r.subsidiosKz.toLocaleString('pt-AO')} Kz</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-rose-700 dark:text-rose-400">-{r.descontosKz.toLocaleString('pt-AO')} Kz</td>
                    <td className="py-2.5 px-3 text-right font-black tabular-nums text-blue-700 dark:text-blue-400">{r.liquidoKz.toLocaleString('pt-AO')} Kz</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        r.statusPagamento === 'Pago'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {r.statusPagamento}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right no-print whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAbrirEdicao(r)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 cursor-pointer"
                          title="Editar valores do salário"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {r.statusPagamento === 'Pendente' ? (
                          <button
                            type="button"
                            onClick={() => handleMarcarPago(r)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>Pagar</span>
                          </button>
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
                        <button
                          type="button"
                          onClick={() => handleEliminar(r.id)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          title="Eliminar lançamento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="hidden print:block text-center font-bold pt-4 text-xs">
          {localidadeData}
        </div>
      </div>

      {/* Modal de Edição */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Processamento Salarial</h3>
                <p className="text-xs text-slate-500">{editModal.funcionarioNome} · {editModal.mesReferencia}</p>
              </div>
              <button type="button" onClick={() => setEditModal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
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
                <button type="button" onClick={() => setEditModal(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer">
                  Cancelar
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer">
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
              <button type="button" onClick={() => setReciboSalario(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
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
                <p className="text-[10px] font-mono font-bold text-blue-800">Recibo N.º {reciboSalario.numeroRecibo || reciboSalario.id}</p>
              </div>

              <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-1">
                <div className="flex justify-between"><span>Colaborador:</span><strong>{reciboSalario.funcionarioNome}</strong></div>
                <div className="flex justify-between"><span>Cargo:</span><strong>{reciboSalario.cargo}</strong></div>
                <div className="flex justify-between"><span>Mês de Referência:</span><strong>{reciboSalario.mesReferencia}</strong></div>
                <div className="flex justify-between"><span>Salário Base:</span><span>{reciboSalario.salarioBaseKz.toLocaleString('pt-AO')} Kz</span></div>
                <div className="flex justify-between"><span>Subsídios:</span><span className="text-emerald-700">+{reciboSalario.subsidiosKz.toLocaleString('pt-AO')} Kz</span></div>
                <div className="flex justify-between"><span>Descontos:</span><span className="text-rose-700">-{reciboSalario.descontosKz.toLocaleString('pt-AO')} Kz</span></div>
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
              <button type="button" onClick={() => setReciboSalario(null)} className="px-4 py-2 bg-slate-100 rounded-lg text-xs font-bold cursor-pointer">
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
                  if (el) imprimirElementoDiretamente(el, `Recibo_Salario_${reciboSalario.funcionarioNome}`, { orientation: oriRec, format: 'a4' });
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

      {/* Modal de Senha de Autorização para Débito Salarial */}
      {alvosPagamentoSenha && alvosPagamentoSenha.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-amber-300 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-amber-700">
                <ShieldCheck className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Autorizar Pagamento Salarial</h3>
                  <p className="text-[11px] text-slate-500">
                    {alvosPagamentoSenha.length === 1
                      ? `${alvosPagamentoSenha[0].funcionarioNome} · ${alvosPagamentoSenha[0].liquidoKz.toLocaleString('pt-AO')} Kz`
                      : `${alvosPagamentoSenha.length} colaboradores · Total ${alvosPagamentoSenha.reduce((s, i) => s + i.liquidoKz, 0).toLocaleString('pt-AO')} Kz`}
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

            <form onSubmit={handleConfirmarPagamentoComSenha} className="space-y-3 text-xs">
              {erroSenhaPag && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-bold">
                  {erroSenhaPag}
                </div>
              )}

              {dbService.escolaTemSenhaDespesas(escola.id) ? (
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Senha de Despesas dos Fundos *</span>
                  </label>
                  <input
                    type="password"
                    required
                    value={senhaDespInput}
                    onChange={(e) => setSenhaDespInput(e.target.value)}
                    placeholder="Introduza a senha (Diretor / Sub. Adm / Interino)"
                    className="w-full p-2.5 border border-amber-300 rounded-xl bg-amber-50/40 dark:bg-slate-800 font-bold"
                  />
                </div>
              ) : dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id) ? (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900">
                    <KeyRound className="w-4 h-4 text-amber-700" />
                    <span>Criar Senha de Despesas (1.ª Vez)</span>
                  </div>
                  <p className="text-[11px] text-amber-800">
                    Defina uma senha de autorização para movimentação de fundos (salários e despesas):
                  </p>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={novaSenhaInline}
                    onChange={(e) => setNovaSenhaInline(e.target.value)}
                    placeholder="Nova senha (mín. 4 caracteres)"
                    className="w-full p-2 border border-amber-300 rounded-lg bg-white font-bold"
                  />
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={confSenhaInline}
                    onChange={(e) => setConfSenhaInline(e.target.value)}
                    placeholder="Confirmar senha"
                    className="w-full p-2 border border-amber-300 rounded-lg bg-white font-bold"
                  />
                </div>
              ) : (
                <p className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 font-bold">
                  A senha de autorização de despesas ainda não foi definida pelo Diretor Geral, Subdiretor Administrativo ou Interino em Configurações.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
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
          </div>
        </div>
      )}
    </div>
  );
};
