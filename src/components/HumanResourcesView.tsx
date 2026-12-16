import React, { useState } from 'react';
import { 
  Briefcase, 
  Calendar, 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Award, 
  Plus, 
  Clock, 
  UserCheck,
  ShieldCheck,
  Search,
  Key,
  Eye,
  EyeOff,
  RefreshCw,
  Trash2,
  Lock,
  Unlock,
  CheckCircle2,
  X,
  Mail,
  Phone,
  GraduationCap,
  Users,
  FileSpreadsheet,
  Printer,
  Download,
  Edit2,
  FileText,
  Upload,
  Camera,
  HeartPulse,
  LayoutGrid,
  List
} from 'lucide-react';
import {
  Funcionario,
  RegistoAssiduidade,
  Escola,
  UserRole,
  Genero,
  FormacaoAcademicaExtra,
  CampoPersonalizadoFuncionario
} from '../types';
import { dbService } from '../services/storage';
import { securityEngine } from '../services/securityEngine';
import { InsigniaAngola } from '../constants/insignia';
import { downloadHtmlDocument, downloadExcelFile } from '../utils/curriculoAngola';
import { downloadElementAsPdf, imprimirElementoDiretamente } from '../utils/pdfGenerator';
import { processarFotoUpload } from '../utils/imageCompressor';
import * as XLSX from 'xlsx';
import { ModalJustificarFaltaFuncionario } from './ModalJustificarFaltaFuncionario';
import { AngolaDateInput } from './AngolaDateInput';
import { LocationPicker, NaturalidadeInput, NacionalidadeInput } from './LocationPicker';
import { locationService } from '../services/locationService';
import { formatarDataAngolana, hojeAngolano } from '../utils/dateFormat';
import { obterNomeDiretorGeral, obterTituloDiretorGeral } from '../utils/directorHelper';
import { resolverOrientacaoPdfDocumento } from '../utils/documentTemplateResolver';
import {
  avaliarEstadoDocumento,
  filtrarDocumentosEmAlertaFuncionarios,
  getDataValidadeFuncionario
} from '../utils/documentExpiryHelper';
import { resolverPermissoesDelegacaoEComissao } from '../utils/delegationAndCommissionHelper';

interface HumanResourcesViewProps {
  escola: Escola;
  currentUser: Funcionario;
  funcionarios: Funcionario[];
  assiduidade: RegistoAssiduidade[];
  onSalvarFuncionario: (func: Funcionario) => void;
  onSalvarRegistoAssiduidade: (registo: RegistoAssiduidade) => void;
  onAtualizarStatusFuncionario?: (funcionarioId: string, status: 'Ativa' | 'Suspensa') => void;
  onRedefinirSenhaFuncionario?: (funcionarioId: string, novaSenha: string) => void;
  onEliminarFuncionario?: (funcionarioId: string) => void;
}

export const HumanResourcesView: React.FC<HumanResourcesViewProps> = ({
  escola,
  currentUser,
  funcionarios,
  assiduidade,
  onSalvarFuncionario,
  onSalvarRegistoAssiduidade,
  onAtualizarStatusFuncionario,
  onRedefinirSenhaFuncionario,
  onEliminarFuncionario
}) => {
  const hojeIso = new Date().toISOString().split('T')[0];
  const [subTab, setSubTab] = useState<'colaboradores' | 'ponto'>('colaboradores');
  const [tipoPeriodoPonto, setTipoPeriodoPonto] = useState<'dia' | 'intervalo'>('dia');
  const [dataSelecionada, setDataSelecionada] = useState(hojeIso);
  const [dataFimSelecionada, setDataFimSelecionada] = useState(hojeIso);
  const [categoriaPontoFiltro, setCategoriaPontoFiltro] = useState<'todos' | 'docentes' | 'administrativos'>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModalPdfPresencas, setShowModalPdfPresencas] = useState(false);
  const [gerandoPdfPresencas, setGerandoPdfPresencas] = useState(false);
  const [funcionarioParaJustificar, setFuncionarioParaJustificar] = useState<Funcionario | null>(null);

  // Modal Novo / Editar Funcionário
  const [showNovoFuncionarioModal, setShowNovoFuncionarioModal] = useState(false);
  const [editingFuncionarioId, setEditingFuncionarioId] = useState<string | null>(null);
  const [nomeCompleto, setNomeCompleto] = useState('');
  const [numeroBI, setNumeroBI] = useState('');
  const [tipoDocumento, setTipoDocumento] = useState<'BI' | 'Passaporte' | 'Cartão de Residente' | 'Outro'>('BI');
  const [genero, setGenero] = useState<Genero>('M');
  const [cargo, setCargo] = useState('');
  const [role, setRole] = useState<UserRole>('Professor');
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [habilitacoes, setHabilitacoes] = useState('');
  const [ehProfessor, setEhProfessor] = useState(true);
  const [ehAdministrativoQueLeciona, setEhAdministrativoQueLeciona] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);

  // Detalhes Civis, Laborais e Financeiros completos (MED Angola)
  const [dataNascimento, setDataNascimento] = useState('');
  const [naturalidade, setNaturalidade] = useState('');
  const [provincia, setProvincia] = useState('Luanda');
  const [municipio, setMunicipio] = useState('Luanda');
  const [pais, setPais] = useState('Angola');
  const [nacionalidade, setNacionalidade] = useState('Angolana');
  const [estadoCivil, setEstadoCivil] = useState('Solteiro(a)');
  const [endereco, setEndereco] = useState('');
  const [dataEmissaoBI, setDataEmissaoBI] = useState('');
  const [localEmissaoBI, setLocalEmissaoBI] = useState('');
  const [dataValidadeBI, setDataValidadeBI] = useState('');
  const [telefoneAlternativo, setTelefoneAlternativo] = useState('');
  const [grauAcademico, setGrauAcademico] = useState<string>('Licenciatura');
  const [instituicaoAcademica, setInstituicaoAcademica] = useState('');
  const [anoConclusaoFormacao, setAnoConclusaoFormacao] = useState('');
  const [outrasFormacoes, setOutrasFormacoes] = useState<FormacaoAcademicaExtra[]>([]);
  const [camposExtrasFormacao, setCamposExtrasFormacao] = useState<CampoPersonalizadoFuncionario[]>([]);
  const [especialidade, setEspecialidade] = useState('');
  const [categoriaProfissional, setCategoriaProfissional] = useState('');
  const [numeroMecanografico, setNumeroMecanografico] = useState('');
  const [situacaoFuncional, setSituacaoFuncional] = useState('Ativo');
  const [tipoContrato, setTipoContrato] = useState('Efetivo');
  const [cargaHorariaSemanal, setCargaHorariaSemanal] = useState(24);
  const [dataAdmissao, setDataAdmissao] = useState(new Date().toISOString().split('T')[0]);
  const [banco, setBanco] = useState('');
  const [iban, setIban] = useState('');
  const [numeroSegurancaSocial, setNumeroSegurancaSocial] = useState('');
  const [nomePai, setNomePai] = useState('');
  const [nomeMae, setNomeMae] = useState('');
  const [nif, setNif] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [grupoSanguineo, setGrupoSanguineo] = useState('O+');
  const [alergias, setAlergias] = useState('');
  const [doencasCronicas, setDoencasCronicas] = useState('');
  const [necessidadesEspeciais, setNecessidadesEspeciais] = useState('');
  const [contactoEmergenciaNome, setContactoEmergenciaNome] = useState('');
  const [contactoEmergenciaTelefone, setContactoEmergenciaTelefone] = useState('');
  const [atestadoMedicoData, setAtestadoMedicoData] = useState('');

  const configSistema = dbService.getConfiguracaoSistema();

  // Modal Ficha Individual Completa
  const [showFichaModal, setShowFichaModal] = useState(false);
  const [funcParaFicha, setFuncParaFicha] = useState<Funcionario | null>(null);

  // Modal Senha
  const [modalSenhaOpen, setModalSenhaOpen] = useState(false);
  const [funcSelecionado, setFuncSelecionado] = useState<Funcionario | null>(null);
  const [novaSenhaInput, setNovaSenhaInput] = useState('');
  const [senhaErro, setSenhaErro] = useState<string | null>(null);

  // Modal Confirmação Eliminação & Detalhes em Miniatura
  const [funcParaEliminar, setFuncParaEliminar] = useState<Funcionario | null>(null);
  const [funcDetalhesModal, setFuncDetalhesModal] = useState<Funcionario | null>(null);
  const [modoListaFuncionarios, setModoListaFuncionarios] = useState<'miniaturas' | 'tabela'>('miniaturas');
  const [apenasDocsEmAlerta, setApenasDocsEmAlerta] = useState(false);

  // Notificações
  const [feedback, setFeedback] = useState<string | null>(null);
  const [erroModalFuncionario, setErroModalFuncionario] = useState<string | null>(null);
  const emitirFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  // Permissão da Direção & Visibilidade de Empregados
  const ehDiretor = currentUser.role === 'DiretorGeral' || currentUser.role === 'AdminGeral';
  const visibilidadeUsuario = dbService.getVisibilidadeEfetivaUsuario(currentUser, escola);
  const podeVerSensiveisDe = (func: Funcionario) =>
    visibilidadeUsuario.dadosSensiveis.verDadosSensiveisFuncionarios || func.id === currentUser.id;
  const podeCadastrarFuncionarios = ehDiretor || (currentUser.role === 'SubdiretorPedagogico' && Boolean(escola.permitirSubdiretorCadastrarFuncionarios));
  const permissoesDC = React.useMemo(
    () => resolverPermissoesDelegacaoEComissao(currentUser, escola.id, escola.anoLectivoActivo),
    [currentUser, escola.id, escola.anoLectivoActivo]
  );
  const temPermissaoAssiduidade = [
    'DiretorGeral',
    'SubdiretorPedagogico',
    'AdminGeral',
    'CoordenadorPedagogico',
    'CoordenadorTurno',
    'ChefeSecretaria'
  ].includes(currentUser.role) || permissoesDC.ehMembroAvaliacaoDesempenho;

  // Apenas funcionários estritamente pertencentes a esta escola (ordenados alfabeticamente)
  const funcionariosDaEscola = funcionarios
    .filter(f =>
      (escola.id === 'todas' || f.escolaId === escola.id || (escola.diretorGeralId && f.id === escola.diretorGeralId)) &&
      f.role !== 'AdminGeral'
    )
    .slice()
    .sort((a, b) => (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' }));

  const docsFuncsAlertaCount = filtrarDocumentosEmAlertaFuncionarios(funcionariosDaEscola).length;

  const filteredFuncionarios = funcionariosDaEscola.filter(f => {
    if (apenasDocsEmAlerta) {
      const avDoc = avaliarEstadoDocumento(getDataValidadeFuncionario(f));
      if (avDoc.estado !== 'caducado' && avDoc.estado !== 'a_caducar') return false;
    }
    return (
      f.nomeCompleto.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.cargo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (f.numeroBI || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (f.numeroAgente || '').toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  // Calcular estatísticas por funcionário
  const statsPorFuncionario = funcionariosDaEscola.map(func => {
    const registos = assiduidade.filter(a => a.funcionarioId === func.id);
    const presentes = registos.filter(a => a.estado === 'Presente').length;
    const faltasInjustificadas = registos.filter(a => a.estado === 'Falta_Injustificada').length;
    const faltasJustificadas = registos.filter(a => a.estado === 'Falta_Justificada').length;
    const totalDias = registos.length;
    const taxaPresenca = totalDias > 0 ? Math.round((presentes / totalDias) * 100) : 100;

    return {
      funcionario: func,
      presentes,
      faltasInjustificadas,
      faltasJustificadas,
      taxaPresenca,
      totalDias
    };
  });

  const comMaisFaltas = [...statsPorFuncionario].sort((a, b) => b.faltasInjustificadas - a.faltasInjustificadas);
  const maisAssiduos = [...statsPorFuncionario].sort((a, b) => b.taxaPresenca - a.taxaPresenca);

  const handleMarcarPresenca = (funcId: string, presente: boolean, justificada = false, motivo = '') => {
    if (!temPermissaoAssiduidade) {
      emitirFeedback('Apenas o Diretor Geral, Subdiretor Pedagógico, Coordenadores ou Chefe da Secretaria têm autorização para assinar o livro de ponto.');
      return;
    }

    const func = funcionarios.find(f => f.id === funcId);
    const estado = presente ? 'Presente' : (justificada ? 'Falta_Justificada' : 'Falta_Injustificada');

    const registo: RegistoAssiduidade = {
      id: `assid-${funcId}-${dataSelecionada}`,
      funcionarioId: funcId,
      funcionarioNome: func?.nomeCompleto || '',
      cargo: func?.cargo || '',
      escolaId: escola.id,
      data: dataSelecionada,
      estado,
      observacao: motivo,
      justificativa: motivo,
      registadoPor: currentUser.nomeCompleto
    };

    onSalvarRegistoAssiduidade(registo);
  };

  const gerarSenhaForte = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
    let pass = 'Educa';
    for (let i = 0; i < 4; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    pass += '!';
    setPassword(pass);
    setNovaSenhaInput(pass);
  };

  const [comprimindoFoto, setComprimindoFoto] = useState(false);

  const handleFotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setComprimindoFoto(true);
    try {
      const res = await processarFotoUpload(file, 500, 0.82);
      if (res.sucesso && res.dataUrl) {
        setFotoUrl(res.dataUrl);
      } else {
        emitirFeedback(res.erro || 'Falha ao processar a fotografia selecionada.');
      }
    } catch (err: any) {
      emitirFeedback(`Erro no processamento da imagem: ${err.message || 'Erro desconhecido'}`);
    } finally {
      setComprimindoFoto(false);
      e.target.value = '';
    }
  };

  const normalizarGrauAcademicoOpcao = (valor?: string) => {
    const mapa: Record<string, string> = {
      'Médio': 'Ensino Médio',
      'Bacharel': 'Bacharelato',
      'Licenciado': 'Licenciatura',
      'Mestre': 'Mestrado',
      'Doutor': 'Doutoramento'
    };
    return (valor && mapa[valor]) || valor || 'Licenciatura';
  };

  const abrirModalNovoFuncionario = () => {
    setErroModalFuncionario(null);
    setEditingFuncionarioId(null);
    setNomeCompleto('');
    setNumeroBI('');
    setTipoDocumento('BI');
    setDataEmissaoBI('');
    setDataValidadeBI('');
    setLocalEmissaoBI('');
    setDataNascimento('');
    setNaturalidade('');
    setProvincia('Luanda');
    setMunicipio('Luanda');
    setPais('Angola');
    setNacionalidade('Angolana');
    setEstadoCivil('Solteiro(a)');
    setNomePai('');
    setNomeMae('');
    setEndereco('');
    setTelefone('');
    setTelefoneAlternativo('');
    setEmail('');
    setGenero('M');
    setCargo('Professor');
    setRole('Professor');
    setGrauAcademico('Licenciatura');
    setInstituicaoAcademica('');
    setAnoConclusaoFormacao('');
    setOutrasFormacoes([]);
    setCamposExtrasFormacao([]);
    setEspecialidade('');
    setHabilitacoes('');
    setCategoriaProfissional('');
    setNumeroMecanografico('');
    setTipoContrato('Efetivo');
    setSituacaoFuncional('Ativo');
    setCargaHorariaSemanal(24);
    setDataAdmissao(new Date().toISOString().split('T')[0]);
    setBanco('');
    setIban('');
    setNumeroSegurancaSocial('');
    setNif('');
    setPassword('');
    setEhProfessor(true);
    setEhAdministrativoQueLeciona(false);
    setFotoUrl('');
    setGrupoSanguineo('O+');
    setAlergias('');
    setDoencasCronicas('');
    setNecessidadesEspeciais('');
    setContactoEmergenciaNome('');
    setContactoEmergenciaTelefone('');
    setAtestadoMedicoData('');
    setShowNovoFuncionarioModal(true);
  };

  const abrirModalEditarFuncionario = (func: Funcionario) => {
    setErroModalFuncionario(null);
    setEditingFuncionarioId(func.id);
    setNomeCompleto(func.nomeCompleto || '');
    setNumeroBI(func.numeroBI || func.bi || func.numeroDocumento || '');
    setTipoDocumento(func.tipoDocumento || 'BI');
    setDataEmissaoBI(func.dataEmissaoBI || '');
    setDataValidadeBI(func.dataValidadeBI || func.validadeBI || '');
    setLocalEmissaoBI(func.localEmissaoBI || func.arquivoIdentificacao || '');
    setDataNascimento(func.dataNascimento || '');
    setNaturalidade(func.naturalidadeMunicipio || func.naturalidade || func.municipio || func.provincia || '');
    setProvincia(func.provincia || func.provinciaOrigem || func.naturalidadeProvincia || 'Luanda');
    setMunicipio(func.municipio || func.municipioResidencia || func.naturalidadeMunicipio || 'Luanda');
    setPais(func.pais || 'Angola');
    setNacionalidade(func.nacionalidade || 'Angolana');
    setEstadoCivil(func.estadoCivil || 'Solteiro(a)');
    setNomePai(func.nomePai || '');
    setNomeMae(func.nomeMae || '');
    setEndereco(func.residencia || func.residenciaAtual || func.bairro || '');
    setTelefone(func.telefone || '');
    setTelefoneAlternativo(func.telefoneAlternativo || '');
    setEmail(func.email || '');
    setGenero(func.genero || 'M');
    setCargo(func.cargo || 'Professor');
    setRole(func.role || 'Professor');
    setGrauAcademico(normalizarGrauAcademicoOpcao(func.grauAcademico || func.habilitacoes));
    setInstituicaoAcademica(func.instituicaoAcademica || '');
    setAnoConclusaoFormacao(func.anoConclusaoFormacao || '');
    setOutrasFormacoes(Array.isArray(func.outrasFormacoes) ? func.outrasFormacoes.map(o => ({ ...o })) : []);
    setCamposExtrasFormacao(Array.isArray(func.camposExtrasFormacao) ? func.camposExtrasFormacao.map(c => ({ ...c })) : []);
    setEspecialidade(func.especialidade || func.habilitacoes || '');
    setHabilitacoes(func.habilitacoes || '');
    setCategoriaProfissional(func.categoriaProfissional || '');
    setNumeroMecanografico(func.numeroAgente || '');
    setTipoContrato(func.tipoContrato || 'Efetivo');
    setSituacaoFuncional(func.situacaoFuncional || 'Ativo');
    setCargaHorariaSemanal(func.cargaHorariaSemanal || 24);
    setDataAdmissao(func.dataAdmissao || new Date().toISOString().split('T')[0]);
    setBanco(func.banco || '');
    setIban(func.iban || '');
    setNumeroSegurancaSocial(func.numeroSegurancaSocial || func.numeroINSS || '');
    setNif(func.nif || func.numeroBI || '');
    setPassword(func.password || '');
    setEhProfessor(func.ehProfessor ?? true);
    setEhAdministrativoQueLeciona(func.ehAdministrativoQueLeciona ?? false);
    setFotoUrl(func.fotoUrl || '');
    setGrupoSanguineo(func.grupoSanguineo || 'O+');
    setAlergias(func.alergias || '');
    setDoencasCronicas(func.doencasCronicas || '');
    setNecessidadesEspeciais(func.necessidadesEspeciais || '');
    setContactoEmergenciaNome(func.contactoEmergenciaNome || '');
    setContactoEmergenciaTelefone(func.contactoEmergenciaTelefone || '');
    setAtestadoMedicoData(func.atestadoMedicoData || '');
    setShowNovoFuncionarioModal(true);
  };

  const handleCreateFuncionario = (e: React.FormEvent) => {
    e.preventDefault();
    setErroModalFuncionario(null);
    if (!nomeCompleto.trim() || !cargo.trim() || !email.trim()) {
      setErroModalFuncionario('Por favor, preencha os campos obrigatórios: Nome Completo, Cargo e Email Institucional.');
      return;
    }

    const normTxt = (v?: string) =>
      String(v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    const normDoc = (v?: string) => String(v || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const normDigits = (v?: string) => String(v || '').replace(/\D/g, '');

    const docNovo = normDoc(numeroBI);
    const emailNovo = email.trim().toLowerCase();
    const telNovo = normDigits(telefone);
    const mecNovo = normTxt(numeroMecanografico);
    const nomeNovo = normTxt(nomeCompleto);
    const nascNovo = String(dataNascimento || '').trim();

    const duplicadoFunc = funcionariosDaEscola.find(f => {
      if (editingFuncionarioId && f.id === editingFuncionarioId) return false;
      const fDoc = normDoc(f.numeroDocumento || f.numeroBI || f.bi);
      if (docNovo && fDoc && docNovo === fDoc) return true;
      if (emailNovo && (f.email || '').trim().toLowerCase() === emailNovo) return true;
      const fMec = normTxt(f.numeroAgente || (f as any).numeroMecanografico);
      if (mecNovo && fMec && mecNovo === fMec) return true;
      const fTel = normDigits(f.telefone);
      if (telNovo.length >= 7 && fTel.length >= 7 && telNovo === fTel) return true;
      if (normTxt(f.nomeCompleto) === nomeNovo && nascNovo && String(f.dataNascimento || '').trim() === nascNovo) {
        return true;
      }
      return false;
    });

    if (duplicadoFunc) {
      setErroModalFuncionario(
        `Já existe um funcionário cadastrado com dados idênticos (${duplicadoFunc.nomeCompleto} • ${duplicadoFunc.cargo || 'Colaborador'} • ${duplicadoFunc.email}). Verifique o Nº de BI, Email, Telefone, Nº Mecanográfico ou Data de Nascimento.`
      );
      return;
    }

    const funcExistente = editingFuncionarioId ? funcionarios.find(f => f.id === editingFuncionarioId) : null;

    const ehPaisAngola = !pais.trim() || pais.trim().toLowerCase() === 'angola';
    if (ehPaisAngola && provincia.trim()) {
      locationService.adicionarProvincia(provincia.trim());
    }
    if (ehPaisAngola && municipio.trim()) {
      locationService.adicionarMunicipio(municipio.trim(), provincia.trim() || 'Luanda');
    }
    if (pais.trim()) locationService.adicionarPais(pais.trim());
    if (nacionalidade.trim()) locationService.adicionarNacionalidade(nacionalidade.trim());
    if (naturalidade.trim()) locationService.adicionarNaturalidade(naturalidade.trim());

    const outrasLimpas: FormacaoAcademicaExtra[] = outrasFormacoes
      .filter(f => (f.nivelFormacao || '').trim() || (f.cursoOuArea || '').trim() || (f.instituicaoAcademica || '').trim())
      .map((f, i) => ({
        id: f.id || `form-${Date.now()}-${i}`,
        nivelFormacao: (f.nivelFormacao || 'Outro').trim(),
        cursoOuArea: (f.cursoOuArea || '').trim(),
        instituicaoAcademica: (f.instituicaoAcademica || '').trim(),
        anoConclusao: (f.anoConclusao || '').trim()
      }));

    const extrasLimpos = camposExtrasFormacao
      .filter(c => (c.rotulo || '').trim() || (c.valor || '').trim())
      .map((c, i) => ({
        id: c.id || `campo-${Date.now()}-${i}`,
        rotulo: (c.rotulo || `Campo ${i + 1}`).trim(),
        valor: (c.valor || '').trim()
      }));

    const funcionarioAtualizado: Funcionario = {
      ...(funcExistente || {}),
      id: editingFuncionarioId || `func-${Date.now()}`,
      escolaId: escola.id,
      nomeCompleto: nomeCompleto.trim(),
      genero,
      tipoDocumento,
      numeroDocumento: (numeroBI || funcExistente?.numeroBI || '').trim(),
      numeroBI: (numeroBI || funcExistente?.numeroBI || '').trim(),
      dataEmissaoBI,
      dataValidadeBI,
      validadeBI: dataValidadeBI,
      localEmissaoBI,
      arquivoIdentificacao: localEmissaoBI,
      dataNascimento,
      naturalidadeProvincia: provincia,
      provinciaOrigem: provincia,
      naturalidadeMunicipio: (naturalidade || municipio).trim(),
      naturalidade: (naturalidade || municipio).trim(),
      nacionalidade,
      estadoCivil,
      nomePai: nomePai.trim(),
      nomeMae: nomeMae.trim(),
      residencia: endereco.trim(),
      residenciaAtual: endereco.trim(),
      bairro: endereco.trim(),
      municipio,
      municipioResidencia: municipio,
      provincia,
      pais: pais.trim() || 'Angola',
      numeroAgente: numeroMecanografico.trim(),
      nif: (nif || numeroBI).trim(),
      categoriaProfissional,
      grauAcademico,
      instituicaoAcademica: instituicaoAcademica.trim(),
      anoConclusaoFormacao: anoConclusaoFormacao.trim(),
      outrasFormacoes: outrasLimpas,
      camposExtrasFormacao: extrasLimpos,
      especialidade: especialidade.trim(),
      tipoContrato: tipoContrato || 'Efetivo',
      situacaoFuncional,
      cargaHorariaSemanal: Number(cargaHorariaSemanal) || 24,
      banco,
      iban: iban.trim(),
      numeroSegurancaSocial: numeroSegurancaSocial.trim(),
      numeroINSS: numeroSegurancaSocial.trim(),
      telefone: telefone.trim(),
      telefoneAlternativo: telefoneAlternativo.trim(),
      email: email.trim().toLowerCase(),
      cargo: cargo.trim(),
      role,
      ehProfessor,
      ehAdministrativoQueLeciona,
      habilitacoes: (habilitacoes || grauAcademico || especialidade).trim(),
      fotoUrl: fotoUrl.trim(),
      grupoSanguineo,
      alergias: alergias.trim(),
      doencasCronicas: doencasCronicas.trim(),
      necessidadesEspeciais: necessidadesEspeciais.trim(),
      contactoEmergenciaNome: contactoEmergenciaNome.trim(),
      contactoEmergenciaTelefone: contactoEmergenciaTelefone.trim(),
      atestadoMedicoData,
      dataAdmissao,
      ativo: true,
      password: (password && password.trim()) || funcExistente?.password || '',
      statusConta: funcExistente?.statusConta || 'Ativa',
      criadoPorRole: funcExistente?.criadoPorRole || currentUser.role,
      criadoPorNome: funcExistente?.criadoPorNome || currentUser.nomeCompleto,
      dataCriacao: funcExistente?.dataCriacao || new Date().toLocaleDateString('pt-PT')
    };

    onSalvarFuncionario(funcionarioAtualizado);
    setShowNovoFuncionarioModal(false);
    emitirFeedback(
      editingFuncionarioId 
        ? `Dados completos de ${funcionarioAtualizado.nomeCompleto} atualizados com sucesso!`
        : `Funcionário ${funcionarioAtualizado.nomeCompleto} cadastrado com sucesso com todos os detalhes!`
    );
  };

  // Exportar TODOS os funcionários com todos os dados completos em Excel (inclui formações e campos extras)
  const handleExportarTodosFuncionariosExcel = () => {
    const rotulosExtras = Array.from(
      new Set(
        funcionariosDaEscola.flatMap(f =>
          (f.camposExtrasFormacao || []).map(c => (c.rotulo || '').trim()).filter(Boolean)
        )
      )
    );

    const dados = funcionariosDaEscola.map((func, idx) => {
      const podeVer = podeVerSensiveisDe(func);
      const outrasText = (func.outrasFormacoes || [])
        .map(o => `${o.nivelFormacao}${o.cursoOuArea ? ` em ${o.cursoOuArea}` : ''}${o.instituicaoAcademica ? ` (${o.instituicaoAcademica})` : ''}${o.anoConclusao ? ` [${o.anoConclusao}]` : ''}`)
        .join('; ');
      const row: Record<string, any> = {
        'Nº Ordem': idx + 1,
        'Nome Completo': func.nomeCompleto,
        'Género': func.genero === 'M' ? 'Masculino' : 'Feminino',
        'Nº BI': podeVer ? (func.numeroBI || (func as any).bi || '') : '*** Protegido ***',
        'Data Emissão BI': podeVer ? (func.dataEmissaoBI || '') : '***',
        'Data Validade BI': podeVer ? (func.dataValidadeBI || func.validadeBI || '') : '***',
        'Local Emissão': podeVer ? (func.localEmissaoBI || func.arquivoIdentificacao || '') : '***',
        'Data de Nascimento': func.dataNascimento || '',
        'Naturalidade': func.naturalidadeMunicipio || func.naturalidade || func.provincia || '',
        'Província': func.provincia || func.provinciaOrigem || func.naturalidadeProvincia || '',
        'Município': func.municipio || func.municipioResidencia || func.naturalidadeMunicipio || '',
        'Nacionalidade': func.nacionalidade || 'Angolana',
        'Estado Civil': func.estadoCivil || '',
        'Filiação (Pai)': func.nomePai || '',
        'Filiação (Mãe)': func.nomeMae || '',
        'Residência / Bairro': podeVer ? (func.residencia || func.residenciaAtual || func.bairro || '') : '*** Protegido ***',
        'Telefone Principal': podeVer ? func.telefone : '*** Protegido ***',
        'Telefone Alternativo': podeVer ? (func.telefoneAlternativo || '') : '***',
        'Email Institucional': podeVer ? func.email : '*** Protegido ***',
        'Cargo / Função': func.cargo,
        'Perfil de Acesso (Role)': func.role,
        'Categoria Profissional MED': func.categoriaProfissional || '',
        'Nº Mecanográfico / Agente': func.numeroAgente || (func as any).numeroMecanografico || '',
        'Grau / Formação Académica': func.grauAcademico || func.habilitacoes || '',
        'Especialidade / Curso': func.especialidade || func.habilitacoes || '',
        'Instituição Académica': func.instituicaoAcademica || '',
        'Ano de Conclusão': func.anoConclusaoFormacao || '',
        'Outras Formações Académicas': outrasText || '—',
        'Tipo de Contrato': func.tipoContrato || 'Efetivo',
        'Situação Funcional': func.situacaoFuncional || 'Ativo',
        'Data de Admissão': func.dataAdmissao || '',
        'Carga Horária Semanal': `${func.cargaHorariaSemanal || 24} h/sem`,
        'Instituição Bancária': podeVer ? (func.banco || '') : '*** Protegido ***',
        'IBAN': podeVer ? (func.iban || '') : '*** Protegido ***',
        'NIF': podeVer ? (func.nif || func.numeroBI || '') : '*** Protegido ***',
        'Nº de Segurança Social (INSS)': podeVer ? (func.numeroSegurancaSocial || func.numeroINSS || '') : '*** Protegido ***',
        'Grupo Sanguíneo': func.grupoSanguineo || '—',
        'Alergias': func.alergias || 'Nenhuma',
        'Doenças Crónicas': func.doencasCronicas || 'Nenhuma',
        'Necessidades Especiais': func.necessidadesEspeciais || 'Nenhuma',
        'Contacto Emergência (Nome)': func.contactoEmergenciaNome || '',
        'Contacto Emergência (Telefone)': podeVer ? (func.contactoEmergenciaTelefone || '') : '*** Protegido ***',
        'Data do Atestado Médico': func.atestadoMedicoData || '',
        'Estado da Conta': func.statusConta || (func.ativo ? 'Ativa' : 'Inativa')
      };
      rotulosExtras.forEach(rot => {
        const encontrado = (func.camposExtrasFormacao || []).find(c => (c.rotulo || '').trim() === rot);
        row[rot] = encontrado?.valor || '';
      });
      return row;
    });

    const linhasOutrasFormacoes = funcionariosDaEscola.flatMap(func =>
      (func.outrasFormacoes || []).map((o, i) => ({
        'Funcionário': func.nomeCompleto,
        'Cargo': func.cargo,
        'Nº': i + 1,
        'Nível de Formação': o.nivelFormacao || '',
        'Curso / Área': o.cursoOuArea || '',
        'Instituição Académica': o.instituicaoAcademica || '',
        'Ano de Conclusão': o.anoConclusao || ''
      }))
    );

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(dados.length > 0 ? dados : [{ Aviso: 'Sem funcionários registados' }]);
    XLSX.utils.book_append_sheet(wb, ws1, 'Quadro_Completo');
    if (linhasOutrasFormacoes.length > 0) {
      const ws2 = XLSX.utils.json_to_sheet(linhasOutrasFormacoes);
      XLSX.utils.book_append_sheet(wb, ws2, 'Outras_Formacoes');
    }
    XLSX.writeFile(wb, `Quadro_Pessoal_Completo_${escola.sigla || 'MED'}.xlsx`);
    emitirFeedback('Ficheiro Excel com todos os dados completos, formações e campos extras gerado com êxito!');
  };

  const handleExportarFichaExcel = (func: Funcionario) => {
    const podeVer = podeVerSensiveisDe(func);
    const row: Record<string, any> = {
      'Nome Completo': func.nomeCompleto,
      'Gênero': func.genero === 'M' ? 'Masculino' : 'Feminino',
      'Bilhete de Identidade': podeVer ? func.numeroBI : '*** Protegido ***',
      'Emissão BI': podeVer ? (func.dataEmissaoBI || '—') : '***',
      'Validade BI': podeVer ? (func.dataValidadeBI || func.validadeBI || '—') : '***',
      'Local Emissão': podeVer ? (func.localEmissaoBI || '—') : '***',
      'Data de Nascimento': func.dataNascimento || '—',
      'Estado Civil': func.estadoCivil || '—',
      'Nacionalidade': func.nacionalidade || 'Angolana',
      'Naturalidade': func.naturalidadeMunicipio || func.naturalidade || func.naturalidadeProvincia || '—',
      'Nome do Pai': func.nomePai || '—',
      'Nome da Mãe': func.nomeMae || '—',
      'Morada / Residência': podeVer ? (func.residencia || func.residenciaAtual || '—') : '*** Protegido ***',
      'Telefone Principal': podeVer ? func.telefone : '*** Protegido ***',
      'Telefone Alternativo': podeVer ? (func.telefoneAlternativo || '—') : '***',
      'E-mail': podeVer ? func.email : '*** Protegido ***',
      'Cargo / Função': func.cargo,
      'Perfil Role': func.role,
      'Grau / Formação Académica': func.grauAcademico || func.habilitacoes || '—',
      'Especialidade / Curso': func.especialidade || func.habilitacoes || '—',
      'Instituição Académica': func.instituicaoAcademica || '—',
      'Ano de Conclusão': func.anoConclusaoFormacao || '—',
      'Outras Formações Académicas':
        (func.outrasFormacoes || [])
          .map(o => `${o.nivelFormacao}${o.cursoOuArea ? ` (${o.cursoOuArea})` : ''}${o.instituicaoAcademica ? ` - ${o.instituicaoAcademica}` : ''}${o.anoConclusao ? ` [${o.anoConclusao}]` : ''}`)
          .join('; ') || '—',
      'Categoria Profissional': func.categoriaProfissional || '—',
      'Nº Mecanográfico / Agente': func.numeroAgente || '—',
      'Tipo de Contrato': func.tipoContrato || '—',
      'Situação Funcional': func.situacaoFuncional || '—',
      'Data de Admissão': func.dataAdmissao ? formatarDataAngolana(func.dataAdmissao, 'curto') : '—',
      'Carga Horária Semanal': func.cargaHorariaSemanal ? `${func.cargaHorariaSemanal} h/sem` : '—',
      'Banco': podeVer ? (func.banco || '—') : '*** Protegido ***',
      'IBAN': podeVer ? (func.iban || '—') : '*** Protegido ***',
      'NIF': podeVer ? (func.nif || func.numeroBI || '—') : '*** Protegido ***',
      'Nº de Segurança Social (INSS)': podeVer ? (func.numeroSegurancaSocial || func.numeroINSS || '—') : '*** Protegido ***'
    };
    (func.camposExtrasFormacao || []).forEach(c => {
      if ((c.rotulo || '').trim()) {
        row[c.rotulo.trim()] = c.valor || '—';
      }
    });
    downloadExcelFile('Ficha_Funcionario', [row], `Ficha_${func.nomeCompleto.replace(/\s+/g, '_')}.xlsx`);
  };

  const handleExportarFichaHTML = (func: Funcionario) => {
    const el = document.getElementById('ficha-funcionario-dossier');
    if (!el) {
      window.print();
      return;
    }
    downloadHtmlDocument(
      `Ficha_Funcionario_${func.nomeCompleto.replace(/\s+/g, '_')}`,
      `Ficha Individual - ${func.nomeCompleto}`,
      el.outerHTML
    );
  };

  const handleToggleStatus = (func: Funcionario) => {
    if (!onAtualizarStatusFuncionario) return;
    const novoStatus = func.statusConta === 'Suspensa' ? 'Ativa' : 'Suspensa';
    onAtualizarStatusFuncionario(func.id, novoStatus);
    emitirFeedback(`A conta de ${func.nomeCompleto} foi ${novoStatus === 'Ativa' ? 'reativada' : 'suspensa'}.`);
  };

  const abrirModalSenha = (func: Funcionario) => {
    setFuncSelecionado(func);
    setNovaSenhaInput('');
    setSenhaErro(null);
    setModalSenhaOpen(true);
  };

  const salvarNovaSenha = async () => {
    if (!funcSelecionado || !novaSenhaInput.trim()) return;
    setSenhaErro(null);
    try {
      if (dbService.alterarSenhaPorOperador) {
        await dbService.alterarSenhaPorOperador(funcSelecionado.id, novaSenhaInput.trim(), currentUser);
      } else if (onRedefinirSenhaFuncionario) {
        onRedefinirSenhaFuncionario(funcSelecionado.id, novaSenhaInput.trim());
      }
      // Garante o desbloqueio no securityEngine
      securityEngine.resetarBloqueioCredenciais(funcSelecionado.email || funcSelecionado.id, currentUser.nomeCompleto);
      setModalSenhaOpen(false);
      emitirFeedback(`Credenciais de ${funcSelecionado.nomeCompleto} atualizadas com cifragem AES-256 e acesso desbloqueado!`);
    } catch (err: any) {
      setSenhaErro(err?.message || 'Falha ao redefinir a palavra-passe do funcionário.');
    }
  };

  const handleEliminar = (func: Funcionario) => {
    setFuncParaEliminar(func);
  };

  const confirmarEliminacaoFuncionario = () => {
    if (!funcParaEliminar) return;
    if (onEliminarFuncionario) {
      onEliminarFuncionario(funcParaEliminar.id);
    } else {
      dbService.eliminarFuncionario(funcParaEliminar.id);
    }
    emitirFeedback(`Funcionário ${funcParaEliminar.nomeCompleto} removido com sucesso.`);
    setFuncParaEliminar(null);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Alerta de Feedback */}
      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg shadow-xs flex items-center justify-between animate-fade-in">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <span className="text-sm font-semibold">{feedback}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header com Contexto Institucional */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold mb-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
            <span>Gestão da Direção Escolar • {escola.nomeOficial}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-gray-900">
            Gestão de Funcionários, Credenciais & Assiduidade
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1 max-w-2xl">
            Como Diretor Geral, cabe-lhe cadastrar o pessoal docente e administrativo, atribuir perfis com permissões específicas, 
            gerar as respetivas credenciais de acesso ao sistema e supervisionar o livro de ponto.
          </p>
        </div>

        {podeCadastrarFuncionarios && (
          <button
            type="button"
            onClick={abrirModalNovoFuncionario}
            className="px-4 py-3 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-all cursor-pointer inline-flex items-center space-x-2 shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Registar Funcionário & Credenciais</span>
          </button>
        )}
      </div>

      {/* Navegação de Sub-Abas */}
      <div className="flex border-b border-gray-200 space-x-2 bg-gray-50/70 p-1.5 rounded-xl">
        <button
          type="button"
          onClick={() => setSubTab('colaboradores')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center space-x-2 ${
            subTab === 'colaboradores' 
              ? 'bg-white text-blue-700 shadow-xs' 
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Funcionários & Credenciais de Acesso ({funcionariosDaEscola.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('ponto')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center space-x-2 ${
            subTab === 'ponto' 
              ? 'bg-white text-blue-700 shadow-xs' 
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>Livro de Ponto & Assiduidade Diária</span>
        </button>
      </div>

      {/* ABA 1: Gestão de Funcionários & Credenciais */}
      {subTab === 'colaboradores' && (
        <div className="space-y-4">
          {/* Métricas e Barra de Pesquisa */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
              <span className="text-xs text-gray-500 font-semibold block">Total de Colaboradores</span>
              <span className="text-xl font-black text-gray-900">{funcionariosDaEscola.length}</span>
            </div>
            <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
              <span className="text-xs text-blue-600 font-semibold block">Professores</span>
              <span className="text-xl font-black text-blue-700">
                {funcionariosDaEscola.filter(f => f.role === 'Professor' || f.ehProfessor).length}
              </span>
            </div>
            <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
              <span className="text-xs text-emerald-600 font-semibold block">Contas Ativas</span>
              <span className="text-xl font-black text-emerald-700">
                {funcionariosDaEscola.filter(f => f.statusConta !== 'Suspensa').length}
              </span>
            </div>
            <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
              <span className="text-xs text-amber-600 font-semibold block">Equipa de Gestão</span>
              <span className="text-xl font-black text-amber-700">
                {funcionariosDaEscola.filter(f => ['DiretorGeral', 'SubdiretorPedagogico', 'Secretaria'].includes(f.role)).length}
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto flex-1">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Pesquisar funcionário..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
              <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setModoListaFuncionarios('miniaturas')}
                  className={`px-2 py-1.5 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                    modoListaFuncionarios === 'miniaturas' ? 'bg-blue-700 text-white' : 'text-gray-600'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span>Fotos</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModoListaFuncionarios('tabela')}
                  className={`px-2 py-1.5 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                    modoListaFuncionarios === 'tabela' ? 'bg-blue-700 text-white' : 'text-gray-600'
                  }`}
                >
                  <List className="w-3 h-3" />
                  <span>Lista</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
              {(docsFuncsAlertaCount > 0 || apenasDocsEmAlerta) && (
                <button
                  type="button"
                  onClick={() => setApenasDocsEmAlerta((prev) => !prev)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    apenasDocsEmAlerta
                      ? 'bg-red-600 text-white border-red-700'
                      : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Docs. Caducados ({docsFuncsAlertaCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportarTodosFuncionariosExcel}
                className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-2 cursor-pointer shrink-0"
                title="Baixar lista completa de todos os funcionários em Excel"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Exportar Excel</span>
              </button>
            </div>
          </div>

          {modoListaFuncionarios === 'miniaturas' ? (
            <div className="bg-white rounded-xl border border-gray-200 p-3 sm:p-4 shadow-2xs space-y-3">
              {filteredFuncionarios.length === 0 ? (
                <div className="p-8 text-center text-gray-500 font-medium text-xs">
                  Nenhum funcionário encontrado nos registos da instituição.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-2 sm:gap-2.5">
                  {filteredFuncionarios.map((func) => {
                    const isSuspensa = func.statusConta === 'Suspensa' || func.ativo === false;
                    const avFuncDoc = avaliarEstadoDocumento(getDataValidadeFuncionario(func));
                    const initials = (func.nomeCompleto || 'FC')
                      .split(' ')
                      .filter(Boolean)
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase();

                    return (
                      <button
                        key={`${func.id}-${func.escolaId || ''}-${func.numeroBI || ''}`}
                        type="button"
                        onClick={() => setFuncDetalhesModal(func)}
                        title={`${func.nomeCompleto} — ${func.cargo || func.role}${
                          avFuncDoc.estado === 'caducado' || avFuncDoc.estado === 'a_caducar' ? ` · ${avFuncDoc.badgeLabel}` : ''
                        }`}
                        className={`group rounded-xl border bg-white hover:border-blue-500 hover:shadow-md p-1.5 transition-all text-left flex flex-col cursor-pointer active:scale-[0.97] ${
                          isSuspensa ? 'border-red-300 bg-red-50/30' : 'border-slate-200'
                        }`}
                      >
                        <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-slate-100 border border-slate-200/80 mb-1.5">
                          {func.fotoUrl && func.fotoUrl.trim() !== '' ? (
                            <img
                              src={func.fotoUrl}
                              alt={func.nomeCompleto}
                              className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-200"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-50 to-slate-100 text-indigo-800 font-black text-base">
                              {initials}
                            </div>
                          )}
                          <span
                            className={`absolute top-1 right-1 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                              isSuspensa ? 'bg-red-500' : 'bg-emerald-500'
                            }`}
                            title={isSuspensa ? 'Suspensa' : 'Ativa'}
                          />
                          {(avFuncDoc.estado === 'caducado' || avFuncDoc.estado === 'a_caducar') && (
                            <span
                              className={`absolute bottom-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-black shadow-xs ${
                                avFuncDoc.estado === 'caducado' ? 'bg-red-600 text-white' : 'bg-amber-400 text-slate-950'
                              }`}
                              title={avFuncDoc.descricaoCurta}
                            >
                              {avFuncDoc.estado === 'caducado' ? 'BI Caduc.' : 'BI ≤30d'}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-bold text-slate-900 leading-tight line-clamp-2 text-center w-full">
                          {func.nomeCompleto}
                        </p>
                        <p className="text-[10px] font-semibold text-indigo-700 truncate text-center w-full mt-0.5">
                          {func.cargo || func.role}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
          /* Tabela de Colaboradores com Credenciais */
          <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-100 text-gray-700 font-semibold border-b border-gray-200">
                  <tr>
                    <th className="p-3">Colaborador</th>
                    <th className="p-3">Cargo / Função</th>
                    <th className="p-3">Perfil & Permissões</th>
                    <th className="p-3">Login / Email de Acesso</th>
                    <th className="p-3">Estado da Conta</th>
                    <th className="p-3 text-right">Credenciais & Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredFuncionarios.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-gray-500 font-medium">
                        Nenhum funcionário encontrado nos registos da instituição.
                      </td>
                    </tr>
                  ) : (
                    filteredFuncionarios.map((func) => {
                      const isSuspensa = func.statusConta === 'Suspensa' || func.ativo === false;

                      const getRoleBadge = (r: UserRole) => {
                        switch(r) {
                          case 'DiretorGeral':
                            return <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-purple-100 text-purple-800">Direção Geral</span>;
                          case 'SubdiretorPedagogico':
                            return <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-indigo-100 text-indigo-800">Subdiretoria Pedagógica</span>;
                          case 'Professor':
                            return <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-blue-100 text-blue-800">Docente</span>;
                          case 'Secretaria':
                            return <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-amber-100 text-amber-800">Secretaria Escolar</span>;
                          default:
                            return <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-gray-100 text-gray-800">{r}</span>;
                        }
                      };

                      return (
                        <tr key={`${func.id}-${func.escolaId || ''}-${func.numeroBI || ''}`} className="hover:bg-gray-50/80">
                          <td className="p-3">
                            <div className="flex items-center space-x-3">
                              {func.fotoUrl && func.fotoUrl.trim() !== '' ? (
                                <img 
                                  src={func.fotoUrl} 
                                  alt={func.nomeCompleto} 
                                  className="h-8 w-8 rounded-full object-cover border border-gray-200 shrink-0" 
                                />
                              ) : (
                                <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs border border-blue-200 shrink-0">
                                  {func.nomeCompleto ? func.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('') : 'FC'}
                                </div>
                              )}
                              <div>
                                <h4 className="font-bold text-gray-900">{func.nomeCompleto}</h4>
                                <span className="text-[10px] text-gray-500">BI: {podeVerSensiveisDe(func) ? func.numeroBI : '*** Protegido ***'}</span>
                              </div>
                            </div>
                          </td>

                          <td className="p-3">
                            <span className="font-medium text-gray-800 block">{func.cargo}</span>
                            <span className="text-[10px] text-gray-500 block truncate max-w-xs">{func.habilitacoes}</span>
                          </td>

                          <td className="p-3">
                            {getRoleBadge(func.role)}
                          </td>

                          <td className="p-3">
                            <span className="font-mono text-blue-700 font-semibold block">{podeVerSensiveisDe(func) ? func.email : '*** Protegido ***'}</span>
                            <span className="text-[10px] text-gray-400 block">{podeVerSensiveisDe(func) ? func.telefone : '***'}</span>
                          </td>

                          <td className="p-3">
                            {isSuspensa ? (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700">
                                <Lock className="h-3 w-3 mr-0.5" />
                                <span>Suspensa</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                <CheckCircle className="h-3 w-3 mr-0.5" />
                                <span>Ativa</span>
                              </span>
                            )}
                          </td>

                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setFuncParaFicha(func);
                                  setShowFichaModal(true);
                                }}
                                className="p-1.5 text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                                title="Visualizar e Imprimir Ficha Individual do Funcionário"
                              >
                                <FileText className="h-4 w-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => abrirModalEditarFuncionario(func)}
                                className="p-1.5 text-blue-700 hover:text-blue-900 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                title="Editar Todos os Detalhes Cadastrais"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>

                              {podeCadastrarFuncionarios && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => abrirModalSenha(func)}
                                    className="p-1.5 text-gray-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                    title="Ver ou Redefinir Senha do Funcionário"
                                  >
                                    <Key className="h-4 w-4" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleToggleStatus(func)}
                                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                      isSuspensa 
                                        ? 'text-emerald-700 hover:bg-emerald-50' 
                                        : 'text-amber-700 hover:bg-amber-50'
                                    }`}
                                    title={isSuspensa ? 'Reativar Conta' : 'Suspender Acesso'}
                                  >
                                    {isSuspensa ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleEliminar(func)}
                                    className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                    title="Remover Funcionário da Escola"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* Modal de Detalhes & Ações ao clicar na miniatura do Funcionário */}
          {funcDetalhesModal && (() => {
            const f = funcionarios.find(x => x.id === funcDetalhesModal.id) || funcDetalhesModal;
            const isSuspensaF = f.statusConta === 'Suspensa' || f.ativo === false;
            return (
              <div
                className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
                onClick={() => setFuncDetalhesModal(null)}
              >
                <div
                  className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {f.fotoUrl && f.fotoUrl.trim() !== '' ? (
                        <img
                          src={f.fotoUrl}
                          alt={f.nomeCompleto}
                          className="w-16 h-16 rounded-xl object-cover object-top border-2 border-indigo-600 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-indigo-100 border-2 border-indigo-600 flex items-center justify-center font-black text-indigo-800 text-lg shrink-0">
                          {f.nomeCompleto ? f.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('') : 'FC'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-black text-slate-900 leading-snug">{f.nomeCompleto}</h3>
                        <p className="text-xs font-bold text-indigo-700 mt-0.5">{f.cargo || f.role}</p>
                        <p className="text-[11px] font-semibold mt-0.5 text-slate-600">
                          {isSuspensaF ? '● Conta Suspensa' : '● Conta Ativa'} · {f.habilitacoes || f.grauAcademico || 'Quadro Escolar'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFuncDetalhesModal(null)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 sm:p-5 space-y-4 text-xs">
                    <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 uppercase block">Perfil / Acesso</span>
                        <span className="font-bold text-slate-900">{f.role}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 uppercase block">Nº Agente</span>
                        <span className="font-mono font-bold text-slate-900">{f.numeroAgente || (f as any).numeroMecanografico || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 uppercase block">Email / Login</span>
                        <span className="font-mono text-blue-700 font-semibold break-all">
                          {podeVerSensiveisDe(f) ? f.email : '*** Protegido ***'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 uppercase block">BI / Contacto</span>
                        <span className="text-slate-800 block">{podeVerSensiveisDe(f) ? f.numeroBI : '***'}</span>
                        <span className="text-[10px] text-slate-500 block">{podeVerSensiveisDe(f) ? f.telefone : '***'}</span>
                        {(() => {
                          const avF = avaliarEstadoDocumento(getDataValidadeFuncionario(f));
                          if (avF.estado === 'caducado' || avF.estado === 'a_caducar') {
                            return (
                              <span
                                className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                                  avF.estado === 'caducado' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {avF.badgeLabel} ({avF.dataFormatada})
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFuncDetalhesModal(null);
                          setFuncParaFicha(f);
                          setShowFichaModal(true);
                        }}
                        className="px-3 py-2 font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Ficha Individual</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFuncDetalhesModal(null);
                          abrirModalEditarFuncionario(f);
                        }}
                        className="px-3 py-2 font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Editar Dados</span>
                      </button>
                      {podeCadastrarFuncionarios && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setFuncDetalhesModal(null);
                              abrirModalSenha(f);
                            }}
                            className="px-3 py-2 font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Key className="w-3.5 h-3.5" />
                            <span>Senha</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFuncDetalhesModal(null);
                              handleToggleStatus(f);
                            }}
                            className={`px-3 py-2 font-bold rounded-xl border flex items-center justify-center gap-1.5 cursor-pointer ${
                              isSuspensaF
                                ? 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                                : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border-amber-200'
                            }`}
                          >
                            {isSuspensaF ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            <span>{isSuspensaF ? 'Reativar' : 'Suspender'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFuncDetalhesModal(null);
                              handleEliminar(f);
                            }}
                            className="px-3 py-2 font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Eliminar</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ABA 2: Livro de Ponto & Assiduidade */}
      {subTab === 'ponto' && (
        <div className="space-y-6">
          {/* Alerta de Autorização MED */}
          {!temPermissaoAssiduidade ? (
            <div className="p-3.5 bg-amber-50 border-2 border-amber-500 rounded-xl flex items-center space-x-3 text-xs">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
              <p className="text-amber-900 font-medium">
                <strong>Modo de Leitura:</strong> O registo de faltas e presenças no livro de ponto é exclusivo do Diretor Geral e da Subdiretora Pedagógica.
              </p>
            </div>
          ) : (
            <div className="p-3.5 bg-green-50 border-2 border-green-600 rounded-xl flex items-center space-x-3 text-xs">
              <ShieldCheck className="h-5 w-5 text-green-700 shrink-0" />
              <p className="text-green-900 font-medium">
                <strong>Autorização Pedagógica Ativa:</strong> Você tem poderes para lançar e justificar faltas diárias do corpo docente e administrativo da instituição.
              </p>
            </div>
          )}

          {/* Destaques do Verde ao Vermelho */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border-2 border-green-600 rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Award className="h-5 w-5 text-green-600" />
                  <h3 className="font-bold text-gray-900 text-sm">Docentes Mais Assíduos (Quadro de Mérito)</h3>
                </div>
                <span className="text-xs font-bold text-green-800 bg-green-100 px-2 py-0.5 rounded-full">
                  Elogio Oficial
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {maisAssiduos.slice(0, 3).map((item, idx) => (
                  <div key={idx} className="p-2.5 bg-green-50/50 border border-green-200 rounded-lg flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      {item.funcionario.fotoUrl && item.funcionario.fotoUrl.trim() !== '' ? (
                        <img 
                          src={item.funcionario.fotoUrl} 
                          alt={item.funcionario.nomeCompleto} 
                          className="h-9 w-9 rounded-full object-cover border border-green-300 shrink-0" 
                        />
                      ) : (
                        <div className="h-9 w-9 rounded-full bg-green-100 text-green-800 flex items-center justify-center font-bold text-xs border border-green-300 shrink-0">
                          {item.funcionario.nomeCompleto ? item.funcionario.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('') : 'FC'}
                        </div>
                      )}
                      <div>
                        <h4 className="font-bold text-gray-900">{item.funcionario.nomeCompleto}</h4>
                        <span className="text-[10px] text-gray-500">{item.funcionario.cargo}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-black text-green-700">{item.taxaPresenca}% Assiduidade</span>
                      <div className="text-[10px] text-gray-500">{item.presentes} presenças</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border-2 border-red-500 rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                  <h3 className="font-bold text-gray-900 text-sm">Atenção Pedagógica: Faltas Acumuladas</h3>
                </div>
                <span className="text-xs font-bold text-red-800 bg-red-100 px-2 py-0.5 rounded-full">
                  Alerta Crítico
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {comMaisFaltas.slice(0, 3).map((item, idx) => {
                  const corFalta = item.faltasInjustificadas > 0 ? 'text-red-700' : 'text-green-700';
                  return (
                    <div key={idx} className="p-2.5 bg-gray-50 border border-gray-200 rounded-lg flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        {item.funcionario.fotoUrl && item.funcionario.fotoUrl.trim() !== '' ? (
                          <img 
                            src={item.funcionario.fotoUrl} 
                            alt={item.funcionario.nomeCompleto} 
                            className="h-9 w-9 rounded-full object-cover border shrink-0" 
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center font-bold text-xs border border-gray-300 shrink-0">
                            {item.funcionario.nomeCompleto ? item.funcionario.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('') : 'FC'}
                          </div>
                        )}
                        <div>
                          <h4 className="font-bold text-gray-900">{item.funcionario.nomeCompleto}</h4>
                          <span className="text-[10px] text-gray-500">{item.funcionario.cargo}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`font-black ${corFalta}`}>{item.faltasInjustificadas} falta(s)</span>
                        <div className="text-[10px] text-gray-500">{item.faltasJustificadas} justificadas</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Livro de Ponto Diário Interativo */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
            <div className="p-4 bg-gray-50 border-b border-gray-200 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center space-x-2">
                  <Clock className="h-5 w-5 text-blue-600" />
                  <div>
                    <h3 className="font-bold text-gray-900 text-sm">Livro de Ponto & Folha de Presenças (Manual Diário)</h3>
                    <p className="text-[11px] text-gray-500">Marque manualmente a presença ou falta de professores e funcionários para o dia selecionado.</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-end gap-2.5">
                  {/* Alternador Modo Dia Único vs Intervalo */}
                  <div className="flex items-center space-x-1 bg-gray-200/80 p-0.5 rounded-lg border border-gray-300">
                    <button
                      type="button"
                      onClick={() => setTipoPeriodoPonto('dia')}
                      className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                        tipoPeriodoPonto === 'dia' ? 'bg-white text-blue-900 shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      Dia Único
                    </button>
                    <button
                      type="button"
                      onClick={() => setTipoPeriodoPonto('intervalo')}
                      className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                        tipoPeriodoPonto === 'intervalo' ? 'bg-white text-blue-900 shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      Intervalo de Datas
                    </button>
                  </div>

                  {tipoPeriodoPonto === 'dia' ? (
                    <div className="flex items-end space-x-2">
                      <div className="w-44">
                        <AngolaDateInput
                          label="Data do Ponto"
                          value={dataSelecionada}
                          onChange={setDataSelecionada}
                          placeholder="DD/MM/AAAA"
                        />
                      </div>
                      {dataSelecionada !== hojeIso && (
                        <button
                          type="button"
                          onClick={() => setDataSelecionada(hojeIso)}
                          className="px-2.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-300 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Hoje
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-end gap-2 bg-blue-50/60 p-2 rounded-lg border border-blue-200">
                      <div className="w-40">
                        <AngolaDateInput
                          label="Data Início"
                          value={dataSelecionada}
                          onChange={setDataSelecionada}
                        />
                      </div>
                      <div className="w-40">
                        <AngolaDateInput
                          label="Data Fim"
                          value={dataFimSelecionada}
                          onChange={setDataFimSelecionada}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowModalPdfPresencas(true)}
                      className="flex items-center space-x-1.5 px-3 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-colors"
                      title="Baixar Folha de Assiduidade / Livro de Ponto em formato PDF institucional"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Baixar Livro de Ponto (PDF)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const listaBase = filteredFuncionarios.filter(f => {
                          if (categoriaPontoFiltro === 'docentes') return f.ehProfessor || f.ehAdministrativoQueLeciona || f.role === 'Professor';
                          if (categoriaPontoFiltro === 'administrativos') return !f.ehProfessor && f.role !== 'Professor';
                          return true;
                        });
                        const rows = listaBase.map((func, idx) => {
                          const numAgente = func.numeroAgente || (func as any).numeroMecanografico || '—';
                          if (tipoPeriodoPonto === 'intervalo') {
                            const regs = assiduidade.filter(
                              a => a.funcionarioId === func.id && a.data >= dataSelecionada && a.data <= dataFimSelecionada
                            );
                            const pres = regs.filter(r => r.estado === 'Presente').length;
                            const fj = regs.filter(r => r.estado === 'Falta_Justificada').length;
                            const fi = regs.filter(r => r.estado === 'Falta_Injustificada').length;
                            const totalRegs = pres + fj + fi;
                            const assidPercent = totalRegs > 0 ? Math.round((pres / totalRegs) * 100) : 100;
                            return {
                              'Nº': idx + 1,
                              'Nº de Agente': numAgente,
                              'Nome Completo': func.nomeCompleto,
                              'Cargo / Função': func.cargo || func.role,
                              'Nº do B.I.': func.numeroBI || '—',
                              'Presenças': pres,
                              'Faltas Justificadas': fj,
                              'Faltas Injustificadas': fi,
                              '% Assiduidade': `${assidPercent}%`
                            };
                          }
                          const regHoje = assiduidade.find(a => a.funcionarioId === func.id && a.data === dataSelecionada);
                          const estadoTxt = regHoje?.estado === 'Presente'
                            ? 'Presente'
                            : regHoje?.estado === 'Falta_Justificada'
                              ? 'Falta Justificada'
                              : regHoje?.estado === 'Falta_Injustificada'
                                ? 'Falta Injustificada'
                                : 'Por Marcar';
                          return {
                            'Nº': idx + 1,
                            'Nº de Agente': numAgente,
                            'Nome Completo': func.nomeCompleto,
                            'Cargo / Função': func.cargo || func.role,
                            'Nº do B.I.': func.numeroBI || '—',
                            'Data': dataSelecionada,
                            'Estado / Assiduidade': estadoTxt,
                            'Justificativa': regHoje?.justificativa || ''
                          };
                        });
                        const wb = XLSX.utils.book_new();
                        const ws = XLSX.utils.json_to_sheet(rows);
                        XLSX.utils.book_append_sheet(wb, ws, 'Faltas_Funcionarios');
                        const sufixo = tipoPeriodoPonto === 'intervalo' ? `${dataSelecionada}_a_${dataFimSelecionada}` : dataSelecionada;
                        XLSX.writeFile(wb, `Relatorio_Faltas_Funcionarios_${sufixo}.xlsx`);
                        emitirFeedback('Relatório de faltas dos funcionários exportado em Excel com Nº de Agente.');
                      }}
                      className="flex items-center space-x-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-colors"
                      title="Exportar Relatório de Faltas em Excel com Nº de Agente"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      <span>Exportar Faltas (Excel)</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Filtros de Categoria + Acção em Lote */}
              {(() => {
                const funcionariosPonto = filteredFuncionarios.filter(f => {
                  if (categoriaPontoFiltro === 'docentes') return f.ehProfessor || f.ehAdministrativoQueLeciona || f.role === 'Professor';
                  if (categoriaPontoFiltro === 'administrativos') return !f.ehProfessor && f.role !== 'Professor';
                  return true;
                });
                const totalPresentesDia = funcionariosPonto.filter(f => assiduidade.find(a => a.funcionarioId === f.id && a.data === dataSelecionada)?.estado === 'Presente').length;
                const totalFaltasDia = funcionariosPonto.filter(f => {
                  const st = assiduidade.find(a => a.funcionarioId === f.id && a.data === dataSelecionada)?.estado;
                  return st === 'Falta_Injustificada' || st === 'Falta_Justificada';
                }).length;
                const totalPorMarcar = funcionariosPonto.length - totalPresentesDia - totalFaltasDia;

                return (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pt-2 border-t border-gray-200">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCategoriaPontoFiltro('todos')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                          categoriaPontoFiltro === 'todos' ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                        }`}
                      >
                        Todos ({filteredFuncionarios.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategoriaPontoFiltro('docentes')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                          categoriaPontoFiltro === 'docentes' ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                        }`}
                      >
                        Professores
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategoriaPontoFiltro('administrativos')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                          categoriaPontoFiltro === 'administrativos' ? 'bg-amber-700 text-white border-amber-700' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                        }`}
                      >
                        Direcção / Administrativos
                      </button>
                      <span className="text-[11px] font-semibold text-gray-600 ml-2">
                        Presentes: <strong className="text-green-700">{totalPresentesDia}</strong> • Faltas: <strong className="text-red-700">{totalFaltasDia}</strong> • Por Marcar: <strong className="text-amber-700">{totalPorMarcar}</strong>
                      </span>
                    </div>

                    {temPermissaoAssiduidade && funcionariosPonto.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const lote: RegistoAssiduidade[] = funcionariosPonto.map(func => ({
                            id: `assid-${func.id}-${dataSelecionada}`,
                            funcionarioId: func.id,
                            funcionarioNome: func.nomeCompleto,
                            cargo: func.cargo || '',
                            escolaId: escola.id,
                            data: dataSelecionada,
                            estado: 'Presente',
                            observacao: 'Presença marcada em lote',
                            justificativa: '',
                            registadoPor: currentUser.nomeCompleto
                          }));
                          dbService.salvarPresencasLote(lote);
                          window.dispatchEvent(new CustomEvent('sge_dados_atualizados_remoto'));
                          emitirFeedback(`${lote.length} colaborador(es) marcados como Presentes em ${dataSelecionada}.`);
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                        <span>Marcar Todos Presentes</span>
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-100 text-gray-700 font-semibold border-b border-gray-200">
                  <tr>
                    <th className="p-3">Nº de Agente</th>
                    <th className="p-3">Funcionário</th>
                    <th className="p-3">Cargo / Função</th>
                    <th className="p-3">Telefone</th>
                    <th className="p-3">Estado em {dataSelecionada}</th>
                    <th className="p-3 text-right">Ação do Ponto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredFuncionarios
                    .filter(f => {
                      if (categoriaPontoFiltro === 'docentes') return f.ehProfessor || f.ehAdministrativoQueLeciona || f.role === 'Professor';
                      if (categoriaPontoFiltro === 'administrativos') return !f.ehProfessor && f.role !== 'Professor';
                      return true;
                    })
                    .map((func) => {
                    const regHoje = assiduidade.find(a => a.funcionarioId === func.id && a.data === dataSelecionada);
                    const estadoPonto = regHoje?.estado;

                    return (
                      <tr key={`${func.id}-${func.escolaId || ''}-${func.numeroBI || ''}`} className="hover:bg-gray-50/70">
                        <td className="p-3 font-mono font-bold text-indigo-800">
                          {func.numeroAgente || (func as any).numeroMecanografico || '—'}
                        </td>
                        <td className="p-3 font-bold text-gray-900 flex items-center space-x-2.5">
                          {func.fotoUrl && func.fotoUrl.trim() !== '' ? (
                            <img src={func.fotoUrl} alt={func.nomeCompleto} className="h-7 w-7 rounded-full object-cover border shrink-0" />
                          ) : (
                            <div className="h-7 w-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-[10px] shrink-0 border border-blue-200">
                              {func.nomeCompleto ? func.nomeCompleto.split(' ').map(n => n[0]).slice(0, 2).join('') : 'FC'}
                            </div>
                          )}
                          <span>{func.nomeCompleto}</span>
                        </td>
                        <td className="p-3">
                          <span className="text-gray-800">{func.cargo}</span>
                          {func.ehAdministrativoQueLeciona && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800">
                              Leciona
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-mono text-gray-600">{podeVerSensiveisDe(func) ? func.telefone : '*** Protegido ***'}</td>
                        <td className="p-3">
                          {estadoPonto === 'Presente' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-100 text-green-800 border border-green-300 inline-flex items-center">
                              <CheckCircle className="h-3 w-3 mr-1 text-green-600" />
                              Presente
                            </span>
                          ) : estadoPonto === 'Falta_Justificada' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300 inline-flex items-center">
                              <Clock className="h-3 w-3 mr-1 text-blue-600" />
                              Falta Justificada
                            </span>
                          ) : estadoPonto === 'Falta_Injustificada' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-300 inline-flex items-center">
                              <XCircle className="h-3 w-3 mr-1 text-red-600" />
                              Falta Injustificada
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 inline-flex items-center">
                              <AlertTriangle className="h-3 w-3 mr-1 text-amber-600" />
                              Por Marcar
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                          {temPermissaoAssiduidade ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleMarcarPresenca(func.id, true)}
                                className={`px-2.5 py-1 text-[11px] font-bold rounded border cursor-pointer transition-colors ${
                                  estadoPonto === 'Presente'
                                    ? 'bg-green-600 text-white border-green-700 shadow-xs'
                                    : 'text-green-800 bg-green-50 border-green-600 hover:bg-green-100'
                                }`}
                              >
                                Presente
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMarcarPresenca(func.id, false, false, 'Falta injustificada')}
                                className={`px-2.5 py-1 text-[11px] font-bold rounded border cursor-pointer transition-colors ${
                                  estadoPonto === 'Falta_Injustificada'
                                    ? 'bg-red-600 text-white border-red-700 shadow-xs'
                                    : 'text-red-800 bg-red-50 border-red-600 hover:bg-red-100'
                                }`}
                              >
                                Marcar Falta
                              </button>
                              <button
                                type="button"
                                onClick={() => setFuncionarioParaJustificar(func)}
                                className={`px-2.5 py-1 text-[11px] font-bold rounded border cursor-pointer transition-colors ${
                                  estadoPonto === 'Falta_Justificada'
                                    ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                                    : 'text-blue-800 bg-blue-50 border-blue-600 hover:bg-blue-100'
                                }`}
                                title="Averbar justificação oficial de falta com atestado médico ou comprovativo legal"
                              >
                                Justificar Falta
                              </button>
                              {regHoje && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    dbService.removerPresenca(func.id, dataSelecionada);
                                    window.dispatchEvent(new CustomEvent('sge_dados_atualizados_remoto'));
                                    emitirFeedback(`Registo de ponto de ${func.nomeCompleto} em ${dataSelecionada} foi limpo com sucesso.`);
                                  }}
                                  className="px-2 py-1 text-[11px] font-semibold text-gray-600 bg-gray-100 border border-gray-300 rounded hover:bg-gray-200 cursor-pointer"
                                  title="Anular registo de ponto lançado por descuido"
                                >
                                  Limpar Ponto
                                </button>
                              )}
                            </>
                          ) : (
                            <span className="text-gray-400 text-[11px]">Leitura</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Registar / Editar Funcionário com TODOS os Detalhes Civis, Laborais e Financeiros */}
      {showNovoFuncionarioModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 max-h-[92vh] overflow-y-auto shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-lg">
                  <UserCheck className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-900">
                    {editingFuncionarioId ? 'Atualizar Dossier do Colaborador' : 'Cadastro Integral de Funcionário & Docente'}
                  </h3>
                  <p className="text-xs text-blue-700 font-semibold">{escola.nomeOficial} • Ministério da Educação</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setShowNovoFuncionarioModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1 font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateFuncionario} className="space-y-5 text-xs">
              {erroModalFuncionario && (
                <div className="p-3 bg-red-50 border border-red-300 text-red-900 rounded-xl text-xs font-bold flex items-center justify-between gap-2">
                  <span>{erroModalFuncionario}</span>
                  <button
                    type="button"
                    onClick={() => setErroModalFuncionario(null)}
                    className="text-red-700 hover:text-red-950 font-black px-1"
                  >
                    ✕
                  </button>
                </div>
              )}
              {/* FOTOGRAFIA OFICIAL TIPO PASSE */}
              <div className="bg-gray-50/80 p-4 rounded-xl border border-gray-200">
                <label className="font-bold text-gray-800 block mb-2">Fotografia Oficial do Funcionário (Tipo Passe)</label>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {fotoUrl && fotoUrl.trim() !== '' ? (
                    <div className="relative group">
                      <img 
                        src={fotoUrl} 
                        alt="Foto do Funcionário" 
                        className="h-24 w-24 rounded-xl object-cover border-2 border-blue-600 shadow-sm" 
                      />
                      <button 
                        type="button" 
                        onClick={() => setFotoUrl('')} 
                        className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full p-1 shadow hover:bg-red-700"
                        title="Remover fotografia"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="h-24 w-24 rounded-xl bg-gray-200 border-2 border-dashed border-gray-400 flex flex-col items-center justify-center text-gray-500">
                      <Camera className="h-8 w-8 text-gray-400 mb-1" />
                      <span className="text-[10px] font-semibold">Sem Foto</span>
                    </div>
                  )}

                  <div className="flex-1 space-y-2 text-center sm:text-left">
                    <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                      <label className="inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer shadow-xs transition-colors">
                        <Upload className="h-4 w-4" />
                        <span>{comprimindoFoto ? 'A Processar Foto (10 MB)...' : 'Carregar Foto do Computador / Telefone'}</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={handleFotoUpload} 
                          disabled={comprimindoFoto}
                          className="hidden" 
                        />
                      </label>

                      {fotoUrl && (
                        <button 
                          type="button" 
                          onClick={() => setFotoUrl('')} 
                          className="px-3 py-2 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500">
                      A fotografia tipo passe será impressa na Ficha Oficial de Funcionário, no Cartão de Identificação Escolar e nos Registos do MED Angola.
                    </p>
                  </div>
                </div>
              </div>

              {/* 1. IDENTIFICAÇÃO CIVIL & DADOS PESSOAIS */}
              <div className="bg-gray-50/70 p-4 rounded-xl border border-gray-200 space-y-3">
                <h4 className="font-black text-blue-950 uppercase text-[11px] tracking-wide border-b pb-1.5 flex items-center space-x-1.5">
                  <span className="h-2 w-2 rounded-full bg-blue-600"></span>
                  <span>1. Identificação Civil & Pessoal</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="font-bold text-gray-700 block mb-1">Nome Completo *</label>
                    <input
                      type="text"
                      required
                      value={nomeCompleto}
                      onChange={(e) => setNomeCompleto(e.target.value)}
                      placeholder="Ex: Manuel António da Costa"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none font-semibold text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Gênero *</label>
                    <select
                      value={genero}
                      onChange={(e) => setGenero(e.target.value as Genero)}
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="M">Masculino</option>
                      <option value="F">Feminino</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Tipo & N.º de Documento *</label>
                    <div className="flex gap-1.5">
                      <select
                        value={tipoDocumento}
                        onChange={(e) => setTipoDocumento(e.target.value as any)}
                        className="w-28 p-2 border border-gray-300 rounded-lg text-xs font-bold bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none shrink-0"
                      >
                        <option value="BI">B.I.</option>
                        <option value="Passaporte">Passaporte</option>
                        <option value="Cartão de Residente">Cartão Resid.</option>
                        <option value="Outro">Outro</option>
                      </select>
                      <input
                        type="text"
                        required
                        value={numeroBI}
                        onChange={(e) => setNumeroBI(e.target.value)}
                        placeholder={tipoDocumento === 'Passaporte' ? 'P1234567' : '001928374LA045'}
                        className="flex-1 min-w-0 p-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <AngolaDateInput
                      label="Data de Emissão do BI"
                      value={dataEmissaoBI}
                      onChange={setDataEmissaoBI}
                      placeholder="DD/MM/AAAA"
                    />
                  </div>

                  <div>
                    <AngolaDateInput
                      label="Data de Validade do BI"
                      value={dataValidadeBI}
                      onChange={setDataValidadeBI}
                      placeholder="DD/MM/AAAA"
                    />
                    {(() => {
                      const avFormF = avaliarEstadoDocumento(dataValidadeBI);
                      if (avFormF.estado === 'caducado') {
                        return (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-800">
                            {avFormF.badgeLabel} · Renovar documento
                          </span>
                        );
                      }
                      if (avFormF.estado === 'a_caducar') {
                        return (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800">
                            {avFormF.badgeLabel}
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="font-bold text-gray-700 block mb-1">Local / Arquivo de Emissão do BI</label>
                    <input
                      type="text"
                      value={localEmissaoBI}
                      onChange={(e) => setLocalEmissaoBI(e.target.value)}
                      placeholder="Ex: Arquivo de Identificação de Luanda"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <AngolaDateInput
                      label="Data de Nascimento"
                      value={dataNascimento}
                      onChange={setDataNascimento}
                      placeholder="DD/MM/AAAA"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Estado Civil</label>
                    <select
                      value={estadoCivil}
                      onChange={(e) => setEstadoCivil(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="Solteiro(a)">Solteiro(a)</option>
                      <option value="Casado(a)">Casado(a)</option>
                      <option value="Divorciado(a)">Divorciado(a)</option>
                      <option value="Viúvo(a)">Viúvo(a)</option>
                    </select>
                  </div>

                  <div>
                    <NacionalidadeInput
                      label="Nacionalidade"
                      value={nacionalidade}
                      onChange={(val) => {
                        setNacionalidade(val);
                        if (val && val.trim().toLowerCase() !== 'angolana' && tipoDocumento === 'BI') {
                          setTipoDocumento('Passaporte');
                        } else if (val && val.trim().toLowerCase() === 'angolana') {
                          setPais('Angola');
                        }
                      }}
                    />
                  </div>

                  <div>
                    <NaturalidadeInput
                      label="Naturalidade (Município / Cidade)"
                      value={naturalidade}
                      onChange={(val) => {
                        setNaturalidade(val);
                      }}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <LocationPicker
                      provinciaSelecionada={provincia}
                      onProvinciaChange={setProvincia}
                      municipioSelecionado={municipio}
                      onMunicipioChange={setMunicipio}
                      paisSelecionado={pais}
                      onPaisChange={setPais}
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Nome do Pai</label>
                    <input
                      type="text"
                      value={nomePai}
                      onChange={(e) => setNomePai(e.target.value)}
                      placeholder="Ex: António da Costa"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Nome da Mãe</label>
                    <input
                      type="text"
                      value={nomeMae}
                      onChange={(e) => setNomeMae(e.target.value)}
                      placeholder="Ex: Maria Teresa Ndilu"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="font-bold text-gray-700 block mb-1">Residência Atual / Bairro / Endereço</label>
                    <input
                      type="text"
                      value={endereco}
                      onChange={(e) => setEndereco(e.target.value)}
                      placeholder="Ex: Bairro Central, Rua das Acácias, Casa nº 12, Luanda"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Telefone Principal *</label>
                    <input
                      type="text"
                      required
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                      placeholder="+244 923 000 000"
                      className="w-full p-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Telefone Alternativo</label>
                    <input
                      type="text"
                      value={telefoneAlternativo}
                      onChange={(e) => setTelefoneAlternativo(e.target.value)}
                      placeholder="+244 912 000 000"
                      className="w-full p-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">E-mail Institucional (Login) *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="funcionario@escola.med.gov.ao"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 2. HABILITAÇÕES & CARREIRA MINISTERIAL */}
              <div className="bg-gray-50/70 p-4 rounded-xl border border-gray-200 space-y-3">
                <h4 className="font-black text-blue-950 uppercase text-[11px] tracking-wide border-b pb-1.5 flex items-center space-x-1.5">
                  <span className="h-2 w-2 rounded-full bg-indigo-600"></span>
                  <span>2. Habilitações Literárias & Carreira Ministerial (MED)</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Nível / Formação Académica</label>
                    <select
                      value={grauAcademico}
                      onChange={(e) => setGrauAcademico(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg font-bold text-gray-800 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="Ensino Básico">Ensino Básico</option>
                      <option value="Ensino Médio">Ensino Médio / Técnico Médio</option>
                      <option value="Bacharelato">Bacharelato</option>
                      <option value="Licenciatura">Licenciatura</option>
                      <option value="Pós-Graduação">Pós-Graduação</option>
                      <option value="Mestrado">Mestrado</option>
                      <option value="Doutoramento">Doutoramento (PhD)</option>
                      <option value="Pós-Doutoramento">Pós-Doutoramento</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Especialidade / Curso de Formação</label>
                    <input
                      type="text"
                      value={especialidade}
                      onChange={(e) => setEspecialidade(e.target.value)}
                      placeholder="Ex: Ensino da Matemática"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Instituição Académica</label>
                    <input
                      type="text"
                      value={instituicaoAcademica}
                      onChange={(e) => setInstituicaoAcademica(e.target.value)}
                      placeholder="Ex: Universidade Agostinho Neto / ISCED"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Ano de Conclusão</label>
                    <input
                      type="text"
                      value={anoConclusaoFormacao}
                      onChange={(e) => setAnoConclusaoFormacao(e.target.value)}
                      placeholder="Ex: 2019"
                      className="w-full p-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Habilitações / Observações</label>
                    <input
                      type="text"
                      value={habilitacoes}
                      onChange={(e) => setHabilitacoes(e.target.value)}
                      placeholder="Ex: Agregação Pedagógica"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Categoria Profissional MED</label>
                    <input
                      type="text"
                      value={categoriaProfissional}
                      onChange={(e) => setCategoriaProfissional(e.target.value)}
                      placeholder="Ex: Professor do IIº Ciclo - 6º Grau"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">N.º Mecanográfico / Agente</label>
                    <input
                      type="text"
                      value={numeroMecanografico}
                      onChange={(e) => setNumeroMecanografico(e.target.value)}
                      placeholder="Ex: AG-89412"
                      className="w-full p-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Cargo / Função *</label>
                    <input
                      type="text"
                      required
                      value={cargo}
                      onChange={(e) => setCargo(e.target.value)}
                      placeholder="Ex: Professor de Matemática"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Perfil de Acesso (Role) *</label>
                    <select
                      value={role}
                      onChange={(e) => {
                        const r = e.target.value as UserRole;
                        setRole(r);
                        if (r === 'Professor') setEhProfessor(true);
                      }}
                      className="w-full p-2 border border-gray-300 rounded-lg font-bold text-blue-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="Professor">Professor (Lançamento de Notas, MAC, Pautas & Horários)</option>
                      <option value="SubdiretorPedagogico">Subdiretor Pedagógico (Gestão Pedagógica, Pautas & Assiduidade)</option>
                      <option value="SubdiretorAdministrativo">Subdiretor Administrativo (Finanças, Património & Logística)</option>
                      <option value="CoordenadorPedagogico">Coordenação Pedagógica (MAC, Apoio a Docentes & Júris)</option>
                      <option value="CoordenadorTurno">Coordenador de Turno (Turmas, Assiduidade & Turnos)</option>
                      <option value="CoordenadorDisciplina">Coordenador de Disciplina (Supervisão Disciplinar & Assiduidade)</option>
                      <option value="ChefeSecretaria">Chefe de Secretaria (Processos, Pautas, Certificados & Perfis)</option>
                      <option value="SecretarioEscolar">Secretário Escolar (Dossiers de Matrícula, Documentação & Expediente)</option>
                      <option value="Secretaria">Secretaria Escolar (Matrículas, Documentos & Passes)</option>
                      <option value="Secretario">Secretário (Atendimento, Documentação & Pautas)</option>
                      <option value="Tesoureiro">Tesoureiro (Caixa, Cobrança de Emolumentos & Relatórios Financeiros)</option>
                      <option value="Bibliotecario">Bibliotecário (Biblioteca Escolar & Gestão do Acervo)</option>
                      <option value="TecnicoTI">Técnico de Informática (Suporte Técnico, Backups & Segurança TI)</option>
                      <option value="Estagiario">Estagiário (Apoio Pedagógico & Administrativo sob Delegação)</option>
                      <option value="AuxiliarLimpeza">Auxiliar de Limpeza (Higiene, Manutenção & Estoque de Limpeza)</option>
                      <option value="DiretorGeral">Diretor Geral (Direção Executiva Institucional)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Tipo de Contrato</label>
                    <select
                      value={tipoContrato}
                      onChange={(e) => setTipoContrato(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="Efetivo">Efetivo (Quadro Definitivo MED)</option>
                      <option value="Função Pública (MED)">Função Pública (MED)</option>
                      <option value="Quadro Definitivo">Quadro Definitivo</option>
                      <option value="Contratado a Termo Certo">Contratado a Termo Certo</option>
                      <option value="Contratado por Tempo Indeterminado">Contratado por Tempo Indeterminado</option>
                      <option value="Estagiário">Estagiário</option>
                      <option value="Estagiário Curricular">Estagiário Curricular</option>
                      <option value="Estagiário Profissional">Estagiário Profissional</option>
                      <option value="Colaborador / Tempo Parcial">Colaborador / Tempo Parcial</option>
                      <option value="Prestador de Serviços">Prestador de Serviços</option>
                      <option value="Comissão de Serviço">Comissão de Serviço</option>
                      <option value="Substituto / Interino">Substituto / Interino</option>
                      <option value="Voluntário">Voluntário</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Situação Funcional</label>
                    <select
                      value={situacaoFuncional}
                      onChange={(e) => setSituacaoFuncional(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    >
                      <option value="Ativo">Ativo no Efetivo</option>
                      <option value="Em Comissão de Serviço">Em Comissão de Serviço</option>
                      <option value="Licença de Parto">Licença de Maternidade/Parto</option>
                      <option value="Licença Sabática">Licença de Formação / Sabática</option>
                      <option value="Destacado">Destacado noutra Instituição</option>
                      <option value="Aposentado">Aposentado</option>
                    </select>
                  </div>

                  <div>
                    <AngolaDateInput
                      label="Data de Admissão"
                      value={dataAdmissao}
                      onChange={setDataAdmissao}
                      placeholder="DD/MM/AAAA"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Carga Horária Semanal (horas)</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={cargaHorariaSemanal}
                      onChange={(e) => setCargaHorariaSemanal(Number(e.target.value))}
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none font-bold"
                    />
                  </div>

                  <div className="flex flex-col justify-end space-y-1">
                    <label className="flex items-center space-x-2 font-bold text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ehProfessor}
                        onChange={(e) => setEhProfessor(e.target.checked)}
                        className="h-4 w-4 text-blue-600 rounded"
                      />
                      <span>Membro do Corpo Docente</span>
                    </label>
                    <label className="flex items-center space-x-2 font-bold text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ehAdministrativoQueLeciona}
                        onChange={(e) => setEhAdministrativoQueLeciona(e.target.checked)}
                        className="h-4 w-4 text-blue-600 rounded"
                      />
                      <span>Administrativo que Leciona</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* 3. DADOS BANCÁRIOS & SEGURANÇA SOCIAL */}
              <div className="bg-gray-50/70 p-4 rounded-xl border border-gray-200 space-y-3">
                <h4 className="font-black text-blue-950 uppercase text-[11px] tracking-wide border-b pb-1.5 flex items-center space-x-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-600"></span>
                  <span>3. Dados Bancários & Segurança Social (INSS)</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Instituição Bancária</label>
                    <input
                      type="text"
                      value={banco}
                      onChange={(e) => setBanco(e.target.value)}
                      placeholder="Ex: BFA - Banco de Fomento Angola, BAI, BIC, BPC"
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">IBAN Bancário Completo</label>
                    <input
                      type="text"
                      value={iban}
                      onChange={(e) => setIban(e.target.value)}
                      placeholder="AO06.0006.0000.1234.5678.9012.3"
                      className="w-full p-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">N.º de Segurança Social (INSS)</label>
                    <input
                      type="text"
                      value={numeroSegurancaSocial}
                      onChange={(e) => setNumeroSegurancaSocial(e.target.value)}
                      placeholder="Ex: INSS-481920"
                      className="w-full p-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">NIF (Número de Identificação Fiscal)</label>
                    <input
                      type="text"
                      value={nif}
                      onChange={(e) => setNif(e.target.value)}
                      placeholder="Ex: 001928374LA045"
                      className="w-full p-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Outras Formações Académicas & Campos Personalizados (para Excel / RH) */}
                <div className="pt-3 border-t border-gray-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-black text-gray-800 text-[11px] uppercase">Outras Formações Académicas / Certificações</p>
                      <p className="text-[10px] text-gray-500">Adicione formações complementares (Ensino Médio, Licenciatura, Mestrado, Doutoramento, Cursos Técnicos).</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setOutrasFormacoes(prev => [
                          ...prev,
                          { id: `form-${Date.now()}`, nivelFormacao: 'Licenciatura', cursoOuArea: '', instituicaoAcademica: '', anoConclusao: '' }
                        ])
                      }
                      className="px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold hover:bg-indigo-100 cursor-pointer flex items-center space-x-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Adicionar Formação</span>
                    </button>
                  </div>

                  {outrasFormacoes.map((formItem, idx) => (
                    <div key={formItem.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-white rounded-lg border border-gray-200 items-end">
                      <div className="sm:col-span-3">
                        <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Nível</label>
                        <select
                          value={formItem.nivelFormacao}
                          onChange={e =>
                            setOutrasFormacoes(prev => prev.map((it, i) => (i === idx ? { ...it, nivelFormacao: e.target.value } : it)))
                          }
                          className="w-full p-1.5 border border-gray-300 rounded text-xs bg-white"
                        >
                          <option value="Ensino Médio">Ensino Médio</option>
                          <option value="Bacharelato">Bacharelato</option>
                          <option value="Licenciatura">Licenciatura</option>
                          <option value="Pós-Graduação">Pós-Graduação</option>
                          <option value="Mestrado">Mestrado</option>
                          <option value="Doutoramento">Doutoramento</option>
                          <option value="Curso Técnico / Especialização">Curso Técnico / Especialização</option>
                          <option value="Outro">Outro</option>
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Curso / Área</label>
                        <input
                          type="text"
                          value={formItem.cursoOuArea}
                          onChange={e =>
                            setOutrasFormacoes(prev => prev.map((it, i) => (i === idx ? { ...it, cursoOuArea: e.target.value } : it)))
                          }
                          placeholder="Ex: Administração Escolar"
                          className="w-full p-1.5 border border-gray-300 rounded text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Instituição Académica</label>
                        <input
                          type="text"
                          value={formItem.instituicaoAcademica}
                          onChange={e =>
                            setOutrasFormacoes(prev => prev.map((it, i) => (i === idx ? { ...it, instituicaoAcademica: e.target.value } : it)))
                          }
                          placeholder="Ex: UAN / ISCED"
                          className="w-full p-1.5 border border-gray-300 rounded text-xs"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Ano</label>
                        <input
                          type="text"
                          value={formItem.anoConclusao || ''}
                          onChange={e =>
                            setOutrasFormacoes(prev => prev.map((it, i) => (i === idx ? { ...it, anoConclusao: e.target.value } : it)))
                          }
                          placeholder="2022"
                          className="w-full p-1.5 border border-gray-300 rounded text-xs font-mono"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setOutrasFormacoes(prev => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          title="Remover formação"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="pt-2 border-t border-gray-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-black text-gray-800 text-[11px] uppercase">Campos Personalizados Adicionais</p>
                        <p className="text-[10px] text-gray-500">Todos os campos adicionados aqui entram automaticamente no Excel de Funcionários e no Excel Geral da Escola.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCamposExtrasFormacao(prev => [
                            ...prev,
                            { id: `campo-${Date.now()}`, rotulo: '', valor: '' }
                          ])
                        }
                        className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold hover:bg-emerald-100 cursor-pointer flex items-center space-x-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Adicionar Campo</span>
                      </button>
                    </div>

                    {camposExtrasFormacao.map((campoItem, idx) => (
                      <div key={campoItem.id} className="grid grid-cols-1 sm:grid-cols-11 gap-2 p-2 bg-white rounded-lg border border-gray-200 items-center">
                        <div className="sm:col-span-5">
                          <input
                            type="text"
                            value={campoItem.rotulo}
                            onChange={e =>
                              setCamposExtrasFormacao(prev => prev.map((c, i) => (i === idx ? { ...c, rotulo: e.target.value } : c)))
                            }
                            placeholder="Nome do campo (ex: Bolsa de Estudo / Nº Ordem)"
                            className="w-full p-1.5 border border-gray-300 rounded text-xs font-semibold"
                          />
                        </div>
                        <div className="sm:col-span-5">
                          <input
                            type="text"
                            value={campoItem.valor}
                            onChange={e =>
                              setCamposExtrasFormacao(prev => prev.map((c, i) => (i === idx ? { ...c, valor: e.target.value } : c)))
                            }
                            placeholder="Valor / Informação"
                            className="w-full p-1.5 border border-gray-300 rounded text-xs"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setCamposExtrasFormacao(prev => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            title="Remover campo"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4. DADOS CLÍNICOS E DE SAÚDE DO COLABORADOR */}
              <div className="bg-red-50/50 p-4 rounded-xl border border-red-200 space-y-3">
                <h4 className="font-black text-red-950 uppercase text-[11px] tracking-wide border-b border-red-200 pb-1.5 flex items-center space-x-1.5">
                  <HeartPulse className="h-3.5 w-3.5 text-red-600" />
                  <span>4. Ficha Médica e Dados de Saúde do Funcionário</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Grupo Sanguíneo</label>
                    <select
                      value={grupoSanguineo}
                      onChange={(e) => setGrupoSanguineo(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg font-bold text-red-700 bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    >
                      <option value="O+">O+ (Dador Universal O Positivo)</option>
                      <option value="O-">O- (O Negativo)</option>
                      <option value="A+">A+ (A Positivo)</option>
                      <option value="A-">A- (A Negativo)</option>
                      <option value="B+">B+ (B Positivo)</option>
                      <option value="B-">B- (B Negativo)</option>
                      <option value="AB+">AB+ (Recetor Universal AB Positivo)</option>
                      <option value="AB-">AB- (AB Negativo)</option>
                      <option value="Não Sabido">Não Sabido / A Testar</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Alergias Conhecidas</label>
                    <input
                      type="text"
                      value={alergias}
                      onChange={(e) => setAlergias(e.target.value)}
                      placeholder="Ex: Penicilina, Dipirona, Pólen, Nenhuma"
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Doenças Crónicas / Cuidados</label>
                    <input
                      type="text"
                      value={doencasCronicas}
                      onChange={(e) => setDoencasCronicas(e.target.value)}
                      placeholder="Ex: Hipertensão, Diabetes, Asma, Nenhuma"
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Necessidades Especiais / Acessibilidade</label>
                    <input
                      type="text"
                      value={necessidadesEspeciais}
                      onChange={(e) => setNecessidadesEspeciais(e.target.value)}
                      placeholder="Ex: Nenhuma, Baixa Visão, Mobilidade Reduzida"
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Contacto de Emergência (Nome)</label>
                    <input
                      type="text"
                      value={contactoEmergenciaNome}
                      onChange={(e) => setContactoEmergenciaNome(e.target.value)}
                      placeholder="Ex: Cônjuge, Irmão, Filho"
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Contacto de Emergência (Telefone)</label>
                    <input
                      type="text"
                      value={contactoEmergenciaTelefone}
                      onChange={(e) => setContactoEmergenciaTelefone(e.target.value)}
                      placeholder="+244 923 000 000"
                      className="w-full p-2 border border-gray-300 rounded-lg font-mono bg-white focus:ring-2 focus:ring-red-600 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <div className="sm:w-1/3">
                      <AngolaDateInput
                        label="Data do Atestado Médico de Aptidão / Junta Médica"
                        value={atestadoMedicoData}
                        onChange={setAtestadoMedicoData}
                        placeholder="DD/MM/AAAA"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. CREDENCIAL DE ACESSO */}
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-blue-950 flex items-center space-x-1.5">
                    <Key className="h-3.5 w-3.5 text-blue-600" />
                    <span>Palavra-passe de Acesso *</span>
                  </label>
                  <button
                    type="button"
                    onClick={gerarSenhaForte}
                    className="text-[11px] text-blue-700 font-bold hover:underline flex items-center space-x-1 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Gerar Nova Senha</span>
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={mostrarSenha ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full p-2 pr-10 border border-blue-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none font-mono text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha(!mostrarSenha)}
                    className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600"
                  >
                    {mostrarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                {editingFuncionarioId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const f = funcionarios.find(item => item.id === editingFuncionarioId);
                      if (f) {
                        setShowNovoFuncionarioModal(false);
                        handleEliminar(f);
                      }
                    }}
                    className="px-4 py-2 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-300 rounded-lg cursor-pointer flex items-center space-x-1.5"
                    title="Eliminar este colaborador cadastrado por descuido ou erro"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Eliminar Registo</span>
                  </button>
                ) : <div />}

                <div className="flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setShowNovoFuncionarioModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm cursor-pointer flex items-center space-x-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Salvar Dados Cadastrais Completos</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: FICHA INDIVIDUAL COMPLETA DO FUNCIONÁRIO (DOSSIER OFICIAL MED)       */}
      {/* ========================================================================= */}
      {showFichaModal && funcParaFicha && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border-2 border-indigo-700 space-y-4 my-8 max-h-[95vh] overflow-y-auto">
            {/* Top Toolbar no-print */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-200 no-print">
              <div className="flex items-center space-x-2">
                <FileText className="h-5 w-5 text-indigo-700" />
                <h3 className="text-base font-black text-gray-900">
                  Ficha Individual do Funcionário — Dossier Oficial
                </h3>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleExportarFichaExcel(funcParaFicha)}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-2xs"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Baixar Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportarFichaHTML(funcParaFicha)}
                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-900 rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-2xs"
                >
                  <Download className="h-3.5 w-3.5 text-blue-700" />
                  <span>Baixar HTML</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const oriFicha = resolverOrientacaoPdfDocumento(
                      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'ficha_individual_funcionario'),
                      'portrait'
                    );
                    try {
                      await downloadElementAsPdf(
                        'ficha-funcionario-dossier',
                        `Ficha_Individual_${funcParaFicha.nomeCompleto.replace(/\s+/g, '_')}.pdf`,
                        { format: 'a4', orientation: oriFicha }
                      );
                    } catch {
                      const el = document.getElementById('ficha-funcionario-dossier');
                      if (el) {
                        imprimirElementoDiretamente(el, `Ficha Individual - ${funcParaFicha.nomeCompleto}`, {
                          format: 'a4',
                          orientation: oriFicha
                        });
                      } else {
                        window.print();
                      }
                    }
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar PDF (.pdf)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('ficha-funcionario-dossier');
                    const oriFicha = resolverOrientacaoPdfDocumento(
                      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'ficha_individual_funcionario'),
                      'portrait'
                    );
                    if (el) {
                      imprimirElementoDiretamente(el, `Ficha Individual - ${funcParaFicha.nomeCompleto}`, {
                        format: 'a4',
                        orientation: oriFicha
                      });
                    } else {
                      window.print();
                    }
                  }}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir (A4)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFichaModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1 font-bold text-sm"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Documento Formatado para Impressão */}
            <div id="ficha-funcionario-dossier" className="p-6 md:p-8 border-2 border-black rounded-xl space-y-5 bg-white text-black font-sans print:border-none print:p-0">
              <div className="text-center space-y-1 border-b-2 border-black pb-3">
                <div className="flex justify-center mb-1">
                  {configSistema.insigniaNacionalUrl ? (
                    <img src={configSistema.insigniaNacionalUrl} alt="Insígnia" className="h-14 w-14 object-contain mx-auto" />
                  ) : (
                    <InsigniaAngola size={52} />
                  )}
                </div>
                <p className="text-xs font-black uppercase tracking-widest text-gray-900">REPÚBLICA DE ANGOLA</p>
                <p className="text-[10.5px] font-bold uppercase text-gray-800">{escola.governoProvincial || `GOVERNO PROVINCIAL DE ${escola.provincia?.toUpperCase() || 'LUANDA'}`}</p>
                <p className="text-[10.5px] font-bold uppercase text-gray-800">{escola.gabineteEducacao || 'GABINETE PROVINCIAL DA EDUCAÇÃO'}</p>
                <h2 className="text-base font-black uppercase text-gray-950 pt-1">{escola.nomeOficial}</h2>
                <div className="pt-2">
                  <span className="text-xs sm:text-sm font-black uppercase border-2 border-black px-6 py-1.5 inline-block bg-indigo-50">
                    FICHA INDIVIDUAL DE CADASTRO DO FUNCIONÁRIO E DOCENTE
                  </span>
                </div>
              </div>

              {/* Foto e Identificação */}
              <div className="flex flex-col sm:flex-row gap-5 items-start border-b border-black pb-4 text-xs">
                {funcParaFicha.fotoUrl && funcParaFicha.fotoUrl.trim() !== '' ? (
                  <img 
                    src={funcParaFicha.fotoUrl} 
                    alt={funcParaFicha.nomeCompleto} 
                    className="h-28 w-24 rounded-lg object-cover border-2 border-black shrink-0 mx-auto sm:mx-0 shadow-xs"
                  />
                ) : (
                  <div className="h-28 w-24 border-2 border-dashed border-gray-400 bg-gray-50 flex flex-col items-center justify-center text-[10px] text-gray-500 font-bold shrink-0 mx-auto sm:mx-0">
                    <span>FOTO</span>
                    <span>3x4</span>
                  </div>
                )}
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 leading-relaxed">
                  <div><span className="text-gray-600 font-semibold">Nome Completo:</span> <strong className="uppercase">{funcParaFicha.nomeCompleto}</strong></div>
                  <div><span className="text-gray-600 font-semibold">N.º do Bilhete de Identidade:</span> <strong className="font-mono">{podeVerSensiveisDe(funcParaFicha) ? funcParaFicha.numeroBI : '*** Protegido ***'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Data Emissão BI:</span> <strong>{podeVerSensiveisDe(funcParaFicha) && funcParaFicha.dataEmissaoBI ? formatarDataAngolana(funcParaFicha.dataEmissaoBI, 'curto') : '***'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Data Validade BI:</span> <strong>{podeVerSensiveisDe(funcParaFicha) && funcParaFicha.dataValidadeBI ? formatarDataAngolana(funcParaFicha.dataValidadeBI, 'curto') : '***'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Local de Emissão:</span> <strong>{podeVerSensiveisDe(funcParaFicha) ? (funcParaFicha.localEmissaoBI || funcParaFicha.arquivoIdentificacao || '—') : '*** Protegido ***'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Gênero:</span> <strong>{funcParaFicha.genero === 'M' ? 'Masculino' : 'Feminino'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Data de Nascimento:</span> <strong>{funcParaFicha.dataNascimento ? formatarDataAngolana(funcParaFicha.dataNascimento, 'curto') : '—'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Estado Civil:</span> <strong>{funcParaFicha.estadoCivil || '—'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Nacionalidade:</span> <strong>{funcParaFicha.nacionalidade || 'Angolana'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Naturalidade:</span> <strong>{funcParaFicha.naturalidadeMunicipio || funcParaFicha.provincia || '—'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Filiação (Pai):</span> <strong>{funcParaFicha.nomePai || '—'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Filiação (Mãe):</span> <strong>{funcParaFicha.nomeMae || '—'}</strong></div>
                  <div className="sm:col-span-2"><span className="text-gray-600 font-semibold">Residência / Bairro:</span> <strong>{podeVerSensiveisDe(funcParaFicha) ? (funcParaFicha.residencia || funcParaFicha.bairro || '—') : '*** Protegido ***'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Telefone Principal:</span> <strong className="font-mono">{podeVerSensiveisDe(funcParaFicha) ? (funcParaFicha.telefone || '—') : '*** Protegido ***'}</strong></div>
                  <div><span className="text-gray-600 font-semibold">Telefone Alternativo:</span> <strong className="font-mono">{podeVerSensiveisDe(funcParaFicha) ? (funcParaFicha.telefoneAlternativo || '—') : '***'}</strong></div>
                  <div className="sm:col-span-2"><span className="text-gray-600 font-semibold">Correio Electrónico:</span> <strong>{podeVerSensiveisDe(funcParaFicha) ? (funcParaFicha.email || '—') : '*** Protegido ***'}</strong></div>
                </div>
              </div>

              {/* Dados Académicos e Carreira */}
              <div className="border-b border-black pb-4 text-xs space-y-1.5">
                <h4 className="font-black uppercase text-[11px] text-gray-900 border-b border-gray-300 pb-1">Habilitações & Carreira Ministerial (MED)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-gray-50 p-3 rounded border border-gray-200">
                  <div><span className="text-gray-600">Nível / Grau Académico:</span> <strong>{funcParaFicha.grauAcademico || funcParaFicha.habilitacoes || '—'}</strong></div>
                  <div><span className="text-gray-600">Especialidade / Curso:</span> <strong>{funcParaFicha.especialidade || funcParaFicha.habilitacoes || '—'}</strong></div>
                  <div><span className="text-gray-600">Instituição Académica:</span> <strong>{funcParaFicha.instituicaoAcademica || '—'}</strong></div>
                  <div><span className="text-gray-600">Ano de Conclusão:</span> <strong>{funcParaFicha.anoConclusaoFormacao || '—'}</strong></div>
                  <div><span className="text-gray-600">Categoria Profissional:</span> <strong>{funcParaFicha.categoriaProfissional || '—'}</strong></div>
                  <div><span className="text-gray-600">Cargo / Função Atual:</span> <strong>{funcParaFicha.cargo || '—'}</strong></div>
                  <div><span className="text-gray-600">Perfil / Categoria Funcional:</span> <strong className="text-blue-900">{funcParaFicha.role}</strong></div>
                  <div><span className="text-gray-600">N.º Mecanográfico / Agente:</span> <strong className="font-mono">{funcParaFicha.numeroAgente || '—'}</strong></div>
                  <div><span className="text-gray-600">Tipo de Contrato:</span> <strong>{funcParaFicha.tipoContrato || '—'}</strong></div>
                  <div><span className="text-gray-600">Situação Funcional:</span> <strong className="text-emerald-800">{funcParaFicha.situacaoFuncional || 'Ativo no Efetivo'}</strong></div>
                  <div><span className="text-gray-600">Data de Admissão:</span> <strong>{funcParaFicha.dataAdmissao ? formatarDataAngolana(funcParaFicha.dataAdmissao, 'curto') : '—'}</strong></div>
                  <div><span className="text-gray-600">Carga Horária Semanal:</span> <strong>{funcParaFicha.cargaHorariaSemanal ? `${funcParaFicha.cargaHorariaSemanal} horas/semana` : '—'}</strong></div>
                </div>
                {((funcParaFicha.outrasFormacoes && funcParaFicha.outrasFormacoes.length > 0) ||
                  (funcParaFicha.camposExtrasFormacao && funcParaFicha.camposExtrasFormacao.length > 0)) && (
                  <div className="bg-gray-50 p-3 rounded border border-gray-200 space-y-1.5 mt-2">
                    {funcParaFicha.outrasFormacoes && funcParaFicha.outrasFormacoes.length > 0 && (
                      <div>
                        <span className="text-gray-700 font-bold block text-[10px] uppercase">Outras Formações Académicas:</span>
                        <ul className="list-disc pl-4 text-[11px] space-y-0.5 mt-0.5">
                          {funcParaFicha.outrasFormacoes.map((o, idx) => (
                            <li key={o.id || idx}>
                              <strong>{o.nivelFormacao}</strong>
                              {o.cursoOuArea ? ` em ${o.cursoOuArea}` : ''}
                              {o.instituicaoAcademica ? ` — ${o.instituicaoAcademica}` : ''}
                              {o.anoConclusao ? ` (${o.anoConclusao})` : ''}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {funcParaFicha.camposExtrasFormacao && funcParaFicha.camposExtrasFormacao.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                        {funcParaFicha.camposExtrasFormacao.map((c, idx) => (
                          <div key={c.id || idx}>
                            <span className="text-gray-600">{c.rotulo}:</span> <strong>{c.valor || '—'}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Dados Bancários e Segurança Social */}
              <div className="border-b border-black pb-4 text-xs space-y-1.5">
                <h4 className="font-black uppercase text-[11px] text-gray-900 border-b border-gray-300 pb-1">Dados Bancários & Segurança Social (INSS)</h4>
                {podeVerSensiveisDe(funcParaFicha) ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div><span className="text-gray-600 block">Instituição Bancária:</span><strong>{funcParaFicha.banco || '—'}</strong></div>
                    <div className="sm:col-span-2"><span className="text-gray-600 block">IBAN Bancário:</span><strong className="font-mono">{funcParaFicha.iban || '—'}</strong></div>
                    <div><span className="text-gray-600 block">N.º de Segurança Social (INSS):</span><strong className="font-mono">{funcParaFicha.numeroSegurancaSocial || '—'}</strong></div>
                    <div><span className="text-gray-600 block">NIF Fiscal:</span><strong className="font-mono">{funcParaFicha.nif || funcParaFicha.numeroBI || '—'}</strong></div>
                    <div><span className="text-gray-600 block">Data de Registo:</span><strong>{funcParaFicha.dataCriacao ? formatarDataAngolana(funcParaFicha.dataCriacao, 'curto') : (funcParaFicha.dataAdmissao ? formatarDataAngolana(funcParaFicha.dataAdmissao, 'curto') : '—')}</strong></div>
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-500 italic">Dados bancários, NIF e INSS protegidos pelas políticas de confidencialidade da direcção.</p>
                )}
              </div>

              {/* Assinaturas Oficiais: Título em cima -> Linha -> Nome por baixo */}
              <div className="pt-6 grid grid-cols-3 gap-4 text-center text-xs">
                <div>
                  <p className="font-bold text-gray-800">{funcParaFicha.genero === 'F' ? 'A Funcionária' : 'O Funcionário'}</p>
                  <div className="border-b border-black w-40 mx-auto mt-10 mb-1" />
                  <p className="text-[11px] font-semibold text-gray-800">{funcParaFicha.nomeCompleto}</p>
                </div>
                <div>
                  <p className="font-bold text-gray-800">Conferido pela Secretaria / RH</p>
                  <div className="border-b border-black w-40 mx-auto mt-10 mb-1" />
                  <p className="text-[11px] font-semibold text-gray-800">{currentUser.nomeCompleto}</p>
                </div>
                <div>
                  <p className="font-bold text-gray-800">{obterTituloDiretorGeral(escola)}</p>
                  <div className="border-b border-black w-40 mx-auto mt-10 mb-1" />
                  <p className="text-[11px] font-semibold text-gray-800">{obterNomeDiretorGeral(escola)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Ver / Redefinir Senha do Funcionário */}
      {modalSenhaOpen && funcSelecionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center space-x-2 text-blue-600 mb-3">
              <Key className="h-6 w-6 shrink-0" />
              <h3 className="text-base font-black text-gray-900">Credenciais do Funcionário</h3>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-gray-500 font-semibold block">Nome do Colaborador:</span>
                <span className="font-bold text-gray-900">{funcSelecionado.nomeCompleto}</span>
              </div>
              <div>
                <span className="text-gray-500 font-semibold block">Email de Login:</span>
                <span className="font-bold text-blue-700">{funcSelecionado.email}</span>
              </div>
              <div>
                <span className="text-gray-500 font-semibold block">Perfil de Acesso:</span>
                <span className="font-bold text-gray-800">{funcSelecionado.role}</span>
              </div>

              <div className="pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-gray-800">Palavra-passe de Acesso:</label>
                  <button
                    type="button"
                    onClick={gerarSenhaForte}
                    className="text-[10px] text-blue-600 font-bold hover:underline"
                  >
                    Gerar Nova
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={mostrarSenha ? 'text' : 'password'}
                    value={novaSenhaInput}
                    onChange={(e) => setNovaSenhaInput(e.target.value)}
                    className="w-full p-2 pr-10 border border-gray-300 rounded-lg font-mono text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha(!mostrarSenha)}
                    className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600"
                  >
                    {mostrarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {senhaErro && (
                  <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded-lg text-[11px] font-bold text-red-700">
                    {senhaErro}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end space-x-2 mt-5 pt-3 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setModalSenhaOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={salvarNovaSenha}
                className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm cursor-pointer"
              >
                Gravar Senha
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL: PRÉ-VISUALIZAÇÃO E DOWNLOAD DO PDF DA FOLHA DE PONTO */}
      {showModalPdfPresencas && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-gray-200 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center space-x-2 text-blue-900">
                <Printer className="h-5 w-5 text-blue-700" />
                <h3 className="text-base font-black text-gray-950">
                  Folha Oficial de Presenças — Livro de Ponto Diário
                </h3>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  disabled={gerandoPdfPresencas}
                  onClick={async () => {
                    setGerandoPdfPresencas(true);
                    try {
                      const oriPresencas = resolverOrientacaoPdfDocumento(
                        dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'ficha_presencas'),
                        'portrait'
                      );
                      await downloadElementAsPdf('folha-presencas-funcionarios-print', `Folha_Presencas_${dataSelecionada}`, {
                        orientation: oriPresencas,
                        marginMm: 8
                      });
                    } finally {
                      setGerandoPdfPresencas(false);
                    }
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md cursor-pointer transition-all disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  <span>{gerandoPdfPresencas ? 'A gerar PDF...' : 'Baixar PDF Oficial'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('folha-presencas-funcionarios-print');
                    const oriPresencas = resolverOrientacaoPdfDocumento(
                      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'ficha_presencas'),
                      'portrait'
                    );
                    if (el) {
                      imprimirElementoDiretamente(el, 'Folha de Presenças — Livro de Ponto', {
                        orientation: oriPresencas,
                        format: 'a4',
                        marginMm: 8
                      });
                    } else {
                      window.print();
                    }
                  }}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  <span>Imprimir (A4)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowModalPdfPresencas(false)}
                  className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Content to be rendered & captured */}
            <div className="border border-gray-200 rounded-xl p-4 bg-gray-50 max-h-[75vh] overflow-y-auto">
              <div
                id="folha-presencas-funcionarios-print"
                className="bg-white p-8 text-black mx-auto max-w-[800px] shadow-sm font-sans"
              >
                {/* Cabeçalho Oficial MED */}
                <div className="text-center space-y-1 mb-6">
                  <div className="flex justify-center mb-2">
                    <InsigniaAngola className="h-16 w-16 object-contain" />
                  </div>
                  <h1 className="text-xs font-bold uppercase tracking-widest text-gray-800">
                    República de Angola
                  </h1>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-700">
                    Governo Provincial de {escola.provincia || 'Luanda'}
                  </h2>
                  <h3 className="text-xs font-semibold uppercase text-gray-700">
                    Gabinete Provincial da Educação
                  </h3>
                  <h4 className="text-sm font-black uppercase text-blue-950 mt-1 border-b border-gray-300 pb-2">
                    {escola.nome || 'INSTITUIÇÃO DE ENSINO'}
                  </h4>
                  <div className="pt-2 text-xs font-black uppercase text-gray-900 tracking-wide">
                    {tipoPeriodoPonto === 'intervalo'
                      ? 'Folha de Presenças Periódica — Livro de Ponto do Corpo Docente e Não Docente'
                      : 'Folha de Presenças Diária — Livro de Ponto do Corpo Docente e Não Docente'}
                  </div>
                  <div className="text-[11px] font-medium text-gray-600 flex justify-center items-center space-x-4 pt-1">
                    {tipoPeriodoPonto === 'intervalo' ? (
                      <>
                        <span><strong>Período:</strong> {formatarDataAngolana(dataSelecionada, 'curto')} até {formatarDataAngolana(dataFimSelecionada, 'curto')}</span>
                        <span>•</span>
                        <span><strong>Ano Letivo:</strong> {escola.anoLectivoActivo}</span>
                        <span>•</span>
                        <span><strong>Emissão:</strong> {hojeAngolano('curto')} às {new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })}</span>
                      </>
                    ) : (
                      <>
                        <span><strong>Data de Registo:</strong> {formatarDataAngolana(dataSelecionada, 'curto')}</span>
                        <span>•</span>
                        <span><strong>Ano Letivo:</strong> {escola.anoLectivoActivo}</span>
                        <span>•</span>
                        <span><strong>Horário:</strong> {new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Tabela de Presenças */}
                {tipoPeriodoPonto === 'intervalo' ? (
                  <table className="w-full text-left text-[11px] border-collapse border border-gray-300 mb-6">
                    <thead>
                      <tr className="bg-gray-100 text-gray-900 font-bold border-b border-gray-300 uppercase text-[10px]">
                        <th className="p-2 border border-gray-300 w-8 text-center">N.º</th>
                        <th className="p-2 border border-gray-300 w-24">N.º Agente</th>
                        <th className="p-2 border border-gray-300">Nome Completo do Funcionário</th>
                        <th className="p-2 border border-gray-300">Cargo / Função</th>
                        <th className="p-2 border border-gray-300 w-24">N.º do B.I.</th>
                        <th className="p-2 border border-gray-300 w-16 text-center">Presenças</th>
                        <th className="p-2 border border-gray-300 w-16 text-center">Faltas J.</th>
                        <th className="p-2 border border-gray-300 w-16 text-center">Faltas I.</th>
                        <th className="p-2 border border-gray-300 w-16 text-center">% Assid.</th>
                        <th className="p-2 border border-gray-300 w-28 text-center">Visto / Rubrica</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredFuncionarios.map((func, index) => {
                        const regs = assiduidade.filter(
                          a => a.funcionarioId === func.id && a.data >= dataSelecionada && a.data <= dataFimSelecionada
                        );
                        const pres = regs.filter(r => r.estado === 'Presente').length;
                        const fj = regs.filter(r => r.estado === 'Falta_Justificada').length;
                        const fi = regs.filter(r => r.estado === 'Falta_Injustificada').length;
                        const totalRegs = pres + fj + fi;
                        const assidPercent = totalRegs > 0 ? Math.round((pres / totalRegs) * 100) : 100;

                        return (
                          <tr key={`print-func-int-${func.id}`} className={index % 2 === 1 ? 'bg-gray-50/50' : 'bg-white'}>
                            <td className="p-2 border border-gray-300 text-center font-bold">{index + 1}</td>
                            <td className="p-2 border border-gray-300 font-mono text-[10px] font-bold text-gray-800">{func.numeroAgente || (func as any).numeroMecanografico || '—'}</td>
                            <td className="p-2 border border-gray-300 font-bold text-gray-900">{func.nomeCompleto}</td>
                            <td className="p-2 border border-gray-300 text-gray-700">
                              {func.cargo}
                              {func.ehAdministrativoQueLeciona ? ' (Docente)' : ''}
                            </td>
                            <td className="p-2 border border-gray-300 font-mono text-[10px] text-gray-700">{func.numeroBI || '—'}</td>
                            <td className="p-2 border border-gray-300 text-center font-bold text-emerald-800">{pres}</td>
                            <td className="p-2 border border-gray-300 text-center font-bold text-amber-800">{fj}</td>
                            <td className="p-2 border border-gray-300 text-center font-bold text-rose-800">{fi}</td>
                            <td className="p-2 border border-gray-300 text-center font-black">
                              <span className={assidPercent >= 85 ? 'text-emerald-700' : assidPercent >= 60 ? 'text-amber-700' : 'text-rose-700'}>
                                {totalRegs > 0 ? `${assidPercent}%` : '100%'}
                              </span>
                            </td>
                            <td className="p-2 border border-gray-300 text-center">
                              <span className="text-[10px] text-gray-400 italic">________________</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left text-[11px] border-collapse border border-gray-300 mb-6">
                    <thead>
                      <tr className="bg-gray-100 text-gray-900 font-bold border-b border-gray-300 uppercase text-[10px]">
                        <th className="p-2 border border-gray-300 w-10 text-center">N.º</th>
                        <th className="p-2 border border-gray-300 w-24">N.º Agente</th>
                        <th className="p-2 border border-gray-300">Nome Completo do Funcionário</th>
                        <th className="p-2 border border-gray-300">Cargo / Função</th>
                        <th className="p-2 border border-gray-300 w-28">N.º do B.I.</th>
                        <th className="p-2 border border-gray-300 w-28 text-center">Estado</th>
                        <th className="p-2 border border-gray-300 w-36 text-center">Rubrica / Assinatura</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredFuncionarios.map((func, index) => {
                        const regHoje = assiduidade.find(a => a.funcionarioId === func.id && a.data === dataSelecionada);
                        const presente = regHoje ? regHoje.estado === 'Presente' : true;
                        const justificativa = regHoje?.justificativa;

                        return (
                          <tr key={`print-func-${func.id}`} className={index % 2 === 1 ? 'bg-gray-50/50' : 'bg-white'}>
                            <td className="p-2 border border-gray-300 text-center font-bold">{index + 1}</td>
                            <td className="p-2 border border-gray-300 font-mono text-[10px] font-bold text-gray-800">{func.numeroAgente || (func as any).numeroMecanografico || '—'}</td>
                            <td className="p-2 border border-gray-300 font-bold text-gray-900">{func.nomeCompleto}</td>
                            <td className="p-2 border border-gray-300 text-gray-700">
                              {func.cargo}
                              {func.ehAdministrativoQueLeciona ? ' (Docente)' : ''}
                            </td>
                            <td className="p-2 border border-gray-300 font-mono text-[10px] text-gray-700">{func.numeroBI || '—'}</td>
                            <td className="p-2 border border-gray-300 text-center font-bold">
                              {presente ? (
                                <span className="text-emerald-800">PRESENTE</span>
                              ) : (
                                <span className="text-rose-800">
                                  {justificativa ? 'FALTA JUST.' : 'FALTA'}
                                </span>
                              )}
                            </td>
                            <td className="p-2 border border-gray-300 text-center">
                              {presente ? (
                                <span className="text-[10px] text-gray-400 italic">___________________</span>
                              ) : (
                                <span className="text-[9px] text-gray-400 italic">{justificativa ? `Justificado: ${justificativa}` : 'Ausente'}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                {/* Resumo da Folha */}
                <div className="grid grid-cols-3 gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs mb-8">
                  <div>
                    <span className="text-gray-500 block text-[10px] uppercase font-bold">Total do Quadro</span>
                    <strong className="text-sm text-gray-900">{filteredFuncionarios.length} Colaboradores</strong>
                  </div>
                  <div>
                    <span className="text-gray-500 block text-[10px] uppercase font-bold">
                      {tipoPeriodoPonto === 'intervalo' ? 'Presenças no Período' : 'Presentes Confirmados'}
                    </span>
                    <strong className="text-sm text-emerald-700">
                      {tipoPeriodoPonto === 'intervalo'
                        ? assiduidade.filter(a => a.data >= dataSelecionada && a.data <= dataFimSelecionada && a.estado === 'Presente').length
                        : filteredFuncionarios.filter(f => {
                            const r = assiduidade.find(a => a.funcionarioId === f.id && a.data === dataSelecionada);
                            return r ? r.estado === 'Presente' : true;
                          }).length}
                    </strong>
                  </div>
                  <div>
                    <span className="text-gray-500 block text-[10px] uppercase font-bold">
                      {tipoPeriodoPonto === 'intervalo' ? 'Ausências / Faltas no Período' : 'Ausências / Faltas'}
                    </span>
                    <strong className="text-sm text-rose-700">
                      {tipoPeriodoPonto === 'intervalo'
                        ? assiduidade.filter(a => a.data >= dataSelecionada && a.data <= dataFimSelecionada && (a.estado === 'Falta_Injustificada' || a.estado === 'Falta_Justificada')).length
                        : filteredFuncionarios.filter(f => {
                            const r = assiduidade.find(a => a.funcionarioId === f.id && a.data === dataSelecionada);
                            return r ? (r.estado === 'Falta_Injustificada' || r.estado === 'Falta_Justificada') : false;
                          }).length}
                    </strong>
                  </div>
                </div>

                {/* Assinaturas Institucionais com título em cima -> linha -> nome por baixo */}
                <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
                  <div className="space-y-1">
                    <p className="font-bold text-gray-800">O Responsável dos Recursos Humanos / Secretaria</p>
                    <div className="pt-10">
                      <div className="w-56 mx-auto border-b border-gray-800 mb-1"></div>
                      <p className="text-[11px] text-gray-700 font-semibold">{currentUser.nomeCompleto}</p>
                      <p className="text-[10px] text-gray-500">{currentUser.cargo || 'Recursos Humanos'}</p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="font-bold text-gray-800">
                      {obterTituloDiretorGeral(escola)}
                    </p>
                    <div className="pt-10">
                      <div className="w-56 mx-auto border-b border-gray-800 mb-1"></div>
                      <p className="text-[11px] text-gray-700 font-semibold">{obterNomeDiretorGeral(escola)}</p>
                      <p className="text-[10px] text-gray-500">Visto & Homologação</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {funcionarioParaJustificar && (
        <ModalJustificarFaltaFuncionario
          isOpen={!!funcionarioParaJustificar}
          onClose={() => setFuncionarioParaJustificar(null)}
          funcionario={funcionarioParaJustificar}
          dataFaltaInicial={dataSelecionada}
          currentUser={currentUser}
          escolaId={escola.id}
          onSalvar={(registo) => {
            onSalvarRegistoAssiduidade(registo);
          }}
        />
      )}

      {funcParaEliminar && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-start space-x-3">
              <div className="p-2 bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 rounded-xl shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Remover Funcionário da Escola?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Tem certeza que deseja remover <strong>{funcParaEliminar.nomeCompleto}</strong> da escola? O registo e as respetivas credenciais serão eliminados permanentemente.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFuncParaEliminar(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEliminacaoFuncionario}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black cursor-pointer"
              >
                Confirmar Remoção
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
