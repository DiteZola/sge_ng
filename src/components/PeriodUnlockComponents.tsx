import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  Send,
  ShieldCheck,
  Unlock,
  XCircle
} from 'lucide-react';
import { Escola, Funcionario, SolicitacaoDesbloqueioPeriodo } from '../types';
import { dbService } from '../services/storage';

export interface BloqueioPeriodoInfo {
  bloqueado: boolean;
  nivel: 'ano' | 'trimestre' | null;
  motivo: string;
  anoLectivo: string;
  trimestre?: string;
  autorizacaoAtiva?: SolicitacaoDesbloqueioPeriodo;
}

export interface PeriodLockedBannerProps {
  escola?: Escola;
  currentUser: Funcionario;
  bloqueio: BloqueioPeriodoInfo;
  moduloOrigem: 'avaliacoes' | 'presencas' | 'alunos' | 'academico' | 'geral';
  onSolicitado?: () => void;
}

export const PeriodLockedBanner: React.FC<PeriodLockedBannerProps> = ({
  escola,
  currentUser,
  bloqueio,
  moduloOrigem,
  onSolicitado
}) => {
  const [abrirForm, setAbrirForm] = useState(false);
  const [motivoPedido, setMotivoPedido] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const escolaIdAlvo = escola?.id || currentUser.escolaId;

  const pedidosPendentesDoUsuario = useMemo(() => {
    if (!escolaIdAlvo) return [];
    return dbService.getSolicitacoesDesbloqueioPeriodo(escolaIdAlvo).filter(
      (s) =>
        s.estado === 'Pendente' &&
        s.solicitanteId === currentUser.id &&
        s.anoLectivo === bloqueio.anoLectivo &&
        (!bloqueio.trimestre || !s.trimestre || s.trimestre === bloqueio.trimestre)
    );
  }, [escolaIdAlvo, currentUser.id, bloqueio.anoLectivo, bloqueio.trimestre, feedback]);

  if (!bloqueio.bloqueado && !bloqueio.autorizacaoAtiva) {
    return null;
  }

  if (!bloqueio.bloqueado && bloqueio.autorizacaoAtiva) {
    const aut = bloqueio.autorizacaoAtiva;
    return (
      <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 p-3.5 text-emerald-950 dark:text-emerald-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-xs">
          <Unlock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>
            <strong>Desbloqueio Autorizado pela Direção:</strong> Edição liberada para{' '}
            <strong>
              {aut.escopo === 'ano'
                ? `Ano Letivo ${aut.anoLectivo}`
                : `${aut.trimestre}º Trimestre (${aut.anoLectivo})`}
            </strong>
            {aut.validoAte
              ? ` até ${new Date(aut.validoAte).toLocaleString('pt-PT')}`
              : ' (reabertura confirmada)'}
            .
          </span>
        </div>
        {aut.aprovadoPorNome && (
          <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
            Autorizado por: {aut.aprovadoPorNome}
          </span>
        )}
      </div>
    );
  }

  const handleEnviarPedido = (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (!motivoPedido.trim()) {
      setErro('Descreva o motivo para a Direção da Escola avaliar o pedido.');
      return;
    }
    if (!escolaIdAlvo) {
      setErro('Escola ativa não identificada.');
      return;
    }

    const escopo: 'ano' | 'trimestre' =
      bloqueio.nivel === 'trimestre' && bloqueio.trimestre ? 'trimestre' : 'ano';
    const trimestreNum =
      bloqueio.trimestre === '1' || bloqueio.trimestre === '2' || bloqueio.trimestre === '3'
        ? bloqueio.trimestre
        : undefined;

    const criado = dbService.solicitarDesbloqueioPeriodo({
      escolaId: escolaIdAlvo,
      anoLectivo: bloqueio.anoLectivo,
      trimestre: trimestreNum,
      escopo,
      moduloOrigem,
      solicitante: currentUser,
      motivo: motivoPedido.trim()
    });

    if (!criado) {
      setErro('Não foi possível registar o pedido de desbloqueio.');
      return;
    }

    setMotivoPedido('');
    setAbrirForm(false);
    setFeedback('Pedido enviado para a Direção da Escola. Aguarde a aprovação para realizar alterações.');
    if (onSolicitado) onSolicitado();
  };

  return (
    <div className="rounded-2xl border-2 border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 p-4 text-amber-950 dark:text-amber-100 space-y-3 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <h4 className="text-xs sm:text-sm font-black uppercase tracking-wide">
              Período Bloqueado ({bloqueio.nivel === 'ano' ? `Ano ${bloqueio.anoLectivo}` : `${bloqueio.trimestre}º Trimestre · ${bloqueio.anoLectivo}`})
            </h4>
            <p className="text-xs leading-relaxed opacity-90">{bloqueio.motivo}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setAbrirForm((prev) => !prev);
            setErro(null);
          }}
          className="px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center shadow-xs"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{abrirForm ? 'Cancelar Pedido' : 'Solicitar Desbloqueio à Direção'}</span>
        </button>
      </div>

      {pedidosPendentesDoUsuario.length > 0 && (
        <div className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-amber-200 dark:border-amber-800/70 text-[11px] flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span>
            Já possui <strong>{pedidosPendentesDoUsuario.length}</strong> pedido(s) pendente(s) de aprovação pela Direção para este período.
          </span>
        </div>
      )}

      {feedback && (
        <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {abrirForm && (
        <form onSubmit={handleEnviarPedido} className="pt-2 border-t border-amber-200 dark:border-amber-800/70 space-y-2.5">
          {erro && (
            <div className="p-2.5 rounded-lg bg-rose-100 text-rose-900 text-xs font-bold">{erro}</div>
          )}
          <div>
            <label className="block text-[11px] font-bold mb-1">
              Justificativa do pedido de desbloqueio:
            </label>
            <textarea
              rows={2}
              value={motivoPedido}
              onChange={(e) => setMotivoPedido(e.target.value)}
              placeholder="Ex: Correção de nota de exame em atraso ou atualização de presença justificada..."
              className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs"
              required
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar Solicitação</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export interface PeriodUnlockRequestsInboxProps {
  escola: Escola;
  currentUser: Funcionario;
  onUpdated?: (escAtualizada: Escola) => void;
}

const ROLES_APROVAR_DESBLOQUEIO = new Set<string>([
  'AdminGeral',
  'DiretorGeral',
  'SubdiretorPedagogico'
]);

export const PeriodUnlockRequestsInbox: React.FC<PeriodUnlockRequestsInboxProps> = ({
  escola,
  currentUser,
  onUpdated
}) => {
  const [horasValidade, setHorasValidade] = useState<number>(24);
  const [mostrarHistorico, setMostrarHistorico] = useState(false);

  const solicitacoes = useMemo(
    () => dbService.getSolicitacoesDesbloqueioPeriodo(escola.id),
    [escola]
  );

  const pendentes = solicitacoes.filter((s) => s.estado === 'Pendente');
  const historico = solicitacoes.filter((s) => s.estado !== 'Pendente');
  const podeAprovar = ROLES_APROVAR_DESBLOQUEIO.has(currentUser.role);

  if (!podeAprovar || solicitacoes.length === 0) {
    return null;
  }

  const handleResponder = (
    solicitacaoId: string,
    decisao: 'Aprovado' | 'Rejeitado' | 'Revogado',
    reabrirPeriodoDefinitivamente = false
  ) => {
    const escAtualizada = dbService.responderSolicitacaoDesbloqueioPeriodo(
      escola.id,
      solicitacaoId,
      decisao,
      currentUser,
      {
        horasValidade,
        reabrirPeriodoDefinitivamente
      }
    );
    if (escAtualizada && onUpdated) {
      onUpdated(escAtualizada);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200 dark:border-indigo-900 shadow-xs p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>Pedidos de Desbloqueio de Períodos</span>
              {pendentes.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-[10px] font-black tabular-nums">
                  {pendentes.length} pendente(s)
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Autorize desbloqueios temporários ou reabertura definitiva de trimestres e anos bloqueados.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
            Validade temporária:
          </label>
          <select
            value={horasValidade}
            onChange={(e) => setHorasValidade(Number(e.target.value))}
            className="px-2 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold"
          >
            <option value={12}>12 horas</option>
            <option value={24}>24 horas</option>
            <option value={48}>48 horas</option>
            <option value={72}>72 horas</option>
          </select>
          {historico.length > 0 && (
            <button
              type="button"
              onClick={() => setMostrarHistorico((v) => !v)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {mostrarHistorico ? 'Ocultar Histórico' : `Histórico (${historico.length})`}
            </button>
          )}
        </div>
      </div>

      {pendentes.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 italic">
          Nenhum pedido pendente de aprovação neste momento.
        </p>
      ) : (
        <div className="space-y-3">
          {pendentes.map((req) => (
            <div
              key={req.id}
              className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black text-slate-900 dark:text-white">{req.solicitanteNome}</span>
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                    {req.solicitanteCargo}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-800 dark:text-indigo-200 text-[10px] font-black">
                    {req.escopo === 'ano'
                      ? `Ano ${req.anoLectivo}`
                      : `${req.trimestre}º Trimestre · ${req.anoLectivo}`}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Módulo: {req.moduloOrigem} · {new Date(req.criadoEm).toLocaleString('pt-PT')}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">
                  <strong>Motivo:</strong> {req.motivo}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleResponder(req.id, 'Aprovado', false)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Liberar {horasValidade}h</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleResponder(req.id, 'Aprovado', true)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Reabrir Período</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleResponder(req.id, 'Rejeitado', false)}
                  className="px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Rejeitar</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {mostrarHistorico && historico.length > 0 && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Histórico de Pedidos Resolvidos
          </h4>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {historico.slice(0, 15).map((req) => (
              <div
                key={req.id}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">{req.solicitanteNome}</span>{' '}
                  <span className="text-slate-500">
                    ({req.escopo === 'ano' ? `Ano ${req.anoLectivo}` : `${req.trimestre}º Trim. ${req.anoLectivo}`})
                  </span>
                  <span className="text-slate-600 dark:text-slate-400"> — {req.motivo}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      req.estado === 'Aprovado'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {req.estado}
                  </span>
                  {req.estado === 'Aprovado' && (
                    <button
                      type="button"
                      onClick={() => handleResponder(req.id, 'Revogado', false)}
                      className="text-[10px] font-bold text-rose-700 hover:underline cursor-pointer"
                    >
                      Revogar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
