import React, { useMemo } from 'react';
import { BarChart3, Send, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Aluno,
  AtribuicaoDocente,
  AvaliacaoCriada,
  Escola,
  Funcionario,
  HorarioProvaItem,
  NotaEstudante,
  NotaTrimestralConsolidada,
  RegraCalculoMAC,
  Turma
} from '../types';
import {
  ProgressoLancamentoDocente,
  calcularProgressoLancamentoDocente
} from '../utils/teacherProgressHelper';

export const CORES_AVALIACAO = {
  MAC: '#10b981', // Verde esmeralda
  NPP: '#0ea5e9', // Azul celeste
  NPT: '#8b5cf6', // Roxo violeta
  EXAME: '#f59e0b' // Âmbar dourado
} as const;

interface GradeLaunchWaveCardProps {
  professor: Funcionario;
  prog: ProgressoLancamentoDocente;
  gradPrefix: string;
  idx: number;
}

const buildWavePoints = (seed: number, valuePct: number): number[] => {
  const base = Math.max(6, Math.min(96, valuePct));
  const waveAmp = valuePct > 0 ? 10 : 4;
  return [
    Math.max(4, Math.min(96, base * 0.48 + ((seed * 3) % 7))),
    Math.max(4, Math.min(96, base * 0.86 + (seed % 2 === 0 ? waveAmp * 0.4 : -waveAmp * 0.35))),
    Math.max(4, Math.min(96, base * 0.72 + (seed % 2 === 0 ? -waveAmp * 0.3 : waveAmp * 0.4))),
    Math.max(4, Math.min(96, base))
  ];
};

const toSvgPath = (pts: number[], closeArea: boolean): string => {
  const xs = [0, 108, 214, 320];
  const ys = pts.map((p) => Math.round(92 - (p / 100) * 76));
  const line = `M ${xs[0]} ${ys[0]} C 42 ${ys[0]}, 66 ${ys[1]}, ${xs[1]} ${ys[1]} C 148 ${ys[1]}, 174 ${ys[2]}, ${xs[2]} ${ys[2]} C 254 ${ys[2]}, 280 ${ys[3]}, ${xs[3]} ${ys[3]}`;
  if (!closeArea) return line;
  return `${line} L 320 100 L 0 100 Z`;
};

export const GradeLaunchWaveCard: React.FC<GradeLaunchWaveCardProps> = ({
  professor,
  prog,
  gradPrefix,
  idx
}) => {
  const borderTone =
    prog.status === 'Concluído'
      ? 'border-emerald-200/90 dark:border-emerald-800/70 bg-white dark:bg-slate-900'
      : prog.status === 'Em Andamento'
        ? 'border-amber-200/90 dark:border-amber-800/70 bg-white dark:bg-slate-900'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900';

  const series = [
    { key: 'mac', label: 'MAC', pct: prog.macPct, cor: CORES_AVALIACAO.MAC, seed: idx + 1 },
    ...(prog.nppAtivo && prog.nppPct !== null
      ? [{ key: 'npp', label: 'NPP', pct: prog.nppPct, cor: CORES_AVALIACAO.NPP, seed: idx + 3 }]
      : []),
    { key: 'npt', label: 'NPT', pct: prog.nptPct, cor: CORES_AVALIACAO.NPT, seed: idx + 5 },
    ...(prog.examePct !== null
      ? [{ key: 'exame', label: 'Exame', pct: prog.examePct, cor: CORES_AVALIACAO.EXAME, seed: idx + 7 }]
      : [])
  ];

  const temNotas = prog.maiorNota !== null || prog.menorNota !== null;
  const maxPct = Math.max(...series.map((s) => s.pct));
  const minPct = Math.min(...series.map((s) => s.pct));

  return (
    <div className={`relative overflow-hidden p-3.5 rounded-xl border shadow-2xs ${borderTone}`}>
      {/* Ondas multicoloridas comparativas (MAC verde, NPP azul, NPT roxo, Exame âmbar) */}
      <svg
        viewBox="0 0 320 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 bottom-0 h-24 w-full opacity-40 dark:opacity-35 z-0"
      >
        <defs>
          {series.map((s) => {
            const gId = `${gradPrefix}_${s.key}_${idx}`;
            return (
              <linearGradient key={gId} id={gId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={s.cor} stopOpacity="0.42" />
                <stop offset="100%" stopColor={s.cor} stopOpacity="0.02" />
              </linearGradient>
            );
          })}
        </defs>
        {series.map((s) => {
          const pts = buildWavePoints(s.seed, s.pct);
          const gId = `${gradPrefix}_${s.key}_${idx}`;
          const endY = Math.round(92 - (Math.max(4, Math.min(96, s.pct)) / 100) * 76);
          const isMax = s.pct === maxPct && maxPct > 0;
          const isMin = s.pct === minPct && maxPct > minPct;
          return (
            <g key={s.key}>
              <path d={toSvgPath(pts, true)} fill={`url(#${gId})`} />
              <path
                d={toSvgPath(pts, false)}
                fill="none"
                stroke={s.cor}
                strokeWidth={isMax ? 2.4 : isMin ? 2.1 : 1.9}
                strokeLinecap="round"
                strokeOpacity={0.92}
              />
              {(isMax || isMin) && (
                <circle
                  cx={314}
                  cy={endY}
                  r={isMax ? 3.5 : 3}
                  fill={s.cor}
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              )}
            </g>
          );
        })}
      </svg>

      <div className="relative z-10">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {professor.nomeCompleto}
            </h4>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
              {professor.cargo || 'Professor'}
            </p>
          </div>
          <span
            className={`px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${
              prog.status === 'Concluído'
                ? 'bg-emerald-50/95 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                : prog.status === 'Em Andamento'
                  ? 'bg-amber-50/95 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                  : 'bg-white/95 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'
            }`}
          >
            {prog.status}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-700 dark:text-slate-200 tabular-nums">
          <span>Atribuições: {prog.atribuicoesCount}</span>
          <span className="font-black text-slate-950 dark:text-white">{prog.geralPct}% Lançado</span>
        </div>

        {/* Barra comparativa multicolorida (uma cor por prova) */}
        <div className="w-full h-1.5 rounded-full mt-1.5 overflow-hidden bg-slate-200/80 dark:bg-slate-700/80 grid gap-[1px]" style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}>
          {series.map((s) => (
            <div key={s.key} className="h-full bg-slate-200/70 dark:bg-slate-700/70 overflow-hidden" title={`${s.label}: ${s.pct}%`}>
              <div
                className="h-full transition-all"
                style={{ width: `${s.pct}%`, backgroundColor: s.cor }}
              />
            </div>
          ))}
        </div>

        {/* Etiquetas com cor correspondente a cada onda */}
        {prog.atribuicoesCount > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] font-bold tabular-nums">
            {series.map((s) => (
              <span
                key={s.key}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: s.cor }}
                />
                <span>
                  {s.label} {s.pct}%
                </span>
              </span>
            ))}
          </div>
        )}

        {/* Destaque de Maior e Menor Nota Real */}
        <div className="mt-2 pt-1.5 border-t border-slate-200/75 dark:border-slate-700/75 flex items-center justify-between gap-2 text-[10px] font-bold tabular-nums">
          {temNotas ? (
            <>
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200/70 dark:border-emerald-800/60">
                <TrendingUp className="h-2.5 w-2.5 shrink-0" />
                <span>Maior: {prog.maiorNota?.toFixed(1)}/{prog.escalaMaxima}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 bg-rose-50/90 dark:bg-rose-950/60 px-1.5 py-0.5 rounded border border-rose-200/70 dark:border-rose-800/60">
                <TrendingDown className="h-2.5 w-2.5 shrink-0" />
                <span>Menor: {prog.menorNota?.toFixed(1)}/{prog.escalaMaxima}</span>
              </span>
            </>
          ) : (
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Sem notas lançadas para apurar maior/menor
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export interface GradeLaunchStatusSectionProps {
  escola: Escola;
  professoresEscola: Funcionario[];
  atribuicoes: AtribuicaoDocente[];
  alunos: Aluno[];
  turmas: Turma[];
  notasConsolidadas: NotaTrimestralConsolidada[];
  avaliacoes: AvaliacaoCriada[];
  notasEstudantes: NotaEstudante[];
  regrasMAC?: RegraCalculoMAC[];
  horariosProvas?: HorarioProvaItem[];
  gradPrefix: string;
  titulo?: string;
  onAbrirAvaliacoes?: () => void;
  labelAbrirAvaliacoes?: string;
  onEnviarLembreteNotas?: () => void;
}

export const GradeLaunchStatusSection: React.FC<GradeLaunchStatusSectionProps> = ({
  escola,
  professoresEscola,
  atribuicoes,
  alunos,
  turmas,
  notasConsolidadas,
  avaliacoes,
  notasEstudantes,
  regrasMAC,
  horariosProvas,
  gradPrefix,
  titulo,
  onAbrirAvaliacoes,
  labelAbrirAvaliacoes = 'Ir para Lançamento de Notas →',
  onEnviarLembreteNotas
}) => {
  const nppAtivo = escola.nppAtivo !== false;

  const itens = useMemo(() => {
    return professoresEscola.map((prof) => {
      const prog = calcularProgressoLancamentoDocente({
        professor: prof,
        escola,
        atribuicoes,
        alunos,
        turmas,
        notasConsolidadas,
        avaliacoes,
        notasEstudantes,
        regrasMAC,
        horariosProvas
      });
      const primeiroNome = (prof.nomeCompleto || 'Professor').trim().split(/\s+/)[0];
      const ultimoNome = (prof.nomeCompleto || '').trim().split(/\s+/).slice(-1)[0];
      const labelCurto =
        ultimoNome && ultimoNome !== primeiroNome
          ? `${primeiroNome} ${ultimoNome.charAt(0)}.`
          : primeiroNome;
      return {
        prof,
        prog,
        labelCurto,
        nomeCompleto: prof.nomeCompleto,
        macPct: prog.macPct,
        nppPct: prog.nppPct,
        nptPct: prog.nptPct,
        examePct: prog.examePct,
        geralPct: prog.geralPct,
        maiorNota: prog.maiorNota,
        menorNota: prog.menorNota,
        escalaMaxima: prog.escalaMaxima
      };
    });
  }, [
    professoresEscola,
    escola,
    atribuicoes,
    alunos,
    turmas,
    notasConsolidadas,
    avaliacoes,
    notasEstudantes,
    regrasMAC,
    horariosProvas
  ]);

  const algumaTemExame = itens.some((i) => i.prog.examePct !== null);
  const comNotas = itens.filter((i) => i.prog.maiorNota !== null && i.prog.menorNota !== null);
  const maiorNotaEscola =
    comNotas.length > 0 ? Math.max(...comNotas.map((i) => i.prog.maiorNota as number)) : null;
  const menorNotaEscola =
    comNotas.length > 0 ? Math.min(...comNotas.map((i) => i.prog.menorNota as number)) : null;
  const profMaiorNota =
    maiorNotaEscola !== null
      ? comNotas.find((i) => i.prog.maiorNota === maiorNotaEscola)
      : undefined;
  const profMenorNota =
    menorNotaEscola !== null
      ? comNotas.find((i) => i.prog.menorNota === menorNotaEscola)
      : undefined;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
            <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>
              {titulo ||
                `Estado de Cumprimento do Lançamento de Notas (Trimestre ${escola.trimestreActivo})`}
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Comparativo ondulado de lançamento:{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">MAC</strong>
            {nppAtivo && (
              <>
                {' · '}
                <strong className="text-sky-700 dark:text-sky-400">NPP</strong>
              </>
            )}
            {' · '}
            <strong className="text-violet-700 dark:text-violet-400">NPT</strong>
            {algumaTemExame && (
              <>
                {' · '}
                <strong className="text-amber-700 dark:text-amber-400">Exame</strong>
              </>
            )}{' '}
            com maiores e menores notas lançadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onEnviarLembreteNotas && (
            <button
              type="button"
              onClick={onEnviarLembreteNotas}
              className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Cobrar Pautas</span>
            </button>
          )}
          {onAbrirAvaliacoes && (
            <button
              type="button"
              onClick={onAbrirAvaliacoes}
              className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              {labelAbrirAvaliacoes}
            </button>
          )}
        </div>
      </div>

      {/* Destaques rápidos: Maior Nota vs Menor Nota + legenda de cores */}
      {professoresEscola.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 font-bold">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <span>MAC</span>
            </span>
            {nppAtivo && (
              <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                <span>NPP</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 text-violet-700 dark:text-violet-300">
              <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
              <span>NPT (Prova Trim.)</span>
            </span>
            {algumaTemExame && (
              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                <span>Exame</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 tabular-nums font-bold">
            {profMaiorNota && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                <TrendingUp className="h-3 w-3 shrink-0" />
                <span>
                  Maior: {maiorNotaEscola?.toFixed(1)} ({profMaiorNota.labelCurto})
                </span>
              </span>
            )}
            {profMenorNota && (
              <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800">
                <TrendingDown className="h-3 w-3 shrink-0" />
                <span>
                  Menor: {menorNotaEscola?.toFixed(1)} ({profMenorNota.labelCurto})
                </span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Gráfico ondulado comparativo geral entre todos os professores */}
      {itens.length > 0 && (
        <div className="h-56 w-full rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/40 dark:bg-slate-950/30 p-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={itens} margin={{ top: 10, right: 14, left: -12, bottom: 2 }}>
              <defs>
                <linearGradient id={`${gradPrefix}_cmp_mac`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CORES_AVALIACAO.MAC} stopOpacity={0.36} />
                  <stop offset="95%" stopColor={CORES_AVALIACAO.MAC} stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={`${gradPrefix}_cmp_npp`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CORES_AVALIACAO.NPP} stopOpacity={0.32} />
                  <stop offset="95%" stopColor={CORES_AVALIACAO.NPP} stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={`${gradPrefix}_cmp_npt`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CORES_AVALIACAO.NPT} stopOpacity={0.36} />
                  <stop offset="95%" stopColor={CORES_AVALIACAO.NPT} stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={`${gradPrefix}_cmp_exame`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CORES_AVALIACAO.EXAME} stopOpacity={0.36} />
                  <stop offset="95%" stopColor={CORES_AVALIACAO.EXAME} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.22} vertical={false} />
              <XAxis
                dataKey="labelCurto"
                stroke="#64748b"
                fontSize={10}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                domain={[0, 100]}
                unit="%"
                stroke="#64748b"
                fontSize={10}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0]?.payload as (typeof itens)[number] | undefined;
                  if (!row) return null;
                  return (
                    <div className="bg-slate-950 text-slate-100 border border-slate-700 rounded-xl p-3 shadow-xl text-xs min-w-[220px] space-y-1.5 tabular-nums">
                      <div className="font-black text-white border-b border-slate-800 pb-1">
                        {row.nomeCompleto}
                      </div>
                      <div className="flex justify-between text-emerald-400 font-bold">
                        <span>MAC</span>
                        <span>{row.macPct}% {row.prog.macMedia !== null ? `· Méd. ${row.prog.macMedia.toFixed(1)}` : ''}</span>
                      </div>
                      {nppAtivo && row.nppPct !== null && (
                        <div className="flex justify-between text-sky-400 font-bold">
                          <span>NPP</span>
                          <span>{row.nppPct}% {row.prog.nppMedia !== null ? `· Méd. ${row.prog.nppMedia.toFixed(1)}` : ''}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-violet-400 font-bold">
                        <span>NPT</span>
                        <span>{row.nptPct}% {row.prog.nptMedia !== null ? `· Méd. ${row.prog.nptMedia.toFixed(1)}` : ''}</span>
                      </div>
                      {row.examePct !== null && (
                        <div className="flex justify-between text-amber-400 font-bold">
                          <span>Exame</span>
                          <span>{row.examePct}% {row.prog.exameMedia !== null ? `· Méd. ${row.prog.exameMedia.toFixed(1)}` : ''}</span>
                        </div>
                      )}
                      {row.maiorNota !== null && row.menorNota !== null && (
                        <div className="pt-1 border-t border-slate-800 flex justify-between text-[11px]">
                          <span className="text-emerald-300 font-bold">Maior: {row.maiorNota.toFixed(1)}</span>
                          <span className="text-rose-300 font-bold">Menor: {row.menorNota.toFixed(1)}</span>
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '2px' }} />
              <Area
                type="monotone"
                dataKey="macPct"
                name="MAC (%)"
                stroke={CORES_AVALIACAO.MAC}
                strokeWidth={2.5}
                fill={`url(#${gradPrefix}_cmp_mac)`}
                dot={{ r: 3, fill: CORES_AVALIACAO.MAC }}
                activeDot={{ r: 5 }}
              />
              {nppAtivo && (
                <Area
                  type="monotone"
                  dataKey="nppPct"
                  name="NPP (%)"
                  stroke={CORES_AVALIACAO.NPP}
                  strokeWidth={2.25}
                  fill={`url(#${gradPrefix}_cmp_npp)`}
                  dot={{ r: 3, fill: CORES_AVALIACAO.NPP }}
                  activeDot={{ r: 5 }}
                />
              )}
              <Area
                type="monotone"
                dataKey="nptPct"
                name="NPT (%)"
                stroke={CORES_AVALIACAO.NPT}
                strokeWidth={2.5}
                fill={`url(#${gradPrefix}_cmp_npt)`}
                dot={{ r: 3, fill: CORES_AVALIACAO.NPT }}
                activeDot={{ r: 5 }}
              />
              {algumaTemExame && (
                <Area
                  type="monotone"
                  dataKey="examePct"
                  name="Exame (%)"
                  stroke={CORES_AVALIACAO.EXAME}
                  strokeWidth={2.25}
                  fill={`url(#${gradPrefix}_cmp_exame)`}
                  connectNulls={false}
                  dot={{ r: 3, fill: CORES_AVALIACAO.EXAME }}
                  activeDot={{ r: 5 }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Cartões individuais por professor com ondas multicoloridas */}
      {itens.length === 0 ? (
        <div className="p-5 bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl text-center text-xs text-slate-500 dark:text-slate-400">
          Nenhum professor registado nesta escola até ao momento.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {itens.map(({ prof, prog }, idx) => (
            <GradeLaunchWaveCard
              key={`${prof.id}-${prof.escolaId || ''}-${idx}`}
              professor={prof}
              prog={prog}
              gradPrefix={gradPrefix}
              idx={idx}
            />
          ))}
        </div>
      )}
    </div>
  );
};
