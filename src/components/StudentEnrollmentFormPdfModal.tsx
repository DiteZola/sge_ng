import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Download,
  Printer,
  FileText,
  User,
  CheckCircle2,
  FileCheck2
} from 'lucide-react';
import { Aluno, Escola, Funcionario, Turma } from '../types';
import { dbService } from '../services/storage';
import { InsigniaAngola } from '../constants/insignia';
import { OfficialQrCode, gerarPayloadQrDocumento } from '../utils/qrCodeUtils';
import { downloadElementAsPdf, imprimirElementoDiretamente } from '../utils/pdfGenerator';
import { formatarDataAngolana } from '../utils/dateFormat';
import { isSegundoCiclo, normalizarClasse } from '../services/academicHierarchyService';
import {
  obterNomeDiretorGeral,
  obterTituloDiretorSimples,
  obterTituloEncarregado
} from '../utils/directorHelper';
import {
  formatarDataExtensoAngola,
  interpolarTextoDocumento,
  limparMencoesSoftwareTexto,
  mesclarCamposDocumento,
  resolverOrientacaoPdfDocumento
} from '../utils/documentTemplateResolver';

export interface StudentEnrollmentFormPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  escola: Escola;
  aluno: Aluno | null;
  turmas: Turma[];
  currentUser?: Funcionario;
  tipoAto?: 'Matricula' | 'Confirmacao';
  classeAnterior?: string;
}

export const StudentEnrollmentFormPdfModal: React.FC<StudentEnrollmentFormPdfModalProps> = ({
  isOpen,
  onClose,
  escola,
  aluno,
  turmas,
  currentUser,
  tipoAto,
  classeAnterior
}) => {
  const [configSistema] = useState(() => dbService.getConfiguracaoSistema());
  const configDoc = useMemo(
    () => dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'ficha_matricula_confirmacao'),
    [escola.id, isOpen]
  );

  const [atoSelecionado, setAtoSelecionado] = useState<'Matricula' | 'Confirmacao'>(() =>
    tipoAto || aluno?.tipoUltimoAtoMatricula || 'Matricula'
  );
  const [orientacao, setOrientacao] = useState<'portrait' | 'landscape'>(() =>
    resolverOrientacaoPdfDocumento(configDoc, 'portrait')
  );
  const [gerandoPdf, setGerandoPdf] = useState(false);

  useEffect(() => {
    if (isOpen && aluno) {
      setAtoSelecionado(tipoAto || aluno.tipoUltimoAtoMatricula || 'Matricula');
      setOrientacao(resolverOrientacaoPdfDocumento(configDoc, 'portrait'));
    }
  }, [isOpen, aluno?.id, tipoAto, aluno?.tipoUltimoAtoMatricula, configDoc]);

  const turmaAluno = useMemo(() => {
    if (!aluno) return undefined;
    return turmas.find(t => t.id === aluno.turmaId);
  }, [aluno, turmas]);

  if (!isOpen || !aluno) return null;

  const campos = mesclarCamposDocumento(configDoc);
  const ehConfirmacao = atoSelecionado === 'Confirmacao';
  const classeAtual = normalizarClasse(aluno.classeId || turmaAluno?.classe || '');
  const mostrarCurso = Boolean(
    campos.mostrarCurso &&
      isSegundoCiclo(classeAtual) &&
      (aluno.curso || turmaAluno?.curso)
  );
  const cursoExibido = mostrarCurso ? aluno.curso || turmaAluno?.curso || '—' : '';

  const turnoExibido =
    turmaAluno?.turno ||
    aluno.turno ||
    (aluno.periodo === 'Matinal'
      ? 'Manhã'
      : aluno.periodo === 'Vespertino'
      ? 'Tarde'
      : aluno.periodo === 'Noturno'
      ? 'Noite'
      : aluno.periodo || 'Manhã');

  const anoLectivo =
    aluno.anoLectivo || aluno.anoMatricula || turmaAluno?.anoLectivo || escola.anoLectivoActivo || '';

  const funcionariosEscola = dbService.getFuncionarios(escola.id);
  const nomeDiretor = obterNomeDiretorGeral(escola, funcionariosEscola);
  const tituloDiretor = obterTituloDiretorSimples(escola, funcionariosEscola);

  const operadorLogado = currentUser || dbService.getCurrentUser();
  const operadorResponsavelNome =
    (aluno.matriculadoPorNome || '').trim() ||
    (operadorLogado?.nomeCompleto || '').trim() ||
    nomeDiretor;
  const operadorResponsavelCargo =
    (aluno.matriculadoPorCargo || '').trim() ||
    (operadorLogado?.cargo || '').trim() ||
    (operadorLogado?.role === 'DiretorGeral'
      ? 'Director(a) Geral'
      : operadorLogado?.role === 'SubdiretorPedagogico'
      ? 'Subdirector(a) Pedagógico(a)'
      : operadorLogado?.role === 'SubdiretorAdministrativo' || operadorLogado?.role === 'SubdirectorAdministrativo'
      ? 'Subdirector(a) Administrativo(a)'
      : operadorLogado?.role === 'ChefeSecretaria'
      ? 'Chefe da Secretaria'
      : 'Secretaria Escolar');

  const dataAtoIso = aluno.dataUltimaMatriculaConfirmacao || aluno.cadastradoEm || new Date().toISOString();
  const dataAtoDate = new Date(dataAtoIso);
  const dataExtensoAto = formatarDataExtensoAngola(isNaN(dataAtoDate.getTime()) ? new Date() : dataAtoDate);
  const cidadeOuEscola = (escola.municipio || escola.provincia || escola.nomeOficial || 'Angola').trim();

  const encarregadoNome = (aluno.nomeEncarregado || aluno.encarregadoNome || '').trim();
  const encarregadoTel = (aluno.telefoneEncarregado || aluno.encarregadoTelefone || aluno.telefone || '').trim();
  const tituloEncarregado = obterTituloEncarregado(aluno.encarregadoParentesco, encarregadoNome);

  const tituloBaseConfigurado = limparMencoesSoftwareTexto(configDoc?.tituloOficial);
  const tituloDocumentoFinal =
    tituloBaseConfigurado &&
    !tituloBaseConfigurado.toLowerCase().includes('matrícula / confirmação')
      ? tituloBaseConfigurado
      : ehConfirmacao
      ? 'FICHA OFICIAL DE CONFIRMAÇÃO DE MATRÍCULA'
      : 'FICHA OFICIAL DE MATRÍCULA';

  const ctxTemplate = {
    escola,
    aluno,
    turma: turmaAluno,
    anoLectivo,
    camposDados: campos
  };

  const cabecalhoLinhas = limparMencoesSoftwareTexto(
    interpolarTextoDocumento(
      configDoc?.textoCabecalho ||
        `REPÚBLICA DE ANGOLA\nMINISTÉRIO DA EDUCAÇÃO\n${escola.governoProvincial || `Governo Provincial de ${escola.provincia || 'Luanda'}`}\n${escola.gabineteEducacao || 'Gabinete Provincial da Educação'}`,
      ctxTemplate
    )
  )
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  const textoAbertura = limparMencoesSoftwareTexto(
    interpolarTextoDocumento(
      configDoc?.textoCorpoAbertura ||
        (ehConfirmacao
          ? 'Pela presente Ficha Oficial confirma-se a renovação de matrícula e o enquadramento escolar do(a) estudante abaixo identificado(a), sob responsabilidade do seu Encarregado de Educação e conferência do pessoal da Direcção/Secretaria.'
          : 'Pela presente Ficha Oficial averba-se a matrícula do(a) estudante abaixo identificado(a), com aceitação das normas internas do estabelecimento de ensino e conferência do pessoal da Direcção/Secretaria.'),
      ctxTemplate
    )
  );

  const textoFechamento = limparMencoesSoftwareTexto(
    interpolarTextoDocumento(
      configDoc?.textoFechamento ||
        'Os signatários declaram que as informações constantes nesta ficha são verdadeiras e comprometem-se ao cumprimento do regulamento interno da instituição de ensino.',
      ctxTemplate
    )
  );

  const textoRodape = limparMencoesSoftwareTexto(
    interpolarTextoDocumento(configDoc?.textoRodape, ctxTemplate)
  );

  const docElementId = 'ficha-oficial-matricula-confirmacao-pdf';

  const handleBaixarPdf = async () => {
    const el = document.getElementById(docElementId);
    if (!el || gerandoPdf) return;
    setGerandoPdf(true);
    try {
      const slugAto = ehConfirmacao ? 'Confirmacao_Matricula' : 'Ficha_Matricula';
      const nomeLimpo = (aluno.nomeCompleto || 'Estudante').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');
      await downloadElementAsPdf(el, `${slugAto}_${nomeLimpo}_${anoLectivo.replace(/[\/\\]/g, '-')}`, {
        orientation: orientacao,
        format: 'a4',
        margins: { top: 8, right: 8, bottom: 8, left: 8 },
        scale: 2.2
      });
    } finally {
      setGerandoPdf(false);
    }
  };

  const handleImprimir = () => {
    const el = document.getElementById(docElementId);
    if (!el) return;
    imprimirElementoDiretamente(
      el,
      `${tituloDocumentoFinal} - ${aluno.nomeCompleto}`,
      {
        orientation: orientacao,
        format: 'a4',
        margins: { top: 8, right: 8, bottom: 8, left: 8 }
      }
    );
  };

  const escolaLogoSrc = escola.logotipoUrl || escola.logotipo;
  const exibirInsignia = configDoc?.disposicao?.exibirInsigniaRepublica !== false;
  const exibirLogo = Boolean(configDoc?.disposicao?.exibirLogoEscola && escolaLogoSrc);
  const logoSize =
    configDoc?.disposicao?.tamanhoFonte === 'grande'
      ? 62
      : configDoc?.disposicao?.tamanhoFonte === 'compacto'
      ? 46
      : 54;
  const exibirQr = configDoc?.disposicao?.exibirCodigoQR !== false;
  const exibirVistoDiretor = configDoc?.disposicao?.exibirAssinaturaDiretor !== false;

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-5xl w-full border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col max-h-[95vh]">
        {/* Barra Superior de Controlos */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900 rounded-t-2xl no-print">
          <div className="flex items-center space-x-2.5">
            <div className={`p-2 rounded-xl ${ehConfirmacao ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
              {ehConfirmacao ? <FileCheck2 className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {ehConfirmacao ? 'Ficha de Confirmação de Matrícula (PDF)' : 'Ficha de Matrícula do Estudante (PDF)'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {aluno.nomeCompleto} • {classeAtual ? (classeAtual === 'Iniciação' ? 'Iniciação' : `${classeAtual} Classe`) : 'Sem classe'} • {anoLectivo}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Alternador Matrícula / Confirmação */}
            <div className="inline-flex bg-slate-200/80 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setAtoSelecionado('Matricula')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  !ehConfirmacao
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/60'
                }`}
              >
                Matrícula
              </button>
              <button
                type="button"
                onClick={() => setAtoSelecionado('Confirmacao')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  ehConfirmacao
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/60'
                }`}
              >
                Confirmação
              </button>
            </div>

            <select
              value={orientacao}
              onChange={(e) => setOrientacao(e.target.value as 'portrait' | 'landscape')}
              className="px-2.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 cursor-pointer"
              title="Disposição da Folha A4"
            >
              <option value="portrait">Vertical (Retrato)</option>
              <option value="landscape">Paisagem (Horizontal)</option>
            </select>

            <button
              type="button"
              disabled={gerandoPdf}
              onClick={handleBaixarPdf}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 shadow-xs cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{gerandoPdf ? 'A gerar PDF...' : 'Baixar Ficha em PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handleImprimir}
              className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 shadow-xs cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir A4</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              title="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Folha Oficial A4 Pré-visualizada */}
        <div className="p-4 sm:p-6 overflow-y-auto bg-slate-200/70 dark:bg-slate-950/60 flex-1">
          <div
            id={docElementId}
            data-doc-root="true"
            className={`bg-white text-black mx-auto border border-gray-800 shadow-xl p-6 sm:p-8 print:shadow-none print:border-none ${
              orientacao === 'landscape' ? 'max-w-[297mm]' : 'max-w-[210mm]'
            }`}
            style={{ fontFamily: "'Times New Roman', Georgia, serif" }}
          >
            {/* Cabeçalho Institucional + Foto 3x4 */}
            <div className="flex items-start justify-between gap-4 border-b-2 border-black pb-3 mb-4">
              {/* Espaço esquerdo (ou Logo) */}
              <div className="w-24 shrink-0 flex items-center justify-start">
                {exibirLogo && escolaLogoSrc && (
                  <img
                    src={escolaLogoSrc}
                    alt={escola.nomeOficial}
                    style={{ height: logoSize, width: logoSize }}
                    className="object-contain"
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>

              {/* Centro: Insígnia e Títulos */}
              <div className="flex-1 text-center space-y-0.5">
                {exibirInsignia && (
                  <div className="flex justify-center mb-1">
                    {configSistema.insigniaNacionalUrl ? (
                      <img
                        src={configSistema.insigniaNacionalUrl}
                        alt="Insígnia da República de Angola"
                        style={{ height: logoSize, width: logoSize }}
                        className="object-contain mx-auto"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <InsigniaAngola size={logoSize} />
                    )}
                  </div>
                )}
                {cabecalhoLinhas.map((linha, i) => (
                  <p
                    key={`cab-ficha-${i}`}
                    className={
                      i === 0
                        ? 'text-[11px] font-bold uppercase tracking-widest'
                        : 'text-[10px] font-semibold uppercase text-gray-800'
                    }
                  >
                    {linha}
                  </p>
                ))}
                <h1 className="text-sm font-black uppercase text-gray-950 pt-0.5">
                  {escola.nomeOficial}
                </h1>
                {campos.mostrarNif && (escola.nif || escola.codigoEscola) && (
                  <p className="text-[9px] text-gray-700">
                    {escola.codigoEscola ? `Cód. MED: ${escola.codigoEscola}` : ''}
                    {escola.codigoEscola && escola.nif ? ' • ' : ''}
                    {escola.nif ? `NIF: ${escola.nif}` : ''}
                  </p>
                )}
              </div>

              {/* Direita: Fotografia 3x4 do Estudante */}
              <div className="w-24 shrink-0 flex flex-col items-end">
                {campos.mostrarFoto !== false ? (
                  <div className="w-20 h-24 border border-black bg-gray-50 flex flex-col items-center justify-center overflow-hidden">
                    {aluno.fotoUrl ? (
                      <img
                        src={aluno.fotoUrl}
                        alt={aluno.nomeCompleto}
                        className="w-full h-full object-cover"
                        crossOrigin="anonymous"
                      />
                    ) : (
                      <div className="text-center text-gray-400 p-1">
                        <User className="w-6 h-6 mx-auto mb-0.5" />
                        <span className="text-[8px] uppercase font-bold block">Foto 3x4</span>
                      </div>
                    )}
                  </div>
                ) : (
                  exibirLogo && configDoc?.disposicao?.alinhamentoLogo === 'duplo' && escolaLogoSrc && (
                    <img
                      src={escolaLogoSrc}
                      alt={escola.nomeOficial}
                      style={{ height: logoSize, width: logoSize }}
                      className="object-contain"
                      referrerPolicy="no-referrer"
                    />
                  )
                )}
              </div>
            </div>

            {/* Faixa Título do Documento */}
            <div className="text-center mb-4">
              <div className="inline-block border-2 border-black px-5 py-1.5 bg-gray-100">
                <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-black">
                  {tituloDocumentoFinal}
                </h2>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-4 text-[11px]">
                <span>
                  Ano Lectivo: <strong className="font-bold">{anoLectivo || '—'}</strong>
                </span>
                {campos.mostrarNumeroProcessoMatricula !== false && (
                  <>
                    <span>
                      Nº Matrícula: <strong className="font-mono">{aluno.codigoMatricula || '—'}</strong>
                    </span>
                    <span>
                      Nº Processo: <strong className="font-mono">{aluno.numeroProcesso || aluno.codigoMatricula || '—'}</strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            {textoAbertura && (
              <p className="text-[11px] leading-relaxed text-justify mb-3 text-gray-900">
                {textoAbertura}
              </p>
            )}

            {/* SECÇÃO I: IDENTIFICAÇÃO CIVIL DO ESTUDANTE */}
            <div className="mb-3">
              <h3 className="text-[11px] font-black uppercase bg-gray-200 border border-black px-2.5 py-1">
                I. Identificação do(a) Estudante
              </h3>
              <table className="w-full border-collapse border border-black text-[11px]">
                <tbody>
                  <tr>
                    <td className="border border-black px-2.5 py-1.5" colSpan={2}>
                      <span className="text-gray-700">Nome Completo: </span>
                      <strong className="font-bold text-black">{aluno.nomeCompleto}</strong>
                    </td>
                    <td className="border border-black px-2.5 py-1.5 w-32">
                      <span className="text-gray-700">Sexo: </span>
                      <span>{aluno.genero === 'F' ? 'Feminino' : 'Masculino'}</span>
                    </td>
                  </tr>
                  <tr>
                    {campos.mostrarDataNascimento !== false && (
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Data de Nascimento: </span>
                        <span>{formatarDataAngolana(aluno.dataNascimento) || '—'}</span>
                      </td>
                    )}
                    {campos.mostrarBI !== false && (
                      <td className="border border-black px-2.5 py-1.5" colSpan={campos.mostrarDataNascimento === false ? 2 : 1}>
                        <span className="text-gray-700">Documento ({aluno.tipoDocumento || 'B.I.'}): </span>
                        <span className="font-mono">{aluno.numeroDocumento || aluno.numeroBI || '—'}</span>
                      </td>
                    )}
                    <td className="border border-black px-2.5 py-1.5">
                      <span className="text-gray-700">Emissão Doc.: </span>
                      <span>{aluno.dataEmissaoBI ? formatarDataAngolana(aluno.dataEmissaoBI) : '—'}</span>
                    </td>
                  </tr>
                  {campos.mostrarNaturalidadeProvincia !== false && (
                    <tr>
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Naturalidade: </span>
                        <span>{aluno.naturalidade || '—'}</span>
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Província / Município: </span>
                        <span>{[aluno.municipioNascimento || aluno.municipio, aluno.provinciaOrigem].filter(Boolean).join(', ') || '—'}</span>
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Nacionalidade: </span>
                        <span>{aluno.nacionalidade || 'Angolana'}</span>
                      </td>
                    </tr>
                  )}
                  {campos.mostrarFiliacao !== false && (
                    <tr>
                      <td className="border border-black px-2.5 py-1.5" colSpan={2}>
                        <span className="text-gray-700">Filiação — Pai: </span>
                        <span>{aluno.nomePai || '—'}</span>
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Mãe: </span>
                        <span>{aluno.nomeMae || '—'}</span>
                      </td>
                    </tr>
                  )}
                  {campos.mostrarResidencia !== false && (
                    <tr>
                      <td className="border border-black px-2.5 py-1.5" colSpan={3}>
                        <span className="text-gray-700">Residência / Morada: </span>
                        <span>{aluno.endereco || aluno.residencia || aluno.bairro || '—'}</span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* SECÇÃO II: ENQUADRAMENTO ACADÉMICO */}
            <div className="mb-3">
              <h3 className="text-[11px] font-black uppercase bg-gray-200 border border-black px-2.5 py-1">
                II. Enquadramento Académico ({ehConfirmacao ? 'Confirmação de Matrícula' : 'Matrícula'})
              </h3>
              <table className="w-full border-collapse border border-black text-[11px]">
                <tbody>
                  <tr>
                    <td className="border border-black px-2.5 py-1.5">
                      <span className="text-gray-700">Tipo de Acto: </span>
                      <strong className="font-bold">
                        {ehConfirmacao ? 'Confirmação / Renovação de Matrícula' : 'Nova Matrícula / Inscrição'}
                      </strong>
                    </td>
                    <td className="border border-black px-2.5 py-1.5">
                      <span className="text-gray-700">Classe: </span>
                      <strong className="font-bold">
                        {classeAtual ? (classeAtual === 'Iniciação' ? 'Iniciação' : `${classeAtual} Classe`) : '—'}
                      </strong>
                    </td>
                    <td className="border border-black px-2.5 py-1.5">
                      <span className="text-gray-700">Estado: </span>
                      <span>{aluno.estado || 'Ativo'}</span>
                    </td>
                  </tr>
                  {campos.mostrarTurmaSalaTurno !== false && (
                    <tr>
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Turma: </span>
                        <span>{turmaAluno?.nome || 'Por atribuir'}</span>
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Sala: </span>
                        <span>{turmaAluno?.sala || '—'}</span>
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Turno / Período: </span>
                        <span>{turnoExibido}</span>
                      </td>
                    </tr>
                  )}
                  {(mostrarCurso || (ehConfirmacao && classeAnterior)) && (
                    <tr>
                      {mostrarCurso && (
                        <td className="border border-black px-2.5 py-1.5" colSpan={ehConfirmacao && classeAnterior ? 2 : 3}>
                          <span className="text-gray-700">Curso / Especialidade (IIº Ciclo): </span>
                          <span>{cursoExibido}</span>
                        </td>
                      )}
                      {ehConfirmacao && classeAnterior && (
                        <td className="border border-black px-2.5 py-1.5" colSpan={mostrarCurso ? 1 : 3}>
                          <span className="text-gray-700">Classe Anterior: </span>
                          <span>{classeAnterior === 'Iniciação' ? 'Iniciação' : `${classeAnterior} Classe`}</span>
                        </td>
                      )}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* SECÇÃO III: ENCARREGADO DE EDUCAÇÃO */}
            {campos.mostrarEncarregado !== false && (
              <div className="mb-3">
                <h3 className="text-[11px] font-black uppercase bg-gray-200 border border-black px-2.5 py-1">
                  III. Identificação do(a) Encarregado(a) de Educação
                </h3>
                <table className="w-full border-collapse border border-black text-[11px]">
                  <tbody>
                    <tr>
                      <td className="border border-black px-2.5 py-1.5" colSpan={2}>
                        <span className="text-gray-700">Nome do(a) Encarregado(a): </span>
                        <strong className="font-bold">{encarregadoNome || '—'}</strong>
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Parentesco: </span>
                        <span>{aluno.encarregadoParentesco || '—'}</span>
                      </td>
                    </tr>
                    <tr>
                      {campos.mostrarContactoEncarregado !== false && (
                        <td className="border border-black px-2.5 py-1.5">
                          <span className="text-gray-700">Contacto Telefónico: </span>
                          <span className="font-mono">{encarregadoTel || '—'}</span>
                        </td>
                      )}
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">E-mail: </span>
                        <span>{aluno.encarregadoEmail || '—'}</span>
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        <span className="text-gray-700">Profissão: </span>
                        <span>{aluno.encarregadoProfissao || '—'}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Informação Médica Resumida (se existir) */}
            {(aluno.grupoSanguineo || aluno.alergias || aluno.doencasCronicas || aluno.condicaoEspecial || aluno.restricaoEducacaoFisica) && (
              <div className="mb-3 border border-black px-2.5 py-1.5 text-[10px] bg-gray-50">
                <span className="font-bold uppercase">Notas Clínicas / Emergência: </span>
                {[
                  aluno.grupoSanguineo ? `Grupo Sanguíneo: ${aluno.grupoSanguineo}` : '',
                  aluno.alergias ? `Alergias: ${aluno.alergias}` : '',
                  aluno.doencasCronicas ? `Condição: ${aluno.doencasCronicas}` : '',
                  aluno.condicaoEspecial ? `Obs.: ${aluno.condicaoEspecial}` : '',
                  aluno.restricaoEducacaoFisica ? 'Dispensa/Restrição em Ed. Física' : '',
                  aluno.contactoEmergenciaNome ? `Emergência: ${aluno.contactoEmergenciaNome} (${aluno.contactoEmergenciaTelefone || '—'})` : ''
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </div>
            )}

            {textoFechamento && (
              <p className="text-[10.5px] leading-relaxed text-justify mb-4 text-gray-800">
                {textoFechamento}
              </p>
            )}

            {/* Local e Data Centralizado e em Negrito conforme norma */}
            {campos.mostrarDataLocalExtenso !== false && (
              <div className="text-center font-bold text-[11px] my-4">
                {cidadeOuEscola}, aos {dataExtensoAto}.
              </div>
            )}

            {/* SECÇÃO IV: ASSINATURAS DO ENCARREGADO E DO PESSOAL DA DIRECÇÃO */}
            <div data-pdf-fixed-signatures="true" className="grid grid-cols-12 gap-3 items-end pt-3 text-center text-[11px]">
              {/* Assinatura do Encarregado */}
              <div className="col-span-5 min-w-0">
                <p className="font-bold text-gray-900">
                  {tituloEncarregado}
                </p>
                <div className="w-full max-w-[210px] border-b border-black mx-auto mt-10 mb-1" />
                <p className="font-semibold text-gray-900 text-[10.5px] break-words">
                  {encarregadoNome || '______________________________________'}
                </p>
                {encarregadoTel && (
                  <p className="text-[9px] text-gray-600">Tel.: {encarregadoTel}</p>
                )}
              </div>

              {/* QR Code Central */}
              <div className="col-span-2 flex flex-col items-center justify-center">
                {exibirQr && (
                  <OfficialQrCode
                    value={gerarPayloadQrDocumento({
                      docType: ehConfirmacao ? 'COMPROVATIVO_CONFIRMACAO' : 'COMPROVATIVO_MATRICULA',
                      escolaId: escola.id,
                      docRef: aluno.codigoMatricula || aluno.id,
                      alunoId: aluno.id,
                      alunoNome: aluno.nomeCompleto,
                      anoLectivo
                    })}
                    size={54}
                  />
                )}
              </div>

              {/* Assinatura do Pessoal da Direcção/Secretaria que efectuou o acto */}
              <div className="col-span-5 min-w-0">
                <p className="font-bold text-gray-900">
                  {ehConfirmacao
                    ? 'Pessoal da Direcção (Reconfirmação)'
                    : 'Pessoal da Direcção (Matrícula)'}
                </p>
                <div className="w-full max-w-[210px] border-b border-black mx-auto mt-10 mb-1" />
                <p className="font-semibold text-gray-900 text-[10.5px] break-words">
                  {operadorResponsavelNome}
                </p>
                <p className="text-[9px] text-gray-600">
                  {operadorResponsavelCargo} • {formatarDataAngolana(dataAtoIso)}
                </p>
              </div>
            </div>

            {/* Visto opcional do Director Geral caso seja outro funcionário a efectuar */}
            {exibirVistoDiretor && operadorResponsavelNome.toLowerCase() !== nomeDiretor.toLowerCase() && (
              <div className="mt-5 pt-2 text-center text-[10.5px]">
                <p className="font-bold text-gray-900">Visto / {tituloDiretor}</p>
                <div className="w-52 border-b border-black mx-auto mt-8 mb-1" />
                <p className="font-bold text-gray-900">{nomeDiretor}</p>
              </div>
            )}

            {/* Rodapé Institucional */}
            <div className="mt-5 pt-2 border-t border-gray-300 flex items-center justify-between text-[9px] text-gray-600">
              <span>{textoRodape || `${escola.nomeOficial} • ${ehConfirmacao ? 'Confirmação de Matrícula' : 'Ficha de Matrícula'}`}</span>
              <span>Proc. Nº {aluno.numeroProcesso || aluno.codigoMatricula || '—'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
