import { Aluno, Funcionario } from '../types';

export type EstadoDocumentoValidade = 'caducado' | 'a_caducar' | 'valido' | 'sem_data';

export interface AvaliacaoDocumentoValidade {
  estado: EstadoDocumentoValidade;
  diasRestantes: number | null;
  dataFormatada: string;
  badgeLabel: string;
  descricaoCurta: string;
}

function parseDataDocumento(valor?: string | null): Date | null {
  if (!valor) return null;
  const limpo = String(valor).trim();
  if (!limpo) return null;

  // Formato DD/MM/AAAA ou DD-MM-AAAA
  const matchBR = limpo.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (matchBR) {
    const dia = Number(matchBR[1]);
    const mes = Number(matchBR[2]);
    const ano = Number(matchBR[3]);
    if (dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12 && ano >= 1900) {
      const dt = new Date(ano, mes - 1, dia);
      if (dt.getFullYear() === ano && dt.getMonth() === mes - 1 && dt.getDate() === dia) {
        return dt;
      }
    }
    return null;
  }

  // Formato ISO YYYY-MM-DD (com ou sem hora)
  const matchISO = limpo.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (matchISO) {
    const ano = Number(matchISO[1]);
    const mes = Number(matchISO[2]);
    const dia = Number(matchISO[3]);
    if (dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12 && ano >= 1900) {
      const dt = new Date(ano, mes - 1, dia);
      if (dt.getFullYear() === ano && dt.getMonth() === mes - 1 && dt.getDate() === dia) {
        return dt;
      }
    }
    return null;
  }

  const parsed = new Date(limpo);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function formatarDataPT(dt: Date): string {
  const dia = String(dt.getDate()).padStart(2, '0');
  const mes = String(dt.getMonth() + 1).padStart(2, '0');
  const ano = dt.getFullYear();
  return `${dia}/${mes}/${ano}`;
}

export function avaliarEstadoDocumento(
  dataValidade?: string | null,
  diasAvisoAntecipado = 30
): AvaliacaoDocumentoValidade {
  const dt = parseDataDocumento(dataValidade);
  if (!dt) {
    return {
      estado: 'sem_data',
      diasRestantes: null,
      dataFormatada: 'Não definida',
      badgeLabel: 'Sem data de validade',
      descricaoCurta: 'Sem data de validade registada'
    };
  }

  const agora = new Date();
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const diffMs = dt.getTime() - hoje.getTime();
  const diasRestantes = Math.round(diffMs / 86400000);
  const dataFormatada = formatarDataPT(dt);

  if (diasRestantes < 0) {
    const diasAtras = Math.abs(diasRestantes);
    const label = diasAtras === 1 ? 'Caducado há 1 dia' : `Caducado há ${diasAtras} dias`;
    return {
      estado: 'caducado',
      diasRestantes,
      dataFormatada,
      badgeLabel: label,
      descricaoCurta: `${label} (${dataFormatada})`
    };
  }

  if (diasRestantes === 0) {
    return {
      estado: 'a_caducar',
      diasRestantes: 0,
      dataFormatada,
      badgeLabel: 'Caduca hoje',
      descricaoCurta: `Caduca hoje (${dataFormatada})`
    };
  }

  if (diasRestantes <= diasAvisoAntecipado) {
    const label = diasRestantes === 1 ? 'Caduca em 1 dia' : `Caduca em ${diasRestantes} dias`;
    return {
      estado: 'a_caducar',
      diasRestantes,
      dataFormatada,
      badgeLabel: label,
      descricaoCurta: `${label} (${dataFormatada})`
    };
  }

  return {
    estado: 'valido',
    diasRestantes,
    dataFormatada,
    badgeLabel: 'Documento válido',
    descricaoCurta: `Válido até ${dataFormatada}`
  };
}

export function getDataValidadeAluno(aluno?: Partial<Aluno> | null): string {
  if (!aluno) return '';
  return String(aluno.dataValidadeBI || '').trim();
}

export function getDataValidadeFuncionario(funcionario?: Partial<Funcionario> | null): string {
  if (!funcionario) return '';
  return String(
    funcionario.dataValidadeBI ||
      funcionario.validadeBI ||
      funcionario.dataValidadeDocumento ||
      ''
  ).trim();
}

export function filtrarDocumentosEmAlertaAlunos(alunos: Aluno[]): Aluno[] {
  return (alunos || []).filter((a) => {
    if (a.estado === 'Desistente' || a.estado === 'Transferido' || a.estado === 'Inativo') {
      return false;
    }
    const av = avaliarEstadoDocumento(getDataValidadeAluno(a));
    return av.estado === 'caducado' || av.estado === 'a_caducar';
  });
}

export function filtrarDocumentosEmAlertaFuncionarios(funcionarios: Funcionario[]): Funcionario[] {
  return (funcionarios || []).filter((f) => {
    if (f.ativo === false || f.statusConta === 'Suspensa') {
      return false;
    }
    const av = avaliarEstadoDocumento(getDataValidadeFuncionario(f));
    return av.estado === 'caducado' || av.estado === 'a_caducar';
  });
}
