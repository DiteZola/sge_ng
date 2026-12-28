import React, { useState } from 'react';
import { 
  Building2, 
  Plus, 
  ShieldAlert, 
  ShieldCheck, 
  Trash2, 
  PauseCircle, 
  PlayCircle, 
  Key, 
  UserCheck, 
  Search, 
  ExternalLink, 
  AlertTriangle,
  Eye,
  EyeOff,
  RefreshCw,
  FileText,
  MapPin,
  Mail,
  Phone,
  CheckCircle2,
  XCircle,
  X,
  Edit2,
  HeartHandshake,
  Lock,
  Unlock,
  BarChart3,
  Users,
  Wallet,
  GraduationCap,
  Sliders,
  History,
  Download,
  BookOpen,
  Clock,
  Package,
  Calendar
} from 'lucide-react';
import { Escola, Funcionario, Genero, Aluno, Turma, SolicitacaoApoioTecnico } from '../types';
import { dbService } from '../services/storage';
import { securityEngine } from '../services/securityEngine';
import { LocationPicker } from './LocationPicker';
import { locationService } from '../services/locationService';
import { isEnsinoPrimario, isPrimeiroCiclo, isSegundoCiclo } from '../services/academicHierarchyService';
import { normalizarMovimentosReceita } from '../utils/financialAnalytics';
import { formatarDataHoraAngolana } from '../utils/dateFormat';
import { avaliarEstadoDocumento, getDataValidadeAluno, getDataValidadeFuncionario } from '../utils/documentExpiryHelper';
import { calcularAproveitamentoPautaGeralAlunos } from '../services/macEngine';

interface AdminGlobalSchoolsViewProps {
  escolas: Escola[];
  funcionarios: Funcionario[];
  alunos: Aluno[];
  turmas: Turma[];
  onCriarEscola: (dados: Partial<Escola>) => Escola;
  onAtualizarEscola?: (escola: Escola) => void;
  onSuspenderEscola: (escolaId: string, motivo: string) => void;
  onReativarEscola: (escolaId: string) => void;
  onEliminarEscola: (escolaId: string) => void;
  onCriarOuAtualizarDiretor: (escolaId: string, dados: {
    nomeCompleto: string;
    numeroBI: string;
    genero: Genero;
    email: string;
    telefone: string;
    password?: string;
    habilitacoes: string;
  }) => void;
  onRedefinirSenhaDiretor: (funcionarioId: string, novaSenha: string) => void;
  onSelecionarEscolaParaInspecao: (escolaId: string) => void;
  onEncerrarApoioEscola?: (escolaId: string) => void;
  onEliminarFuncionario?: (funcionarioId: string) => void;
}

export const AdminGlobalSchoolsView: React.FC<AdminGlobalSchoolsViewProps> = ({
  escolas,
  funcionarios,
  alunos,
  turmas,
  onCriarEscola,
  onAtualizarEscola,
  onSuspenderEscola,
  onReativarEscola,
  onEliminarEscola,
  onCriarOuAtualizarDiretor,
  onRedefinirSenhaDiretor,
  onSelecionarEscolaParaInspecao,
  onEncerrarApoioEscola,
  onEliminarFuncionario
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'Todas' | 'Ativas' | 'Suspensas'>('Todas');

  // Modais de Controlo
  const [modalNovaEscolaOpen, setModalNovaEscolaOpen] = useState(false);
  const [modalDiretorOpen, setModalDiretorOpen] = useState(false);
  const [modalSuspenderOpen, setModalSuspenderOpen] = useState(false);
  const [modalEliminarOpen, setModalEliminarOpen] = useState(false);
  const [modalSenhaOpen, setModalSenhaOpen] = useState(false);
  const [modalEditarEscolaOpen, setModalEditarEscolaOpen] = useState(false);
  const [modalEliminarDiretorOpen, setModalEliminarDiretorOpen] = useState(false);
  const [modalDetalhesEscola, setModalDetalhesEscola] = useState<Escola | null>(null);
  const [abaDetalhes360, setAbaDetalhes360] = useState<'resumo' | 'pessoas' | 'academico' | 'financas' | 'modulos' | 'auditoria'>('resumo');
  const [buscaPessoas360, setBuscaPessoas360] = useState('');
  const [exportandoBackup360, setExportandoBackup360] = useState(false);

  // Estados dos Formulários
  const [escolaSelecionada, setEscolaSelecionada] = useState<Escola | null>(null);
  const [diretorSelecionado, setDiretorSelecionado] = useState<Funcionario | null>(null);
  const [motivoSuspensao, setMotivoSuspensao] = useState('');
  const [confirmacaoEliminacao, setConfirmacaoEliminacao] = useState('');

  // Estados para Gestão de Acesso sob Apoio Técnico
  const [modalAcessoRestritoApoioOpen, setModalAcessoRestritoApoioOpen] = useState(false);
  const [modalAtenderApoioOpen, setModalAtenderApoioOpen] = useState(false);
  const [escolaAlvoApoio, setEscolaAlvoApoio] = useState<Escola | null>(null);
  const [chamadoPendenteAlvo, setChamadoPendenteAlvo] = useState<SolicitacaoApoioTecnico | null>(null);

  // Formulário Edição de Escola
  const [editNomeOficial, setEditNomeOficial] = useState('');
  const [editDenominacao, setEditDenominacao] = useState('');
  const [editSigla, setEditSigla] = useState('');
  const [editNif, setEditNif] = useState('');
  const [editProvincia, setEditProvincia] = useState('Luanda');
  const [editMunicipio, setEditMunicipio] = useState('Luanda');
  const [editEndereco, setEditEndereco] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editTelefone, setEditTelefone] = useState('');
  const [editDecreto, setEditDecreto] = useState('');
  const [editGovernoProvincial, setEditGovernoProvincial] = useState('');
  const [editGabineteEducacao, setEditGabineteEducacao] = useState('');
  const [editAnoLectivo, setEditAnoLectivo] = useState('');
  const [editEnsinoPrimario, setEditEnsinoPrimario] = useState(true);
  const [editTemIniciacao, setEditTemIniciacao] = useState(true);
  const [editNiveis, setEditNiveis] = useState<string[]>(['Primario']);

  // Formulário Nova Escola
  const [novaEscolaNome, setNovaEscolaNome] = useState('');
  const [novaEscolaDenominacao, setNovaEscolaDenominacao] = useState('');
  const [novaEscolaSigla, setNovaEscolaSigla] = useState('');
  const [novaEscolaNif, setNovaEscolaNif] = useState('');
  const [novaEscolaProvincia, setNovaEscolaProvincia] = useState('Luanda');
  const [novaEscolaMunicipio, setNovaEscolaMunicipio] = useState('Luanda');
  const [novaEscolaEndereco, setNovaEscolaEndereco] = useState('');
  const [novaEscolaEmail, setNovaEscolaEmail] = useState('');
  const [novaEscolaTelefone, setNovaEscolaTelefone] = useState('');
  const [novaEscolaDecreto, setNovaEscolaDecreto] = useState('');
  const [novaEscolaEnsinoPrimario, setNovaEscolaEnsinoPrimario] = useState(true);
  const [novaEscolaTemIniciacao, setNovaEscolaTemIniciacao] = useState(true);
  const [novaEscolaNiveis, setNovaEscolaNiveis] = useState<string[]>(['Primario']);

  // Formulário Diretor Geral
  const [dirNome, setDirNome] = useState('');
  const [dirBI, setDirBI] = useState('');
  const [dirGenero, setDirGenero] = useState<Genero>('M');
  const [dirEmail, setDirEmail] = useState('');
  const [dirTelefone, setDirTelefone] = useState('');
  const [dirSenha, setDirSenha] = useState('');
  const [dirHabilitacoes, setDirHabilitacoes] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [novaSenhaInput, setNovaSenhaInput] = useState('');

  // Notificação temporária de sucesso
  const [msgSucesso, setMsgSucesso] = useState<string | null>(null);
  const [erroEliminarEscola, setErroEliminarEscola] = useState<string | null>(null);
  const [erroEditarEscola, setErroEditarEscola] = useState<string | null>(null);
  const [erroRedefinirSenha, setErroRedefinirSenha] = useState<string | null>(null);
  const mostrarSucesso = (msg: string) => {
    setMsgSucesso(msg);
    setTimeout(() => setMsgSucesso(null), 4500);
  };

  // Filtros
  const escolasFiltradas = escolas.filter(esc => {
    const matchesSearch = 
      esc.nomeOficial.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (esc.sigla && esc.sigla.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (esc.provincia && esc.provincia.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (esc.municipio && esc.municipio.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (esc.diretorGeralNome && esc.diretorGeralNome.toLowerCase().includes(searchTerm.toLowerCase()));

    const isSuspensa = esc.ativo === false || esc.estadoEscola === 'Suspensa';

    if (filtroEstado === 'Ativas') return matchesSearch && !isSuspensa;
    if (filtroEstado === 'Suspensas') return matchesSearch && isSuspensa;
    return matchesSearch;
  });

  // Métricas Globais
  const totalEscolas = escolas.length;
  const escolasSuspensasCount = escolas.filter(e => e.ativo === false || e.estadoEscola === 'Suspensa').length;
  const escolasAtivasCount = totalEscolas - escolasSuspensasCount;
  const totalDiretores = escolas.filter(esc => {
    const dirFunc = dbService.encontrarDiretorDaEscola(esc, funcionarios);
    const nomeEsc = (esc.diretorGeralNome || '').trim().toLowerCase();
    return Boolean(dirFunc || (nomeEsc && nomeEsc !== 'não atribuído' && nomeEsc !== 'nao atribuido' && nomeEsc !== 'pendente de nomeação'));
  }).length || funcionarios.filter(f => f.role === 'DiretorGeral' && f.ativo !== false).length;
  const totalAlunosRede = alunos.length;

  // Handlers
  const handleCriarEscolaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaEscolaNome.trim()) return;

    const provLimpa = novaEscolaProvincia.trim() || 'Luanda';
    const muncLimpo = novaEscolaMunicipio.trim() || provLimpa;
    locationService.adicionarProvincia(provLimpa);
    locationService.adicionarMunicipio(muncLimpo, provLimpa);

    onCriarEscola({
      nomeOficial: novaEscolaNome,
      denominacao: novaEscolaDenominacao,
      sigla: novaEscolaSigla || novaEscolaNome.substring(0, 4).toUpperCase(),
      nif: novaEscolaNif,
      provincia: provLimpa,
      municipio: muncLimpo,
      endereco: novaEscolaEndereco,
      email: novaEscolaEmail || `direcao.${novaEscolaSigla.toLowerCase() || 'escola'}@med.gov.ao`,
      contactos: novaEscolaTelefone,
      decretoCriacao: novaEscolaDecreto,
      governoProvincial: `GOVERNO PROVINCIAL DE ${provLimpa.toUpperCase()}`,
      gabineteEducacao: 'GABINETE PROVINCIAL DA EDUCAÇÃO',
      anoLectivoActivo: '',
      trimestreActivo: '1',
      estadoAno: 'Planeamento',
      ativo: true,
      estadoEscola: 'Ativa',
      ensinoPrimario: novaEscolaEnsinoPrimario,
      temIniciacao: novaEscolaEnsinoPrimario ? novaEscolaTemIniciacao : false,
      niveisEnsino: novaEscolaNiveis
    });

    setModalNovaEscolaOpen(false);
    setNovaEscolaNome('');
    setNovaEscolaDenominacao('');
    setNovaEscolaSigla('');
    setNovaEscolaNif('');
    mostrarSucesso('Nova Instituição de Ensino registada com sucesso na Rede Central MED!');
  };

  const abrirModalCriarDiretor = (esc: Escola) => {
    setEscolaSelecionada(esc);
    const diretorAtual = dbService.encontrarDiretorDaEscola(esc, funcionarios);
    if (diretorAtual) {
      setDirNome(diretorAtual.nomeCompleto);
      setDirBI(diretorAtual.numeroBI);
      setDirGenero(diretorAtual.genero || 'M');
      setDirEmail(diretorAtual.email);
      setDirTelefone(diretorAtual.telefone);
      setDirSenha(diretorAtual.password || '');
      setDirHabilitacoes(diretorAtual.habilitacoes);
    } else {
      setDirNome(esc.diretorGeralNome && esc.diretorGeralNome !== 'Não Atribuído' ? esc.diretorGeralNome : '');
      setDirBI('');
      setDirGenero('M');
      setDirEmail('');
      setDirTelefone('');
      setDirSenha('');
      setDirHabilitacoes('');
    }
    setModalDiretorOpen(true);
  };

  const handleSalvarDiretorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!escolaSelecionada || !dirNome.trim() || !dirEmail.trim()) return;

    onCriarOuAtualizarDiretor(escolaSelecionada.id, {
      nomeCompleto: dirNome,
      numeroBI: dirBI,
      genero: dirGenero,
      email: dirEmail,
      telefone: dirTelefone,
      password: dirSenha,
      habilitacoes: dirHabilitacoes
    });

    setModalDiretorOpen(false);
    mostrarSucesso(`Credenciais do Diretor Geral (${dirNome}) atribuídas com sucesso à instituição!`);
  };

  const abrirModalSuspender = (esc: Escola) => {
    setEscolaSelecionada(esc);
    setMotivoSuspensao('Inspeção administrativa ministerial em curso e auditoria institucional.');
    setModalSuspenderOpen(true);
  };

  const confirmarSuspensao = () => {
    if (!escolaSelecionada) return;
    onSuspenderEscola(escolaSelecionada.id, motivoSuspensao);
    setModalSuspenderOpen(false);
    mostrarSucesso(`A escola "${escolaSelecionada.nomeOficial}" foi suspensa com sucesso.`);
  };

  const abrirModalEliminar = (esc: Escola) => {
    setEscolaSelecionada(esc);
    setConfirmacaoEliminacao('');
    setErroEliminarEscola(null);
    setModalEliminarOpen(true);
  };

  const confirmarEliminacao = () => {
    if (!escolaSelecionada) return;
    setErroEliminarEscola(null);
    if (confirmacaoEliminacao.trim() !== escolaSelecionada.sigla && confirmacaoEliminacao.trim() !== escolaSelecionada.nomeOficial) {
      setErroEliminarEscola('Para confirmar, digite a Sigla ou o Nome Oficial da escola exatamente como indicado.');
      return;
    }
    onEliminarEscola(escolaSelecionada.id);
    setModalEliminarOpen(false);
    mostrarSucesso(`A escola "${escolaSelecionada.nomeOficial}" foi eliminada do sistema central.`);
  };

  const abrirModalEditarEscola = (esc: Escola) => {
    setEscolaSelecionada(esc);
    setEditNomeOficial(esc.nomeOficial || '');
    setEditDenominacao(esc.denominacao || '');
    setEditSigla(esc.sigla || '');
    setEditNif(esc.nif || '');
    setEditProvincia(esc.provincia || 'Luanda');
    setEditMunicipio(esc.municipio || 'Luanda');
    setEditEndereco(esc.endereco || '');
    setEditEmail(esc.email || '');
    setEditTelefone(esc.contactos || '+244 923 000 000');
    setEditDecreto(esc.decretoCriacao || '');
    setEditGovernoProvincial(esc.governoProvincial || '');
    setEditGabineteEducacao(esc.gabineteEducacao || '');
    setEditAnoLectivo(esc.anoLectivoActivo || '');
    const isPrim = esc.ensinoPrimario !== false;
    setEditEnsinoPrimario(isPrim);
    setEditTemIniciacao(esc.temIniciacao !== false);
    setEditNiveis(esc.niveisEnsino || ['Primario']);
    setErroEditarEscola(null);
    setModalEditarEscolaOpen(true);
  };

  const handleSubmeterEditarEscola = (e: React.FormEvent) => {
    e.preventDefault();
    if (!escolaSelecionada) return;
    setErroEditarEscola(null);
    if (!editNomeOficial.trim()) {
      setErroEditarEscola('O Nome Oficial da instituição é obrigatório.');
      return;
    }

    const provEditLimpa = editProvincia.trim() || 'Luanda';
    const muncEditLimpo = editMunicipio.trim() || provEditLimpa;
    locationService.adicionarProvincia(provEditLimpa);
    locationService.adicionarMunicipio(muncEditLimpo, provEditLimpa);

    const govAtual = editGovernoProvincial.trim();
    const govPadraoAnterior = `GOVERNO PROVINCIAL DE ${(escolaSelecionada.provincia || '').toUpperCase()}`;
    const governoProvincialFinal =
      !govAtual || govAtual.toUpperCase() === govPadraoAnterior
        ? `GOVERNO PROVINCIAL DE ${provEditLimpa.toUpperCase()}`
        : govAtual;

    const dadosAtualizados: Partial<Escola> & { id: string } = {
      id: escolaSelecionada.id,
      nomeOficial: editNomeOficial.trim(),
      denominacao: editDenominacao.trim() || undefined,
      sigla: editSigla.trim().toUpperCase() || undefined,
      nif: editNif.trim() || undefined,
      provincia: provEditLimpa,
      municipio: muncEditLimpo,
      endereco: editEndereco.trim() || undefined,
      email: editEmail.trim() || undefined,
      contactos: editTelefone.trim() || undefined,
      decretoCriacao: editDecreto.trim() || undefined,
      governoProvincial: governoProvincialFinal,
      gabineteEducacao: editGabineteEducacao.trim() || undefined,
      anoLectivoActivo: editAnoLectivo.trim(),
      ensinoPrimario: editEnsinoPrimario,
      temIniciacao: editEnsinoPrimario ? editTemIniciacao : false,
      niveisEnsino: editNiveis
    };

    const atualizada = dbService.atualizarEscolaCompleta(dadosAtualizados);
    if (onAtualizarEscola) {
      onAtualizarEscola(atualizada);
    }
    setModalEditarEscolaOpen(false);
    mostrarSucesso(`Instituição "${atualizada.nomeOficial}" atualizada com sucesso!`);
  };

  const abrirModalSenha = (func: Funcionario) => {
    setDiretorSelecionado(func);
    setNovaSenhaInput(func.password || 'Dir2026!');
    setErroRedefinirSenha(null);
    setModalSenhaOpen(true);
  };

  const salvarNovaSenha = async () => {
    if (!diretorSelecionado || !novaSenhaInput.trim()) return;
    setErroRedefinirSenha(null);
    try {
      const operador = dbService.getCurrentUser();
      if (dbService.alterarSenhaPorOperador && operador) {
        await dbService.alterarSenhaPorOperador(diretorSelecionado.id, novaSenhaInput.trim(), operador);
      } else {
        onRedefinirSenhaDiretor(diretorSelecionado.id, novaSenhaInput.trim());
      }
      // Garante o desbloqueio da conta
      securityEngine.resetarBloqueioCredenciais(diretorSelecionado.email || diretorSelecionado.id, operador?.nomeCompleto || 'Admin Geral');
      setModalSenhaOpen(false);
      mostrarSucesso(`Palavra-passe de ${diretorSelecionado.nomeCompleto} atualizada com proteção AES-256 e acesso desbloqueado!`);
    } catch (err: any) {
      setErroRedefinirSenha(err?.message || 'Falha ao redefinir a palavra-passe do Diretor.');
    }
  };

  const abrirModalEliminarDiretor = (esc: Escola, dir: Funcionario) => {
    setEscolaSelecionada(esc);
    setDiretorSelecionado(dir);
    setModalEliminarDiretorOpen(true);
  };

  const handleConfirmarEliminarDiretor = () => {
    if (!diretorSelecionado || !escolaSelecionada) return;
    const nomeDir = diretorSelecionado.nomeCompleto;
    if (onEliminarFuncionario) {
      onEliminarFuncionario(diretorSelecionado.id);
    } else {
      dbService.eliminarFuncionario(diretorSelecionado.id);
    }
    // Se por algum motivo a escola ainda apontar para o diretor eliminado, força limpeza completa sem sobrescrever remoção atómica
    const escAtualNoBanco = dbService.getEscolaPorId(escolaSelecionada.id);
    if (escAtualNoBanco && escAtualNoBanco.diretorGeralId === diretorSelecionado.id) {
      const escAtualizada: Escola = {
        ...escAtualNoBanco,
        diretorGeralNome: 'Não Atribuído',
        diretorGeralId: undefined,
        diretorGeralEmail: undefined,
        diretorGeralTelefone: undefined
      };
      if (onAtualizarEscola) {
        onAtualizarEscola(escAtualizada);
      } else {
        dbService.salvarEscola(escAtualizada);
      }
    }
    setModalEliminarDiretorOpen(false);
    mostrarSucesso(`Diretor Geral "${nomeDir}" foi eliminado com sucesso do sistema e do Firebase.`);
  };

  const gerarSenhaForte = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let pass = 'Dir';
    for (let i = 0; i < 5; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    pass += '!';
    setDirSenha(pass);
    setNovaSenhaInput(pass);
  };

  // Gestão de Acesso Restrito sob Pedido de Apoio Técnico da Direção
  const handleTentarInspecionarEscola = (esc: Escola) => {
    // 1. Se a escola já possui uma sessão ativa de apoio técnico autorizada
    if (esc.sessaoApoioTecnicoAtiva) {
      onSelecionarEscolaParaInspecao(esc.id);
      return;
    }

    // 2. Verificar se existe solicitação de apoio técnico aberta pelo Diretor Geral da escola
    const chamados = dbService.getSolicitacoesApoioTecnico();
    const pendente = chamados.find(s => {
      const est = String(s.estado || s.status || '').toLowerCase();
      return s.escolaId === esc.id && (est === 'aberto' || est === 'pendente' || est === 'em_atendimento' || est === 'em atendimento');
    });

    if (pendente) {
      setEscolaAlvoApoio(esc);
      setChamadoPendenteAlvo(pendente);
      setModalAtenderApoioOpen(true);
      return;
    }

    // 3. Sem pedido do Diretor: O Admin Geral NÃO pode entrar na escola
    setEscolaAlvoApoio(esc);
    setModalAcessoRestritoApoioOpen(true);
  };

  const handleConfirmarInicioApoio = () => {
    if (!escolaAlvoApoio || !chamadoPendenteAlvo) return;
    const operador = dbService.getCurrentUser();
    dbService.iniciarSessaoApoioTecnico(
      escolaAlvoApoio.id, 
      chamadoPendenteAlvo.id, 
      operador, 
      chamadoPendenteAlvo.motivo || chamadoPendenteAlvo.descricao
    );
    setModalAtenderApoioOpen(false);
    onSelecionarEscolaParaInspecao(escolaAlvoApoio.id);
  };

  const handleCriarChamadoTeste = () => {
    if (!escolaAlvoApoio) return;
    const diretor = dbService.encontrarDiretorDaEscola(escolaAlvoApoio, funcionarios);
    const agora = new Date().toISOString();
    const novoChamado: SolicitacaoApoioTecnico = {
      id: `ap-${Date.now()}`,
      escolaId: escolaAlvoApoio.id,
      escolaNome: escolaAlvoApoio.nomeOficial,
      nomeEscola: escolaAlvoApoio.nomeOficial,
      diretorId: diretor?.id || 'dir-auto',
      diretorNome: diretor?.nomeCompleto || escolaAlvoApoio.diretorGeralNome || 'Diretor Geral',
      solicitadoPorNome: diretor?.nomeCompleto || escolaAlvoApoio.diretorGeralNome || 'Diretor Geral',
      dataSolicitacao: agora,
      atualizadoEm: agora,
      categoria: 'Suporte Operacional & Pautas',
      prioridade: 'Alta',
      urgencia: 'Alta',
      estado: 'Pendente',
      status: 'Pendente',
      autorizacaoAcessoConcedida: true,
      autorizacaoAcessoValida: true,
      assunto: 'Apoio Técnico Solicitado pelo Diretor Geral para Intervenção no SGE',
      descricao: 'Solicitação de apoio técnico emitida pelo Gabinete do Diretor Geral para resolução de configurações operacionais e homologação.',
      descricaoProblema: 'Solicitação de apoio técnico emitida pelo Gabinete do Diretor Geral para resolução de configurações operacionais e homologação.',
      motivo: 'Apoio à Direção Geral na parametrização escolar'
    };
    dbService.adicionarSolicitacaoApoioTecnico(novoChamado);
    setChamadoPendenteAlvo(novoChamado);
    setModalAcessoRestritoApoioOpen(false);
    setModalAtenderApoioOpen(true);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Mensagem de Feedback */}
      {msgSucesso && (
        <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg shadow-sm flex items-center justify-between animate-fade-in">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
            <span className="text-sm font-semibold">{msgSucesso}</span>
          </div>
          <button onClick={() => setMsgSucesso(null)} className="text-green-600 hover:text-green-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header Central de Governança */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white p-6 sm:p-8 rounded-2xl shadow-md border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-300" />
              <span>Nível Superior • Ministério da Educação (MED Angola)</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Gestão Central da Rede Escolar & Diretores Gerais
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-3xl leading-relaxed">
              Como <strong>Administrador Geral</strong>, você tem independência institucional: cria novas escolas, 
              decreta a suspensão administrativa de estabelecimentos, reativa ou elimina instituições, 
              e nomeia os respetivos <strong>Diretores Gerais</strong> com geração e custódia de credenciais de acesso oficiais.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setModalNovaEscolaOpen(true)}
            className="inline-flex items-center justify-center space-x-2 px-5 py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm rounded-xl shadow-lg hover:shadow-xl transition-all cursor-pointer shrink-0"
          >
            <Plus className="h-5 w-5" />
            <span>Registar Nova Escola</span>
          </button>
        </div>

        {/* Estatísticas Macro */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-800/80">
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <span className="text-xs text-slate-400 font-medium block">Total de Escolas</span>
            <span className="text-2xl font-black text-white">{totalEscolas}</span>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <span className="text-xs text-emerald-400 font-medium block">Escolas Ativas</span>
            <span className="text-2xl font-black text-emerald-300">{escolasAtivasCount}</span>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <span className="text-xs text-rose-400 font-medium block">Escolas Suspensas</span>
            <span className="text-2xl font-black text-rose-300">{escolasSuspensasCount}</span>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <span className="text-xs text-blue-400 font-medium block">Diretores Nomeados</span>
            <span className="text-2xl font-black text-blue-200">{totalDiretores}</span>
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Busca */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Pesquisar escola por nome, sigla, província ou diretor..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <span className="text-xs text-gray-500 font-semibold">Estado:</span>
          {(['Todas', 'Ativas', 'Suspensas'] as const).map(est => (
            <button
              key={est}
              type="button"
              onClick={() => setFiltroEstado(est)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                filtroEstado === est 
                  ? 'bg-blue-600 text-white' 
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {est}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Escolas */}
      <div className="space-y-4">
        {escolasFiltradas.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
            <Building2 className="h-12 w-12 text-indigo-400 mx-auto mb-3" />
            <p className="text-base font-bold text-gray-800">
              {totalEscolas === 0 ? 'Nenhuma instituição registada na rede nacional' : 'Nenhuma escola encontrada com este filtro'}
            </p>
            <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
              {totalEscolas === 0 
                ? 'O sistema encontra-se no estado virgem inicial. Clique no botão abaixo para cadastrar a primeira instituição de ensino da rede.' 
                : 'Ajuste os filtros de busca ou província para localizar a instituição.'}
            </p>
            {totalEscolas === 0 && (
              <button
                type="button"
                onClick={() => setModalNovaEscolaOpen(true)}
                className="mt-4 inline-flex items-center space-x-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Registar Primeira Escola Agora</span>
              </button>
            )}
          </div>
        ) : (
          escolasFiltradas.map(esc => {
            const isSuspensa = esc.ativo === false || esc.estadoEscola === 'Suspensa';
            const diretorFunc = dbService.encontrarDiretorDaEscola(esc, funcionarios);
            const nomeDiretorRegistadoNaEscola =
              esc.diretorGeralNome &&
              !['não atribuído', 'nao atribuido', 'pendente de nomeação', 'pendente de nomeacao', ''].includes(esc.diretorGeralNome.trim().toLowerCase())
                ? esc.diretorGeralNome
                : null;
            const totalAlunosEscola = alunos.filter(a => a.escolaId === esc.id).length;
            const totalTurmasEscola = turmas.filter(t => t.escolaId === esc.id).length;

            return (
              <div 
                key={esc.id}
                className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs overflow-hidden ${
                  isSuspensa 
                    ? 'border-red-300 bg-red-50/20' 
                    : 'border-gray-200 hover:border-blue-300'
                }`}
              >
                <div className="p-5 sm:p-6">
                  {/* Top Bar da Escola: Nome, Código, Status e Ações Globais */}
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="flex items-start space-x-3.5">
                      <div className="h-14 w-14 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                        {esc.logotipo && esc.logotipo.trim() !== '' ? (
                          <img 
                            src={esc.logotipo} 
                            alt={esc.nomeOficial} 
                            className="h-full w-full object-cover" 
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <Building2 className="h-7 w-7 text-blue-700" />
                        )}
                      </div>

                      <div>
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          <h2 className="text-lg font-black text-gray-900 leading-snug">
                            {esc.nomeOficial}
                          </h2>
                          <span className="px-2 py-0.5 text-xs font-extrabold bg-blue-100 text-blue-800 rounded-md">
                            {esc.sigla}
                          </span>
                          {isSuspensa ? (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 text-xs font-black bg-red-100 text-red-700 border border-red-200 rounded-full">
                              <PauseCircle className="h-3 w-3" />
                              <span>SUSPENSA</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-full">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>ATIVA</span>
                            </span>
                          )}
                        </div>

                        {esc.denominacao && (
                          <p className="text-xs text-blue-700 font-semibold mt-0.5">
                            "{esc.denominacao}"
                          </p>
                        )}

                        <div className="flex items-center space-x-4 text-xs text-gray-500 mt-2 flex-wrap gap-y-1">
                          <span className="flex items-center space-x-1">
                            <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                            <span>{esc.municipio}, {esc.provincia}</span>
                          </span>
                          <span>•</span>
                          <span>NIF: <strong>{esc.nif}</strong></span>
                          <span>•</span>
                          <span>Decreto: <em>{esc.decretoCriacao}</em></span>
                          <span>•</span>
                          <span>Alunos: <strong>{totalAlunosEscola}</strong></span>
                          <span>•</span>
                          <span>Turmas: <strong>{totalTurmasEscola}</strong></span>
                        </div>
                      </div>
                    </div>

                    {/* Botões de Ação do Admin Geral sobre a Escola */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0">
                      {esc.sessaoApoioTecnicoAtiva ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleTentarInspecionarEscola(esc)}
                            className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg transition-colors cursor-pointer"
                            title="Sessão de apoio técnico ativa - Acesso total autorizado"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Aceder (Apoio Ativo)</span>
                          </button>
                          {onEncerrarApoioEscola && (
                            <button
                              type="button"
                              onClick={() => {
                                onEncerrarApoioEscola(esc.id);
                                mostrarSucesso(`Sessão de apoio técnico de "${esc.nomeOficial}" encerrada com sucesso.`);
                              }}
                              className="inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer"
                              title="Encerrar sessão de apoio técnico ativa desta escola"
                            >
                              <XCircle className="h-3.5 w-3.5 text-red-600" />
                              <span>Encerrar Apoio</span>
                            </button>
                          )}
                        </>
                      ) : dbService.getSolicitacoesApoioTecnico().some(s => {
                        const est = String(s.estado || s.status || '').toLowerCase();
                        return s.escolaId === esc.id && (est === 'aberto' || est === 'pendente' || est === 'em_atendimento' || est === 'em atendimento');
                      }) ? (
                        <button
                          type="button"
                          onClick={() => handleTentarInspecionarEscola(esc)}
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors cursor-pointer animate-pulse"
                          title="Pedido de apoio técnico do Diretor pendente de atendimento"
                        >
                          <HeartHandshake className="h-3.5 w-3.5 text-amber-700" />
                          <span>Atender Apoio Técnico</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleTentarInspecionarEscola(esc)}
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-lg transition-colors cursor-pointer"
                          title="Entrada restrita: Requer pedido formal do Diretor Geral da escola"
                        >
                          <Lock className="h-3.5 w-3.5 text-gray-600" />
                          <span>Entrar na Escola</span>
                        </button>
                      )}

                      {isSuspensa ? (
                        <button
                          type="button"
                          onClick={() => onReativarEscola(esc.id)}
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg transition-colors cursor-pointer"
                        >
                          <PlayCircle className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Reativar Escola</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => abrirModalSuspender(esc)}
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors cursor-pointer"
                        >
                          <PauseCircle className="h-3.5 w-3.5 text-amber-700" />
                          <span>Suspender</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setAbaDetalhes360('resumo');
                          setModalDetalhesEscola(esc);
                        }}
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
                        title="Ver detalhes completos 360° da escola (alunos, finanças, equipa, módulos e auditoria)"
                      >
                        <Eye className="h-3.5 w-3.5 text-indigo-700" />
                        <span>Detalhes 360°</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => abrirModalEditarEscola(esc)}
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
                        title="Editar dados cadastrais e institucionais da escola"
                      >
                        <Edit2 className="h-3.5 w-3.5 text-blue-600" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => abrirModalEliminar(esc)}
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer"
                        title="Eliminar escola definitivamente"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>

                  {/* Alerta se a Escola estiver Suspensa */}
                  {isSuspensa && (
                    <div className="mt-4 p-3 bg-red-100/70 border border-red-300 rounded-xl text-xs text-red-900 flex items-start space-x-2.5">
                      <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Instituição sob Suspensão Administrativa:</p>
                        <p className="mt-0.5 text-red-800">
                          {esc.motivoSuspensao || 'Suspensão determinada pelo Administrador Geral do Sistema.'}
                          {esc.dataSuspensao && <span className="ml-1 text-red-700">({esc.dataSuspensao})</span>}
                        </p>
                        <p className="text-[11px] text-red-700 mt-1 font-semibold">
                          O Diretor Geral e todos os funcionários desta escola têm o acesso ao sistema temporariamente congelado.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Secção do Diretor Geral e suas Credenciais */}
                  <div className="mt-5 pt-4 border-t border-gray-100 bg-gray-50/70 -mx-5 -mb-5 sm:-mx-6 sm:-mb-6 p-5 sm:p-6 rounded-b-2xl">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                          Diretor Geral & Credenciais de Acesso
                        </span>
                        {diretorFunc ? (
                          <div className="mt-1 flex items-center space-x-2 flex-wrap gap-y-1">
                            <span className="text-sm font-black text-gray-900">
                              {diretorFunc.nomeCompleto}
                            </span>
                            <span className="text-xs text-gray-500">• BI: {diretorFunc.numeroBI}</span>
                            <span className="text-xs text-gray-500">• Login/Email: <strong className="text-blue-700">{diretorFunc.email}</strong></span>
                            {diretorFunc.statusConta === 'Suspensa' ? (
                              <span className="text-[10px] font-bold bg-red-100 text-red-700 px-1.5 py-0.5 rounded">Conta Suspensa</span>
                            ) : (
                              <span className="text-[10px] font-bold bg-green-100 text-green-700 px-1.5 py-0.5 rounded">Credenciais Ativas</span>
                            )}
                          </div>
                        ) : nomeDiretorRegistadoNaEscola ? (
                          <div className="mt-1 flex items-center space-x-2 flex-wrap gap-y-1">
                            <span className="text-sm font-black text-gray-900">
                              {nomeDiretorRegistadoNaEscola}
                            </span>
                            {esc.diretorGeralEmail && (
                              <span className="text-xs text-gray-500">• Login/Email: <strong className="text-blue-700">{esc.diretorGeralEmail}</strong></span>
                            )}
                            <span className="text-[10px] font-bold bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">Titular Registado</span>
                          </div>
                        ) : (
                          <div className="mt-1 text-xs text-amber-700 font-semibold flex items-center space-x-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                            <span>Nenhum Diretor Geral oficial com credenciais ativas associado a esta instituição.</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center space-x-2 shrink-0">
                        {diretorFunc ? (
                          <>
                            <button
                              type="button"
                              onClick={() => abrirModalSenha(diretorFunc)}
                              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
                              title="Visualizar ou alterar palavra-passe do Diretor"
                            >
                              <Key className="h-3.5 w-3.5 text-gray-600" />
                              <span>Ver / Redefinir Senha</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => abrirModalCriarDiretor(esc)}
                              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
                            >
                              <UserCheck className="h-3.5 w-3.5 text-blue-600" />
                              <span>Editar Diretor</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => abrirModalEliminarDiretor(esc, diretorFunc)}
                              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer"
                              title="Eliminar Diretor Geral do sistema e do Firebase"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                              <span>Eliminar Diretor</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => abrirModalCriarDiretor(esc)}
                            className="inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors cursor-pointer"
                          >
                            <Plus className="h-4 w-4" />
                            <span>{nomeDiretorRegistadoNaEscola ? 'Atualizar / Gerir Diretor Geral' : 'Criar Diretor Geral & Credenciais'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL: Registar Nova Escola */}
      {modalNovaEscolaOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between pb-4 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <Building2 className="h-6 w-6 text-blue-600" />
                <h3 className="text-lg font-black text-gray-900">Registar Nova Instituição de Ensino</h3>
              </div>
              <button 
                type="button"
                onClick={() => setModalNovaEscolaOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCriarEscolaSubmit} className="space-y-4 pt-4 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Nome Oficial da Escola *</label>
                <input
                  type="text"
                  required
                  value={novaEscolaNome}
                  onChange={(e) => setNovaEscolaNome(e.target.value)}
                  placeholder="Ex: Complexo Escolar n.º 2045 do Kilamba"
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Denominação / Homenagem</label>
                  <input
                    type="text"
                    value={novaEscolaDenominacao}
                    onChange={(e) => setNovaEscolaDenominacao(e.target.value)}
                    placeholder="Ex: Comandante Gika ou Ciências Humanas"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Sigla Institucional *</label>
                  <input
                    type="text"
                    required
                    value={novaEscolaSigla}
                    onChange={(e) => setNovaEscolaSigla(e.target.value)}
                    placeholder="Ex: CE-2045"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">NIF da Instituição</label>
                  <input
                    type="text"
                    value={novaEscolaNif}
                    onChange={(e) => setNovaEscolaNif(e.target.value)}
                    placeholder="5419000000"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <LocationPicker
                    provinciaSelecionada={novaEscolaProvincia}
                    onProvinciaChange={setNovaEscolaProvincia}
                    municipioSelecionado={novaEscolaMunicipio}
                    onMunicipioChange={setNovaEscolaMunicipio}
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Endereço Físico / Bairro</label>
                <input
                  type="text"
                  value={novaEscolaEndereco}
                  onChange={(e) => setNovaEscolaEndereco(e.target.value)}
                  placeholder="Ex: Bairro Central, Quarteirão 4"
                  className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Email Institucional</label>
                  <input
                    type="email"
                    value={novaEscolaEmail}
                    onChange={(e) => setNovaEscolaEmail(e.target.value)}
                    placeholder="direcao@escola.med.gov.ao"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Contacto Telefónico</label>
                  <input
                    type="text"
                    value={novaEscolaTelefone}
                    onChange={(e) => setNovaEscolaTelefone(e.target.value)}
                    placeholder="+244 9..."
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Decreto de Criação Legal (MED)</label>
                <input
                  type="text"
                  value={novaEscolaDecreto}
                  onChange={(e) => setNovaEscolaDecreto(e.target.value)}
                  placeholder="Ex: Decreto Executivo n.º 250/18 de 06 de Outubro"
                  className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              {/* SELEÇÃO OBRIGATÓRIA DE NÍVEL E CLASSE DA INICIAÇÃO */}
              <div className="p-4 bg-blue-50/80 border-2 border-blue-200 rounded-xl space-y-3">
                <div>
                  <label className="font-bold text-gray-900 block mb-1">
                    Níveis de Ensino Lecionados na Instituição *
                  </label>
                  <div className="flex flex-wrap gap-4 pt-1">
                    <label className="flex items-center space-x-2 text-xs font-bold text-gray-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={novaEscolaEnsinoPrimario}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setNovaEscolaEnsinoPrimario(checked);
                          setNovaEscolaNiveis(prev => checked ? Array.from(new Set([...prev, 'Primario'])) : prev.filter(n => n !== 'Primario'));
                        }}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <span>Ensino Primário (1ª à 6ª Classe)</span>
                    </label>
                    <label className="flex items-center space-x-2 text-xs font-semibold text-gray-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={novaEscolaNiveis.includes('ICiclo')}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setNovaEscolaNiveis(prev => checked ? Array.from(new Set([...prev, 'ICiclo'])) : prev.filter(n => n !== 'ICiclo'));
                        }}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <span>Iº Ciclo Secundário (7ª à 9ª Classe)</span>
                    </label>
                    <label className="flex items-center space-x-2 text-xs font-semibold text-gray-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={novaEscolaNiveis.includes('IICiclo')}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setNovaEscolaNiveis(prev => checked ? Array.from(new Set([...prev, 'IICiclo'])) : prev.filter(n => n !== 'IICiclo'));
                        }}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <span>IIº Ciclo / Técnico (10ª à 12ª/13ª Classe)</span>
                    </label>
                  </div>
                </div>

                {/* OPÇÃO DA CLASSE DE INICIAÇÃO QUANDO É ENSINO PRIMÁRIO */}
                {novaEscolaEnsinoPrimario && (
                  <div className="pt-3 border-t border-blue-200">
                    <label className="font-black text-blue-950 block mb-1">
                      A Instituição possui Classe da Iniciação (Pré-Escolar)? *
                    </label>
                    <p className="text-[11px] text-blue-800 mb-2.5">
                      Determinação Oficial MED Angola: No cadastro do Ensino Primário é obrigatório definir se a escola acolhe turmas de Iniciação (5–6 anos) com pautas qualitativas ou leciona estritamente a partir da 1ª Classe.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className={`p-3 rounded-xl border-2 cursor-pointer flex items-center space-x-2.5 transition-all ${
                        novaEscolaTemIniciacao 
                          ? 'bg-white border-blue-600 text-blue-950 shadow-xs ring-2 ring-blue-100' 
                          : 'bg-white/60 border-gray-200 text-gray-700 hover:bg-white'
                      }`}>
                        <input
                          type="radio"
                          name="novaEscolaIniciacaoRadio"
                          checked={novaEscolaTemIniciacao === true}
                          onChange={() => setNovaEscolaTemIniciacao(true)}
                          className="text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                        <div>
                          <span className="font-black block text-xs text-blue-900">Sim, Possui Classe da Iniciação</span>
                          <span className="text-[10px] text-gray-600">Acolhe turmas de Iniciação (Conceitos MB, B, S, I)</span>
                        </div>
                      </label>

                      <label className={`p-3 rounded-xl border-2 cursor-pointer flex items-center space-x-2.5 transition-all ${
                        !novaEscolaTemIniciacao 
                          ? 'bg-white border-blue-600 text-blue-950 shadow-xs ring-2 ring-blue-100' 
                          : 'bg-white/60 border-gray-200 text-gray-700 hover:bg-white'
                      }`}>
                        <input
                          type="radio"
                          name="novaEscolaIniciacaoRadio"
                          checked={novaEscolaTemIniciacao === false}
                          onChange={() => setNovaEscolaTemIniciacao(false)}
                          className="text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                        <div>
                          <span className="font-black block text-xs text-gray-900">Não Possui Classe da Iniciação</span>
                          <span className="text-[10px] text-gray-600">Leciona exclusivamente da 1ª à 6ª Classe</span>
                        </div>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setModalNovaEscolaOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm cursor-pointer"
                >
                  Registar Instituição
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Criar / Atribuir Diretor Geral & Credenciais */}
      {modalDiretorOpen && escolaSelecionada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between pb-4 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <UserCheck className="h-6 w-6 text-blue-600" />
                <div>
                  <h3 className="text-lg font-black text-gray-900">Nomear Diretor Geral</h3>
                  <p className="text-xs text-blue-700 font-semibold">{escolaSelecionada.nomeOficial}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setModalDiretorOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarDiretorSubmit} className="space-y-4 pt-4 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">Nome Completo do Diretor Geral *</label>
                <input
                  type="text"
                  required
                  value={dirNome}
                  onChange={(e) => setDirNome(e.target.value)}
                  placeholder="Ex: Nome Completo do Diretor Geral"
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">N.º do Bilhete de Identidade (BI) *</label>
                  <input
                    type="text"
                    required
                    value={dirBI}
                    onChange={(e) => setDirBI(e.target.value)}
                    placeholder="001928374LA049"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Gênero</label>
                  <select
                    value={dirGenero}
                    onChange={(e) => setDirGenero(e.target.value as Genero)}
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  >
                    <option value="M">Masculino</option>
                    <option value="F">Feminino</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">Habilitações Literárias</label>
                <input
                  type="text"
                  value={dirHabilitacoes}
                  onChange={(e) => setDirHabilitacoes(e.target.value)}
                  placeholder="Ex: Licenciatura em Gestão e Administração Escolar"
                  className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">E-mail Institucional (Login de Acesso) *</label>
                  <input
                    type="email"
                    required
                    value={dirEmail}
                    onChange={(e) => setDirEmail(e.target.value)}
                    placeholder="diretor@med.gov.ao"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 block mb-1">Telefone Directo</label>
                  <input
                    type="text"
                    value={dirTelefone}
                    onChange={(e) => setDirTelefone(e.target.value)}
                    placeholder="+244 923 000 000"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Definição de Credenciais */}
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-blue-950 flex items-center space-x-1.5">
                    <Key className="h-3.5 w-3.5 text-blue-600" />
                    <span>Palavra-passe de Acesso Inicial *</span>
                  </label>
                  <button
                    type="button"
                    onClick={gerarSenhaForte}
                    className="text-[11px] text-blue-700 font-bold hover:underline flex items-center space-x-1"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Gerar Senha</span>
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={mostrarSenha ? 'text' : 'password'}
                    required
                    value={dirSenha}
                    onChange={(e) => setDirSenha(e.target.value)}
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
                <p className="text-[10px] text-blue-800">
                  Esta senha será entregue ao Diretor Geral para iniciar a sua sessão na instituição.
                </p>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setModalDiretorOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm cursor-pointer"
                >
                  Salvar e Emitir Credenciais
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Suspender Escola */}
      {modalSuspenderOpen && escolaSelecionada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center space-x-3 text-amber-600 mb-3">
              <ShieldAlert className="h-7 w-7 shrink-0" />
              <h3 className="text-lg font-black text-gray-900">Decretar Suspensão Escolar</h3>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Está prestes a suspender administrativamente a instituição <strong>"{escolaSelecionada.nomeOficial}"</strong>.
              Durante a suspensão, o Diretor Geral, professores e funcionários não poderão operar o sistema.
            </p>

            <div className="mt-4">
              <label className="font-bold text-gray-700 block mb-1 text-xs">Motivo Oficial da Suspensão *</label>
              <textarea
                required
                rows={3}
                value={motivoSuspensao}
                onChange={(e) => setMotivoSuspensao(e.target.value)}
                placeholder="Indique os motivos jurídicos ou pedagógicos da suspensão..."
                className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:outline-none text-xs"
              />
            </div>

            <div className="flex justify-end space-x-2.5 mt-5 pt-3 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setModalSuspenderOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarSuspensao}
                className="px-5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm cursor-pointer"
              >
                Confirmar Suspensão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Eliminar Escola */}
      {modalEliminarOpen && escolaSelecionada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center space-x-3 text-red-600 mb-3">
              <Trash2 className="h-7 w-7 shrink-0" />
              <h3 className="text-lg font-black text-gray-900">Eliminar Estabelecimento Escolar</h3>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Atenção: A eliminação definitiva da escola <strong>"{escolaSelecionada.nomeOficial}"</strong> apagará irreversivelmente a instituição e <strong>todos os seus dados</strong> (alunos, professores/diretor, turmas, disciplinas, notas, pautas, horários, finanças, recibos, património, estoque de limpeza, atas, calendário e ficheiros) neste dispositivo e na nuvem Firebase.
            </p>

            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
              <p className="font-semibold">Para confirmar a eliminação, digite a Sigla da escola ({escolaSelecionada.sigla}):</p>
              <input
                type="text"
                value={confirmacaoEliminacao}
                onChange={(e) => setConfirmacaoEliminacao(e.target.value)}
                placeholder={escolaSelecionada.sigla}
                className="w-full mt-2 p-2 border border-red-300 rounded-lg bg-white focus:outline-none font-mono"
              />
            </div>

            {erroEliminarEscola && (
              <div className="mt-3 p-2.5 bg-red-50 border border-red-300 text-red-800 rounded-lg text-xs font-bold">
                {erroEliminarEscola}
              </div>
            )}

            <div className="flex justify-end space-x-2.5 mt-5 pt-3 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setModalEliminarOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEliminacao}
                disabled={confirmacaoEliminacao.trim() !== escolaSelecionada.sigla && confirmacaoEliminacao.trim() !== escolaSelecionada.nomeOficial}
                className="px-5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-sm cursor-pointer"
              >
                Eliminar Definitivamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Ver / Redefinir Senha do Diretor */}
      {modalSenhaOpen && diretorSelecionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center space-x-2 text-blue-600 mb-3">
              <Key className="h-6 w-6 shrink-0" />
              <h3 className="text-base font-black text-gray-900">Credenciais do Diretor</h3>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-gray-500 font-semibold block">Diretor Geral:</span>
                <span className="font-bold text-gray-900">{diretorSelecionado.nomeCompleto}</span>
              </div>
              <div>
                <span className="text-gray-500 font-semibold block">Email de Login:</span>
                <span className="font-bold text-blue-700">{diretorSelecionado.email}</span>
              </div>

              <div className="pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-gray-800">Palavra-passe Atual / Nova:</label>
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
              </div>
            </div>

            {erroRedefinirSenha && (
              <div className="mt-3 p-2.5 bg-red-50 border border-red-300 text-red-800 rounded-lg text-xs font-bold">
                {erroRedefinirSenha}
              </div>
            )}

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

      {/* MODAL: Editar Escola */}
      {modalEditarEscolaOpen && escolaSelecionada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between pb-4 border-b border-gray-200">
              <div className="flex items-center space-x-2">
                <Edit2 className="h-6 w-6 text-blue-600" />
                <div>
                  <h3 className="text-lg font-black text-gray-900">Editar Instituição de Ensino</h3>
                  <p className="text-xs text-gray-500">Atualização cadastral e regulamentar da escola</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setModalEditarEscolaOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmeterEditarEscola} className="mt-4 space-y-4 text-xs">
              {erroEditarEscola && (
                <div className="p-2.5 bg-red-50 border border-red-300 text-red-800 rounded-lg text-xs font-bold">
                  {erroEditarEscola}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="font-bold text-gray-800 block mb-1">Nome Oficial da Escola *</label>
                  <input
                    type="text"
                    required
                    value={editNomeOficial}
                    onChange={(e) => setEditNomeOficial(e.target.value)}
                    placeholder="Ex: ESCOLA DO Iº CICLO DO ENSINO SECUNDÁRIO N.º 1204"
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 uppercase font-semibold"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-800 block mb-1">Denominação Usual / Patrono</label>
                  <input
                    type="text"
                    value={editDenominacao}
                    onChange={(e) => setEditDenominacao(e.target.value)}
                    placeholder="Ex: Rainha Ginga"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-800 block mb-1">Sigla da Escola</label>
                  <input
                    type="text"
                    value={editSigla}
                    onChange={(e) => setEditSigla(e.target.value.toUpperCase())}
                    placeholder="Ex: ESG-1204"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 uppercase font-bold"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-800 block mb-1">Número de Identificação Fiscal (NIF)</label>
                  <input
                    type="text"
                    value={editNif}
                    onChange={(e) => setEditNif(e.target.value)}
                    placeholder="5418129034"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 font-mono"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-800 block mb-1">Ano Letivo Ativo</label>
                  <input
                    type="text"
                    value={editAnoLectivo}
                    onChange={(e) => setEditAnoLectivo(e.target.value)}
                    placeholder="2025/2026"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 font-bold"
                  />
                </div>

                <div className="md:col-span-2">
                  <LocationPicker
                    provinciaSelecionada={editProvincia}
                    onProvinciaChange={setEditProvincia}
                    municipioSelecionado={editMunicipio}
                    onMunicipioChange={setEditMunicipio}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="font-bold text-gray-800 block mb-1">Endereço Completo</label>
                  <input
                    type="text"
                    value={editEndereco}
                    onChange={(e) => setEditEndereco(e.target.value)}
                    placeholder="Rua, Bairro, Ponto de Referência"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-800 block mb-1">Correio Eletrónico (Email)</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="escola@med.gov.ao"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-800 block mb-1">Telefone Institucional</label>
                  <input
                    type="text"
                    value={editTelefone}
                    onChange={(e) => setEditTelefone(e.target.value)}
                    placeholder="+244 923 000 000"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="font-bold text-gray-800 block mb-1">Decreto de Criação / Despacho Ministerial</label>
                  <input
                    type="text"
                    value={editDecreto}
                    onChange={(e) => setEditDecreto(e.target.value)}
                    placeholder="Decreto Executivo n.º 250/18 de 12 de Junho"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-800 block mb-1">Governo Provincial</label>
                  <input
                    type="text"
                    value={editGovernoProvincial}
                    onChange={(e) => setEditGovernoProvincial(e.target.value)}
                    placeholder="GOVERNO PROVINCIAL DE LUANDA"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-800 block mb-1">Gabinete Provincial de Educação</label>
                  <input
                    type="text"
                    value={editGabineteEducacao}
                    onChange={(e) => setEditGabineteEducacao(e.target.value)}
                    placeholder="GABINETE PROVINCIAL DA EDUCAÇÃO"
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* CONFIGURAÇÃO DE NÍVEIS E CLASSE DA INICIAÇÃO NA EDIÇÃO */}
                <div className="md:col-span-2 p-4 bg-blue-50/80 border-2 border-blue-200 rounded-xl space-y-3">
                  <div>
                    <label className="font-bold text-gray-900 block mb-1">
                      Níveis de Ensino Lecionados nesta Instituição *
                    </label>
                    <div className="flex flex-wrap gap-4 pt-1">
                      <label className="flex items-center space-x-2 text-xs font-bold text-gray-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editEnsinoPrimario}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEditEnsinoPrimario(checked);
                            setEditNiveis(prev => checked ? Array.from(new Set([...prev, 'Primario'])) : prev.filter(n => n !== 'Primario'));
                          }}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                        <span>Ensino Primário (1ª à 6ª Classe)</span>
                      </label>
                      <label className="flex items-center space-x-2 text-xs font-semibold text-gray-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editNiveis.includes('ICiclo')}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEditNiveis(prev => checked ? Array.from(new Set([...prev, 'ICiclo'])) : prev.filter(n => n !== 'ICiclo'));
                          }}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                        <span>Iº Ciclo Secundário (7ª à 9ª Classe)</span>
                      </label>
                      <label className="flex items-center space-x-2 text-xs font-semibold text-gray-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editNiveis.includes('IICiclo')}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEditNiveis(prev => checked ? Array.from(new Set([...prev, 'IICiclo'])) : prev.filter(n => n !== 'IICiclo'));
                          }}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                        <span>IIº Ciclo / Técnico (10ª à 12ª/13ª Classe)</span>
                      </label>
                    </div>
                  </div>

                  {/* OPÇÃO DA CLASSE DE INICIAÇÃO QUANDO É ENSINO PRIMÁRIO */}
                  {editEnsinoPrimario && (
                    <div className="pt-3 border-t border-blue-200">
                      <label className="font-black text-blue-950 block mb-1">
                        A Instituição possui Classe da Iniciação (Pré-Escolar)? *
                      </label>
                      <p className="text-[11px] text-blue-800 mb-2.5">
                        Norma MED Angola: Define a disponibilidade da classe de Iniciação e seus modelos avaliativos para esta escola.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className={`p-3 rounded-xl border-2 cursor-pointer flex items-center space-x-2.5 transition-all ${
                          editTemIniciacao 
                            ? 'bg-white border-blue-600 text-blue-950 shadow-xs ring-2 ring-blue-100' 
                            : 'bg-white/60 border-gray-200 text-gray-700 hover:bg-white'
                        }`}>
                          <input
                            type="radio"
                            name="editEscolaIniciacaoRadio"
                            checked={editTemIniciacao === true}
                            onChange={() => setEditTemIniciacao(true)}
                            className="text-blue-600 focus:ring-blue-500 h-4 w-4"
                          />
                          <div>
                            <span className="font-black block text-xs text-blue-900">Sim, Possui Classe da Iniciação</span>
                            <span className="text-[10px] text-gray-600">Acolhe turmas de Iniciação (Conceitos MB, B, S, I)</span>
                          </div>
                        </label>

                        <label className={`p-3 rounded-xl border-2 cursor-pointer flex items-center space-x-2.5 transition-all ${
                          !editTemIniciacao 
                            ? 'bg-white border-blue-600 text-blue-950 shadow-xs ring-2 ring-blue-100' 
                            : 'bg-white/60 border-gray-200 text-gray-700 hover:bg-white'
                        }`}>
                          <input
                            type="radio"
                            name="editEscolaIniciacaoRadio"
                            checked={editTemIniciacao === false}
                            onChange={() => setEditTemIniciacao(false)}
                            className="text-blue-600 focus:ring-blue-500 h-4 w-4"
                          />
                          <div>
                            <span className="font-black block text-xs text-gray-900">Não Possui Classe da Iniciação</span>
                            <span className="text-[10px] text-gray-600">Leciona exclusivamente da 1ª à 6ª Classe</span>
                          </div>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200 mt-5">
                <button
                  type="button"
                  onClick={() => setModalEditarEscolaOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  Salvar Alterações da Escola
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 1: ACESSO RESTRITO - EXIGE PEDIDO FORMAL DO DIRETOR */}
      {modalAcessoRestritoApoioOpen && escolaAlvoApoio && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center space-x-3 pb-3 border-b border-gray-100">
              <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl">
                <Lock className="h-6 w-6 text-amber-700" />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900">
                  Acesso Restrito · Autonomia Escolar MED
                </h3>
                <p className="text-xs text-gray-500">
                  Norma Ministerial de Proteção e Privacidade Institucional
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-2">
              <p>
                <strong>Regra Estrita do Ministério da Educação:</strong> O Administrador Geral do Sistema não pode aceder aos dados internos e operacionais de uma escola (turmas, estudantes, pautas, finanças) <strong>sem uma solicitação formal prévia de Apoio Técnico emitida pelo Diretor Geral</strong> da respetiva instituição.
              </p>
              <p className="text-[11px] text-amber-800">
                Instituição visada: <strong>{escolaAlvoApoio.nomeOficial}</strong> · Diretor Titular: <strong>{escolaAlvoApoio.diretorGeralNome || 'Diretor Geral'}</strong>.
              </p>
            </div>

            <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs space-y-1 text-gray-600">
              <p><strong>Como proceder regularmente:</strong></p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                <li>A Direção Geral da escola deve aceder à <em>Central de Apoio Técnico</em> no seu painel.</li>
                <li>Submeter um chamado especificando a necessidade e o motivo pedagógico ou técnico.</li>
                <li>Após submissão, este botão no seu perfil permitirá a entrada com sessão auditada.</li>
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={handleCriarChamadoTeste}
                className="w-full sm:w-auto px-3 py-2 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-xl transition-colors cursor-pointer flex items-center justify-center space-x-1.5"
                title="Cria instantaneamente um chamado pelo Diretor para permitir validar e testar todo o fluxo de suporte"
              >
                <HeartHandshake className="h-4 w-4 text-amber-700" />
                <span>Simular Chamado do Diretor (Teste)</span>
              </button>

              <button
                type="button"
                onClick={() => setModalAcessoRestritoApoioOpen(false)}
                className="w-full sm:w-auto px-4 py-2 text-xs font-bold text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 rounded-xl cursor-pointer"
              >
                Entendido / Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ATENDER PEDIDO DE APOIO TÉCNICO & INICIAR SESSÃO */}
      {modalAtenderApoioOpen && escolaAlvoApoio && chamadoPendenteAlvo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center space-x-3 pb-3 border-b border-gray-100">
              <div className="p-2.5 bg-blue-100 text-blue-800 rounded-xl">
                <HeartHandshake className="h-6 w-6 text-blue-700" />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900">
                  Atender Solicitação de Apoio Técnico
                </h3>
                <p className="text-xs text-gray-500">
                  Pedido formal validado · Chamado #{chamadoPendenteAlvo.id.slice(-6)}
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-gray-500">Instituição:</span>
                <strong className="text-gray-900">{escolaAlvoApoio.nomeOficial}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Diretor Solicitante:</span>
                <span className="font-bold text-blue-800">{chamadoPendenteAlvo.diretorNome}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Data do Pedido:</span>
                <span>{new Date(chamadoPendenteAlvo.dataSolicitacao).toLocaleString('pt-AO')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Prioridade:</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                  {chamadoPendenteAlvo.prioridade}
                </span>
              </div>
              <div className="pt-1.5 border-t border-gray-200">
                <span className="text-gray-500 block mb-0.5">Assunto & Motivo:</span>
                <p className="font-medium text-gray-800 italic">
                  "{chamadoPendenteAlvo.assunto}" — {chamadoPendenteAlvo.descricao}
                </p>
              </div>
            </div>

            {/* Aviso de Auditoria Forense Obrigatória */}
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 flex items-start space-x-2">
              <ShieldCheck className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
              <p>
                <strong>Registo Imutável no Log do Diretor:</strong> Ao iniciar a sessão de apoio técnico, o Administrador Geral obtém <strong>acesso total</strong> a todos os menus e operações da escola. Cada alteração executada será expressamente assinada e gravada no Livro de Termos e Auditoria da Direção Geral.
              </p>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setModalAtenderApoioOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarInicioApoio}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
              >
                <Unlock className="h-4 w-4" />
                <span>Iniciar Apoio & Aceder com Acesso Total</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 3: ELIMINAR DIRETOR GERAL */}
      {modalEliminarDiretorOpen && escolaSelecionada && diretorSelecionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-red-200 space-y-4">
            <div className="flex items-center space-x-3 pb-3 border-b border-gray-100">
              <div className="p-2.5 bg-red-100 text-red-700 rounded-xl">
                <Trash2 className="h-6 w-6 text-red-600" />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900">
                  Eliminar Diretor Geral
                </h3>
                <p className="text-xs text-red-600 font-semibold">
                  Ação Irreversível de Gestão Ministerial
                </p>
              </div>
            </div>

            <p className="text-xs text-gray-700 leading-relaxed">
              Tem a certeza de que deseja eliminar o perfil do Diretor Geral <strong>{diretorSelecionado.nomeCompleto}</strong> da instituição <strong>{escolaSelecionada.nomeOficial}</strong>?
            </p>

            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 space-y-1">
              <p>• As credenciais de acesso ({diretorSelecionado.email}) serão revogadas imediatamente.</p>
              <p>• O registo será removido permanentemente do dispositivo e do Firebase Firestore.</p>
              <p>• A escola ficará temporariamente sem Diretor até que uma nova nomeação seja efetuada.</p>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setModalEliminarDiretorOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarEliminarDiretor}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Confirmar Eliminação</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 4: DETALHES 360° DA ESCOLA (VISÃO INTEGRAL ADMIN GERAL) */}
      {modalDetalhesEscola && (() => {
        const esc = escolas.find(e => e.id === modalDetalhesEscola.id) || modalDetalhesEscola;
        const suspensa = dbService.isEscolaSuspensa(esc);
        const alunosEsc = alunos
          .filter(a => a.escolaId === esc.id)
          .sort((a, b) => (a.nomeCompleto || '').localeCompare(b.nomeCompleto || '', 'pt', { sensitivity: 'base' }));
        const turmasEsc = turmas.filter(t => t.escolaId === esc.id);
        const equipeEsc = funcionarios
          .filter(f => f.escolaId === esc.id && f.role !== 'AdminGeral')
          .sort((a, b) => (a.nomeCompleto || '').localeCompare(b.nomeCompleto || '', 'pt', { sensitivity: 'base' }));
        const dirEsc = dbService.encontrarDiretorDaEscola(esc, funcionarios);

        const ativos = alunosEsc.filter(a => a.estado === 'Ativo').length;
        const desistentes = alunosEsc.filter(a => a.estado === 'Desistente').length;
        const transferidos = alunosEsc.filter(a => a.estado === 'Transferido').length;
        const inativos = alunosEsc.filter(a => a.estado === 'Inativo').length;
        const masculinos = alunosEsc.filter(a => a.genero === 'M').length;
        const femininos = alunosEsc.filter(a => a.genero === 'F').length;

        const primarioCount = alunosEsc.filter(a => isEnsinoPrimario(a.classeId)).length;
        const ciclo1Count = alunosEsc.filter(a => isPrimeiroCiclo(a.classeId)).length;
        const ciclo2Count = alunosEsc.filter(a => isSegundoCiclo(a.classeId)).length;

        // Documentos caducados / a caducar (BI e afins)
        const alunosDocCaducados = alunosEsc.filter(a => avaliarEstadoDocumento(getDataValidadeAluno(a)).estado === 'caducado').length;
        const alunosDocACaducar = alunosEsc.filter(a => avaliarEstadoDocumento(getDataValidadeAluno(a)).estado === 'a_caducar').length;
        const funcDocCaducados = equipeEsc.filter(f => avaliarEstadoDocumento(getDataValidadeFuncionario(f)).estado === 'caducado').length;
        const funcDocACaducar = equipeEsc.filter(f => avaliarEstadoDocumento(getDataValidadeFuncionario(f)).estado === 'a_caducar').length;

        // Dados Académicos, Horários & Pedagógicos
        const disciplinasEsc = dbService.getDisciplinas(esc.id);
        const salasEsc = dbService.getSalasAulas(esc.id);
        const horariosEsc = dbService.obterHorarios(esc.id);
        const temposHorariosEsc = dbService.getTemposHorarios(esc.id);
        const turnosEsc = dbService.getTurnosConfigs(esc.id);
        const classesEsc = dbService.getClassesConfigs(esc.id);
        const cursosEsc = dbService.getCursos(esc.id);
        const atribuicoesEsc = dbService.getAtribuicoes(esc.id);
        const coordenacoesEsc = dbService.getCoordenacoes(esc.id);
        const avaliacoesEsc = dbService.getAvaliacoes(esc.id);
        const solicitacoesNotaEsc = dbService.getSolicitacoesNota(esc.id);
        const solicitacoesNotaPendentes = solicitacoesNotaEsc.filter(s => s.estado === 'Pendente').length;
        const jurisEsc = dbService.getJuris(esc.id);
        const termosEsc = dbService.getTermosExame(esc.id);
        const regrasMacEsc = dbService.getRegrasMAC().filter(r => !r.escolaId || r.escolaId === esc.id);
        const comissoesEsc = dbService.getComissoesTrabalho(esc.id);
        const planoEsc = dbService.getAtividadesPlano(esc.id);
        const relPedEsc = dbService.getRelatoriosPedagogicos(esc.id);
        const anoAtivoEsc = (esc.anoLectivoActivo || '').trim() || undefined;
        const resumoAcademicoEsc = calcularAproveitamentoPautaGeralAlunos({
          alunos: alunosEsc,
          notasConsolidadas: dbService.obterNotasConsolidadas(esc.id, anoAtivoEsc),
          avaliacoes: avaliacoesEsc,
          notas: dbService.getNotas(esc.id, anoAtivoEsc),
          turmas: turmasEsc,
          disciplinas: disciplinasEsc,
          regrasMAC: regrasMacEsc,
          juris: jurisEsc,
          trimestreFiltro: 'anual',
          anoLectivo: anoAtivoEsc,
          nppAtivo: esc.nppAtivo !== false,
          regimePeriodos: dbService.getRegimePeriodosAtivo(esc.id, anoAtivoEsc),
          periodosConfig: dbService.getPeriodosLetivos(esc.id, anoAtivoEsc),
          escolaId: esc.id
        });

        // Assiduidade, Biblioteca, Património, Limpeza & Apoio
        const presencasFuncEsc = dbService.getPresencas(esc.id);
        const presencasAlunosEsc = dbService.obterPresencasAlunos(undefined, undefined, esc.id);
        const bibliotecaEsc = dbService.getBiblioteca().filter(b => b.escolaId === esc.id);
        const patrimonioEsc = dbService.getPatrimonio(esc.id);
        const patrimonioValorTotal = patrimonioEsc.reduce((s, p) => s + Number(p.valorEstimadoKz || 0) * Number(p.quantidade || 1), 0);
        const limpezaEsc = dbService.getMateriaisLimpeza(esc.id);
        const limpezaBaixoEstoque = limpezaEsc.filter(m => Number(m.quantidadeAtual || 0) <= Number(m.quantidadeMinima || 0)).length;
        const apoioEsc = dbService.getSolicitacoesApoioTecnico(esc.id);
        const desbloqueiosEsc = dbService.getSolicitacoesDesbloqueioPeriodo(esc.id);

        // Finanças & Salários
        const transEsc = dbService.getTransacoesFinanceiras(esc.id);
        const recEsc = dbService.getRecibos(esc.id).filter(r => r.escolaId === esc.id);
        const despEsc = dbService.getDespesasEscolares(esc.id);
        const salEsc = dbService.getRegistosSalarios(esc.id);
        const cfgFinEsc = dbService.getConfiguracaoFinanceira(esc.id);
        const cfgPassesEsc = dbService.obterConfiguracaoPasses(esc.id);
        const movimentosReceita = normalizarMovimentosReceita(transEsc, recEsc);
        const receitasTotais = movimentosReceita.reduce((s, r) => s + r.valorKz, 0);
        const despesasTotais = despEsc.reduce((s, d) => s + Number(d.valorKz || 0), 0);
        const totalFolhaPaga = salEsc.filter(s => s.statusPagamento === 'Pago').reduce((s, r) => s + Number(r.liquidoKz || 0), 0);
        const totalFolhaPendente = salEsc.filter(s => s.statusPagamento !== 'Pago').reduce((s, r) => s + Number(r.liquidoKz || 0), 0);
        const salariosPagosExtra = salEsc
          .filter(s => s.statusPagamento === 'Pago' && !despEsc.some(d => d.observacao?.includes(s.id)))
          .reduce((s, r) => s + Number(r.liquidoKz || 0), 0);
        const saldoLiquido = receitasTotais - (despesasTotais + salariosPagosExtra);

        const senhasDespesasUsuarios = Object.values(esc.senhasDespesasPorUsuario || {});
        const logsEsc = dbService
          .getAuditoria(esc.id)
          .filter(l => l.escolaId === esc.id)
          .slice(0, 25);

        const termoBusca360 = buscaPessoas360.trim().toLowerCase();
        const equipeFiltrada360 = termoBusca360
          ? equipeEsc.filter(f =>
              (f.nomeCompleto || '').toLowerCase().includes(termoBusca360) ||
              (f.cargo || f.role || '').toLowerCase().includes(termoBusca360) ||
              (f.email || '').toLowerCase().includes(termoBusca360) ||
              (f.numeroBI || '').toLowerCase().includes(termoBusca360)
            )
          : equipeEsc;
        const alunosFiltrados360 = termoBusca360
          ? alunosEsc.filter(a =>
              (a.nomeCompleto || '').toLowerCase().includes(termoBusca360) ||
              (a.numeroProcesso || '').toLowerCase().includes(termoBusca360) ||
              (a.classeId || '').toLowerCase().includes(termoBusca360) ||
              (a.numeroBI || '').toLowerCase().includes(termoBusca360)
            )
          : alunosEsc;

        const modulosChaves: Array<{ id: string; label: string }> = [
          { id: 'alunos', label: 'Alunos' },
          { id: 'turmas', label: 'Turmas' },
          { id: 'professores', label: 'Equipa' },
          { id: 'coordenacao', label: 'Coordenação' },
          { id: 'horarios', label: 'Horários' },
          { id: 'presencas', label: 'Presenças' },
          { id: 'avaliacoes', label: 'Avaliações' },
          { id: 'pautas', label: 'Notas & Pautas' },
          { id: 'boletins', label: 'Boletins' },
          { id: 'declaracoes', label: 'Declarações' },
          { id: 'certificados', label: 'Certificados' },
          { id: 'passes_escolares', label: 'Passes' },
          { id: 'biblioteca', label: 'Biblioteca' },
          { id: 'patrimonio', label: 'Património' },
          { id: 'limpeza', label: 'Limpeza' },
          { id: 'plano_atividades', label: 'Planos & Atas' },
          { id: 'estatisticas', label: 'Estatísticas' },
          { id: 'financas', label: 'Finanças' },
          { id: 'salarios', label: 'Salários' },
          { id: 'comunicacao', label: 'Comunicação' }
        ];

        const handleBackupEscolaDireto = async () => {
          setExportandoBackup360(true);
          try {
            await dbService.exportarEscolaCompletaJSONAsync(esc.id);
            setMsgSucesso(`Backup integral completo de "${esc.nomeOficial}" exportado em JSON com sucesso!`);
            setTimeout(() => setMsgSucesso(null), 5000);
          } finally {
            setExportandoBackup360(false);
          }
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-5">
              {/* Cabeçalho 360° */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-start gap-3.5">
                  <div className="h-14 w-14 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0 overflow-hidden">
                    {esc.logotipo ? (
                      <img src={esc.logotipo} alt={esc.nomeOficial} className="h-full w-full object-cover" />
                    ) : (
                      <Building2 className="h-7 w-7 text-indigo-700" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-black text-slate-900 dark:text-white">{esc.nomeOficial}</h3>
                      {esc.sigla && (
                        <span className="px-2 py-0.5 text-[11px] font-black rounded bg-indigo-100 text-indigo-800">{esc.sigla}</span>
                      )}
                      {suspensa ? (
                        <span className="px-2.5 py-0.5 text-[11px] font-black rounded-full bg-rose-100 text-rose-700 border border-rose-300">
                          SUSPENSA TOTALMENTE
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 text-[11px] font-black rounded-full bg-emerald-100 text-emerald-700 border border-emerald-300">
                          ATIVA
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {esc.municipio}, {esc.provincia} · NIF: <strong>{esc.nif || 'N/A'}</strong> · Ano Letivo: <strong>{esc.anoLectivoActivo || 'Planeamento'}</strong> · {esc.trimestreActivo || '1'}º Trimestre
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Diretor(a): <strong>{dirEsc?.nomeCompleto || esc.diretorGeralNome || 'Não atribuído'}</strong>
                      {esc.contactos ? ` · Tel: ${esc.contactos}` : ''}
                      {esc.email ? ` · ${esc.email}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px]">
                      <span className={`px-2 py-0.5 rounded font-bold ${esc.logotipo ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'}`}>
                        {esc.logotipo ? 'Logótipo OK' : 'Sem Logótipo'}
                      </span>
                      <span className={`px-2 py-0.5 rounded font-bold ${esc.assinaturaDiretorUrl ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'}`}>
                        {esc.assinaturaDiretorUrl ? 'Assin. Diretor OK' : 'Sem Assin. Diretor'}
                      </span>
                      <span className={`px-2 py-0.5 rounded font-bold ${esc.assinaturaSubdiretorPedagogicoUrl ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'}`}>
                        {esc.assinaturaSubdiretorPedagogicoUrl ? 'Assin. Sub. Ped. OK' : 'Sem Assin. Pedagógica'}
                      </span>
                      <span className={`px-2 py-0.5 rounded font-bold ${esc.assinaturaSubdiretorAdministrativoUrl ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'}`}>
                        {esc.assinaturaSubdiretorAdministrativoUrl ? 'Assin. Sub. Adm. OK' : 'Sem Assin. Admin.'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={exportandoBackup360}
                    onClick={handleBackupEscolaDireto}
                    className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    title="Exportar cópia integral desta instituição em JSON"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{exportandoBackup360 ? 'A Exportar...' : 'Backup Completo'}</span>
                  </button>
                  {suspensa ? (
                    <button
                      type="button"
                      onClick={() => {
                        onReativarEscola(esc.id);
                        setModalDetalhesEscola({ ...esc, ativo: true, estadoEscola: 'Ativa' });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Reativar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setModalDetalhesEscola(null);
                        abrirModalSuspender(esc);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>Suspender</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setModalDetalhesEscola(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {suspensa && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-900 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Acesso Bloqueado Integralmente:</strong>{' '}
                    {esc.motivoSuspensao || 'Suspensão administrativa determinada pelo Administrador Geral.'} Todos os utilizadores e funcionalidades desta escola encontram-se congelados.
                  </div>
                </div>
              )}

              {/* Sub-navegação 360° */}
              <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl">
                {[
                  { id: 'resumo', label: 'Resumo 360°', icon: BarChart3 },
                  { id: 'pessoas', label: `Pessoas & Turmas (${alunosEsc.length + equipeEsc.length})`, icon: Users },
                  { id: 'academico', label: `Académico & Horários (${disciplinasEsc.length})`, icon: BookOpen },
                  { id: 'financas', label: 'Finanças, Salários & Bens', icon: Wallet },
                  { id: 'modulos', label: 'Módulos Ativos', icon: Sliders },
                  { id: 'auditoria', label: `Auditoria (${logsEsc.length})`, icon: History }
                ].map(t => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAbaDetalhes360(t.id as any)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        abaDetalhes360 === t.id
                          ? 'bg-indigo-700 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {abaDetalhes360 === 'resumo' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
                      <span className="text-[10px] font-bold uppercase text-blue-700 dark:text-blue-300">Estudantes</span>
                      <p className="text-2xl font-black text-blue-950 dark:text-white tabular-nums mt-0.5">{alunosEsc.length}</p>
                      <p className="text-[10px] text-blue-700 dark:text-blue-300">{ativos} ativos · {masculinos}M / {femininos}F</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
                      <span className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">Turmas & Equipa</span>
                      <p className="text-2xl font-black text-indigo-950 dark:text-white tabular-nums mt-0.5">{turmasEsc.length}</p>
                      <p className="text-[10px] text-indigo-700 dark:text-indigo-300">{equipeEsc.length} colaboradores · {coordenacoesEsc.length} coordenações</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                      <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Receitas Acumuladas</span>
                      <p className="text-lg font-black text-emerald-950 dark:text-white tabular-nums mt-1">{receitasTotais.toLocaleString('pt-AO')} Kz</p>
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-300">{movimentosReceita.length} movimentos · {recEsc.length} recibos</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                      <span className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">Saldo Líquido</span>
                      <p className={`text-lg font-black tabular-nums mt-1 ${saldoLiquido >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-700'}`}>
                        {saldoLiquido.toLocaleString('pt-AO')} Kz
                      </p>
                      <p className="text-[10px] text-amber-800 dark:text-amber-300">Saídas: {(despesasTotais + salariosPagosExtra).toLocaleString('pt-AO')} Kz</p>
                    </div>
                  </div>

                  {/* Segunda fila de indicadores operacionais completos */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <span className="text-[10px] font-bold uppercase text-slate-500">Assiduidade Registada</span>
                      <p className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {presencasAlunosEsc.length + presencasFuncEsc.length}
                      </p>
                      <p className="text-[10px] text-slate-500">{presencasAlunosEsc.length} alunos · {presencasFuncEsc.length} equipa</p>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <span className="text-[10px] font-bold uppercase text-slate-500">Biblioteca & Planos</span>
                      <p className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">{bibliotecaEsc.length} obras</p>
                      <p className="text-[10px] text-slate-500">{planoEsc.length} atividades · {relPedEsc.length} relatórios</p>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <span className="text-[10px] font-bold uppercase text-slate-500">Património & Limpeza</span>
                      <p className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">{patrimonioEsc.length} bens</p>
                      <p className="text-[10px] text-slate-500">
                        {limpezaEsc.length} materiais {limpezaBaixoEstoque > 0 ? `(${limpezaBaixoEstoque} stock baixo)` : ''}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <span className="text-[10px] font-bold uppercase text-slate-500">Documentos (BI)</span>
                      <p className={`text-base font-black tabular-nums mt-0.5 ${(alunosDocCaducados + funcDocCaducados) > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {alunosDocCaducados + funcDocCaducados} caducados
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {alunosDocACaducar + funcDocACaducar} a caducar (30d)
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <GraduationCap className="w-4 h-4 text-indigo-600" />
                        <span>Distribuição Académica por Nível</span>
                      </h4>
                      <div className="space-y-1.5">
                        <div className="flex justify-between"><span>Ensino Primário</span><strong className="tabular-nums">{primarioCount} alunos</strong></div>
                        <div className="flex justify-between"><span>Iº Ciclo Secundário</span><strong className="tabular-nums">{ciclo1Count} alunos</strong></div>
                        <div className="flex justify-between"><span>IIº Ciclo Secundário</span><strong className="tabular-nums">{ciclo2Count} alunos</strong></div>
                        <div className="flex justify-between pt-1 border-t border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                          <span>Inativos / Desistentes / Transferidos</span>
                          <strong className="tabular-nums">{inativos} / <span className="text-rose-700">{desistentes}</span> / {transferidos}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-blue-600" />
                        <span>Dados Institucionais, Apoio & Períodos</span>
                      </h4>
                      <div className="space-y-1 text-slate-600 dark:text-slate-300">
                        <div>Decreto Criação: <strong className="text-slate-900 dark:text-white">{esc.decretoCriacao || '—'}</strong></div>
                        <div>Governo Provincial: <strong className="text-slate-900 dark:text-white">{esc.governoProvincial || '—'}</strong></div>
                        <div>Gabinete Educação: <strong className="text-slate-900 dark:text-white">{esc.gabineteEducacao || '—'}</strong></div>
                        <div>Endereço: <strong className="text-slate-900 dark:text-white">{esc.endereco || `${esc.municipio}, ${esc.provincia}`}</strong></div>
                        <div>Pedidos Apoio / Desbloqueios: <strong className="text-slate-900 dark:text-white">{apoioEsc.length} apoio(s) · {desbloqueiosEsc.length} desbloqueio(s)</strong></div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {abaDetalhes360 === 'pessoas' && (
                <div className="space-y-3 text-xs">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={buscaPessoas360}
                      onChange={e => setBuscaPessoas360(e.target.value)}
                      placeholder="Pesquisar funcionário, aluno, nº processo, classe ou BI..."
                      className="w-full pl-9 pr-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 max-h-80 overflow-y-auto">
                      <h4 className="font-black text-slate-900 dark:text-white">Equipa & Docentes ({equipeFiltrada360.length}/{equipeEsc.length})</h4>
                      {equipeFiltrada360.length === 0 ? (
                        <p className="text-slate-500">Nenhum colaborador encontrado.</p>
                      ) : (
                        equipeFiltrada360.map(f => {
                          const docBi = avaliarEstadoDocumento(getDataValidadeFuncionario(f));
                          return (
                            <div key={f.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white truncate">{f.nomeCompleto}</div>
                                <div className="text-[10px] text-slate-500 truncate">{f.cargo || f.role} · {f.email}</div>
                                {(docBi.estado === 'caducado' || docBi.estado === 'a_caducar') && (
                                  <span className={`inline-block text-[9px] font-bold ${docBi.estado === 'caducado' ? 'text-rose-700' : 'text-amber-700'}`}>
                                    BI: {docBi.badgeLabel}
                                  </span>
                                )}
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${f.ativo === false || f.statusConta === 'Suspensa' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                {f.ativo === false || f.statusConta === 'Suspensa' ? 'Suspenso' : 'Ativo'}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 max-h-80 overflow-y-auto">
                      <h4 className="font-black text-slate-900 dark:text-white">Estudantes ({alunosFiltrados360.length}/{alunosEsc.length})</h4>
                      {alunosFiltrados360.length === 0 ? (
                        <p className="text-slate-500">Nenhum estudante encontrado.</p>
                      ) : (
                        alunosFiltrados360.slice(0, 120).map(al => {
                          const docAl = avaliarEstadoDocumento(getDataValidadeAluno(al));
                          return (
                            <div key={al.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white truncate">{al.nomeCompleto}</div>
                                <div className="text-[10px] text-slate-500 truncate">
                                  Proc. {al.numeroProcesso || '—'} · {al.classeId} {al.curso ? `(${al.curso})` : ''}
                                </div>
                                {(docAl.estado === 'caducado' || docAl.estado === 'a_caducar') && (
                                  <span className={`inline-block text-[9px] font-bold ${docAl.estado === 'caducado' ? 'text-rose-700' : 'text-amber-700'}`}>
                                    BI: {docAl.badgeLabel}
                                  </span>
                                )}
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${al.estado === 'Ativo' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                {al.estado}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 max-h-80 overflow-y-auto">
                      <h4 className="font-black text-slate-900 dark:text-white">Turmas & Coordenações ({turmasEsc.length})</h4>
                      {turmasEsc.length === 0 ? (
                        <p className="text-slate-500">Nenhuma turma configurada.</p>
                      ) : (
                        turmasEsc.map(t => {
                          const qtdAlunos = alunosEsc.filter(a => a.turmaId === t.id).length;
                          const pct = t.capacidadeMaxima ? Math.round((qtdAlunos / t.capacidadeMaxima) * 100) : null;
                          return (
                            <div key={t.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                              <div>
                                <div className="font-bold text-slate-900 dark:text-white">{t.nome} · {t.classe}</div>
                                <div className="text-[10px] text-slate-500">
                                  Turno {t.turno} · Sala {t.sala || '—'}{t.curso ? ` · ${t.curso}` : ''}
                                </div>
                              </div>
                              <span className="font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                                {qtdAlunos}{t.capacidadeMaxima ? `/${t.capacidadeMaxima}` : ''} {pct !== null ? `(${pct}%)` : ''}
                              </span>
                            </div>
                          );
                        })
                      )}
                      {coordenacoesEsc.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                          <div className="font-black text-[10px] uppercase text-slate-500">Coordenações Ativas ({coordenacoesEsc.length})</div>
                          {coordenacoesEsc.slice(0, 12).map(c => (
                            <div key={c.id} className="text-[11px] text-slate-700 dark:text-slate-300 flex justify-between gap-2">
                              <span className="truncate">{c.tipoCoordenacao} · {c.classe || c.disciplinaNome || c.turno || 'Geral'}</span>
                              <strong className="shrink-0">{c.funcionarioNome || c.professorNome || '—'}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {abaDetalhes360 === 'academico' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
                      <span className="text-[10px] font-bold uppercase text-sky-700">Avaliados (M / F)</span>
                      <p className="text-lg font-black text-sky-950 tabular-nums mt-0.5">{resumoAcademicoEsc.totalAvaliados}</p>
                      <p className="text-[10px] text-sky-700 tabular-nums">M: {resumoAcademicoEsc.avaliadosM} · F: {resumoAcademicoEsc.avaliadosF}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[10px] font-bold uppercase text-emerald-700">Aprovados (M / F)</span>
                      <p className="text-lg font-black text-emerald-950 tabular-nums mt-0.5">{resumoAcademicoEsc.aprovados}</p>
                      <p className="text-[10px] text-emerald-700 tabular-nums">M: {resumoAcademicoEsc.aprovadosM} · F: {resumoAcademicoEsc.aprovadosF}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                      <span className="text-[10px] font-bold uppercase text-rose-700">Reprov. / Recurso (M / F)</span>
                      <p className="text-lg font-black text-rose-950 tabular-nums mt-0.5">{resumoAcademicoEsc.recurso + resumoAcademicoEsc.reprovados}</p>
                      <p className="text-[10px] text-rose-700 tabular-nums">M: {resumoAcademicoEsc.recursoM + resumoAcademicoEsc.reprovadosM} · F: {resumoAcademicoEsc.recursoF + resumoAcademicoEsc.reprovadosF}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-violet-50 border border-violet-200">
                      <span className="text-[10px] font-bold uppercase text-violet-700">Média & Taxa Real</span>
                      <p className="text-lg font-black text-violet-950 tabular-nums mt-0.5">{resumoAcademicoEsc.totalAvaliados > 0 ? resumoAcademicoEsc.mediaNotas.toFixed(1) : '—'} val</p>
                      <p className="text-[10px] text-violet-700 tabular-nums">Aprovação: {resumoAcademicoEsc.taxaAprovacao}%</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                      <span className="text-[10px] font-bold uppercase text-indigo-700">Currículo & Atribuições</span>
                      <p className="text-lg font-black text-indigo-950 tabular-nums mt-0.5">{disciplinasEsc.length} disciplinas</p>
                      <p className="text-[10px] text-indigo-700">{atribuicoesEsc.length} atribuições docentes</p>
                    </div>
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                      <span className="text-[10px] font-bold uppercase text-blue-700">Horários & Tempos</span>
                      <p className="text-lg font-black text-blue-950 tabular-nums mt-0.5">{horariosEsc.length} aulas</p>
                      <p className="text-[10px] text-blue-700">{temposHorariosEsc.length} tempos · {turnosEsc.length} turnos · {salasEsc.length} salas</p>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                      <span className="text-[10px] font-bold uppercase text-amber-800">Avaliações & Pedidos</span>
                      <p className="text-lg font-black text-amber-950 tabular-nums mt-0.5">{avaliacoesEsc.length} provas/MAC</p>
                      <p className="text-[10px] text-amber-800">{solicitacoesNotaPendentes} pedidos pendentes ({solicitacoesNotaEsc.length} total)</p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[10px] font-bold uppercase text-emerald-700">Júris, Termos & Comissões</span>
                      <p className="text-lg font-black text-emerald-950 tabular-nums mt-0.5">{jurisEsc.length} júris · {termosEsc.length} termos</p>
                      <p className="text-[10px] text-emerald-700">{comissoesEsc.length} comissões de trabalho</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 max-h-64 overflow-y-auto">
                      <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-blue-600" />
                        <span>Classes ({classesEsc.length}), Cursos ({cursosEsc.length}) & Regras MAC</span>
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {classesEsc.map(cl => (
                          <span key={cl.id} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-[11px]">
                            {cl.nome} ({cl.nivelEnsino || cl.ciclo || 'Geral'})
                          </span>
                        ))}
                      </div>
                      {cursosEsc.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                          <span className="text-[10px] font-bold uppercase text-slate-500">Cursos Configurados:</span>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {cursosEsc.map(cu => (
                              <span key={cu.id} className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold text-[11px]">
                                {cu.nome}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {regrasMacEsc.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                          <span className="text-[10px] font-bold uppercase text-slate-500">Regras MAC / NPP ({regrasMacEsc.length}):</span>
                          {regrasMacEsc.slice(0, 6).map(r => (
                            <div key={r.id} className="flex justify-between text-[11px]">
                              <span>{r.nivelEnsino || r.classe || 'Geral'}</span>
                              <strong>{r.formulaCustom || r.formulaTrimestral || r.formulaTipo || 'Padrão MED'}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 max-h-64 overflow-y-auto">
                      <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-indigo-600" />
                        <span>Documentos Oficiais, Passes & Calendário</span>
                      </h4>
                      <div className="space-y-1 text-slate-700 dark:text-slate-300">
                        <div>
                          Marca d&apos;Água Logótipo (Passes / Boletins):{' '}
                          <strong>
                            {esc.usarLogoFundoPasse !== false ? 'Passes Ativo' : 'Passes Oculto'} · {esc.usarLogoFundoBoletim !== false ? 'Boletim Ativo' : 'Boletim Oculto'}
                          </strong>
                        </div>
                        <div>
                          Disposição de Passes:{' '}
                          <strong>{cfgPassesEsc.disposicaoGrade || '8_por_folha'} · {cfgPassesEsc.mostrarVerso ? 'Frente e Verso' : 'Apenas Frente'}</strong>
                        </div>
                        <div>
                          Salas de Aulas Configuradas:{' '}
                          <strong>{salasEsc.map(s => s.nome).slice(0, 8).join(', ') || 'Nenhuma'}</strong>
                        </div>
                        <div>
                          Turnos ({turnosEsc.length}):{' '}
                          <strong>{turnosEsc.map(t => `${t.nome} (${t.horaInicio}-${t.horaFim})`).join(' · ') || 'Padrão'}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {abaDetalhes360 === 'financas' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[10px] font-bold uppercase text-emerald-700">Receitas Confirmadas</span>
                      <p className="text-xl font-black text-emerald-900 tabular-nums mt-1">{receitasTotais.toLocaleString('pt-AO')} Kz</p>
                      <p className="text-[10px] text-emerald-700">{transEsc.length} pagamentos + {recEsc.length} recibos</p>
                    </div>
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
                      <span className="text-[10px] font-bold uppercase text-rose-700">Despesas + Salários Pagos</span>
                      <p className="text-xl font-black text-rose-900 tabular-nums mt-1">{(despesasTotais + salariosPagosExtra).toLocaleString('pt-AO')} Kz</p>
                      <p className="text-[10px] text-rose-700">{despEsc.length} despesas · {totalFolhaPaga.toLocaleString('pt-AO')} Kz em folha</p>
                    </div>
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                      <span className="text-[10px] font-bold uppercase text-amber-800">Salários Pendentes & Bens</span>
                      <p className="text-base font-black text-amber-950 tabular-nums mt-1">{totalFolhaPendente.toLocaleString('pt-AO')} Kz pendentes</p>
                      <p className="text-[10px] text-amber-800">Património: {patrimonioValorTotal.toLocaleString('pt-AO')} Kz ({patrimonioEsc.length} itens)</p>
                    </div>
                    <div className="p-4 rounded-xl bg-blue-50 border border-blue-200">
                      <span className="text-[10px] font-bold uppercase text-blue-700">Segurança Financeira</span>
                      <p className="text-sm font-black text-blue-900 mt-1">
                        {dbService.escolaTemSenhaDespesas(esc.id) ? `Protegida (${senhasDespesasUsuarios.length || 1} senha)` : 'Sem senha definida'}
                      </p>
                      <p className="text-[10px] text-blue-700">
                        Matrícula: {Number(cfgFinEsc?.taxaMatricula || 0).toLocaleString('pt-AO')} Kz · Multa {cfgFinEsc?.multaAtrasoPercentual || 0}%
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 max-h-56 overflow-y-auto">
                      <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Package className="w-4 h-4 text-indigo-600" />
                        <span>Últimas Despesas & Folhas Salariais</span>
                      </h4>
                      {despEsc.length === 0 && salEsc.length === 0 ? (
                        <p className="text-slate-500">Sem despesas ou salários registados nesta instituição.</p>
                      ) : (
                        <>
                          {despEsc.slice(0, 6).map(d => (
                            <div key={d.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                              <span className="truncate">{d.descricao} ({d.categoria})</span>
                              <strong className="text-rose-700 tabular-nums shrink-0">-{Number(d.valorKz || 0).toLocaleString('pt-AO')} Kz</strong>
                            </div>
                          ))}
                          {salEsc.slice(0, 5).map(s => (
                            <div key={s.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                              <span className="truncate">Salário: {s.funcionarioNome} ({s.mesReferencia})</span>
                              <strong className={`tabular-nums shrink-0 ${s.statusPagamento === 'Pago' ? 'text-emerald-700' : 'text-amber-700'}`}>
                                {Number(s.liquidoKz || 0).toLocaleString('pt-AO')} Kz ({s.statusPagamento})
                              </strong>
                            </div>
                          ))}
                        </>
                      )}
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 max-h-56 overflow-y-auto">
                      <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-blue-600" />
                        <span>Senhas de Despesas por Utilizador & Estoque de Limpeza</span>
                      </h4>
                      {senhasDespesasUsuarios.length === 0 ? (
                        <p className="text-slate-500">Nenhuma senha individual de despesas configurada ainda.</p>
                      ) : (
                        senhasDespesasUsuarios.map(su => (
                          <div key={su.usuarioId} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                            <span>{su.usuarioNome} ({su.cargo})</span>
                            <span className="text-[10px] text-emerald-700 font-bold">Ativa</span>
                          </div>
                        ))
                      )}
                      {limpezaEsc.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                          <span className="text-[10px] font-bold uppercase text-slate-500">Materiais de Limpeza ({limpezaEsc.length}):</span>
                          {limpezaEsc.slice(0, 5).map(m => (
                            <div key={m.id} className="flex justify-between text-[11px] mt-0.5">
                              <span>{m.nome}</span>
                              <strong className={Number(m.quantidadeAtual) <= Number(m.quantidadeMinima) ? 'text-rose-700' : 'text-slate-800 dark:text-slate-200'}>
                                {m.quantidadeAtual} {m.unidade}
                              </strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {abaDetalhes360 === 'modulos' && (
                <div className="space-y-3 text-xs">
                  <p className="text-slate-500">Estado dos módulos na instituição (pode ser ajustado em Configurações).</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {modulosChaves.map(m => {
                      const ativo = dbService.isModuloAtivoNaEscola(m.id, esc);
                      return (
                        <div
                          key={m.id}
                          className={`p-2.5 rounded-xl border flex items-center justify-between ${
                            ativo
                              ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                              : 'bg-slate-100 border-slate-300 text-slate-500'
                          }`}
                        >
                          <span className="font-bold">{m.label}</span>
                          <span className="text-[10px] font-black">{ativo ? 'ATIVO' : 'OFF'}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {abaDetalhes360 === 'auditoria' && (
                <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                  {logsEsc.length === 0 ? (
                    <p className="text-slate-500 py-6 text-center">Nenhum registo de auditoria para esta escola.</p>
                  ) : (
                    logsEsc.map(log => (
                      <div key={log.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{log.acao}</div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">{log.detalhes}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{log.usuarioNome} ({log.usuarioRole})</div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {formatarDataHoraAngolana(log.timestamp)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
