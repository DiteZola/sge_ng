import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  DollarSign,
  Download,
  Edit2,
  FileCheck2,
  FileText,
  GraduationCap,
  IdCard,
  MapPin,
  Phone,
  Printer,
  Receipt,
  ShieldCheck,
  Truck,
  User,
  Users,
  X,
  Zap,
  Archive,
  ArchiveRestore,
  Trash2
} from 'lucide-react';
import {
  Aluno,
  ConfiguracaoFinanceiraEscola,
  Escola,
  Funcionario,
  ItemEmolumentoConfig,
  PresencaAlunoItem,
  TransacaoFinanceira,
  Turma
} from '../types';
import { dbService } from '../services/storage';
import {
  filtrarDisciplinasDaClasse,
  getCursoDaTurma,
  isEnsinoPrimario,
  isSegundoCiclo,
  normalizarClasse
} from '../services/academicHierarchyService';
import { obterInformacaoEscala } from '../services/macEngine';
import { formatarDataAngolana, formatarDataHoraAngolana } from '../utils/dateFormat';
import { downloadElementAsPdf, imprimirElementoDiretamente } from '../utils/pdfGenerator';
import { OfficialQrCode, gerarPayloadQrDocumento } from '../utils/qrCodeUtils';
import { obterNomeDiretorGeral, obterTituloDiretorSimples } from '../utils/directorHelper';
import { InsigniaAngola } from '../constants/insignia';
import { resolverOrientacaoPdfDocumento } from '../utils/documentTemplateResolver';
import { StudentEnrollmentFormPdfModal } from './StudentEnrollmentFormPdfModal';

export interface StudentProfile360ViewProps {
  escola: Escola;
  aluno: Aluno;
  turmas: Turma[];
  currentUser?: Funcionario;
  podeVerDocIdentAluno?: boolean;
  podeVerContactoAluno?: boolean;
  podeVerPropinaAluno?: boolean;
  onVoltar: () => void;
  onSalvarAluno: (aluno: Aluno) => void;
  onEditar?: (aluno: Aluno) => void;
  onExcluir?: (aluno: Aluno) => void;
  onAbrirHistorico?: (aluno: Aluno) => void;
  onAbrirCartao?: (aluno: Aluno) => void;
  onIrParaFinanceiro?: (subTab: 'pagamentos' | 'cobranca_rapida', alunoId?: string) => void;
  onIrParaNotas?: () => void;
  onIrParaDocumentos?: (docTab: 'boletins' | 'declaracoes' | 'passes_escolares') => void;
}

export const StudentProfile360View: React.FC<StudentProfile360ViewProps> = ({
  escola,
  aluno,
  turmas,
  currentUser,
  podeVerContactoAluno = true,
  podeVerPropinaAluno = true,
  onVoltar,
  onSalvarAluno,
  onEditar,
  onExcluir,
  onAbrirHistorico,
  onAbrirCartao,
  onIrParaFinanceiro,
  onIrParaNotas,
  onIrParaDocumentos
}) => {
  const turma = useMemo(
    () => turmas.find(t => t.id === aluno.turmaId),
    [turmas, aluno.turmaId]
  );
  const classeAluno = normalizarClasse(turma?.classe || aluno.classeId || '');
  const cursoAluno = isSegundoCiclo(classeAluno)
    ? (aluno.curso || getCursoDaTurma(turma) || 'Ciências Físicas e Biológicas (PUNIV)')
    : '';
  const escalaInfo = obterInformacaoEscala(classeAluno);
  const isPrimario = isEnsinoPrimario(classeAluno);

  const [taxaTransporteInput, setTaxaTransporteInput] = useState<string>(
    String(aluno.taxaTransporteKz ?? 0)
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [modalDoc, setModalDoc] = useState<
    null | 'cartao_prova' | 'cert_comportamento' | 'guia_transferencia' | 'extrato_financeiro'
  >(null);
  const [showFichaMatriculaPdf, setShowFichaMatriculaPdf] = useState(false);

  useEffect(() => {
    setTaxaTransporteInput(String(aluno.taxaTransporteKz ?? 0));
  }, [aluno.id, aluno.taxaTransporteKz]);

  const notificar = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  // Disciplinas reais atribuídas à classe/curso do estudante
  const disciplinasAtribuidas = useMemo(() => {
    const todas = dbService.getDisciplinas(escola.id, escola.anoLectivoActivo);
    const filtradas = filtrarDisciplinasDaClasse(todas, classeAluno, cursoAluno);
    return filtradas.map((d, idx) => ({
      id: d.id,
      ordem: idx + 1,
      nome: d.nome,
      codigo: d.codigo || d.nome.slice(0, 3).toUpperCase(),
      macMax: escalaInfo.escalaMaxima,
      provaMax: escalaInfo.escalaMaxima,
      totalMax: escalaInfo.escalaMaxima,
      stream: isSegundoCiclo(classeAluno) ? (cursoAluno || 'IIº Ciclo') : (isPrimario ? 'Ensino Primário' : 'Iº Ciclo')
    }));
  }, [escola.id, escola.anoLectivoActivo, classeAluno, cursoAluno, isPrimario, escalaInfo.escalaMaxima]);

  // Transacções financeiras e resumo por rubrica
  const transacoesAluno = useMemo(() => {
    const todas = dbService.getTransacoesFinanceiras(escola.id, escola.anoLectivoActivo);
    return todas.filter(t => t.alunoId === aluno.id && t.status !== 'Anulado');
  }, [escola.id, escola.anoLectivoActivo, aluno.id]);

  const resumoFinanceiro = useMemo(() => {
    const cfg: ConfiguracaoFinanceiraEscola = dbService.getConfiguracaoFinanceira(escola.id);
    const emolumentosCustom: ItemEmolumentoConfig[] = dbService.getEmolumentosPersonalizados(escola.id);
    const mesesAtivos = (cfg.mesesPropinasAtivos && cfg.mesesPropinasAtivos.length > 0)
      ? cfg.mesesPropinasAtivos
      : ['Setembro', 'Outubro', 'Novembro', 'Dezembro', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho'];

    const propinaUnit = cfg.propinasPorClasse?.[classeAluno] ?? cfg.propinasPorClasse?.[aluno.classeId] ?? 0;

    interface LinhaRubrica {
      id: string;
      nome: string;
      ano: string;
      totalPrevisto: number;
      totalPago: number;
      pendente: number;
    }

    const linhas: LinhaRubrica[] = [];

    if (propinaUnit > 0) {
      const previstoProp = Math.round(propinaUnit * mesesAtivos.length * 100) / 100;
      const pagoProp = transacoesAluno
        .filter(t => t.status === 'Confirmado' && (t.tipo === 'Propina Mensal' || t.tipo.toLowerCase().includes('propina')))
        .reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0);
      linhas.push({
        id: 'propina-anual',
        nome: `Propinas (${mesesAtivos.length} meses × ${propinaUnit.toLocaleString('pt-AO')} Kz)`,
        ano: escola.anoLectivoActivo || '',
        totalPrevisto: previstoProp,
        totalPago: Math.round(pagoProp * 100) / 100,
        pendente: Math.max(0, previstoProp - pagoProp)
      });
    }

    const fixos: Array<{ id: string; nome: string; valor: number }> = [
      { id: 'matricula', nome: 'Taxa de Matrícula / Confirmação', valor: cfg.taxaMatricula || cfg.taxaConfirmacao || 0 },
      { id: 'cartao', nome: 'Cartão de Estudante', valor: cfg.taxaCartaoEstudante || 0 }
    ];

    fixos.forEach(fx => {
      if (fx.valor > 0) {
        const pagoFx = transacoesAluno
          .filter(t =>
            t.status === 'Confirmado' &&
            (t.tipo.toLowerCase().includes('matríc') || t.tipo.toLowerCase().includes('confirm')
              ? fx.id === 'matricula'
              : t.tipo.toLowerCase().includes('cart'))
          )
          .reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0);
        linhas.push({
          id: fx.id,
          nome: fx.nome,
          ano: escola.anoLectivoActivo || '',
          totalPrevisto: fx.valor,
          totalPago: Math.round(pagoFx * 100) / 100,
          pendente: Math.max(0, fx.valor - pagoFx)
        });
      }
    });

    emolumentosCustom
      .filter(em => em.ativo && em.obrigatorio)
      .forEach(em => {
        const classesList = em.classesAbrangidas || ['Todas'];
        const aplica = classesList.includes('Todas') || classesList.some(c => normalizarClasse(c) === classeAluno);
        if (!aplica) return;
        const unit = em.valoresPorClasse?.[classeAluno] ?? em.valorPadraoKz ?? 0;
        const previstoEm = em.periodicidade === 'Mensal' ? unit * mesesAtivos.length : unit;
        if (previstoEm <= 0) return;
        const pagoEm = transacoesAluno
          .filter(t => t.status === 'Confirmado' && (t.emolumentoId === em.id || t.tipo.trim().toLowerCase() === em.nome.trim().toLowerCase()))
          .reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0);
        linhas.push({
          id: em.id,
          nome: em.nome,
          ano: escola.anoLectivoActivo || '',
          totalPrevisto: Math.round(previstoEm * 100) / 100,
          totalPago: Math.round(pagoEm * 100) / 100,
          pendente: Math.max(0, previstoEm - pagoEm)
        });
      });

    // Taxa de Transporte Escolar (editável nesta ficha)
    const transpVal = Math.max(0, Number(aluno.taxaTransporteKz || 0));
    if (transpVal > 0) {
      const pagoTransp = transacoesAluno
        .filter(t => t.status === 'Confirmado' && (t.emolumentoId === 'emol-transporte-escolar' || t.tipo.toLowerCase().includes('transporte')))
        .reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0);
      linhas.push({
        id: 'transporte',
        nome: 'Taxa de Transporte Escolar',
        ano: escola.anoLectivoActivo || '',
        totalPrevisto: transpVal,
        totalPago: Math.round(pagoTransp * 100) / 100,
        pendente: Math.max(0, transpVal - pagoTransp)
      });
    }

    // Faltas Injustificadas
    const presencasTodos: PresencaAlunoItem[] = dbService.obterPresencasAlunos(
      aluno.turmaId,
      undefined,
      escola.id,
      escola.anoLectivoActivo
    );
    const faltasInjust = presencasTodos.filter(
      p => p.alunoId === aluno.id && p.estado === 'Falta_Injustificada'
    ).length;
    const cfgFaltas = cfg.taxasFaltaInjustificada;
    if (cfgFaltas?.ativo && faltasInjust > 0) {
      const nivel: 'Primario' | 'ICiclo' | 'IICiclo' = isPrimario ? 'Primario' : (isSegundoCiclo(classeAluno) ? 'IICiclo' : 'ICiclo');
      const unitFalta = Number(cfgFaltas.porClasse?.[classeAluno] ?? cfgFaltas.porNivel?.[nivel] ?? cfgFaltas.valorPadraoKz ?? 0);
      if (unitFalta > 0) {
        const previstoFaltas = Math.round(faltasInjust * unitFalta * 100) / 100;
        const pagoFaltas = transacoesAluno
          .filter(t => t.status === 'Confirmado' && (t.emolumentoId === 'emol-falta-injustificada' || t.tipo.toLowerCase().includes('falta injustificada')))
          .reduce((acc, t) => acc + (t.valorTotalKz || t.valorKz || 0), 0);
        linhas.push({
          id: 'faltas-injustificadas',
          nome: `Taxa por Faltas Injustificadas (${faltasInjust})`,
          ano: escola.anoLectivoActivo || '',
          totalPrevisto: previstoFaltas,
          totalPago: Math.round(pagoFaltas * 100) / 100,
          pendente: Math.max(0, previstoFaltas - pagoFaltas)
        });
      }
    }

    const totalTaxas = linhas.reduce((acc, l) => acc + l.totalPrevisto, 0);
    const totalPago = linhas.reduce((acc, l) => acc + l.totalPago, 0);
    const totalPendente = aluno.propinaStatus === 'Isento' ? 0 : Math.max(0, totalTaxas - totalPago);

    return {
      linhas,
      totalTaxas: Math.round(totalTaxas * 100) / 100,
      totalPago: Math.round(totalPago * 100) / 100,
      totalPendente: Math.round(totalPendente * 100) / 100
    };
  }, [escola, aluno, classeAluno, isPrimario, transacoesAluno]);

  // Resumo de Assiduidade
  const assiduidadeResumo = useMemo(() => {
    const lista = dbService
      .obterPresencasAlunos(aluno.turmaId, undefined, escola.id, escola.anoLectivoActivo)
      .filter(p => p.alunoId === aluno.id);
    const presentes = lista.filter(p => p.estado === 'Presente').length;
    const justificadas = lista.filter(p => p.estado === 'Falta_Justificada').length;
    const injustificadas = lista.filter(p => p.estado === 'Falta_Injustificada').length;
    const total = lista.length;
    const pct = total > 0 ? Math.round(((presentes + justificadas) / total) * 100) : 100;
    return {
      total,
      presentes,
      justificadas,
      injustificadas,
      pct,
      ultimos: lista.slice(0, 6)
    };
  }, [escola.id, escola.anoLectivoActivo, aluno.id, aluno.turmaId]);

  const handleAtualizarTransporte = () => {
    const valorNum = Math.max(0, Number(String(taxaTransporteInput).replace(',', '.')) || 0);
    const atualizado: Aluno = {
      ...aluno,
      taxaTransporteKz: Math.round(valorNum * 100) / 100,
      atualizadoEm: new Date().toISOString()
    };
    onSalvarAluno(atualizado);
    notificar(`Taxa de transporte atualizada para ${atualizado.taxaTransporteKz?.toLocaleString('pt-AO')} Kz e sincronizada com o módulo financeiro.`);
  };

  const handleAlternarArquivo = () => {
    const jaArquivado = aluno.estadoArquivo === 'Arquivado';
    const atualizado: Aluno = {
      ...aluno,
      estadoArquivo: jaArquivado ? 'Ativo' : 'Arquivado',
      dataConclusaoOuSaida: jaArquivado ? undefined : new Date().toISOString().split('T')[0],
      atualizadoEm: new Date().toISOString()
    };
    onSalvarAluno(atualizado);
    notificar(
      jaArquivado
        ? 'Estudante restaurado ao arquivo ativo do ano letivo.'
        : 'Estudante arquivado no Arquivo de Finalistas / Saídas com sucesso.'
    );
  };

  const configSistema = dbService.getConfiguracaoSistema();
  const localidadeData = `${escola.municipio || escola.provincia || 'Luanda'}, ${formatarDataAngolana(new Date(), 'extenso')}`;
  const nomeDiretor = obterNomeDiretorGeral(escola);
  const tituloDiretor = obterTituloDiretorSimples(escola);

  return (
    <div className="space-y-5 pb-12">
      {/* Feedback Banner */}
      {feedback && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-bold shadow-xs">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Barra Superior: Título + Ano Lectivo + Voltar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div>
          <h2 className="text-xl font-black text-slate-950 dark:text-white tracking-tight">
            Perfil do Estudante (Ficha 360°)
          </h2>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Matrícula: {aluno.codigoMatricula} · Processo: {aluno.numeroProcesso || aluno.codigoMatricula}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200">
            <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{escola.anoLectivoActivo || aluno.anoLectivo || 'Ano Atual'}</span>
          </div>

          <button
            type="button"
            onClick={onVoltar}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar</span>
          </button>
        </div>
      </div>

      {/* 9 Ações Rápidas no Topo */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setModalDoc('guia_transferencia')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 text-xs font-bold cursor-pointer transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Transferência (TC)</span>
          </button>

          <button
            type="button"
            onClick={() => setModalDoc('cert_comportamento')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-300 hover:bg-purple-100 text-xs font-bold cursor-pointer transition-colors"
          >
            <Award className="w-3.5 h-3.5" />
            <span>Cert. Comportamento</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onAbrirCartao) onAbrirCartao(aluno);
              else if (onIrParaDocumentos) onIrParaDocumentos('passes_escolares');
              else setModalDoc('cartao_prova');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-bold cursor-pointer transition-colors"
          >
            <IdCard className="w-3.5 h-3.5" />
            <span>Cartão / Passe</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onIrParaDocumentos) onIrParaDocumentos('boletins');
              else if (onAbrirHistorico) onAbrirHistorico(aluno);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 text-xs font-bold cursor-pointer transition-colors"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Boletim</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFichaMatriculaPdf(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100 text-xs font-bold cursor-pointer transition-colors"
            title="Baixar Ficha Oficial de Matrícula ou Confirmação de Matrícula em PDF com assinaturas"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ficha Matrícula / Confirmação</span>
          </button>

          <button
            type="button"
            onClick={() => setModalDoc('cartao_prova')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 hover:bg-blue-100 text-xs font-bold cursor-pointer transition-colors"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Cartão de Prova</span>
          </button>

          <button
            type="button"
            onClick={() => setModalDoc('extrato_financeiro')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300 hover:bg-orange-100 text-xs font-bold cursor-pointer transition-colors"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Comprovativo Financeiro</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onIrParaFinanceiro) onIrParaFinanceiro('cobranca_rapida', aluno.id);
              else setModalDoc('extrato_financeiro');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 text-xs font-bold cursor-pointer transition-colors"
          >
            <Zap className="w-3.5 h-3.5 text-emerald-600" />
            <span>Cobrança Rápida</span>
          </button>

          {onEditar && (
            <button
              type="button"
              onClick={() => onEditar(aluno)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 text-xs font-bold cursor-pointer transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Editar</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleAlternarArquivo}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 hover:bg-rose-100 text-xs font-bold cursor-pointer transition-colors"
          >
            {aluno.estadoArquivo === 'Arquivado' ? (
              <>
                <ArchiveRestore className="w-3.5 h-3.5" />
                <span>Restaurar do Arquivo</span>
              </>
            ) : (
              <>
                <Archive className="w-3.5 h-3.5" />
                <span>Arquivar</span>
              </>
            )}
          </button>

          {onExcluir && (
            <button
              type="button"
              onClick={() => onExcluir(aluno)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100 text-xs font-bold cursor-pointer transition-colors"
              title="Eliminar registo deste estudante feito por engano"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Eliminar Registo</span>
            </button>
          )}
        </div>
      </div>

      {/* Área Principal em 2 Colunas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Coluna Esquerda: Identidade + Dados + Taxa de Transporte */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4">
          <div className="flex items-start gap-4">
            {aluno.fotoUrl && aluno.fotoUrl.trim() !== '' ? (
              <img
                src={aluno.fotoUrl}
                alt={aluno.nomeCompleto}
                className="h-24 w-24 rounded-xl object-cover border-2 border-blue-600 shadow-xs shrink-0"
              />
            ) : (
              <div className="h-24 w-24 rounded-xl bg-blue-50 dark:bg-blue-950/60 border-2 border-blue-600 flex items-center justify-center font-black text-blue-800 dark:text-blue-200 text-xl shrink-0">
                {aluno.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()}
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1.5">
              <h3 className="text-lg font-black text-slate-950 dark:text-white uppercase leading-tight">
                {aluno.nomeCompleto}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  {classeAluno} Classe {turma ? `· ${turma.nome}` : ''}
                </span>
                <span className={`px-2 py-0.5 rounded-md border ${
                  aluno.estado === 'Ativo'
                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                }`}>
                  {aluno.estadoArquivo && aluno.estadoArquivo !== 'Ativo' ? `${aluno.estado} (${aluno.estadoArquivo})` : aluno.estado}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {aluno.genero === 'F' ? 'Feminino' : 'Masculino'}
                </span>
                {cursoAluno && (
                  <span className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                    {cursoAluno}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Nº Matrícula:</span>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{aluno.codigoMatricula}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Pai:</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">{aluno.nomePai || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Mãe:</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">{aluno.nomeMae || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Data de Nascimento:</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">{formatarDataAngolana(aluno.dataNascimento, 'curto', '—')}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1">
                <Phone className="w-3 h-3" /> Contacto Encarregado:
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {podeVerContactoAluno ? (aluno.telefoneEncarregado || aluno.telefone || '—') : '*** Protegido ***'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Email:</span>
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{aluno.encarregadoEmail || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Disciplinas ({disciplinasAtribuidas.length}):</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 text-right line-clamp-2 max-w-[65%]">
                {disciplinasAtribuidas.map(d => d.nome).join(', ') || 'Sem disciplinas atribuídas'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1">
                <MapPin className="w-3 h-3" /> Endereço:
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                {aluno.endereco || `${aluno.municipioNascimento || 'Luanda'}, ${aluno.provinciaOrigem || 'Luanda'}`}
              </span>
            </div>
          </div>

          {/* Bloco Taxa de Transporte (Kz) */}
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
              <Truck className="w-4 h-4 text-amber-600" />
              <span>Taxa de Transporte Escolar (Anual):</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-2 text-xs font-bold text-slate-500">Kz</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={taxaTransporteInput}
                  onChange={(e) => setTaxaTransporteInput(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-amber-300 dark:border-amber-700 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                type="button"
                onClick={handleAtualizarTransporte}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors shrink-0"
              >
                Atualizar
              </button>
            </div>
            <p className="text-[10px] text-amber-800 dark:text-amber-300">
              Total anual — entra automaticamente no cálculo de dívidas financeiras do estudante.
            </p>
          </div>
        </div>

        {/* Coluna Direita: Resumo Financeiro + Detalhe por Rubrica */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">Resumo Financeiro</h3>
              </div>
              <div className="flex items-center gap-2">
                {onIrParaFinanceiro && (
                  <button
                    type="button"
                    onClick={() => onIrParaFinanceiro('cobranca_rapida', aluno.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Cobrança Rápida</span>
                  </button>
                )}
                {onIrParaFinanceiro && (
                  <button
                    type="button"
                    onClick={() => onIrParaFinanceiro('pagamentos', aluno.id)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title="Abrir histórico completo de pagamentos"
                  >
                    <Receipt className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {!podeVerPropinaAluno ? (
              <div className="p-6 text-center bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                Dados financeiros protegidos pelo controlo de visibilidade do perfil atual.
              </div>
            ) : (
              <>
                {/* 3 KPIs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-center">
                    <span className="text-lg font-black text-blue-700 dark:text-blue-300 tabular-nums block">
                      {resumoFinanceiro.totalTaxas.toLocaleString('pt-AO')} Kz
                    </span>
                    <span className="text-[10px] font-black uppercase text-slate-600 dark:text-slate-400">Total Taxas</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center">
                    <span className="text-lg font-black text-emerald-700 dark:text-emerald-300 tabular-nums block">
                      {resumoFinanceiro.totalPago.toLocaleString('pt-AO')} Kz
                    </span>
                    <span className="text-[10px] font-black uppercase text-slate-600 dark:text-slate-400">Pago</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-center">
                    <span className="text-lg font-black text-rose-700 dark:text-rose-300 tabular-nums block">
                      {resumoFinanceiro.totalPendente.toLocaleString('pt-AO')} Kz
                    </span>
                    <span className="text-[10px] font-black uppercase text-slate-600 dark:text-slate-400">
                      {aluno.propinaStatus === 'Isento' ? 'Isento' : 'Pendente'}
                    </span>
                  </div>
                </div>

                {/* Detalhe por Rubrica */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                    Detalhe por Rubrica
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px] border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2.5 px-3">Rubrica</th>
                          <th className="py-2.5 px-3">Ano</th>
                          <th className="py-2.5 px-3 text-right">Total</th>
                          <th className="py-2.5 px-3 text-right">Pago</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {resumoFinanceiro.linhas.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-6 text-center text-slate-500">
                              Nenhuma rubrica configurada para esta classe.
                            </td>
                          </tr>
                        ) : (
                          resumoFinanceiro.linhas.map(l => (
                            <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                              <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">{l.nome}</td>
                              <td className="py-2.5 px-3">
                                <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold text-[10px]">
                                  {l.ano}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold tabular-nums text-slate-800 dark:text-slate-200">
                                {l.totalPrevisto.toLocaleString('pt-AO')} Kz
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                {l.totalPago.toLocaleString('pt-AO')} Kz
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Disciplinas Atribuídas */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-purple-600" />
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Disciplinas Atribuídas ({disciplinasAtribuidas.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalDoc('cartao_prova')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Cartão de Prova</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (onIrParaDocumentos) onIrParaDocumentos('boletins');
                else if (onAbrirHistorico) onAbrirHistorico(aluno);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Boletim</span>
            </button>
            {onIrParaNotas && (
              <button
                type="button"
                onClick={onIrParaNotas}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Lançar Notas</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px] border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 w-12">#</th>
                <th className="py-2.5 px-3">Disciplina</th>
                <th className="py-2.5 px-3">Código</th>
                <th className="py-2.5 px-3 text-center">Máx. MAC</th>
                <th className="py-2.5 px-3 text-center">Máx. Prova</th>
                <th className="py-2.5 px-3 text-center">Escala Final</th>
                <th className="py-2.5 px-3 text-right">Nível / Curso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {disciplinasAtribuidas.map(d => (
                <tr key={d.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-3 text-slate-500 font-mono">{d.ordem}</td>
                  <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100">{d.nome}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400">{d.codigo}</td>
                  <td className="py-2.5 px-3 text-center font-bold tabular-nums">{d.macMax}</td>
                  <td className="py-2.5 px-3 text-center font-bold tabular-nums">{d.provaMax}</td>
                  <td className="py-2.5 px-3 text-center font-black tabular-nums text-blue-700 dark:text-blue-400">{d.totalMax}</td>
                  <td className="py-2.5 px-3 text-right">
                    <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[10px] font-bold">
                      {d.stream}
                    </span>
                  </td>
                </tr>
              ))}
              {disciplinasAtribuidas.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    Nenhuma disciplina encontrada para {classeAluno} {cursoAluno ? `(${cursoAluno})` : ''}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transacções Financeiras */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-blue-600" />
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Transacções Financeiras ({transacoesAluno.length})
            </h3>
          </div>
          {onIrParaFinanceiro && (
            <button
              type="button"
              onClick={() => onIrParaFinanceiro('cobranca_rapida', aluno.id)}
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Registar Novo Recebimento →
            </button>
          )}
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px] border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3">Recibo Nº</th>
                <th className="py-2.5 px-3">Rubrica</th>
                <th className="py-2.5 px-3">Mês</th>
                <th className="py-2.5 px-3 text-right">Previsto</th>
                <th className="py-2.5 px-3 text-right">Pago</th>
                <th className="py-2.5 px-3 text-right">Saldo</th>
                <th className="py-2.5 px-3">Data</th>
                <th className="py-2.5 px-3">Modo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {transacoesAluno.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    Sem transacções registadas neste ano letivo.
                  </td>
                </tr>
              ) : (
                transacoesAluno.map(t => (
                  <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400">{t.numeroRecibo}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">{t.tipo}</td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{t.mesReferencia || '—'}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{(t.valorPrevistoKz || t.valorTotalKz).toLocaleString('pt-AO')} Kz</td>
                    <td className="py-2.5 px-3 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{t.valorTotalKz.toLocaleString('pt-AO')} Kz</td>
                    <td className="py-2.5 px-3 text-right font-bold tabular-nums text-rose-700 dark:text-rose-400">{(t.saldoDevedorRestanteKz || 0).toLocaleString('pt-AO')} Kz</td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{formatarDataHoraAngolana(t.dataHora)}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                        {t.metodoPagamento}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Resumo de Assiduidade */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h3 className="text-base font-black text-slate-900 dark:text-white">Resumo de Assiduidade</h3>
          </div>
          <span className="text-xs font-black text-emerald-700 dark:text-emerald-400">
            Assiduidade: {assiduidadeResumo.pct}%
          </span>
        </div>

        {assiduidadeResumo.total === 0 ? (
          <p className="text-xs text-slate-500 py-2">Sem registo de assiduidade neste ano letivo.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Aulas Registadas</span>
              <span className="text-lg font-black text-slate-900 dark:text-white tabular-nums">{assiduidadeResumo.total}</span>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
              <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300 block">Presenças</span>
              <span className="text-lg font-black text-emerald-800 dark:text-emerald-200 tabular-nums">{assiduidadeResumo.presentes}</span>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
              <span className="text-[10px] font-bold uppercase text-blue-700 dark:text-blue-300 block">Faltas Justificadas</span>
              <span className="text-lg font-black text-blue-800 dark:text-blue-200 tabular-nums">{assiduidadeResumo.justificadas}</span>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
              <span className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300 block">Faltas Injustificadas</span>
              <span className="text-lg font-black text-rose-800 dark:text-rose-200 tabular-nums">{assiduidadeResumo.injustificadas}</span>
            </div>
          </div>
        )}
      </div>

      {/* Modal de Impressão para Documentos da Ficha 360° */}
      {modalDoc && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-6 max-h-[92vh] overflow-y-auto text-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 no-print">
              <h3 className="text-sm font-black text-slate-900">
                {modalDoc === 'cartao_prova' && 'Cartão de Prova Oficial do Estudante'}
                {modalDoc === 'cert_comportamento' && 'Certificado de Comportamento'}
                {modalDoc === 'guia_transferencia' && 'Guia de Transferência Escolar'}
                {modalDoc === 'extrato_financeiro' && 'Comprovativo & Extrato Financeiro do Estudante'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const docTipo = modalDoc === 'guia_transferencia' ? 'guia_transferencia' : modalDoc === 'extrato_financeiro' ? 'recibo_pagamento' : 'declaracao_matricula';
                    const ori = resolverOrientacaoPdfDocumento(
                      dbService.getConfiguracaoDocumentoPorTipo(escola.id, docTipo),
                      'portrait'
                    );
                    downloadElementAsPdf('doc-360-print', `${modalDoc}_${aluno.codigoMatricula}`, {
                      orientation: ori,
                      format: 'a4'
                    });
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('doc-360-print');
                    const docTipo = modalDoc === 'guia_transferencia' ? 'guia_transferencia' : modalDoc === 'extrato_financeiro' ? 'recibo_pagamento' : 'declaracao_matricula';
                    const ori = resolverOrientacaoPdfDocumento(
                      dbService.getConfiguracaoDocumentoPorTipo(escola.id, docTipo),
                      'portrait'
                    );
                    if (el) imprimirElementoDiretamente(el, `${modalDoc}_${aluno.codigoMatricula}`, { orientation: ori, format: 'a4' });
                  }}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalDoc(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div id="doc-360-print" className="p-6 bg-white border border-slate-300 rounded-xl space-y-5 text-xs">
              <div className="text-center space-y-1 border-b border-slate-300 pb-4">
                <div className="flex justify-center mb-1">
                  {configSistema.insigniaNacionalUrl ? (
                    <img src={configSistema.insigniaNacionalUrl} alt="Insígnia" className="h-12 w-12 object-contain" />
                  ) : (
                    <InsigniaAngola size={48} />
                  )}
                </div>
                <p className="text-[11px] font-black uppercase tracking-widest">República de Angola</p>
                <p className="text-[11px] font-bold uppercase text-slate-700">Ministério da Educação · {escola.nomeOficial}</p>
                <h4 className="text-base font-black uppercase text-blue-900 pt-1">
                  {modalDoc === 'cartao_prova' && 'Cartão de Admissão a Provas'}
                  {modalDoc === 'cert_comportamento' && 'Certificado de Comportamento Escolar'}
                  {modalDoc === 'guia_transferencia' && 'Guia de Transferência de Estudante'}
                  {modalDoc === 'extrato_financeiro' && 'Extrato Financeiro Individual'}
                </h4>
              </div>

              <div className="flex items-start justify-between gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="space-y-1">
                  <p><strong>Nome Completo:</strong> {aluno.nomeCompleto}</p>
                  <p><strong>Nº de Matrícula:</strong> {aluno.codigoMatricula} · <strong>Processo:</strong> {aluno.numeroProcesso || aluno.codigoMatricula}</p>
                  <p><strong>Classe:</strong> {classeAluno} · <strong>Turma:</strong> {turma?.nome || '—'} · <strong>Turno:</strong> {turma?.turno || aluno.periodo || 'Manhã'}</p>
                  {cursoAluno && <p><strong>Curso:</strong> {cursoAluno}</p>}
                  <p><strong>Ano Letivo:</strong> {escola.anoLectivoActivo}</p>
                </div>
                {aluno.fotoUrl && (
                  <img src={aluno.fotoUrl} alt={aluno.nomeCompleto} className="h-20 w-20 rounded-lg object-cover border border-slate-300 shrink-0" />
                )}
              </div>

              {modalDoc === 'cartao_prova' && (
                <div className="space-y-3">
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-300 p-2 text-left">Nº</th>
                        <th className="border border-slate-300 p-2 text-left">Disciplina Autorizada</th>
                        <th className="border border-slate-300 p-2 text-center">Código</th>
                        <th className="border border-slate-300 p-2 text-center">Rubrica do Vigilante</th>
                      </tr>
                    </thead>
                    <tbody>
                      {disciplinasAtribuidas.map(d => (
                        <tr key={`cp-${d.id}`}>
                          <td className="border border-slate-300 p-2">{d.ordem}</td>
                          <td className="border border-slate-300 p-2 font-bold">{d.nome}</td>
                          <td className="border border-slate-300 p-2 text-center font-mono">{d.codigo}</td>
                          <td className="border border-slate-300 p-2 text-center">_________________</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-[11px] text-slate-600 italic">
                    Nota: A apresentação deste Cartão de Prova e do Bilhete de Identidade é obrigatória em todas as salas de exame.
                  </p>
                </div>
              )}

              {modalDoc === 'cert_comportamento' && (
                <div className="space-y-3 leading-relaxed text-justify">
                  <p>
                    A Direção d{escola.nomeOficial?.startsWith('Col') ? 'o' : 'a'} <strong>{escola.nomeOficial}</strong> declara, para os devidos efeitos legais, que {aluno.genero === 'F' ? 'a aluna' : 'o aluno'} <strong>{aluno.nomeCompleto}</strong>, matriculad{aluno.genero === 'F' ? 'a' : 'o'} na <strong>{classeAluno} Classe</strong> ({turma?.nome || '—'}), no ano letivo de <strong>{escola.anoLectivoActivo}</strong>, manifestou até à presente data comportamento classificado como <strong>{aluno.comportamentoConceito || 'Bom'}</strong> e assiduidade de <strong>{assiduidadeResumo.pct}%</strong> ({aluno.assiduidadeConceito || 'Regular'}).
                  </p>
                </div>
              )}

              {modalDoc === 'guia_transferencia' && (
                <div className="space-y-3 leading-relaxed text-justify">
                  <p>
                    Nos termos da legislação vigente do Ministério da Educação da República de Angola, autoriza-se a transferência d{aluno.genero === 'F' ? 'a estudante' : 'o estudante'} <strong>{aluno.nomeCompleto}</strong>, portador{aluno.genero === 'F' ? 'a' : ''} do {aluno.tipoDocumento} nº <strong>{aluno.numeroDocumento || '—'}</strong>, matriculad{aluno.genero === 'F' ? 'a' : 'o'} na <strong>{classeAluno} Classe</strong> no ano letivo <strong>{escola.anoLectivoActivo}</strong>, não constando qualquer impedimento disciplinar à emissão da presente Guia de Transferência.
                  </p>
                </div>
              )}

              {modalDoc === 'extrato_financeiro' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 border border-slate-300 rounded">
                      <span className="block text-[10px] text-slate-500">Total Previsto</span>
                      <strong>{resumoFinanceiro.totalTaxas.toLocaleString('pt-AO')} Kz</strong>
                    </div>
                    <div className="p-2 border border-slate-300 rounded">
                      <span className="block text-[10px] text-slate-500">Total Pago</span>
                      <strong className="text-emerald-700">{resumoFinanceiro.totalPago.toLocaleString('pt-AO')} Kz</strong>
                    </div>
                    <div className="p-2 border border-slate-300 rounded">
                      <span className="block text-[10px] text-slate-500">Saldo Pendente</span>
                      <strong className="text-rose-700">{resumoFinanceiro.totalPendente.toLocaleString('pt-AO')} Kz</strong>
                    </div>
                  </div>
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-300 p-2 text-left">Rubrica</th>
                        <th className="border border-slate-300 p-2 text-right">Previsto</th>
                        <th className="border border-slate-300 p-2 text-right">Pago</th>
                        <th className="border border-slate-300 p-2 text-right">Em Dívida</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resumoFinanceiro.linhas.map(l => (
                        <tr key={`ex-${l.id}`}>
                          <td className="border border-slate-300 p-2 font-semibold">{l.nome}</td>
                          <td className="border border-slate-300 p-2 text-right tabular-nums">{l.totalPrevisto.toLocaleString('pt-AO')} Kz</td>
                          <td className="border border-slate-300 p-2 text-right tabular-nums">{l.totalPago.toLocaleString('pt-AO')} Kz</td>
                          <td className="border border-slate-300 p-2 text-right tabular-nums">{l.pendente.toLocaleString('pt-AO')} Kz</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Localidade e Data sempre centralizados e a negrito */}
              <div className="text-center font-bold pt-4 text-xs text-slate-900">
                {localidadeData}
              </div>

              <div className="flex items-end justify-between gap-4 pt-3 border-t border-slate-200">
                <div className="text-center flex-1">
                  <p className="text-[10px] font-bold uppercase text-slate-700">{tituloDiretor}</p>
                  <div className="w-56 mx-auto border-b border-black my-6" />
                  <p className="font-bold text-slate-950">{nomeDiretor}</p>
                </div>
                <OfficialQrCode
                  value={gerarPayloadQrDocumento({
                    docType: modalDoc.toUpperCase() as 'CARTAO_PROVA' | 'CERT_COMPORTAMENTO' | 'GUIA_TRANSFERENCIA' | 'EXTRATO_FINANCEIRO',
                    escolaId: escola.id,
                    docRef: `${modalDoc}-${aluno.codigoMatricula}`,
                    alunoId: aluno.id,
                    alunoNome: aluno.nomeCompleto,
                    anoLectivo: escola.anoLectivoActivo
                  })}
                  size={64}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <StudentEnrollmentFormPdfModal
        isOpen={showFichaMatriculaPdf}
        onClose={() => setShowFichaMatriculaPdf(false)}
        escola={escola}
        aluno={aluno}
        turmas={turmas}
        currentUser={currentUser}
        tipoAto={aluno.tipoUltimoAtoMatricula || 'Matricula'}
      />
    </div>
  );
};
