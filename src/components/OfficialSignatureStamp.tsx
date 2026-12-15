import React from 'react';
import { Escola, TipoDocumentoAssinaturaEscola } from '../types';

export type CargoAssinante = 'DiretorGeral' | 'SubdiretorPedagogico' | 'SubdiretorAdministrativo';

interface OfficialSignatureStampProps {
  escola?: Escola | null;
  cargoRole: CargoAssinante;
  documentoTipo: TipoDocumentoAssinaturaEscola;
  tituloCargo: string;
  nomeAssinante?: string;
  assinaturaUrlOverride?: string;
  /** Quando definido explicitamente no contexto de passe/documento, controla exibição da assinatura */
  chancelaAtiva?: boolean;
  compact?: boolean;
  align?: 'center' | 'left' | 'right';
  className?: string;
  labelClassName?: string;
  nameClassName?: string;
  lineWidthClassName?: string;
  textColor?: string;
}

const DEFAULT_ENABLED_BY_DOC: Record<
  TipoDocumentoAssinaturaEscola,
  Record<CargoAssinante, boolean>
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

function limparUrlAssinatura(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed === '__idb_media__' || trimmed === '[CHUNKED]' || trimmed.startsWith('blob:')) {
    return '';
  }
  return trimmed;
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
  return DEFAULT_ENABLED_BY_DOC[documentoTipo]?.[cargoRole] ?? (cargoRole === 'DiretorGeral');
}

export function obterAssinaturaUrlPorCargo(
  escola: Escola | null | undefined,
  cargoRole: CargoAssinante,
  override?: string
): string {
  const ov = limparUrlAssinatura(override);
  if (ov) return ov;
  if (!escola) return '';
  if (cargoRole === 'DiretorGeral') return limparUrlAssinatura(escola.assinaturaDiretorUrl);
  if (cargoRole === 'SubdiretorPedagogico') return limparUrlAssinatura(escola.assinaturaSubdiretorPedagogicoUrl);
  return limparUrlAssinatura(escola.assinaturaSubdiretorAdministrativoUrl);
}

/**
 * Componente Oficial de Assinatura Sobreposta ao Cargo:
 * Renderiza a rubrica/assinatura digital *à frente / por cima* do título do cargo
 * (z-10 com mix-blend-multiply) simulando uma assinatura real manuscrita sobre o cargo e a linha.
 */
export const OfficialSignatureStamp: React.FC<OfficialSignatureStampProps> = ({
  escola,
  cargoRole,
  documentoTipo,
  tituloCargo,
  nomeAssinante,
  assinaturaUrlOverride,
  chancelaAtiva,
  compact = false,
  align = 'center',
  className = '',
  labelClassName,
  nameClassName,
  lineWidthClassName,
  textColor
}) => {
  const assinaturaUrl = obterAssinaturaUrlPorCargo(escola, cargoRole, assinaturaUrlOverride);
  const podeMostrarAssinatura =
    Boolean(assinaturaUrl) &&
    deveExibirAssinaturaCargoNoDocumento(escola, cargoRole, documentoTipo, chancelaAtiva);

  const alignClasses =
    align === 'left' ? 'items-start text-left' : align === 'right' ? 'items-end text-right' : 'items-center text-center';

  const imgPosClasses = compact
    ? 'h-8 max-w-[96px] -translate-y-[56%]'
    : 'h-12 max-w-[148px] -translate-y-[58%]';

  return (
    <div className={`relative inline-flex flex-col ${alignClasses} justify-center ${compact ? 'py-1' : 'py-1.5'} ${className}`}>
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
          className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 ${imgPosClasses} object-contain z-10 mix-blend-multiply`}
          referrerPolicy="no-referrer"
        />
      )}
    </div>
  );
};
