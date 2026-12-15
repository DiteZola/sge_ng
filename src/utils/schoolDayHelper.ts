import { DiaSemana, Escola, HorarioAulaItem } from '../types';

export interface EventoCalendarioResumo {
  dataInicio: string;
  dataFim?: string;
  tipo: string;
  titulo?: string;
}

export interface ResultadoDiaLetivo {
  ativo: boolean;
  isFimDeSemana: boolean;
  diaSemanaPt: DiaSemana;
  dataIso: string;
  motivo: string;
}

const MAPA_DIAS_PT: Record<number, DiaSemana> = {
  0: 'Domingo',
  1: 'Segunda-feira',
  2: 'Terça-feira',
  3: 'Quarta-feira',
  4: 'Quinta-feira',
  5: 'Sexta-feira',
  6: 'Sábado'
};

export function formatLocalDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function obterDiaSemanaPt(d: Date): DiaSemana {
  return MAPA_DIAS_PT[d.getDay()] || 'Segunda-feira';
}

function normalizarTexto(txt?: string): string {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function lerEventosCalendarioEscolaLocal(escolaId?: string): EventoCalendarioResumo[] {
  if (!escolaId || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`sge_calendario_${escolaId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((ev) => ev && typeof ev.dataInicio === 'string' && ev.dataInicio.trim() !== '')
      .map((ev) => ({
        dataInicio: String(ev.dataInicio).slice(0, 10),
        dataFim: ev.dataFim ? String(ev.dataFim).slice(0, 10) : undefined,
        tipo: String(ev.tipo || ''),
        titulo: ev.titulo ? String(ev.titulo) : undefined
      }));
  } catch {
    return [];
  }
}

export function eventoIndicaDiaNaoLetivo(ev: EventoCalendarioResumo): boolean {
  const tipoNorm = normalizarTexto(ev.tipo);
  const tituloNorm = normalizarTexto(ev.titulo);
  // Se o evento for explicitamente de estudo, trabalho escolar ou avaliação/exame, não bloqueia
  if (
    tituloNorm.includes('estudo') ||
    tituloNorm.includes('trabalho escolar') ||
    tipoNorm.includes('avaliacao') ||
    tipoNorm.includes('exame')
  ) {
    return false;
  }
  return (
    tipoNorm.includes('feriado') ||
    tipoNorm.includes('pausa') ||
    tipoNorm.includes('ferias') ||
    tipoNorm.includes('suspens') ||
    tipoNorm.includes('nao letivo')
  );
}

/**
 * Regra Oficial de Notificações de Tempos Letivos:
 * - Segunda a Sexta: ativo por padrão, EXCETO se houver Feriado / Pausa Pedagógica ativa no calendário (salvo data específica autorizada).
 * - Sábado e Domingo: SUPRIMIDO por padrão, EXCETO se a Direcção activou esse dia para estudos/trabalhos escolares,
 *   autorizou a data específica, ou agendou tempos letivos nesse dia no horário escolar.
 */
export function verificarDiaLetivoParaNotificacoes(
  date: Date,
  escola?: Pick<Escola, 'id' | 'diasEstudoTrabalhoFimDeSemana'> | null,
  horarios: Array<Pick<HorarioAulaItem, 'diaSemana'>> = [],
  eventosCalendario?: EventoCalendarioResumo[]
): ResultadoDiaLetivo {
  const day = date.getDay();
  const diaSemanaPt = obterDiaSemanaPt(date);
  const dataIso = formatLocalDateIso(date);
  const isFimDeSemana = day === 0 || day === 6;

  const cfgFimDeSemana = escola?.diasEstudoTrabalhoFimDeSemana;
  const datasEspecificas = Array.isArray(cfgFimDeSemana?.datasEspecificas)
    ? cfgFimDeSemana!.datasEspecificas
    : [];
  const dataEspecificaAutorizada = datasEspecificas.includes(dataIso);
  const temAulaNoHorarioNoDia = horarios.some((h) => h && h.diaSemana === diaSemanaPt);

  if (day === 0) {
    const domingoAutorizado =
      Boolean(cfgFimDeSemana?.domingoAtivo) || dataEspecificaAutorizada || temAulaNoHorarioNoDia;
    return {
      ativo: domingoAutorizado,
      isFimDeSemana: true,
      diaSemanaPt,
      dataIso,
      motivo: domingoAutorizado
        ? cfgFimDeSemana?.descricao || 'Domingo programado para estudos / trabalhos escolares'
        : 'Domingo (sem estudos ou trabalhos escolares agendados pela Direcção)'
    };
  }

  if (day === 6) {
    const sabadoAutorizado =
      Boolean(cfgFimDeSemana?.sabadoAtivo) || dataEspecificaAutorizada || temAulaNoHorarioNoDia;
    return {
      ativo: sabadoAutorizado,
      isFimDeSemana: true,
      diaSemanaPt,
      dataIso,
      motivo: sabadoAutorizado
        ? cfgFimDeSemana?.descricao || 'Sábado programado para estudos / trabalhos escolares'
        : 'Sábado (sem estudos ou trabalhos escolares agendados pela Direcção)'
    };
  }

  // Dias úteis (Segunda a Sexta): respeitar feriados / pausas pedagógicas do calendário escolar
  const listaEventos = eventosCalendario ?? lerEventosCalendarioEscolaLocal(escola?.id);
  const bloqueioHoje = listaEventos.find((ev) => {
    const fim = ev.dataFim || ev.dataInicio;
    return dataIso >= ev.dataInicio && dataIso <= fim && eventoIndicaDiaNaoLetivo(ev);
  });

  if (bloqueioHoje && !dataEspecificaAutorizada) {
    return {
      ativo: false,
      isFimDeSemana: false,
      diaSemanaPt,
      dataIso,
      motivo: `${bloqueioHoje.tipo}${bloqueioHoje.titulo ? `: ${bloqueioHoje.titulo}` : ''} (dia não letivo)`
    };
  }

  return {
    ativo: true,
    isFimDeSemana: false,
    diaSemanaPt,
    dataIso,
    motivo: 'Dia letivo normal'
  };
}
