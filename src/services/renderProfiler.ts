import type { ProfilerOnRenderCallback } from 'react';

export interface RenderProfileSample {
  id: string;
  phase: 'mount' | 'update' | 'nested-update';
  actualDurationMs: number;
  baseDurationMs: number;
  startTime: number;
  commitTime: number;
  recordedAt: string;
}

export interface ModuleProfileSummary {
  id: string;
  renders: number;
  mounts: number;
  updates: number;
  lastDurationMs: number;
  maxDurationMs: number;
  avgDurationMs: number;
  totalDurationMs: number;
  slowRendersOver16ms: number;
}

const FRAME_BUDGET_MS = 16;
const MAX_SAMPLES_PER_MODULE = 40;

const samplesByModule = new Map<string, RenderProfileSample[]>();
const summariesByModule = new Map<string, ModuleProfileSummary>();

function arredondarMs(v: number): number {
  return Math.round(v * 100) / 100;
}

const IS_DEV_PROFILER = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);

export const onModuleProfilerRender: ProfilerOnRenderCallback = (
  id,
  phase,
  actualDuration,
  baseDuration,
  startTime,
  commitTime
) => {
  if (!IS_DEV_PROFILER) return;
  const actualMs = arredondarMs(actualDuration);
  const baseMs = arredondarMs(baseDuration);

  const sample: RenderProfileSample = {
    id,
    phase,
    actualDurationMs: actualMs,
    baseDurationMs: baseMs,
    startTime: arredondarMs(startTime),
    commitTime: arredondarMs(commitTime),
    recordedAt: new Date().toISOString()
  };

  const lista = samplesByModule.get(id) || [];
  lista.push(sample);
  if (lista.length > MAX_SAMPLES_PER_MODULE) {
    lista.shift();
  }
  samplesByModule.set(id, lista);

  const prev = summariesByModule.get(id);
  const totalRenders = (prev?.renders || 0) + 1;
  const totalDurationMs = arredondarMs((prev?.totalDurationMs || 0) + actualMs);
  summariesByModule.set(id, {
    id,
    renders: totalRenders,
    mounts: (prev?.mounts || 0) + (phase === 'mount' ? 1 : 0),
    updates: (prev?.updates || 0) + (phase !== 'mount' ? 1 : 0),
    lastDurationMs: actualMs,
    maxDurationMs: Math.max(prev?.maxDurationMs || 0, actualMs),
    avgDurationMs: arredondarMs(totalDurationMs / totalRenders),
    totalDurationMs,
    slowRendersOver16ms: (prev?.slowRendersOver16ms || 0) + (actualMs > FRAME_BUDGET_MS ? 1 : 0)
  });

  // Marcação na User Timing API para inspeção direta no painel Performance do navegador
  try {
    if (typeof performance !== 'undefined' && typeof performance.mark === 'function' && typeof performance.measure === 'function') {
      performance.measure(`SGE-Render:${id}:${phase}`, {
        start: startTime,
        duration: Math.max(0.01, actualDuration)
      });
    }
  } catch {}

  const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  if (actualMs > FRAME_BUDGET_MS) {
    console.warn(
      `[SGE Profiler] Gargalo de renderização em <${id}> (${phase}): ${actualMs}ms (base sem memo: ${baseMs}ms)`
    );
  } else if (isDev && phase === 'mount') {
    console.debug(
      `[SGE Profiler] <${id}> montado em ${actualMs}ms (base: ${baseMs}ms)`
    );
  }
};

export function obterResumoProfiler(): ModuleProfileSummary[] {
  return Array.from(summariesByModule.values()).sort((a, b) => b.maxDurationMs - a.maxDurationMs);
}

export function obterAmostrasProfiler(moduleId?: string): RenderProfileSample[] {
  if (moduleId) {
    return [...(samplesByModule.get(moduleId) || [])];
  }
  return Array.from(samplesByModule.values()).flat();
}

export function limparDadosProfiler(): void {
  samplesByModule.clear();
  summariesByModule.clear();
}

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__SGE_RENDER_PROFILER__ = {
    obterResumo: obterResumoProfiler,
    obterAmostras: obterAmostrasProfiler,
    limpar: limparDadosProfiler
  };
}
