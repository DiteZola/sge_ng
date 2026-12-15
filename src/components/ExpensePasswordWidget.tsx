import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck
} from 'lucide-react';
import { Escola, Funcionario } from '../types';
import { dbService } from '../services/storage';

export interface ExpensePasswordWidgetProps {
  escola: Escola;
  currentUser: Funcionario;
  compact?: boolean;
  onUpdated?: (escAtualizada: Escola) => void;
  onSuccessMessage?: (msg: string) => void;
}

export const ExpensePasswordWidget: React.FC<ExpensePasswordWidgetProps> = ({
  escola,
  currentUser,
  compact = false,
  onUpdated,
  onSuccessMessage
}) => {
  const jaTemSenha = dbService.usuarioTemSenhaDespesas(escola.id, currentUser.id);
  const podeGerir = dbService.usuarioPodeGerirSenhaDespesas(currentUser, escola.id);

  const [modoEsquecimento, setModoEsquecimento] = useState(false);
  const [senhaAtualDespesas, setSenhaAtualDespesas] = useState('');
  const [senhaLoginInformada, setSenhaLoginInformada] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState('');
  const [mostrarSenhas, setMostrarSenhas] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucessoMsg, setSucessoMsg] = useState<string | null>(null);
  const [requisitos, setRequisitos] = useState({
    min10: false,
    maiuscula: false,
    minuscula: false,
    numero: false,
    especial: false,
    diferenteLogin: true
  });

  useEffect(() => {
    let ativo = true;
    if (!novaSenha) {
      setRequisitos({
        min10: false,
        maiuscula: false,
        minuscula: false,
        numero: false,
        especial: false,
        diferenteLogin: true
      });
      return;
    }
    dbService.validarForcaSenhaDespesas(novaSenha, currentUser).then((res) => {
      if (ativo) setRequisitos(res.requisitos);
    });
    return () => {
      ativo = false;
    };
  }, [novaSenha, currentUser]);

  if (!podeGerir) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setSucessoMsg(null);

    if (novaSenha.trim() !== confirmarNovaSenha.trim()) {
      setErro('A confirmação da nova senha de despesas não coincide.');
      return;
    }

    setSalvando(true);
    try {
      const res = await dbService.definirSenhaDespesasUsuario(
        escola.id,
        novaSenha,
        currentUser,
        {
          modoEsquecimento,
          senhaLoginInformada: modoEsquecimento ? senhaLoginInformada : undefined,
          senhaAtualDespesas: !modoEsquecimento && jaTemSenha ? senhaAtualDespesas : undefined
        }
      );

      if (!res.sucesso) {
        setErro(res.erro || 'Não foi possível guardar a senha de despesas.');
        return;
      }

      const msgFinal = jaTemSenha
        ? 'A sua senha individual de despesas foi atualizada com sucesso.'
        : 'A sua senha individual de despesas foi criada e ativada com sucesso.';

      setSenhaAtualDespesas('');
      setSenhaLoginInformada('');
      setNovaSenha('');
      setConfirmarNovaSenha('');
      setModoEsquecimento(false);
      setSucessoMsg(msgFinal);

      if (res.escola && onUpdated) {
        onUpdated(res.escola);
      }
      if (onSuccessMessage) {
        onSuccessMessage(msgFinal);
      }
    } finally {
      setSalvando(false);
    }
  };

  const listaRequisitos = [
    { ok: requisitos.min10, label: 'Mín. 10 caracteres' },
    { ok: requisitos.maiuscula, label: 'Letra maiúscula' },
    { ok: requisitos.minuscula, label: 'Letra minúscula' },
    { ok: requisitos.numero, label: 'Número' },
    { ok: requisitos.especial, label: 'Símbolo (@, #, !)' },
    { ok: requisitos.diferenteLogin, label: 'Diferente do login' }
  ];

  const regAtual = escola.senhasDespesasPorUsuario?.[currentUser.id];

  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 ${
        compact ? 'p-4' : 'p-5 shadow-xs'
      } space-y-4`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              Senha Individual de Autorização de Despesas
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Cada membro da direção define a sua própria senha para aprovar saídas de caixa e pagamentos.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 w-fit ${
            jaTemSenha
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
          }`}
        >
          {jaTemSenha ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
          <span>{jaTemSenha ? 'Senha Individual Configurada' : 'Sem Senha Individual'}</span>
        </span>
      </div>

      {regAtual?.atualizadaEm && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Utilizador: <strong className="text-slate-800 dark:text-slate-200">{currentUser.nomeCompleto}</strong> · Última atualização em{' '}
          {new Date(regAtual.atualizadaEm).toLocaleDateString('pt-PT')}
        </p>
      )}

      {erro && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold">
          {erro}
        </div>
      )}

      {sucessoMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{sucessoMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        {jaTemSenha && (
          <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
              {modoEsquecimento
                ? 'Modo de recuperação com senha de login'
                : 'Alterar informando a senha de despesas atual'}
            </span>
            <button
              type="button"
              onClick={() => {
                setModoEsquecimento((prev) => !prev);
                setErro(null);
              }}
              className="text-[11px] font-black text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer shrink-0"
            >
              {modoEsquecimento ? 'Usar senha atual' : 'Esqueci a minha senha'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {jaTemSenha && !modoEsquecimento && (
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Senha de Despesas Atual
              </label>
              <input
                type={mostrarSenhas ? 'text' : 'password'}
                value={senhaAtualDespesas}
                onChange={(e) => setSenhaAtualDespesas(e.target.value)}
                required
                placeholder="Introduza a senha atual de despesas"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          {jaTemSenha && modoEsquecimento && (
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-amber-800 dark:text-amber-300 mb-1">
                Confirme com a sua Senha de Login (Apenas em caso de esquecimento)
              </label>
              <input
                type={mostrarSenhas ? 'text' : 'password'}
                value={senhaLoginInformada}
                onChange={(e) => setSenhaLoginInformada(e.target.value)}
                required
                placeholder="Introduza a sua senha de entrada no sistema"
                className="w-full px-3 py-2 text-xs rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              {jaTemSenha ? 'Nova Senha de Despesas' : 'Criar Senha de Despesas'}
            </label>
            <input
              type={mostrarSenhas ? 'text' : 'password'}
              value={novaSenha}
              onChange={(e) => setNovaSenha(e.target.value)}
              required
              placeholder="Mínimo 10 caracteres fortes"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Confirmar Nova Senha
            </label>
            <input
              type={mostrarSenhas ? 'text' : 'password'}
              value={confirmarNovaSenha}
              onChange={(e) => setConfirmarNovaSenha(e.target.value)}
              required
              placeholder="Repita a nova senha"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1">
          {listaRequisitos.map((req) => (
            <div
              key={req.label}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1.5 ${
                req.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  req.ok ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'
                }`}
              />
              <span className="truncate">{req.label}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => setMostrarSenhas((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            {mostrarSenhas ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{mostrarSenhas ? 'Ocultar caracteres' : 'Mostrar caracteres'}</span>
          </button>

          <button
            type="submit"
            disabled={salvando}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-black cursor-pointer shadow-xs"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {salvando
                ? 'A guardar...'
                : jaTemSenha
                  ? 'Atualizar Senha de Despesas'
                  : 'Guardar Senha de Despesas'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
