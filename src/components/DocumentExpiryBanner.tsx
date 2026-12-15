import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileWarning, Users, GraduationCap, UserCheck, X } from 'lucide-react';
import { Aluno, Escola, Funcionario } from '../types';
import {
  avaliarEstadoDocumento,
  filtrarDocumentosEmAlertaAlunos,
  filtrarDocumentosEmAlertaFuncionarios,
  getDataValidadeAluno,
  getDataValidadeFuncionario
} from '../utils/documentExpiryHelper';

export interface DocumentExpiryBannerProps {
  escola?: Escola;
  currentUser: Funcionario;
  alunos?: Aluno[];
  funcionarios?: Funcionario[];
  onNavigate?: (tab: any) => void;
  ocultarResumoInstitucional?: boolean;
}

const ROLES_GESTAO_DOCUMENTAL = new Set<string>([
  'AdminGeral',
  'DiretorGeral',
  'SubdiretorPedagogico',
  'SubdiretorAdministrativo',
  'SubdirectorAdministrativo',
  'ChefeSecretaria',
  'Secretario',
  'SecretarioEscolar',
  'Secretaria'
]);

export const DocumentExpiryBanner: React.FC<DocumentExpiryBannerProps> = ({
  currentUser,
  alunos = [],
  funcionarios = [],
  onNavigate,
  ocultarResumoInstitucional = false
}) => {
  const [dispensado, setDispensado] = useState(false);

  const avPessoal = useMemo(
    () => avaliarEstadoDocumento(getDataValidadeFuncionario(currentUser)),
    [currentUser]
  );

  const podeVerResumoInstitucional =
    !ocultarResumoInstitucional && ROLES_GESTAO_DOCUMENTAL.has(currentUser.role);

  const resumoInstitucional = useMemo(() => {
    if (!podeVerResumoInstitucional) {
      return {
        alunosAlerta: [] as Aluno[],
        alunosCaducados: 0,
        funcionariosAlerta: [] as Funcionario[],
        funcionariosCaducados: 0
      };
    }

    const alunosAlerta = filtrarDocumentosEmAlertaAlunos(alunos);
    const funcionariosAlerta = filtrarDocumentosEmAlertaFuncionarios(funcionarios);

    const alunosCaducados = alunosAlerta.filter(
      (a) => avaliarEstadoDocumento(getDataValidadeAluno(a)).estado === 'caducado'
    ).length;

    const funcionariosCaducados = funcionariosAlerta.filter(
      (f) => avaliarEstadoDocumento(getDataValidadeFuncionario(f)).estado === 'caducado'
    ).length;

    return {
      alunosAlerta,
      alunosCaducados,
      funcionariosAlerta,
      funcionariosCaducados
    };
  }, [podeVerResumoInstitucional, alunos, funcionarios]);

  const temAlertaPessoal = avPessoal.estado === 'caducado' || avPessoal.estado === 'a_caducar';
  const temAlertaInstitucional =
    resumoInstitucional.alunosAlerta.length > 0 || resumoInstitucional.funcionariosAlerta.length > 0;

  if (dispensado || (!temAlertaPessoal && !temAlertaInstitucional)) {
    return null;
  }

  const temAlgumCaducado =
    avPessoal.estado === 'caducado' ||
    resumoInstitucional.alunosCaducados > 0 ||
    resumoInstitucional.funcionariosCaducados > 0;

  return (
    <div
      className={`rounded-2xl border p-4 shadow-xs transition-colors ${
        temAlgumCaducado
          ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-800 text-red-950 dark:text-red-100'
          : 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`p-2 rounded-xl shrink-0 ${
              temAlgumCaducado
                ? 'bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300'
                : 'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300'
            }`}
          >
            {temAlgumCaducado ? (
              <FileWarning className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>

          <div className="space-y-2 min-w-0">
            <div>
              <h3 className="text-xs sm:text-sm font-black uppercase tracking-wide">
                Alerta de Validade de Documentos (B.I. / Identificação)
              </h3>
              {temAlertaPessoal && (
                <p className="text-xs mt-1 leading-relaxed">
                  O seu documento pessoal ({currentUser.tipoDocumento || 'B.I.'}{' '}
                  <span className="font-mono font-bold">
                    {currentUser.numeroBI || currentUser.numeroDocumento || '—'}
                  </span>
                  ) encontra-se{' '}
                  <strong className="underline">
                    {avPessoal.estado === 'caducado' ? 'caducado' : 'prestes a caducar'}
                  </strong>{' '}
                  (validade: <strong>{avPessoal.dataFormatada}</strong> · {avPessoal.badgeLabel}).
                </p>
              )}
              {temAlertaInstitucional && (
                <p className="text-xs mt-1 leading-relaxed">
                  Foram detetados documentos caducados ou a caducar nos registos escolares:{' '}
                  {resumoInstitucional.alunosAlerta.length > 0 && (
                    <strong className="tabular-nums">
                      {resumoInstitucional.alunosAlerta.length} aluno(s)
                      {resumoInstitucional.alunosCaducados > 0
                        ? ` (${resumoInstitucional.alunosCaducados} já caducado(s))`
                        : ''}
                    </strong>
                  )}
                  {resumoInstitucional.alunosAlerta.length > 0 &&
                    resumoInstitucional.funcionariosAlerta.length > 0 &&
                    ' e '}
                  {resumoInstitucional.funcionariosAlerta.length > 0 && (
                    <strong className="tabular-nums">
                      {resumoInstitucional.funcionariosAlerta.length} funcionário(s)
                      {resumoInstitucional.funcionariosCaducados > 0
                        ? ` (${resumoInstitucional.funcionariosCaducados} já caducado(s))`
                        : ''}
                    </strong>
                  )}
                  .
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {temAlertaPessoal && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('meu_perfil')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-black/10 dark:border-white/15 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shadow-2xs"
                >
                  <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Atualizar no Meu Perfil</span>
                </button>
              )}
              {resumoInstitucional.alunosAlerta.length > 0 && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('alunos')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-black/10 dark:border-white/15 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shadow-2xs"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Ver Alunos ({resumoInstitucional.alunosAlerta.length})</span>
                </button>
              )}
              {resumoInstitucional.funcionariosAlerta.length > 0 && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('professores')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-black/10 dark:border-white/15 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shadow-2xs"
                >
                  <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Ver Funcionários ({resumoInstitucional.funcionariosAlerta.length})</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDispensado(true)}
          aria-label="Ocultar aviso nesta sessão"
          className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
