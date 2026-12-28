import React from 'react';
import { Award, User, Phone, Mail } from 'lucide-react';
import {
  AtribuicaoDocente,
  ConfiguracaoPassesFuncionariosEscola,
  ConfiguracaoSistema,
  ElementoPasseFuncionarioConfig,
  Escola,
  Funcionario
} from '../types';
import { InsigniaAngola } from '../constants/insignia';
import { OfficialQrCode, gerarPayloadQrFuncionario } from '../utils/qrCodeUtils';
import { formatarDataPassPt } from '../utils/passValidity';
import { OfficialSignatureStamp } from './OfficialSignatureStamp';

export interface StaffPassCardProps {
  funcionario: Funcionario;
  escola: Escola;
  passConfig: ConfiguracaoPassesFuncionariosEscola;
  configSistema?: Partial<ConfiguracaoSistema>;
  atribuicoes?: AtribuicaoDocente[];
  visualizacao: 'frente' | 'verso' | 'ambos';
  numeroSequencial: number;
  dataEmissao: string;
  dataValidade: string;
  rotuloPeriodoValidade?: string;
  anosValidade?: number;
  nomeDiretorCompleto: string;
  tituloDiretorOficial: string;
  fotoPosicao?: 'esquerda' | 'direita';
}

export function obterRotuloRoleFuncionario(func: Funcionario): string {
  if (func.cargo && func.cargo.trim()) return func.cargo.trim();
  switch (func.role) {
    case 'DiretorGeral':
      return func.genero === 'F' ? 'Directora Geral' : 'Director Geral';
    case 'SubdiretorPedagogico':
      return func.genero === 'F' ? 'Subdirectora Pedagógica' : 'Subdirector Pedagógico';
    case 'SubdiretorAdministrativo':
    case 'SubdirectorAdministrativo':
      return func.genero === 'F' ? 'Subdirectora Administrativa' : 'Subdirector Administrativo';
    case 'CoordenadorPedagogico':
      return 'Coordenador(a) Pedagógico(a)';
    case 'CoordenadorDisciplina':
      return 'Coordenador(a) de Disciplina';
    case 'CoordenadorTurno':
      return 'Coordenador(a) de Turno';
    case 'Professor':
      return func.genero === 'F' ? 'Professora' : 'Professor';
    case 'ChefeSecretaria':
      return 'Chefe de Secretaria';
    case 'Secretario':
    case 'SecretarioEscolar':
    case 'Secretaria':
      return func.genero === 'F' ? 'Secretária Escolar' : 'Secretário Escolar';
    case 'Tesoureiro':
      return func.genero === 'F' ? 'Tesoureira' : 'Tesoureiro';
    case 'Bibliotecario':
      return func.genero === 'F' ? 'Bibliotecária' : 'Bibliotecário';
    case 'TecnicoTI':
      return 'Técnico de Informática';
    case 'AuxiliarLimpeza':
      return 'Auxiliar de Limpeza';
    case 'Estagiario':
      return func.genero === 'F' ? 'Estagiária' : 'Estagiário';
    default:
      return 'Funcionário Escolar';
  }
}

export function obterCategoriaFuncional(func: Funcionario): string {
  if (func.categoriaProfissional && func.categoriaProfissional.trim()) {
    return func.categoriaProfissional.trim();
  }
  if (['DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'AdminGeral'].includes(func.role)) {
    return 'Corpo Directivo';
  }
  if (func.ehAdministrativoQueLeciona) {
    return 'Administrativo & Docente';
  }
  if (func.ehProfessor || func.role === 'Professor' || func.role === 'CoordenadorPedagogico' || func.role === 'CoordenadorDisciplina' || func.role === 'CoordenadorTurno') {
    return 'Pessoal Docente';
  }
  if (['ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Secretaria', 'Tesoureiro', 'Bibliotecario', 'TecnicoTI'].includes(func.role)) {
    return 'Pessoal Administrativo';
  }
  return 'Pessoal de Apoio & Serviços';
}

function formatarDocIdentificacaoFunc(func: Funcionario): { rotulo: string; numero: string } {
  const tipo = func.tipoDocumento || 'BI';
  const numeroLimpo = (
    func.numeroDocumento ||
    (func.numeroBI && func.numeroBI !== '000000000LA000' ? func.numeroBI : '') ||
    (func.bi && func.bi !== '000000000LA000' ? func.bi : '') ||
    ''
  ).trim();
  const rotulo =
    tipo === 'Passaporte'
      ? 'Passaporte Nº:'
      : tipo === 'Cartão de Residente'
      ? 'Cartão Resid. Nº:'
      : tipo === 'Outro'
      ? 'Doc. Ident. Nº:'
      : 'B.I. Nº:';
  return {
    rotulo,
    numero: numeroLimpo || 'Não Registado'
  };
}

function renderBarcodeBars(seed: string, color: string) {
  const clean = (seed || 'SGEFUNC2026').toUpperCase();
  const widths: number[] = [];
  for (let i = 0; i < 28; i++) {
    const code = clean.charCodeAt(i % clean.length);
    widths.push(((code + i * 7) % 3) + 1);
  }
  return (
    <div className="flex items-end justify-center gap-[1px] h-3.5 px-1" aria-label={`Código ${clean}`}>
      {widths.map((w, idx) => (
        <span
          key={idx}
          style={{
            width: `${w}px`,
            height: idx % 5 === 0 ? '14px' : '11px',
            backgroundColor: color,
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact'
          }}
          className="inline-block shrink-0"
        />
      ))}
    </div>
  );
}

export const StaffPassCard: React.FC<StaffPassCardProps> = ({
  funcionario,
  escola,
  passConfig,
  configSistema,
  atribuicoes = [],
  visualizacao,
  numeroSequencial,
  dataEmissao,
  dataValidade,
  rotuloPeriodoValidade,
  anosValidade,
  nomeDiretorCompleto,
  tituloDiretorOficial,
  fotoPosicao
}) => {
  const isAtivo = (chave: ElementoPasseFuncionarioConfig['chave']) => {
    const el = passConfig.elementos.find(e => e.chave === chave);
    return el ? el.ativo : false;
  };

  const fotoElem = passConfig.elementos.find(e => e.chave === 'foto');
  const posFoto: 'esquerda' | 'direita' =
    fotoPosicao || (fotoElem?.posicao === 'direita' ? 'direita' : 'esquerda');

  const corPrimaria = passConfig.corPrimaria || escola.corPrimaria || '#0f172a';
  const corSecundaria = passConfig.corSecundaria || escola.corSecundaria || '#d97706';
  const corTextoTarja = passConfig.corTexto || '#ffffff';
  const corTextoCorpo = passConfig.corTextoSecundario || '#0f172a';
  const corFundoFrente = passConfig.corFundoFrente || escola.corFundoPasses || '#ffffff';
  const corBorda = passConfig.corBorda || corPrimaria;

  const formato =
    passConfig.formatoLayout || (passConfig.orientacao === 'vertical' ? 'vertical_cracha' : 'classico_horizontal');
  const tipoFundo = passConfig.tipoFundo || 'solido';
  const estiloTarja = passConfig.estiloTarja || 'elegante_dourado';
  const tamanhoFoto = passConfig.tamanhoFoto || 'padrao';
  const isVerticalCard = passConfig.orientacao === 'vertical' || formato === 'vertical_cracha';

  const docInfo = formatarDocIdentificacaoFunc(funcionario);
  const cargoLabel = obterRotuloRoleFuncionario(funcionario);
  const categoriaLabel = obterCategoriaFuncional(funcionario);

  const disciplinasAtribuidas = Array.from(
    new Set(
      atribuicoes
        .filter(a => a.professorId === funcionario.id && a.disciplinaNome)
        .map(a => a.disciplinaNome!.trim())
    )
  );
  const departamentoOuDisciplinas =
    disciplinasAtribuidas.length > 0
      ? `Disciplinas: ${disciplinasAtribuidas.slice(0, 3).join(', ')}${disciplinasAtribuidas.length > 3 ? ` (+${disciplinasAtribuidas.length - 3})` : ''}`
      : funcionario.disciplinaEspecialidade || funcionario.especialidade
      ? `Área / Esp.: ${funcionario.disciplinaEspecialidade || funcionario.especialidade}`
      : funcionario.departamento
      ? `Depto.: ${funcionario.departamento}`
      : '';

  const numAgente = (funcionario.numeroAgente || '').trim() || `FUNC-${String(numeroSequencial).padStart(3, '0')}`;
  const grauLabel = (funcionario.grauAcademico || funcionario.habilitacoes || '').trim();
  const contratoLabel = (funcionario.tipoContrato || funcionario.situacaoFuncional || '').trim();
  const logoEscolaUrl = (escola.logotipoUrl || escola.logotipo || '').trim();
  const logoValido = logoEscolaUrl && logoEscolaUrl !== '__idb_media__' && logoEscolaUrl !== '[CHUNKED]' ? logoEscolaUrl : '';
  const usarMarcaAguaLogo =
    tipoFundo === 'marca_dagua' || Boolean(escola.usarLogoFundoPasse);
  const opacidadeMarcaDaguaPct = Math.max(0, Math.min(100, Number(passConfig.opacidadeMarcaDagua ?? 12)));
  const opacidadeMarcaDagua = opacidadeMarcaDaguaPct / 100;
  const periodoBadge = rotuloPeriodoValidade || escola.anoLectivoActivo || 'Válido';
  const validadeFormatada = formatarDataPassPt(dataValidade);
  const emissaoFormatada = formatarDataPassPt(dataEmissao);
  const anosLabel = anosValidade ? ` (${anosValidade} ${anosValidade === 1 ? 'Ano' : 'Anos'})` : '';

  const printColorExact: React.CSSProperties = {
    WebkitPrintColorAdjust: 'exact',
    printColorAdjust: 'exact'
  };

  const backgroundStyle: React.CSSProperties =
    tipoFundo === 'gradiente_suave'
      ? {
          background: `linear-gradient(135deg, ${corFundoFrente} 0%, ${corPrimaria}14 60%, ${corSecundaria}18 100%)`,
          ...printColorExact
        }
      : {
          backgroundColor: corFundoFrente,
          ...printColorExact
        };

  const tarjaStyle: React.CSSProperties = (() => {
    if (estiloTarja === 'gradiente') {
      return {
        background: `linear-gradient(90deg, ${corPrimaria} 0%, ${corSecundaria} 100%)`,
        color: corTextoTarja,
        ...printColorExact
      };
    }
    if (estiloTarja === 'elegante_dourado') {
      return {
        backgroundColor: corPrimaria,
        color: corTextoTarja,
        borderBottom: `2px solid ${corSecundaria}`,
        ...printColorExact
      };
    }
    if (estiloTarja === 'minimalista') {
      return {
        backgroundColor: `${corPrimaria}14`,
        color: corPrimaria,
        borderTop: `1px solid ${corPrimaria}50`,
        borderBottom: `1px solid ${corPrimaria}50`,
        ...printColorExact
      };
    }
    return {
      backgroundColor: corPrimaria,
      color: corTextoTarja,
      ...printColorExact
    };
  })();

  const photoSizeClasses = isVerticalCard
    ? tamanhoFoto === 'maximo'
      ? 'h-[112px] w-[92px]'
      : tamanhoFoto === 'grande'
      ? 'h-[98px] w-[80px]'
      : 'h-[86px] w-[70px]'
    : tamanhoFoto === 'maximo'
    ? 'h-[112px] w-[88px]'
    : tamanhoFoto === 'grande'
    ? 'h-[104px] w-[82px]'
    : 'h-[92px] w-[72px]';

  const qrSize = isVerticalCard ? 40 : 44;

  return (
    <div
      className={`border-2 rounded-xl shadow-xs hover:shadow-md transition-shadow relative flex flex-col justify-between print:shadow-none print:break-inside-avoid select-none overflow-hidden ${
        isVerticalCard ? 'min-h-[325px]' : 'min-h-[246px]'
      }`}
      style={{
        borderColor: corBorda,
        color: corTextoCorpo,
        backgroundColor: corFundoFrente,
        ...printColorExact
      }}
    >
      {/* FRENTE DO PASSE DO FUNCIONÁRIO */}
      {(visualizacao === 'frente' || visualizacao === 'ambos') && (
        <div
          className={`relative flex flex-col justify-between flex-1 ${
            formato === 'moderno_faixa' ? 'pl-3 pr-2 py-2' : 'p-2'
          }`}
          style={backgroundStyle}
        >
          {usarMarcaAguaLogo && logoValido && opacidadeMarcaDagua > 0 && (
            <img
              src={logoValido}
              alt=""
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center z-0"
              style={{ opacity: opacidadeMarcaDagua, ...printColorExact }}
            />
          )}

          {formato === 'moderno_faixa' && (
            <div
              className="absolute left-0 top-0 bottom-0 w-2 z-[5]"
              style={{
                background: `linear-gradient(180deg, ${corPrimaria} 0%, ${corSecundaria} 100%)`,
                ...printColorExact
              }}
            />
          )}

          {/* Cabeçalho Institucional */}
          {formato === 'bicolor_institucional' ? (
            <div
              className="-mx-2 -mt-2 px-2.5 py-1.5 mb-1 flex items-center justify-between gap-1.5 relative z-10"
              style={{
                backgroundColor: corPrimaria,
                color: corTextoTarja,
                borderBottom: `3px solid ${corSecundaria}`,
                ...printColorExact
              }}
            >
              {isAtivo('insignia') && (
                <div className="h-7 w-7 flex items-center justify-center shrink-0 bg-white/95 rounded-full p-0.5">
                  <InsigniaAngola size={22} />
                </div>
              )}

              <div className="flex-1 text-center min-w-0 px-1">
                <p className="text-[6.5px] font-black uppercase opacity-90 tracking-wider leading-[1.15]">
                  República de Angola • {escola.provincia || 'Luanda'} ({escola.municipio || 'Luanda'})
                </p>
                <h4 className="text-[8px] font-black uppercase whitespace-normal break-words leading-[1.15] mt-0.5">
                  {escola.nomeOficial}
                </h4>
              </div>

              {isAtivo('logotipo') && (
                <div className="h-7 w-7 flex items-center justify-center shrink-0 bg-white/95 rounded p-0.5">
                  {logoValido ? (
                    <img src={logoValido} alt="Logo" className="h-6 w-6 object-contain rounded" />
                  ) : (
                    <Award className="h-5 w-5" style={{ color: corPrimaria }} />
                  )}
                </div>
              )}
            </div>
          ) : (
            <div
              className="border-b pb-1 flex items-center justify-between gap-1.5 relative z-10"
              style={{ borderColor: `${corPrimaria}45`, ...printColorExact }}
            >
              {isAtivo('insignia') && (
                <div className="h-7 w-7 flex items-center justify-center shrink-0">
                  <InsigniaAngola size={24} />
                </div>
              )}

              <div className="flex-1 text-center min-w-0 px-1">
                <p className="text-[6.5px] font-black uppercase opacity-80 tracking-wider leading-[1.15]">
                  República de Angola
                </p>
                <p className="text-[6.5px] font-bold uppercase opacity-75 whitespace-normal break-words leading-[1.15]">
                  Província: {escola.provincia || 'Luanda'} • Município: {escola.municipio || 'Luanda'}
                </p>
                <h4
                  className="text-[8px] font-black uppercase whitespace-normal break-words leading-[1.15] mt-0.5"
                  style={{ color: corPrimaria, ...printColorExact }}
                >
                  {escola.nomeOficial}
                </h4>
              </div>

              {isAtivo('logotipo') && (
                <div className="h-7 w-7 flex items-center justify-center shrink-0">
                  {logoValido ? (
                    <img src={logoValido} alt="Logo" className="h-7 w-7 object-contain rounded" />
                  ) : (
                    <Award className="h-5 w-5" style={{ color: corPrimaria }} />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tarja Oficial */}
          <div
            className="text-center py-0.5 my-1 rounded-xs shadow-2xs relative z-10"
            style={tarjaStyle}
          >
            <span className="text-[7.5px] font-black uppercase tracking-wider block">
              Passe de Funcionário • {periodoBadge}
            </span>
          </div>

          {/* Corpo do Passe */}
          <div
            className={`relative z-10 my-auto flex ${
              isVerticalCard
                ? 'flex-col items-center text-center gap-1.5 py-1'
                : `items-center gap-2 ${posFoto === 'direita' ? 'flex-row-reverse' : 'flex-row'}`
            }`}
          >
            {isAtivo('foto') && (
              <div className="shrink-0 flex flex-col items-center">
                {funcionario.fotoUrl && funcionario.fotoUrl.trim() !== '' ? (
                  <img
                    src={funcionario.fotoUrl}
                    alt={funcionario.nomeCompleto}
                    className={`${photoSizeClasses} rounded-md object-cover border-2 shadow-2xs`}
                    style={{ borderColor: corPrimaria, ...printColorExact }}
                  />
                ) : (
                  <div
                    className={`${photoSizeClasses} rounded-md border-2 bg-slate-100 flex flex-col items-center justify-center text-[8px] text-gray-400 font-bold shadow-2xs`}
                    style={{ borderColor: `${corPrimaria}80`, ...printColorExact }}
                  >
                    <User className="h-7 w-7 text-gray-300 mb-0.5" />
                    <span>FOTO 3x4</span>
                  </div>
                )}
              </div>
            )}

            {/* Dados Profissionais Selecionados pela Direção */}
            <div
              className={`flex-1 min-w-0 text-[8.5px] leading-[1.2] space-y-0.5 ${isVerticalCard ? 'w-full' : ''}`}
              style={{ color: corTextoCorpo }}
            >
              {isAtivo('nome') && (
                <div
                  className="font-black uppercase whitespace-normal break-words text-[9px] leading-[1.15]"
                  style={{ color: corPrimaria, ...printColorExact }}
                >
                  {funcionario.nomeCompleto}
                </div>
              )}

              {isAtivo('cargo') && (
                <div className="whitespace-normal break-words font-bold text-[8.5px]">
                  Função: <strong style={{ color: corPrimaria }}>{cargoLabel}</strong>
                </div>
              )}

              {isAtivo('categoria') && (
                <div className="whitespace-normal break-words text-[8px]">
                  Categoria: <strong>{categoriaLabel}</strong>
                </div>
              )}

              {isAtivo('departamentoDisciplinas') && departamentoOuDisciplinas && (
                <div className="whitespace-normal break-words text-[8px]">
                  {departamentoOuDisciplinas}
                </div>
              )}

              {isAtivo('numeroAgente') && (
                <div className="font-mono whitespace-normal break-words text-[8px] tabular-nums">
                  Agente Nº: <strong>{numAgente}</strong>
                </div>
              )}

              {isAtivo('numeroBI') && (
                <div className="font-mono whitespace-normal break-words text-[8px] tabular-nums">
                  {docInfo.rotulo} <strong>{docInfo.numero}</strong>
                </div>
              )}

              {isAtivo('grauAcademico') && grauLabel && (
                <div className="whitespace-normal break-words text-[7.5px] opacity-90">
                  Habilitações: <strong>{grauLabel}</strong>
                </div>
              )}

              {isAtivo('regimeContrato') && contratoLabel && (
                <div className="whitespace-normal break-words text-[7.5px] opacity-90">
                  Vínculo: <strong>{contratoLabel}</strong>
                </div>
              )}

              {isAtivo('telefone') && funcionario.telefone && (
                <div className="whitespace-normal break-words text-[7.5px] inline-flex items-center gap-1 mr-2">
                  <Phone className="h-2.5 w-2.5 inline shrink-0" style={{ color: corSecundaria }} />
                  <span className="tabular-nums"><strong>{funcionario.telefone}</strong></span>
                </div>
              )}

              {isAtivo('email') && funcionario.email && (
                <div className="whitespace-normal break-words text-[7.5px] inline-flex items-center gap-1">
                  <Mail className="h-2.5 w-2.5 inline shrink-0" style={{ color: corSecundaria }} />
                  <span>{funcionario.email}</span>
                </div>
              )}

              {isAtivo('dataAdmissao') && funcionario.dataAdmissao && (
                <div className="whitespace-normal break-words text-[7.5px] opacity-85 tabular-nums">
                  Admissão: <strong>{formatarDataPassPt(funcionario.dataAdmissao)}</strong>
                </div>
              )}
            </div>

            {isAtivo('qrCode') && (
              <div className="shrink-0 flex flex-col items-center justify-center gap-0.5">
                <OfficialQrCode
                  value={gerarPayloadQrFuncionario(funcionario, escola, periodoBadge)}
                  size={qrSize}
                  className="border-gray-300 bg-white"
                />
              </div>
            )}
          </div>

          {/* Código de barras opcional */}
          {isAtivo('codigoBarras') && (
            <div className="mt-1 flex items-center justify-center relative z-10">
              {renderBarcodeBars(numAgente || funcionario.id, corPrimaria)}
            </div>
          )}

          {/* Rodapé Oficial: Validade Plurianual (1-5 anos) & Assinatura da Direção */}
          <div
            className="pt-1 mt-1 border-t flex items-end justify-between gap-1.5 text-[7.5px] relative z-10"
            style={{ borderColor: `${corSecundaria}55`, color: corTextoCorpo, ...printColorExact }}
          >
            {isAtivo('validade') && (
              <div className="shrink-0 leading-tight tabular-nums">
                <span className="block text-[6.5px] opacity-80">Emissão: {emissaoFormatada}</span>
                <span>
                  Val.: <strong>{validadeFormatada}{anosLabel}</strong>
                </span>
              </div>
            )}

            {isAtivo('assinaturaDiretor') && (
              <div className="flex-1 flex flex-col items-center justify-end text-center min-w-0">
                <OfficialSignatureStamp
                  escola={escola}
                  cargoRole="DiretorGeral"
                  documentoTipo="passes_funcionario"
                  tituloCargo={tituloDiretorOficial}
                  nomeAssinante={nomeDiretorCompleto}
                  assinaturaUrlOverride={passConfig.assinaturaDiretorUrl}
                  chancelaAtiva={passConfig.chancelaDigitalAtiva !== false}
                  alturaPx={passConfig.assinaturaAlturaPx}
                  larguraPx={passConfig.assinaturaLarguraPx}
                  offsetYPx={passConfig.assinaturaOffsetYPx}
                  ajusteOverride={passConfig.assinaturaConfig}
                  compact
                  textColor={corTextoCorpo}
                  labelClassName="text-[6.5px] font-bold uppercase leading-[1.1] whitespace-normal break-words max-w-full relative z-0"
                  lineWidthClassName="border-b border-gray-500 w-24 mt-2.5 relative z-0"
                  nameClassName="font-bold text-[7px] leading-[1.1] mt-0.5 whitespace-normal break-words max-w-full relative z-0"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* VERSO DO PASSE FUNCIONAL */}
      {(visualizacao === 'verso' || visualizacao === 'ambos') &&
        (passConfig.mostrarVerso !== false || visualizacao === 'verso') && (
          <div
            className={`p-2.5 bg-gray-50 relative overflow-hidden flex flex-col justify-between flex-1 text-[8px] leading-tight text-gray-800 ${
              visualizacao === 'ambos' ? 'border-t border-dashed' : ''
            }`}
            style={{
              borderColor: corSecundaria,
              ...printColorExact
            }}
          >
            {usarMarcaAguaLogo && logoValido && opacidadeMarcaDagua > 0 && (
              <img
                src={logoValido}
                alt=""
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center z-0"
                style={{ opacity: opacidadeMarcaDagua, ...printColorExact }}
              />
            )}
            <div className="relative z-10">
              <div
                className="text-center font-black uppercase text-[8.5px] border-b pb-1"
                style={{ color: corPrimaria, borderColor: `${corPrimaria}35`, ...printColorExact }}
              >
                Regulamento de Identificação Funcional
              </div>
              <ul className="list-disc pl-3 pt-1.5 space-y-1">
                {(passConfig.regrasVerso || []).map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="relative z-10 pt-1.5 border-t border-gray-200 flex items-center justify-between text-[7.5px] mt-1 tabular-nums">
              <div>
                <span>
                  Emissão: <strong>{emissaoFormatada}</strong> · Val.: <strong>{validadeFormatada}</strong>
                </span>
              </div>
              <div className="text-right">
                <span className="font-bold" style={{ color: corPrimaria }}>
                  {escola.nomeOficial}
                </span>
              </div>
            </div>
          </div>
        )}
    </div>
  );
};
