import React from 'react';
import {
  AjusteAssinaturaDocumento,
  Escola,
  Funcionario,
  TipoDocumentoAssinaturaEscola
} from '../types';
import { dbService } from '../services/storage';

export type CargoAssinante =
  | 'DiretorGeral'
  | 'SubdiretorPedagogico'
  | 'SubdiretorAdministrativo'
  | (string & {});

interface OfficialSignatureStampProps {
  escola?: Escola | null;
  cargoRole: CargoAssinante;
  documentoTipo: TipoDocumentoAssinaturaEscola;
  tituloCargo: string;
  nomeAssinante?: string;
  /** Quando string vazia (''), oculta explicitamente a assinatura sem cair no fallback da escola. */
  assinaturaUrlOverride?: string;
  funcionarioAssinante?: Funcionario | null;
  /** Quando definido explicitamente no contexto de passe/documento, controla exibição da assinatura */
  chancelaAtiva?: boolean;
  /** Altura customizada em px */
  alturaPx?: number;
  /** Comprimento / largura máxima customizada em px */
  larguraPx?: number;
  /** Ajuste vertical em px (negativo = sobe, positivo = desce) */
  offsetYPx?: number;
  /** Ajustes avançados completos (sobrepõem escola/utilizador quando informados) */
  ajusteOverride?: AjusteAssinaturaDocumento;
  compact?: boolean;
  align?: 'center' | 'left' | 'right';
  className?: string;
  labelClassName?: string;
  nameClassName?: string;
  lineWidthClassName?: string;
  textColor?: string;
}

export const LIMITES_AJUSTE_ASSINATURA = {
  offsetPercentMin: -300,
  offsetPercentMax: 500,
  escalaPercentMin: 20,
  escalaPercentMax: 500,
  alturaMin: 10,
  alturaMax: 280,
  larguraMin: 24,
  larguraMax: 560,
  offsetPxMin: -260,
  offsetPxMax: 260,
  rotacaoMin: -45,
  rotacaoMax: 45,
  opacidadeMin: 15,
  opacidadeMax: 100,
  contrasteMin: 50,
  contrasteMax: 220
} as const;

export function clampNum(val: number, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Calcula o CSS exato e unificado de uma assinatura digital (usado nos documentos reais,
 * passes e pré-visualizações dos painéis de configuração).
 */
export function calcularEstiloAssinatura(
  cfg: AjusteAssinaturaDocumento | undefined,
  compact = false
): {
  style: React.CSSProperties;
  alinhamento: 'left' | 'center' | 'right';
  modoMistura: 'multiply' | 'darken' | 'normal';
} {
  const baseAltura = compact ? 32 : 48;
  const baseLargura = compact ? 96 : 148;
  const lim = LIMITES_AJUSTE_ASSINATURA;

  const finalAltura = clampNum(cfg?.alturaPx ?? baseAltura, lim.alturaMin, lim.alturaMax, baseAltura);
  const finalLargura = clampNum(cfg?.larguraPx ?? baseLargura, lim.larguraMin, lim.larguraMax, baseLargura);
  const finalOffsetY = clampNum(cfg?.offsetYPx ?? 0, lim.offsetPxMin, lim.offsetPxMax, 0);
  const finalOffsetX = clampNum(cfg?.offsetXPx ?? 0, lim.offsetPxMin, lim.offsetPxMax, 0);
  const finalOffsetYPercent = clampNum(cfg?.offsetYPercent ?? 0, lim.offsetPercentMin, lim.offsetPercentMax, 0);
  const finalOffsetXPercent = clampNum(cfg?.offsetXPercent ?? 0, lim.offsetPercentMin, lim.offsetPercentMax, 0);
  const finalEscala = clampNum(cfg?.escalaPercent ?? 100, lim.escalaPercentMin, lim.escalaPercentMax, 100) / 100;
  const finalRotacao = clampNum(cfg?.rotacaoDeg ?? 0, lim.rotacaoMin, lim.rotacaoMax, 0);
  const finalOpacidade = clampNum(cfg?.opacidadePercent ?? 100, lim.opacidadeMin, lim.opacidadeMax, 100) / 100;
  const finalContraste = clampNum(cfg?.contrastePercent ?? 112, lim.contrasteMin, lim.contrasteMax, 112);
  const corTinta = cfg?.corTinta || 'original';
  const modoMistura = cfg?.modoMistura || 'multiply';
  const alinhamento = cfg?.alinhamento || 'center';

  // Filtro de nitidez e tom de tinta
  const filtros: string[] = [];
  if (corTinta === 'preto') {
    filtros.push('grayscale(100%)', `contrast(${Math.round(finalContraste * 1.18)}%)`, 'brightness(0.88)');
  } else if (corTinta === 'azul_caneta') {
    filtros.push(
      'grayscale(100%)',
      'sepia(100%)',
      'hue-rotate(192deg)',
      'saturate(420%)',
      `contrast(${Math.round(finalContraste * 1.08)}%)`,
      'brightness(0.82)'
    );
  } else if (finalContraste !== 100) {
    filtros.push(`contrast(${Math.round(finalContraste)}%)`);
  }

  // Posicionamento relativo limpo (-300% a +500% somado ao offset em px)
  const baseYPercent = compact ? -56 : -58;
  const totalXExpr = `calc(-50% + ${finalOffsetXPercent}% + ${finalOffsetX}px)`;
  const totalYExpr = `calc(${baseYPercent}% + ${finalOffsetYPercent}% + ${finalOffsetY}px)`;

  const anchorLeft = alinhamento === 'left' ? '22%' : alinhamento === 'right' ? '78%' : '50%';

  return {
    alinhamento,
    modoMistura,
    style: {
      height: `${finalAltura}px`,
      width: `${finalLargura}px`,
      maxWidth: 'none',
      left: anchorLeft,
      top: '50%',
      opacity: finalOpacidade,
      mixBlendMode: modoMistura,
      filter: filtros.length > 0 ? filtros.join(' ') : undefined,
      transform: `translate(${totalXExpr}, ${totalYExpr}) scale(${finalEscala}) rotate(${finalRotacao}deg)`,
      transformOrigin: 'center center',
      imageRendering: 'auto'
    }
  };
}

const DEFAULT_ENABLED_BY_DOC: Record<
  TipoDocumentoAssinaturaEscola,
  Record<'DiretorGeral' | 'SubdiretorPedagogico' | 'SubdiretorAdministrativo', boolean>
> = {
  boletim_oficial: { DiretorGeral: true, SubdiretorPedagogico: true, SubdiretorAdministrativo: false },
  passes_estudante: { DiretorGeral: true, SubdiretorPedagogico: false, SubdiretorAdministrativo: false },
  passes_funcionario: { DiretorGeral: true, SubdiretorPedagogico: false, SubdiretorAdministrativo: false },
  pautas: { DiretorGeral: true, SubdiretorPedagogico: true, SubdiretorAdministrativo: false },
  certificado: { DiretorGeral: true, SubdiretorPedagogico: false, SubdiretorAdministrativo: false },
  declaracao: { DiretorGeral: true, SubdiretorPedagogico: false, SubdiretorAdministrativo: false },
  ficha_presencas: { DiretorGeral: true, SubdiretorPedagogico: true, SubdiretorAdministrativo: true },
  ficha_funcionario: { DiretorGeral: true, SubdiretorPedagogico: true, SubdiretorAdministrativo: true },
  estoque_limpeza: { DiretorGeral: true, SubdiretorPedagogico: false, SubdiretorAdministrativo: true },
  despacho_ata_direcao: { DiretorGeral: true, SubdiretorPedagogico: true, SubdiretorAdministrativo: true }
};

function limparUrlAssinatura(url?: string, escola?: Escola | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed === '__idb_media__' || trimmed === '[CHUNKED]' || trimmed.startsWith('blob:')) {
    return '';
  }
  // Nunca permitir que o logotipo da escola seja renderizado no lugar da assinatura manuscrita
  if (escola) {
    const logoA = (escola.logotipoUrl || '').trim();
    const logoB = (escola.logotipo || '').trim();
    if ((logoA && trimmed === logoA) || (logoB && trimmed === logoB)) {
      return '';
    }
  }
  return trimmed;
}

function encontrarFuncionarioAssinante(
  escola: Escola | null | undefined,
  cargoRole: CargoAssinante,
  nomeAssinante?: string,
  explicito?: Funcionario | null
): Funcionario | null {
  if (explicito) return explicito;
  if (!escola?.id) return null;
  try {
    const lista = dbService.getFuncionarios().filter((f) => !f.escolaId || f.escolaId === escola.id);
    if (nomeAssinante && nomeAssinante.trim()) {
      const alvo = nomeAssinante.trim().toLowerCase();
      const porNome = lista.find((f) => (f.nomeCompleto || '').trim().toLowerCase() === alvo);
      if (porNome) return porNome;
    }
    if (cargoRole === 'DiretorGeral') {
      return lista.find((f) => f.role === 'DiretorGeral') || null;
    }
    if (cargoRole === 'SubdiretorPedagogico') {
      return lista.find((f) => f.role === 'SubdiretorPedagogico') || null;
    }
    if (cargoRole === 'SubdiretorAdministrativo') {
      return (
        lista.find(
          (f) => f.role === 'SubdiretorAdministrativo' || f.role === 'SubdirectorAdministrativo'
        ) || null
      );
    }
  } catch {
    return null;
  }
  return null;
}

export function deveExibirAssinaturaCargoNoDocumento(
  escola: Escola | null | undefined,
  cargoRole: CargoAssinante,
  documentoTipo: TipoDocumentoAssinaturaEscola,
  chancelaAtiva?: boolean
): boolean {
  if (chancelaAtiva === false) return false;
  const docCfg = escola?.assinaturasDocumentosConfig?.[documentoTipo];
  if (docCfg) {
    if (cargoRole === 'DiretorGeral' && docCfg.diretorGeral !== undefined) {
      return Boolean(docCfg.diretorGeral);
    }
    if (cargoRole === 'SubdiretorPedagogico' && docCfg.subdiretorPedagogico !== undefined) {
      return Boolean(docCfg.subdiretorPedagogico);
    }
    if (cargoRole === 'SubdiretorAdministrativo' && docCfg.subdiretorAdministrativo !== undefined) {
      return Boolean(docCfg.subdiretorAdministrativo);
    }
  }
  const defaults = DEFAULT_ENABLED_BY_DOC[documentoTipo];
  if (cargoRole === 'DiretorGeral') return defaults?.DiretorGeral ?? true;
  if (cargoRole === 'SubdiretorPedagogico') return defaults?.SubdiretorPedagogico ?? false;
  if (cargoRole === 'SubdiretorAdministrativo') return defaults?.SubdiretorAdministrativo ?? false;
  return true;
}

export function obterAssinaturaUrlPorCargo(
  escola: Escola | null | undefined,
  cargoRole: CargoAssinante,
  override?: string
): string {
  // Override explícito vazio ('') significa que o utilizador removeu a assinatura neste contexto
  if (override === '') return '';
  const ov = limparUrlAssinatura(override, escola);
  if (ov) return ov;
  if (!escola) return '';
  if (cargoRole === 'DiretorGeral') return limparUrlAssinatura(escola.assinaturaDiretorUrl, escola);
  if (cargoRole === 'SubdiretorPedagogico') {
    return limparUrlAssinatura(escola.assinaturaSubdiretorPedagogicoUrl, escola);
  }
  if (cargoRole === 'SubdiretorAdministrativo') {
    return limparUrlAssinatura(escola.assinaturaSubdiretorAdministrativoUrl, escola);
  }
  return '';
}

function obterAjusteEscola(
  escola: Escola | null | undefined,
  cargoRole: CargoAssinante,
  documentoTipo: TipoDocumentoAssinaturaEscola
): AjusteAssinaturaDocumento {
  const docCfg = escola?.assinaturasDocumentosConfig?.[documentoTipo];
  if (cargoRole === 'DiretorGeral') {
    return {
      ...(escola?.assinaturaDiretorConfig || {}),
      ...(docCfg?.ajusteDiretor || {})
    };
  }
  if (cargoRole === 'SubdiretorPedagogico') {
    return {
      ...(escola?.assinaturaSubdiretorPedagogicoConfig || {}),
      ...(docCfg?.ajusteSubPed || {})
    };
  }
  if (cargoRole === 'SubdiretorAdministrativo') {
    return {
      ...(escola?.assinaturaSubdiretorAdministrativoConfig || {}),
      ...(docCfg?.ajusteSubAdm || {})
    };
  }
  return {};
}

/**
 * Componente Oficial de Assinatura Sobreposta ao Cargo:
 * Suporta assinaturas pessoais carregadas por qualquer utilizador (Meu Perfil),
 * assinaturas institucionais da direção, ativação/desativação por documento e
 * ajuste fino completo (-300% a 500% X/Y, escala até 500%, rotação, contraste, cor de tinta e alinhamento).
 */
export const OfficialSignatureStamp: React.FC<OfficialSignatureStampProps> = ({
  escola,
  cargoRole,
  documentoTipo,
  tituloCargo,
  nomeAssinante,
  assinaturaUrlOverride,
  funcionarioAssinante,
  chancelaAtiva,
  alturaPx,
  larguraPx,
  offsetYPx,
  ajusteOverride,
  compact = false,
  align = 'center',
  className = '',
  labelClassName,
  nameClassName,
  lineWidthClassName,
  textColor
}) => {
  const func = encontrarFuncionarioAssinante(escola, cargoRole, nomeAssinante, funcionarioAssinante);
  const urlOverrideLimpo =
    assinaturaUrlOverride === ''
      ? ''
      : limparUrlAssinatura(assinaturaUrlOverride, escola);
  const urlPessoal = limparUrlAssinatura(func?.assinaturaDigitalUrl, escola);
  const urlEscola = obterAssinaturaUrlPorCargo(escola, cargoRole, undefined);

  const assinaturaUrl =
    assinaturaUrlOverride === ''
      ? ''
      : urlOverrideLimpo || urlPessoal || urlEscola;

  const ajusteDocUser = func?.assinaturaPorDocumento?.[documentoTipo];
  const ajusteEscola = obterAjusteEscola(escola, cargoRole, documentoTipo);
  const baseUserCfg: AjusteAssinaturaDocumento = {
    ...(func?.assinaturaConfig || {}),
    ...(func?.assinaturaAlturaPx !== undefined ? { alturaPx: func.assinaturaAlturaPx } : {}),
    ...(func?.assinaturaLarguraPx !== undefined ? { larguraPx: func.assinaturaLarguraPx } : {}),
    ...(func?.assinaturaOffsetYPx !== undefined ? { offsetYPx: func.assinaturaOffsetYPx } : {})
  };

  // Mesclar com prioridade: props explícitas > ajuste por documento do utilizador > ajuste da escola > padrão do utilizador
  const ajusteMesclado: AjusteAssinaturaDocumento = {
    ...baseUserCfg,
    ...ajusteEscola,
    ...(ajusteDocUser || {}),
    ...(ajusteOverride || {}),
    ...(alturaPx !== undefined ? { alturaPx } : {}),
    ...(larguraPx !== undefined ? { larguraPx } : {}),
    ...(offsetYPx !== undefined ? { offsetYPx } : {})
  };

  const ativaPeloUtilizador =
    func?.assinaturaAtiva === false
      ? false
      : ajusteDocUser?.ativa !== undefined
        ? Boolean(ajusteDocUser.ativa)
        : ajusteEscola.ativa !== undefined
          ? Boolean(ajusteEscola.ativa)
          : true;

  const podeMostrarAssinatura =
    Boolean(assinaturaUrl) &&
    chancelaAtiva !== false &&
    ativaPeloUtilizador &&
    deveExibirAssinaturaCargoNoDocumento(escola, cargoRole, documentoTipo, chancelaAtiva);

  const { style: imgStyle } = calcularEstiloAssinatura(ajusteMesclado, compact);

  const alignClasses =
    align === 'left' ? 'items-start text-left' : align === 'right' ? 'items-end text-right' : 'items-center text-center';

  return (
    <div
      data-official-signature="true"
      className={`relative inline-flex flex-col ${alignClasses} justify-center overflow-visible ${compact ? 'py-1' : 'py-1.5'} ${className}`}
    >
      <p
        className={
          labelClassName ||
          (compact
            ? 'text-[7.5px] font-bold uppercase tracking-wider relative z-0'
            : 'text-[11px] font-bold text-gray-900 relative z-0')
        }
        style={textColor ? { color: textColor } : undefined}
      >
        {tituloCargo}
      </p>

      <div
        className={
          lineWidthClassName ||
          (compact ? 'w-24 border-b border-gray-700 mt-3.5 relative z-0' : 'w-44 border-b border-gray-800 mt-5 relative z-0')
        }
      />

      {nomeAssinante && (
        <p
          className={
            nameClassName ||
            (compact
              ? 'text-[8px] font-extrabold text-gray-900 mt-0.5 relative z-0'
              : 'text-[11px] font-bold text-gray-900 mt-1 relative z-0')
          }
          style={textColor ? { color: textColor } : undefined}
        >
          {nomeAssinante}
        </p>
      )}

      {podeMostrarAssinatura && (
        <img
          src={assinaturaUrl}
          alt={`Assinatura ${tituloCargo}`}
          data-official-signature-img="true"
          style={imgStyle}
          className="pointer-events-none select-none absolute object-contain z-10"
          referrerPolicy="no-referrer"
        />
      )}
    </div>
  );
};
