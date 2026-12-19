import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { 
  CreditCard, 
  Printer, 
  Download, 
  Search, 
  CheckCircle2, 
  Filter, 
  QrCode, 
  FileSpreadsheet, 
  Calendar, 
  Layers, 
  User, 
  Eye, 
  ShieldCheck, 
  Award,
  Sparkles,
  RefreshCw,
  Settings,
  Palette,
  Sliders,
  Check,
  MoveVertical,
  Scissors,
  Upload
} from 'lucide-react';
import { downloadHtmlDocument } from '../utils/curriculoAngola';
import { downloadElementAsPdf, imprimirElementoDiretamente } from '../utils/pdfGenerator';
import { processarFotoUpload, processarAssinaturaUpload } from '../utils/imageCompressor';
import { OfficialQrCode, gerarPayloadQrEstudante } from '../utils/qrCodeUtils';
import { obterNomeDiretorGeral, obterTituloDiretorGeral } from '../utils/directorHelper';
import {
  getTurmasPorClasse,
  normalizarClasse,
  isSegundoCiclo,
  isPrimeiroCiclo,
  isEnsinoPrimario,
  CLASSES_ENSINO_PRIMARIO,
  CLASSES_PRIMEIRO_CICLO,
  CLASSES_SEGUNDO_CICLO,
  CURSOS_SEGUNDO_CICLO,
  TODAS_CLASSES_OFICIAIS_MED,
  getSalaDaTurma,
  getCursoDaTurma
} from '../services/academicHierarchyService';
import { ordenarClassesMED } from '../utils/enrollmentProgression';
import { sanitizeSearchInput, safeSearchMatch } from '../utils/securitySanitizer';
import { 
  Escola, 
  Aluno, 
  Turma, 
  Funcionario,
  AtribuicaoDocente,
  ConfiguracaoPassesEscola, 
  ElementoPasseConfig,
  ConfiguracaoPassesFuncionariosEscola,
  ElementoPasseFuncionarioConfig
} from '../types';
import { InsigniaAngola } from '../constants/insignia';
import { dbService, DEFAULT_CONFIGURACAO_PASSES } from '../services/storage';
import { SchoolPassCard } from './SchoolPassCard';
import { resolverOrientacaoPdfDocumento } from '../utils/documentTemplateResolver';
import {
  StaffPassCard,
  obterCategoriaFuncional,
  obterRotuloRoleFuncionario
} from './StaffPassCard';
import {
  calcularValidadePasseFuncionario,
  ModoValidadePasseFuncionario
} from '../utils/passValidity';

interface StudentPassesViewProps {
  escola: Escola;
  alunos: Aluno[];
  turmas: Turma[];
  funcionarios?: Funcionario[];
  atribuicoes?: AtribuicaoDocente[];
  currentUser: Funcionario;
  onSalvarEscola?: (escola: Escola) => void;
}

export const StudentPassesView: React.FC<StudentPassesViewProps> = ({
  escola,
  alunos,
  turmas,
  funcionarios,
  atribuicoes,
  currentUser,
  onSalvarEscola
}) => {
  const [passMode, setPassMode] = useState<'estudantes' | 'funcionarios'>('estudantes');

  const [selectedTurmaId, setSelectedTurmaId] = useState<string>('TODAS');
  const [selectedTurnoFilter, setSelectedTurnoFilter] = useState<string>('TODOS');
  const [selectedClasseFilter, setSelectedClasseFilter] = useState<string>('TODAS');
  const [selectedCursoFilter, setSelectedCursoFilter] = useState<string>('TODOS');
  const [selectedSalaFilter, setSelectedSalaFilter] = useState<string>('TODAS');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [visualizacao, setVisualizacao] = useState<'frente' | 'verso' | 'ambos'>('ambos');

  // Filtros e validade (1 a 5 anos) para Passes de Funcionários
  const [staffCategoriaFilter, setStaffCategoriaFilter] = useState<string>('TODAS');
  const [staffEstadoFilter, setStaffEstadoFilter] = useState<'ATIVOS' | 'TODOS'>('ATIVOS');
  const [staffSearchTerm, setStaffSearchTerm] = useState<string>('');
  const [staffVisualizacao, setStaffVisualizacao] = useState<'frente' | 'verso' | 'ambos'>('ambos');

  const dataFimAnoAtivo = useMemo(() => {
    const anos = dbService.getAnosLectivosConfigs(escola.id);
    const anoAtivo = anos.find(a => a.rotulo === escola.anoLectivoActivo || a.ano === escola.anoLectivoActivo || a.estado === 'Aberto');
    return anoAtivo?.dataFim || '';
  }, [escola.id, escola.anoLectivoActivo]);

  const [dataValidade, setDataValidade] = useState<string>(() => {
    const anos = dbService.getAnosLectivosConfigs(escola.id);
    const anoAtivo = anos.find(a => a.rotulo === escola.anoLectivoActivo || a.ano === escola.anoLectivoActivo || a.estado === 'Aberto');
    return anoAtivo?.dataFim || '';
  });

  useEffect(() => {
    if (dataFimAnoAtivo) {
      setDataValidade(dataFimAnoAtivo);
    }
  }, [dataFimAnoAtivo]);

  const [dataEmissao, setDataEmissao] = useState<string>(new Date().toISOString().split('T')[0]);
  
  // Painel de Configurações do Passe (Estudantes & Funcionários)
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showStaffConfigModal, setShowStaffConfigModal] = useState(false);
  const [passConfig, setPassConfig] = useState<ConfiguracaoPassesEscola>(() =>
    dbService.obterConfiguracaoPasses(escola.id)
  );
  const [staffPassConfig, setStaffPassConfig] = useState<ConfiguracaoPassesFuncionariosEscola>(() =>
    dbService.obterConfiguracaoPassesFuncionarios(escola.id)
  );
  const [staffValidadeAnos, setStaffValidadeAnos] = useState<1 | 2 | 3 | 4 | 5>(() =>
    dbService.obterConfiguracaoPassesFuncionarios(escola.id).validadeAnos || 2
  );
  const [staffModoValidade, setStaffModoValidade] = useState<ModoValidadePasseFuncionario>(() =>
    dbService.obterConfiguracaoPassesFuncionarios(escola.id).modoValidade || 'anos_letivos'
  );
  const [staffDataValidadeManual, setStaffDataValidadeManual] = useState<string>('');
  const [fotoPosicao, setFotoPosicao] = useState<'esquerda' | 'direita'>(() => {
    const cfg = dbService.obterConfiguracaoPasses(escola.id);
    const elFoto = cfg.elementos.find(e => e.chave === 'foto');
    return elFoto?.posicao === 'direita' ? 'direita' : 'esquerda';
  });
  const [staffFotoPosicao, setStaffFotoPosicao] = useState<'esquerda' | 'direita'>(() => {
    const cfg = dbService.obterConfiguracaoPassesFuncionarios(escola.id);
    const elFoto = cfg.elementos.find(e => e.chave === 'foto');
    return elFoto?.posicao === 'direita' ? 'direita' : 'esquerda';
  });
  const [previewFaceModal, setPreviewFaceModal] = useState<'frente' | 'verso' | 'ambos'>('frente');
  const [previewStaffFaceModal, setPreviewStaffFaceModal] = useState<'frente' | 'verso' | 'ambos'>('frente');
  const [novaRegraVerso, setNovaRegraVerso] = useState('');
  const [novaStaffRegraVerso, setNovaStaffRegraVerso] = useState('');
  const [configSalvaSucesso, setConfigSalvaSucesso] = useState(false);
  const [staffConfigSalvaSucesso, setStaffConfigSalvaSucesso] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [configSistema, setConfigSistema] = useState(() => dbService.getConfiguracaoSistema());

  const visibilidadeUsuario = useMemo(
    () => dbService.getVisibilidadeEfetivaUsuario(currentUser, escola),
    [currentUser, escola]
  );
  const podeVerDocAluno = visibilidadeUsuario.dadosSensiveis.verDocumentosIdentificacaoAlunos;
  const podeVerContactoAluno = visibilidadeUsuario.dadosSensiveis.verContactosAlunosEncarregados;

  useEffect(() => {
    const syncListener = () => {
      setConfigSistema(dbService.getConfiguracaoSistema());
      setPassConfig(dbService.obterConfiguracaoPasses(escola.id));
      const staffCfg = dbService.obterConfiguracaoPassesFuncionarios(escola.id);
      setStaffPassConfig(staffCfg);
      if (staffCfg.validadeAnos) setStaffValidadeAnos(staffCfg.validadeAnos);
      if (staffCfg.modoValidade) setStaffModoValidade(staffCfg.modoValidade);
    };
    window.addEventListener('sge_dados_atualizados_remoto', syncListener);
    return () => window.removeEventListener('sge_dados_atualizados_remoto', syncListener);
  }, [escola.id, escola.configuracaoPasses, escola.configuracaoPassesFuncionarios]);

  const todasClasses = useMemo(() => {
    const fromCfg = dbService.getClassesConfigs(escola.id, escola.anoLectivoActivo).filter(c => c.ativa !== false).map(c => c.nome);
    const fromTurmas = turmas.map(t => normalizarClasse(t.classe)).filter(Boolean);
    const fromAlunos = alunos.map(a => normalizarClasse(a.classeId)).filter(Boolean);
    return ordenarClassesMED([
      ...TODAS_CLASSES_OFICIAIS_MED,
      ...fromCfg,
      ...fromTurmas,
      ...fromAlunos
    ]);
  }, [escola.id, escola.anoLectivoActivo, turmas, alunos]);

  const todosCursos = useMemo(() => {
    const fromCfg = dbService.getCursos(escola.id).filter(c => c.ativo !== false).map(c => c.nome).filter(Boolean);
    const fromTurmas = turmas
      .filter(t => isSegundoCiclo(t.classe))
      .map(t => t.curso)
      .filter((c): c is string => Boolean(c && c.trim()));
    const fromAlunos = alunos
      .filter(a => {
        const t = turmas.find(tr => tr.id === a.turmaId);
        return isSegundoCiclo(t?.classe || a.classeId);
      })
      .map(a => a.curso)
      .filter((c): c is string => Boolean(c && c.trim()));
    return Array.from(new Set([...fromCfg, ...fromTurmas, ...fromAlunos, ...CURSOS_SEGUNDO_CICLO])).sort((a, b) =>
      a.localeCompare(b, 'pt', { sensitivity: 'base' })
    );
  }, [escola.id, turmas, alunos]);

  const todasSalas = useMemo(() => {
    const fromCfg = dbService.getSalasAulas(escola.id).filter(s => s.ativo !== false).map(s => s.nome);
    const fromTurmas = turmas.map(t => t.sala).filter((s): s is string => Boolean(s && s.trim()));
    return Array.from(new Set([...fromCfg, ...fromTurmas])).sort((a, b) =>
      a.localeCompare(b, 'pt', { sensitivity: 'base' })
    );
  }, [escola.id, turmas]);

  const todosTurnos = useMemo(() => {
    const fromCfg = dbService.getTurnosConfigs(escola.id, escola.anoLectivoActivo).filter(t => t.ativo !== false).map(t => t.nome).filter(Boolean);
    const fromTurmas = turmas.map(t => t.turno).filter(Boolean);
    return Array.from(new Set(['Manhã', 'Tarde', 'Noite', ...fromCfg, ...fromTurmas]));
  }, [escola.id, escola.anoLectivoActivo, turmas]);

  const turmasDoFiltro = useMemo(() => {
    const porClasse = selectedClasseFilter === 'TODAS'
      ? turmas
      : getTurmasPorClasse(turmas, selectedClasseFilter);
    return porClasse.filter(t => {
      if (selectedCursoFilter !== 'TODOS' && (t.curso || '').trim().toLowerCase() !== selectedCursoFilter.trim().toLowerCase()) {
        return false;
      }
      if (selectedSalaFilter !== 'TODAS' && (t.sala || '').trim().toLowerCase() !== selectedSalaFilter.trim().toLowerCase()) {
        return false;
      }
      if (selectedTurnoFilter !== 'TODOS' && (t.turno || '').trim().toLowerCase() !== selectedTurnoFilter.trim().toLowerCase()) {
        return false;
      }
      return true;
    });
  }, [turmas, selectedClasseFilter, selectedCursoFilter, selectedSalaFilter, selectedTurnoFilter]);

  const turmasMap = useMemo(() => new Map(turmas.map(t => [t.id, t])), [turmas]);

  const compararNomesPt = (a: Aluno, b: Aluno) =>
    (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' });

  // Filtragem dos Alunos ordenada alfabeticamente dentro de cada turma
  const alunosFiltrados = useMemo(() => {
    const filtrados = alunos.filter((aluno) => {
      const turma = turmasMap.get(aluno.turmaId);
      const classeNorm = turma ? normalizarClasse(turma.classe) : normalizarClasse(aluno.classeId);

      if (selectedClasseFilter !== 'TODAS' && classeNorm !== normalizarClasse(selectedClasseFilter)) {
        return false;
      }
      if (selectedCursoFilter !== 'TODOS') {
        const cursoAl = (turma?.curso || aluno.curso || '').trim().toLowerCase();
        if (cursoAl !== selectedCursoFilter.trim().toLowerCase()) return false;
      }
      if (selectedSalaFilter !== 'TODAS') {
        const salaAl = (turma?.sala || '').trim().toLowerCase();
        if (salaAl !== selectedSalaFilter.trim().toLowerCase()) return false;
      }
      if (selectedTurmaId !== 'TODAS' && aluno.turmaId !== selectedTurmaId) {
        return false;
      }
      if (selectedTurnoFilter !== 'TODOS' && turma && turma.turno !== selectedTurnoFilter) {
        return false;
      }
      if (searchTerm.trim()) {
        const matchNome = safeSearchMatch(aluno.nomeCompleto, searchTerm);
        const matchProc = safeSearchMatch(aluno.numeroProcesso || aluno.codigoMatricula, searchTerm);
        const matchBi = podeVerDocAluno && safeSearchMatch(aluno.numeroBI, searchTerm);
        const matchTurma = safeSearchMatch(turma?.nome, searchTerm);
        const matchSala = safeSearchMatch(turma?.sala, searchTerm);
        const matchCurso = safeSearchMatch(turma?.curso || aluno.curso, searchTerm);
        if (!matchNome && !matchProc && !matchBi && !matchTurma && !matchSala && !matchCurso) {
          return false;
        }
      }
      return true;
    });

    return [...filtrados].sort((a, b) => {
      const tA = turmasMap.get(a.turmaId)?.nome || '';
      const tB = turmasMap.get(b.turmaId)?.nome || '';
      const cmpTurma = tA.localeCompare(tB, 'pt', { sensitivity: 'base' });
      if (cmpTurma !== 0) return cmpTurma;
      return compararNomesPt(a, b);
    });
  }, [alunos, selectedTurmaId, selectedTurnoFilter, selectedClasseFilter, selectedCursoFilter, selectedSalaFilter, searchTerm, turmasMap, podeVerDocAluno]);

  // Funcionários, Título e Nome Completo do Director Geral (como em todos os documentos oficiais)
  const funcionariosEscola = useMemo(
    () => (funcionarios && funcionarios.length > 0 ? funcionarios : dbService.getFuncionarios(escola.id)),
    [funcionarios, escola.id]
  );
  const atribuicoesEscola = useMemo(
    () => (atribuicoes && atribuicoes.length > 0 ? atribuicoes : dbService.getAtribuicoes(escola.id, escola.anoLectivoActivo)),
    [atribuicoes, escola.id, escola.anoLectivoActivo]
  );
  const nomeDiretorCompleto = useMemo(
    () => obterNomeDiretorGeral(escola, funcionariosEscola),
    [escola, funcionariosEscola]
  );
  const tituloDiretorOficial = useMemo(
    () => obterTituloDiretorGeral(escola, funcionariosEscola),
    [escola, funcionariosEscola]
  );

  // Filtragem de Funcionários (ordenados alfabeticamente, excluindo AdminGeral externo)
  const funcionariosFiltrados = useMemo(() => {
    const base = funcionariosEscola.filter(f => f.role !== 'AdminGeral');
    const filtrados = base.filter(f => {
      if (staffEstadoFilter === 'ATIVOS' && f.ativo === false) return false;
      const cat = obterCategoriaFuncional(f);
      if (staffCategoriaFilter !== 'TODAS' && cat !== staffCategoriaFilter) return false;
      if (staffSearchTerm.trim()) {
        const matchNome = safeSearchMatch(f.nomeCompleto, staffSearchTerm);
        const matchAgente = safeSearchMatch(f.numeroAgente, staffSearchTerm);
        const matchBi = safeSearchMatch(f.numeroDocumento || f.numeroBI, staffSearchTerm);
        const matchCargo = safeSearchMatch(obterRotuloRoleFuncionario(f), staffSearchTerm);
        const matchEsp = safeSearchMatch(f.especialidade || f.disciplinaEspecialidade || f.departamento, staffSearchTerm);
        if (!matchNome && !matchAgente && !matchBi && !matchCargo && !matchEsp) return false;
      }
      return true;
    });
    return [...filtrados].sort((a, b) =>
      (a.nomeCompleto || '').trim().localeCompare((b.nomeCompleto || '').trim(), 'pt', { sensitivity: 'base' })
    );
  }, [funcionariosEscola, staffEstadoFilter, staffCategoriaFilter, staffSearchTerm]);

  const categoriasFuncionariosDisponiveis = useMemo(() => {
    const set = new Set<string>();
    funcionariosEscola
      .filter(f => f.role !== 'AdminGeral')
      .forEach(f => set.add(obterCategoriaFuncional(f)));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));
  }, [funcionariosEscola]);

  const validadeStaffCalculada = useMemo(
    () =>
      calcularValidadePasseFuncionario({
        dataEmissaoISO: dataEmissao,
        anoLectivoActivo: escola.anoLectivoActivo,
        dataFimAnoAtivo,
        validadeAnos: staffValidadeAnos,
        modoValidade: staffModoValidade,
        dataValidadeManual: staffDataValidadeManual
      }),
    [dataEmissao, escola.anoLectivoActivo, dataFimAnoAtivo, staffValidadeAnos, staffModoValidade, staffDataValidadeManual]
  );

  // Numeração sequencial rigorosamente por ordem alfabética dentro de cada turma
  const mapaNumeroSequencial = useMemo(() => {
    const mapa = new Map<string, number>();
    const porTurma = new Map<string, Aluno[]>();
    alunos.forEach(a => {
      const chave = a.turmaId || '__sem_turma__';
      const arr = porTurma.get(chave) || [];
      arr.push(a);
      porTurma.set(chave, arr);
    });
    porTurma.forEach(lista => {
      const ordenada = [...lista].sort(compararNomesPt);
      ordenada.forEach((a, idx) => {
        mapa.set(a.id, idx + 1);
      });
    });
    return mapa;
  }, [alunos]);

  // Agrupar passes em folhas A4 de acordo com a disposição escolhida (8, 4 ou 1 por folha)
  const passesPorPagina = passConfig.disposicaoGrade === 'individual' ? 1 : passConfig.disposicaoGrade === '4_por_folha' ? 4 : 8;
  const paginasPasses = useMemo(() => {
    const paginas: Aluno[][] = [];
    for (let i = 0; i < alunosFiltrados.length; i += passesPorPagina) {
      paginas.push(alunosFiltrados.slice(i, i + passesPorPagina));
    }
    return paginas;
  }, [alunosFiltrados, passesPorPagina]);

  const staffPassesPorPagina = staffPassConfig.disposicaoGrade === 'individual' ? 1 : staffPassConfig.disposicaoGrade === '4_por_folha' ? 4 : 8;
  const paginasStaffPasses = useMemo(() => {
    const paginas: Funcionario[][] = [];
    for (let i = 0; i < funcionariosFiltrados.length; i += staffPassesPorPagina) {
      paginas.push(funcionariosFiltrados.slice(i, i + staffPassesPorPagina));
    }
    return paginas;
  }, [funcionariosFiltrados, staffPassesPorPagina]);

  const formatarDocumentoIdentificacao = (al: Aluno): { rotulo: string; numero: string } => {
    const tipo = al.tipoDocumento || 'BI';
    const numeroLimpo = (
      al.numeroDocumento ||
      (al.numeroBI && al.numeroBI !== '000000000LA000' ? al.numeroBI : '') ||
      ''
    ).trim();
    const rotulo =
      tipo === 'Cédula'
        ? 'Cédula Nº:'
        : tipo === 'Passaporte'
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
  };

  // Aluno de exemplo para pré-visualização em tempo real (utiliza o primeiro aluno real ou campos de modelo)
  const alunoExemplo: Aluno = alunosFiltrados[0] || {
    id: 'placeholder-preview',
    codigoMatricula: '[Nº Matrícula]',
    numeroProcesso: '[Nº Processo]',
    numeroOrdem: 1,
    nomeCompleto: '[Nome Completo do Estudante]',
    genero: 'M',
    dataNascimento: '',
    naturalidade: '',
    provinciaOrigem: '',
    numeroBI: '[Nº de B.I.]',
    dataEmissaoBI: '',
    dataValidadeBI: '',
    telefone: '',
    fotoUrl: '',
    encarregadoNome: '[Nome do Encarregado]',
    encarregadoTelefone: '',
    estado: 'Ativo',
    turmaId: turmas[0]?.id || '',
    classeId: '',
    escolaId: escola.id,
    curso: '',
    periodo: '',
    propinaStatus: 'Regularizada',
    historicoAnterior: [],
    cadastradoEm: ''
  };

  const turmaExemplo = turmas.find(t => t.id === alunoExemplo.turmaId) || turmas[0];

  const funcionarioExemplo: Funcionario = funcionariosFiltrados[0] || funcionariosEscola.find(f => f.role !== 'AdminGeral') || {
    id: 'func-preview',
    escolaId: escola.id,
    nomeCompleto: '[Nome Completo do Funcionário]',
    genero: 'M',
    numeroBI: '004829103LA041',
    numeroAgente: 'AGT-00124',
    cargo: 'Professor do IIº Ciclo',
    ehProfessor: true,
    ehAdministrativoQueLeciona: false,
    habilitacoes: 'Licenciatura',
    grauAcademico: 'Licenciatura',
    especialidade: 'Matemática',
    telefone: '923 000 000',
    email: 'docente@escola.ao',
    fotoUrl: '',
    dataAdmissao: '2022-02-01',
    ativo: true,
    role: 'Professor'
  };

  // Alternar ativação de um elemento do passe (estudantes)
  const toggleElemento = (chave: ElementoPasseConfig['chave']) => {
    setPassConfig(prev => {
      const novosElementos = prev.elementos.map(el => {
        if (el.chave === chave) {
          return { ...el, ativo: !el.ativo };
        }
        return el;
      });
      return { ...prev, elementos: novosElementos };
    });
  };

  // Alternar ativação de um elemento do passe (funcionários)
  const toggleStaffElemento = (chave: ElementoPasseFuncionarioConfig['chave']) => {
    setStaffPassConfig(prev => {
      const novosElementos = prev.elementos.map(el => {
        if (el.chave === chave) {
          return { ...el, ativo: !el.ativo };
        }
        return el;
      });
      return { ...prev, elementos: novosElementos };
    });
  };

  // Salvar e Validar Configuração dos Passes (Estudantes)
  const handleSalvarConfiguracao = () => {
    const configAtualizada: ConfiguracaoPassesEscola = {
      ...passConfig,
      elementos: passConfig.elementos.map(el => {
        if (el.chave === 'foto') {
          return { ...el, posicao: fotoPosicao };
        }
        return el;
      })
    };

    const logoNorm = (escola.logotipoUrl || (escola as { logotipo?: string }).logotipo || '').trim();
    const limparSig = (url?: string) => {
      const t = (url || '').trim();
      return t && t !== logoNorm && t !== '__idb_media__' && t !== '[CHUNKED]' ? t : '';
    };
    const sigConfigLimpa =
      configAtualizada.assinaturaDiretorUrl === undefined
        ? undefined
        : limparSig(configAtualizada.assinaturaDiretorUrl);
    const configFinal: ConfiguracaoPassesEscola = {
      ...configAtualizada,
      assinaturaDiretorUrl: sigConfigLimpa
    };
    const sigEscolaFinal =
      sigConfigLimpa === undefined
        ? limparSig(escola.assinaturaDiretorUrl)
        : sigConfigLimpa;

    dbService.salvarConfiguracaoPasses(escola.id, configFinal);
    const escolaAtualizada: Escola = {
      ...escola,
      corPrimaria: configFinal.corPrimaria,
      corSecundaria: configFinal.corSecundaria,
      corFundoPasses: configFinal.corFundoFrente,
      configuracaoPasses: configFinal,
      usarLogoFundoPasse: configFinal.tipoFundo === 'marca_dagua',
      assinaturaDiretorUrl: sigEscolaFinal
    };
    if (onSalvarEscola) {
      onSalvarEscola(escolaAtualizada);
    }
    dbService.salvarEscola(escolaAtualizada);

    setPassConfig(configFinal);
    setConfigSalvaSucesso(true);
    setTimeout(() => {
      setConfigSalvaSucesso(false);
      setShowConfigModal(false);
    }, 1500);
  };

  // Salvar e Validar Configuração dos Passes (Funcionários)
  const handleSalvarStaffConfiguracao = () => {
    const configAtualizada: ConfiguracaoPassesFuncionariosEscola = {
      ...staffPassConfig,
      validadeAnos: staffValidadeAnos,
      modoValidade: staffModoValidade,
      elementos: staffPassConfig.elementos.map(el => {
        if (el.chave === 'foto') {
          return { ...el, posicao: staffFotoPosicao };
        }
        return el;
      })
    };

    const logoNorm = (escola.logotipoUrl || (escola as { logotipo?: string }).logotipo || '').trim();
    const limparSig = (url?: string) => {
      const t = (url || '').trim();
      return t && t !== logoNorm && t !== '__idb_media__' && t !== '[CHUNKED]' ? t : '';
    };
    const sigConfigLimpa =
      configAtualizada.assinaturaDiretorUrl === undefined
        ? undefined
        : limparSig(configAtualizada.assinaturaDiretorUrl);
    const configFinal: ConfiguracaoPassesFuncionariosEscola = {
      ...configAtualizada,
      assinaturaDiretorUrl: sigConfigLimpa
    };
    const sigEscolaFinal =
      sigConfigLimpa === undefined
        ? limparSig(escola.assinaturaDiretorUrl)
        : sigConfigLimpa;

    dbService.salvarConfiguracaoPassesFuncionarios(escola.id, configFinal);
    const escolaAtualizada: Escola = {
      ...escola,
      configuracaoPassesFuncionarios: configFinal,
      usarLogoFundoPasse: configFinal.tipoFundo === 'marca_dagua',
      assinaturaDiretorUrl: sigEscolaFinal
    };
    if (onSalvarEscola) {
      onSalvarEscola(escolaAtualizada);
    }
    dbService.salvarEscola(escolaAtualizada);

    setStaffPassConfig(configFinal);
    setStaffConfigSalvaSucesso(true);
    setTimeout(() => {
      setStaffConfigSalvaSucesso(false);
      setShowStaffConfigModal(false);
    }, 1500);
  };

  const handleToggleWatermarkRapidoPasse = () => {
    const atual = escola.usarLogoFundoPasse !== undefined
      ? escola.usarLogoFundoPasse
      : (passMode === 'funcionarios' ? staffPassConfig.tipoFundo === 'marca_dagua' : passConfig.tipoFundo === 'marca_dagua');
    const proximo = !atual;
    const novoTipoFundo = proximo ? 'marca_dagua' : 'solido';
    const nextStudentCfg: ConfiguracaoPassesEscola = { ...passConfig, tipoFundo: novoTipoFundo };
    const nextStaffCfg: ConfiguracaoPassesFuncionariosEscola = { ...staffPassConfig, tipoFundo: novoTipoFundo };
    setPassConfig(nextStudentCfg);
    setStaffPassConfig(nextStaffCfg);
    dbService.salvarConfiguracaoPasses(escola.id, nextStudentCfg);
    dbService.salvarConfiguracaoPassesFuncionarios(escola.id, nextStaffCfg);
    const escolaAtualizada: Escola = {
      ...escola,
      usarLogoFundoPasse: proximo,
      configuracaoPasses: nextStudentCfg,
      configuracaoPassesFuncionarios: nextStaffCfg,
      atualizadoEm: new Date().toISOString()
    };
    dbService.salvarEscola(escolaAtualizada);
    if (onSalvarEscola) onSalvarEscola(escolaAtualizada);
  };

  // Exportar Lista de Passes para Excel (.xlsx)
  const handleExportarXLSX = () => {
    const wb = XLSX.utils.book_new();
    if (passMode === 'funcionarios') {
      const dados = funcionariosFiltrados.map((func, i) => ({
        'Nº': i + 1,
        'Nome Completo': func.nomeCompleto,
        'Cargo / Função': obterRotuloRoleFuncionario(func),
        'Categoria': obterCategoriaFuncional(func),
        'Nº de Agente': func.numeroAgente || '—',
        'Nº do B.I.': func.numeroDocumento || func.numeroBI || '—',
        'Telefone': func.telefone || '—',
        'Especialidade / Depto.': func.disciplinaEspecialidade || func.especialidade || func.departamento || '—',
        'Validade (Anos)': `${validadeStaffCalculada.anosValidade} Ano(s)`,
        'Emissão': validadeStaffCalculada.dataEmissaoFormatada,
        'Validade Passe': validadeStaffCalculada.dataValidadeFormatada
      }));
      const ws = XLSX.utils.json_to_sheet(dados);
      XLSX.utils.book_append_sheet(wb, ws, 'Passes_Funcionarios');
      XLSX.writeFile(wb, `Passes_Funcionarios_${escola.sigla || 'MED'}.xlsx`);
      return;
    }

    const dados = alunosFiltrados.map((aluno, i) => {
      const turma = turmas.find(t => t.id === aluno.turmaId);
      return {
        'Nº': mapaNumeroSequencial.get(aluno.id) ?? i + 1,
        'Nº de Processo': aluno.numeroProcesso || aluno.codigoMatricula,
        'Nome Completo': aluno.nomeCompleto,
        'Gênero': aluno.genero === 'M' ? 'Masculino' : 'Feminino',
        'Classe': aluno.classeId || turma?.classe || '',
        'Turma': turma?.nome || '',
        'Turno': turma?.turno || aluno.periodo || 'Manhã',
        'Nº do BI': podeVerDocAluno ? aluno.numeroBI : 'Restrito pela Direção',
        'Validade do BI': podeVerDocAluno ? (aluno.dataValidadeBI || '—') : 'Restrito',
        'Encarregado': aluno.encarregadoNome || aluno.nomeEncarregado || '',
        'Contacto Encarregado': podeVerContactoAluno ? (aluno.encarregadoTelefone || aluno.telefoneEncarregado || '') : 'Restrito pela Direção',
        'Emissão': dataEmissao,
        'Validade Passe': dataValidade
      };
    });

    const ws = XLSX.utils.json_to_sheet(dados);
    XLSX.utils.book_append_sheet(wb, ws, 'Passes_Emitidos');
    XLSX.writeFile(wb, `Passes_Escolares_${escola.sigla || 'MED'}.xlsx`);
  };

  const passesAtivosPorPagina = passMode === 'funcionarios' ? staffPassesPorPagina : passesPorPagina;

  const handleBaixarHTML = () => {
    const el = document.getElementById('passes-print-grid');
    if (!el) {
      window.print();
      return;
    }
    const prefixo = passMode === 'funcionarios' ? 'Passes_Funcionarios' : 'Passes_Escolares';
    const titulo = passMode === 'funcionarios' ? 'Passes de Funcionários' : 'Passes Escolares Oficiais';
    downloadHtmlDocument(
      `${prefixo}_${escola.sigla || 'MED'}_${passesAtivosPorPagina}porA4`,
      `${titulo} - ${escola.nomeOficial}`,
      el.outerHTML
    );
  };

  const handleBaixarPdf = async () => {
    setGerandoPdf(true);
    const prefixo = passMode === 'funcionarios' ? 'Passes_Funcionarios' : 'Passes_Escolares';
    const oriPass = resolverOrientacaoPdfDocumento(
      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'cartao_estudante'),
      'portrait'
    );
    try {
      await downloadElementAsPdf(
        'passes-print-grid',
        `${prefixo}_${escola.sigla || 'MED'}_${passesAtivosPorPagina}porA4.pdf`,
        {
          orientation: oriPass,
          format: 'a4',
          margins: { top: 8, right: 8, bottom: 14, left: 8 }
        }
      );
    } catch (e) {
      console.error('Erro ao exportar passes PDF:', e);
    } finally {
      setGerandoPdf(false);
    }
  };

  const handlePrint = () => {
    const el = document.getElementById('passes-print-grid');
    const titulo = passMode === 'funcionarios' ? 'Passes de Funcionários' : 'Passes Escolares';
    const oriPass = resolverOrientacaoPdfDocumento(
      dbService.getConfiguracaoDocumentoPorTipo(escola.id, 'cartao_estudante'),
      'portrait'
    );
    if (el) {
      imprimirElementoDiretamente(el, `${titulo} - ${escola.nomeOficial}`, {
        format: 'a4',
        orientation: oriPass,
        margins: { top: 8, right: 8, bottom: 14, left: 8 }
      });
    } else {
      window.print();
    }
  };

  // Helper para verificar se elemento está ativo
  const isAtivo = (chave: ElementoPasseConfig['chave']) => {
    const el = passConfig.elementos.find(e => e.chave === chave);
    return el ? el.ativo : true;
  };

  return (
    <div className="space-y-6">
      {/* Topo Oficial com Seletor Estudantes/Funcionários, Ações e Configuração */}
      <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4 no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-slate-400">
              <span
                className="font-bold uppercase tracking-wider"
                style={{ color: (passMode === 'funcionarios' ? staffPassConfig.corPrimaria : passConfig.corPrimaria) || '#1e3a8a' }}
              >
                {passMode === 'funcionarios' ? 'Identificação Funcional Oficial' : 'Identificação Estudantil Oficial'}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                Padrão A4: {passesAtivosPorPagina === 1 ? '1 Passe Individual' : `${passesAtivosPorPagina} Passes por Folha`} ·{' '}
                {(passMode === 'funcionarios' ? staffPassConfig.orientacao : passConfig.orientacao) === 'vertical' ? 'Vertical' : 'Horizontal'}
              </span>
              {passMode === 'funcionarios' && (
                <>
                  <span>·</span>
                  <span className="font-semibold text-blue-700 dark:text-blue-300 tabular-nums">
                    Validade: {validadeStaffCalculada.rotuloResumo}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white mt-1 flex items-center space-x-2">
              <CreditCard className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              <span>Passes Escolares & Funcionários</span>
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-slate-400 mt-0.5">
              Personalize formato, cores institucionais, informações visíveis no cartão e validade (1 a 5 anos para funcionários).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Seletor de Modo: Estudantes vs Funcionários */}
            <div className="flex bg-gray-100 dark:bg-slate-800 p-1 rounded-xl border border-gray-200 dark:border-slate-700 text-xs font-bold">
              <button
                type="button"
                onClick={() => setPassMode('estudantes')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  passMode === 'estudantes'
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'text-gray-600 dark:text-slate-300 hover:text-gray-900'
                }`}
              >
                Estudantes ({alunos.length})
              </button>
              <button
                type="button"
                onClick={() => setPassMode('funcionarios')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  passMode === 'funcionarios'
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'text-gray-600 dark:text-slate-300 hover:text-gray-900'
                }`}
              >
                Funcionários ({funcionariosEscola.filter(f => f.role !== 'AdminGeral').length})
              </button>
            </div>

            {['DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'AdminGeral'].includes(currentUser.role) && (
              <>
                <button
                  type="button"
                  onClick={handleToggleWatermarkRapidoPasse}
                  className={`px-3.5 py-2 text-xs font-bold border rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer shadow-2xs ${
                    (escola.usarLogoFundoPasse !== undefined
                      ? escola.usarLogoFundoPasse
                      : (passMode === 'funcionarios' ? staffPassConfig.tipoFundo === 'marca_dagua' : passConfig.tipoFundo === 'marca_dagua'))
                      ? 'bg-indigo-600 text-white border-indigo-700 hover:bg-indigo-700'
                      : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-200 border-gray-300 dark:border-slate-700 hover:bg-gray-50'
                  }`}
                  title="Ativar ou desativar o logotipo da escola como fundo do passe"
                >
                  <span>
                    {(escola.usarLogoFundoPasse !== undefined
                      ? escola.usarLogoFundoPasse
                      : (passMode === 'funcionarios' ? staffPassConfig.tipoFundo === 'marca_dagua' : passConfig.tipoFundo === 'marca_dagua'))
                      ? 'Logo no Fundo: Ativo'
                      : 'Logo no Fundo: Off'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => (passMode === 'funcionarios' ? setShowStaffConfigModal(true) : setShowConfigModal(true))}
                  className="px-4 py-2 text-xs font-bold text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/70 border border-blue-300 dark:border-blue-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer shadow-2xs"
                >
                  <Sliders className="h-4 w-4 text-blue-700 dark:text-blue-300" />
                  <span>
                    {passMode === 'funcionarios' ? 'Configurar Passe & Campos' : 'Personalizar Formato & Cores'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleExportarXLSX}
              className="px-3.5 py-2 text-xs font-bold text-gray-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 border border-gray-300 dark:border-slate-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Exportar Excel</span>
            </button>

            <button
              type="button"
              onClick={handleBaixarPdf}
              disabled={gerandoPdf}
              className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer shadow-xs disabled:opacity-60"
              title="Descarregar passes com formatação exata em PDF (.pdf)"
            >
              <Download className="h-4 w-4" />
              <span>{gerandoPdf ? 'A Gerar PDF...' : 'Baixar Passes (.pdf)'}</span>
            </button>

            <button
              type="button"
              onClick={handleBaixarHTML}
              className="px-3.5 py-2 text-xs font-bold text-blue-950 dark:text-blue-200 bg-blue-100 dark:bg-blue-950/60 hover:bg-blue-200 dark:hover:bg-blue-900 border border-blue-300 dark:border-blue-800 rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              title="Baixar arquivo dos passes em formato web offline"
            >
              <Download className="h-4 w-4 text-blue-700 dark:text-blue-300" />
              <span>Baixar HTML</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir ({passesAtivosPorPagina === 1 ? 'Individual' : `${passesAtivosPorPagina}/Folha A4`})</span>
            </button>
          </div>
        </div>

        {/* Filtros Condicionais: Estudantes vs Funcionários */}
        {passMode === 'estudantes' ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 text-xs border-t border-gray-100 dark:border-slate-800">
              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">1. Filtrar por Classe</label>
                <select
                  value={selectedClasseFilter}
                  onChange={(e) => {
                    const novaC = e.target.value;
                    setSelectedClasseFilter(novaC);
                    setSelectedTurmaId('TODAS');
                    if (novaC !== 'TODAS' && !isSegundoCiclo(novaC)) {
                      setSelectedCursoFilter('TODOS');
                    }
                  }}
                  className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800"
                >
                  <option value="TODAS">Todas as Classes</option>
                  {todasClasses.map(c => (
                    <option key={`pass-c-${c}`} value={c}>{c} {c !== 'Iniciação' ? 'Classe' : ''}</option>
                  ))}
                </select>
              </div>

              {(selectedClasseFilter === 'TODAS' || isSegundoCiclo(selectedClasseFilter)) && (
                <div>
                  <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">2. Curso (IIº Ciclo)</label>
                  <select
                    value={selectedCursoFilter}
                    onChange={(e) => {
                      setSelectedCursoFilter(e.target.value);
                      setSelectedTurmaId('TODAS');
                    }}
                    className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold text-purple-900 dark:text-purple-200 bg-white dark:bg-slate-800"
                  >
                    <option value="TODOS">Todos os Cursos</option>
                    {todosCursos.map(cur => (
                      <option key={`pass-cur-${cur}`} value={cur}>{cur}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">3. Sala de Aula</label>
                <select
                  value={selectedSalaFilter}
                  onChange={(e) => {
                    setSelectedSalaFilter(e.target.value);
                    setSelectedTurmaId('TODAS');
                  }}
                  className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800"
                >
                  <option value="TODAS">Todas as Salas</option>
                  {todasSalas.map(s => (
                    <option key={`pass-sala-${s}`} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">
                  4. Filtrar por Turma {selectedClasseFilter !== 'TODAS' ? `(${selectedClasseFilter})` : ''}
                </label>
                <select
                  value={selectedTurmaId}
                  onChange={(e) => setSelectedTurmaId(e.target.value)}
                  className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800"
                >
                  <option value="TODAS">
                    {selectedClasseFilter !== 'TODAS' ? `Todas as Turmas da ${selectedClasseFilter}` : 'Todas as Turmas'}
                  </option>
                  {turmasDoFiltro.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.nome} · {t.sala || 'Sala'} {isSegundoCiclo(t.classe) && t.curso ? `· ${t.curso}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">5. Turno</label>
                <select
                  value={selectedTurnoFilter}
                  onChange={(e) => setSelectedTurnoFilter(e.target.value)}
                  className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800"
                >
                  <option value="TODOS">Todos os Turnos</option>
                  {todosTurnos.map(tr => (
                    <option key={`pass-trn-${tr}`} value={tr}>{tr}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">6. Face do Cartão</label>
                <div className="flex bg-gray-100 dark:bg-slate-800 p-1 rounded-lg border border-gray-300 dark:border-slate-700 gap-1">
                  <button
                    type="button"
                    onClick={() => setVisualizacao('frente')}
                    className={`flex-1 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                      visualizacao === 'frente' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-2xs' : 'text-gray-600 dark:text-slate-300'
                    }`}
                  >
                    Frente
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisualizacao('verso')}
                    className={`flex-1 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                      visualizacao === 'verso' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-2xs' : 'text-gray-600 dark:text-slate-300'
                    }`}
                  >
                    Verso
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisualizacao('ambos')}
                    className={`flex-1 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                      visualizacao === 'ambos' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-2xs' : 'text-gray-600 dark:text-slate-300'
                    }`}
                  >
                    Ambos
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">
                  7. Pesquisa ({alunosFiltrados.length} passes)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(sanitizeSearchInput(e.target.value, 80))}
                    maxLength={80}
                    placeholder="Nome, BI, Processo, Curso ou Sala..."
                    className="w-full p-2 pl-8 border border-gray-300 dark:border-slate-700 rounded-lg font-semibold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                  <Search className="h-4 w-4 text-gray-400 absolute left-2.5 top-2.5" />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between text-xs pt-2 border-t border-gray-100 dark:border-slate-800 gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center space-x-1.5">
                  <span className="font-bold text-gray-700 dark:text-slate-300">Data de Emissão:</span>
                  <input
                    type="date"
                    value={dataEmissao}
                    onChange={(e) => setDataEmissao(e.target.value)}
                    className="p-1 border border-gray-300 dark:border-slate-700 rounded font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
                <div className="flex items-center space-x-1.5">
                  <span className="font-bold text-gray-700 dark:text-slate-300">Validade do Passe:</span>
                  <input
                    type="date"
                    value={dataValidade}
                    onChange={(e) => setDataValidade(e.target.value)}
                    className="p-1 border border-gray-300 dark:border-slate-700 rounded font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2 text-gray-600 dark:text-slate-400 font-bold tabular-nums">
                <span>Passes listados: <strong>{alunosFiltrados.length}</strong></span>
                <span>·</span>
                <span className="text-emerald-700 dark:text-emerald-300 flex items-center space-x-1">
                  <Scissors className="h-3 w-3" />
                  <span>
                    {passesPorPagina === 1 ? '1 passe individual por folha' : `Grade de ${passesPorPagina} passes por folha A4`}
                  </span>
                </span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 text-xs border-t border-gray-100 dark:border-slate-800">
              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">1. Categoria Funcional</label>
                <select
                  value={staffCategoriaFilter}
                  onChange={(e) => setStaffCategoriaFilter(e.target.value)}
                  className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800"
                >
                  <option value="TODAS">Todas as Categorias</option>
                  {categoriasFuncionariosDisponiveis.map(cat => (
                    <option key={`staff-cat-${cat}`} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">2. Situação Funcional</label>
                <select
                  value={staffEstadoFilter}
                  onChange={(e) => setStaffEstadoFilter(e.target.value as 'ATIVOS' | 'TODOS')}
                  className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800"
                >
                  <option value="ATIVOS">Apenas Funcionários Ativos</option>
                  <option value="TODOS">Todos os Funcionários</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">3. Face do Cartão</label>
                <div className="flex bg-gray-100 dark:bg-slate-800 p-1 rounded-lg border border-gray-300 dark:border-slate-700 gap-1">
                  <button
                    type="button"
                    onClick={() => setStaffVisualizacao('frente')}
                    className={`flex-1 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                      staffVisualizacao === 'frente' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-2xs' : 'text-gray-600 dark:text-slate-300'
                    }`}
                  >
                    Frente
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffVisualizacao('verso')}
                    className={`flex-1 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                      staffVisualizacao === 'verso' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-2xs' : 'text-gray-600 dark:text-slate-300'
                    }`}
                  >
                    Verso
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffVisualizacao('ambos')}
                    className={`flex-1 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                      staffVisualizacao === 'ambos' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-2xs' : 'text-gray-600 dark:text-slate-300'
                    }`}
                  >
                    Ambos
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1">
                  4. Pesquisa ({funcionariosFiltrados.length} passes)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={staffSearchTerm}
                    onChange={(e) => setStaffSearchTerm(sanitizeSearchInput(e.target.value, 80))}
                    maxLength={80}
                    placeholder="Nome, Agente, B.I. ou Cargo..."
                    className="w-full p-2 pl-8 border border-gray-300 dark:border-slate-700 rounded-lg font-semibold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                  <Search className="h-4 w-4 text-gray-400 absolute left-2.5 top-2.5" />
                </div>
              </div>
            </div>

            {/* Configuração Rápida de Validade de 1 a 5 Anos / Anos Letivos */}
            <div className="flex flex-wrap items-center justify-between text-xs pt-2 border-t border-gray-100 dark:border-slate-800 gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center space-x-1.5">
                  <span className="font-bold text-gray-700 dark:text-slate-300">Emissão:</span>
                  <input
                    type="date"
                    value={dataEmissao}
                    onChange={(e) => setDataEmissao(e.target.value)}
                    className="p-1 border border-gray-300 dark:border-slate-700 rounded font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 tabular-nums"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <span className="font-bold text-gray-700 dark:text-slate-300 mr-1">Duração do Passe:</span>
                  {([1, 2, 3, 4, 5] as const).map(ano => {
                    const ativo = staffModoValidade !== 'manual' && staffValidadeAnos === ano;
                    return (
                      <button
                        key={`val-ano-${ano}`}
                        type="button"
                        onClick={() => {
                          setStaffValidadeAnos(ano);
                          if (staffModoValidade === 'manual') setStaffModoValidade('anos_letivos');
                        }}
                        className={`px-2.5 py-1 rounded-lg font-bold border transition-colors cursor-pointer tabular-nums ${
                          ativo
                            ? 'bg-blue-700 text-white border-blue-800'
                            : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-200 border-gray-300 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {ano} {ano === 1 ? 'Ano' : 'Anos'}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setStaffModoValidade('manual');
                      if (!staffDataValidadeManual) {
                        setStaffDataValidadeManual(validadeStaffCalculada.dataValidadeISO);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg font-bold border transition-colors cursor-pointer ${
                      staffModoValidade === 'manual'
                        ? 'bg-blue-700 text-white border-blue-800'
                        : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-200 border-gray-300 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    Data Manual
                  </button>
                </div>

                {staffModoValidade === 'manual' ? (
                  <div className="flex items-center space-x-1.5">
                    <span className="font-bold text-gray-700 dark:text-slate-300">Expira em:</span>
                    <input
                      type="date"
                      value={staffDataValidadeManual || validadeStaffCalculada.dataValidadeISO}
                      onChange={(e) => setStaffDataValidadeManual(e.target.value)}
                      className="p-1 border border-gray-300 dark:border-slate-700 rounded font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 tabular-nums"
                    />
                  </div>
                ) : (
                  <div className="flex items-center space-x-1.5">
                    <span className="font-bold text-gray-700 dark:text-slate-300">Base:</span>
                    <select
                      value={staffModoValidade}
                      onChange={(e) => setStaffModoValidade(e.target.value as ModoValidadePasseFuncionario)}
                      className="p-1 border border-gray-300 dark:border-slate-700 rounded font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100"
                    >
                      <option value="anos_letivos">Anos Letivos ({staffValidadeAnos})</option>
                      <option value="anos_civis">Anos Civis (+{staffValidadeAnos})</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center space-x-2 text-gray-600 dark:text-slate-400 font-bold tabular-nums">
                <span>Funcionários: <strong>{funcionariosFiltrados.length}</strong></span>
                <span>·</span>
                <span className="text-emerald-700 dark:text-emerald-300 flex items-center space-x-1">
                  <Scissors className="h-3 w-3" />
                  <span>Val.: {validadeStaffCalculada.dataValidadeFormatada}</span>
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ========================================================================= */}
      {/* GRADE DE PASSES POR FOLHA A4 (ESTUDANTES OU FUNCIONÁRIOS)                 */}
      {/* ========================================================================= */}
      <div className="space-y-4">
        {passMode === 'estudantes' ? (
          alunosFiltrados.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-12 text-center text-gray-500 dark:text-slate-400">
              Nenhum aluno encontrado para os critérios selecionados.
            </div>
          ) : (
            <div id="passes-print-grid" data-passes-grid="true" className="space-y-6 print:space-y-0">
              {paginasPasses.map((grupoPagina, pageIndex) => (
                <div
                  key={`passes-page-${pageIndex}`}
                  data-passes-page="true"
                  className="passes-sheet-page bg-white/80 dark:bg-slate-900/50 print:bg-white p-3 sm:p-4 rounded-2xl border border-gray-200 dark:border-slate-800 print:border-0 pb-5 mb-4 print:pb-4 print:mb-0"
                >
                  <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-slate-400 font-semibold mb-2 px-1 no-print tabular-nums">
                    <span>
                      Folha {pageIndex + 1} de {paginasPasses.length} (A4 · {passesPorPagina === 1 ? 'Passe Individual' : `${passesPorPagina} passes por página`})
                    </span>
                    <span>
                      Passes {pageIndex * passesPorPagina + 1} a {pageIndex * passesPorPagina + grupoPagina.length}
                    </span>
                  </div>
                  <div
                    className={`passes-sheet-grid grid gap-3 print:gap-2.5 ${
                      passesPorPagina === 1
                        ? 'grid-cols-1 max-w-md mx-auto'
                        : 'grid-cols-1 md:grid-cols-2 print:grid-cols-2'
                    }`}
                  >
                    {grupoPagina.map((aluno, idxInPage) => {
                      const turma = turmas.find(t => t.id === aluno.turmaId) || turmaExemplo;
                      const numeroSequencial = mapaNumeroSequencial.get(aluno.id) ?? (pageIndex * passesPorPagina + idxInPage + 1);
                      const alunoPasseSeguro: Aluno = {
                        ...aluno,
                        ...(podeVerDocAluno
                          ? {}
                          : { numeroDocumento: 'Restrito', numeroBI: 'Restrito' }),
                        ...(podeVerContactoAluno
                          ? {}
                          : {
                              encarregadoTelefone: '',
                              telefoneEncarregado: '',
                              telefone: ''
                            })
                      };
                      return (
                        <SchoolPassCard
                          key={aluno.id}
                          aluno={alunoPasseSeguro}
                          turma={turma}
                          escola={escola}
                          passConfig={passConfig}
                          configSistema={configSistema}
                          visualizacao={visualizacao}
                          numeroSequencial={numeroSequencial}
                          dataEmissao={dataEmissao}
                          dataValidade={dataValidade}
                          nomeDiretorCompleto={nomeDiretorCompleto}
                          tituloDiretorOficial={tituloDiretorOficial}
                          fotoPosicao={fotoPosicao}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : funcionariosFiltrados.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-12 text-center text-gray-500 dark:text-slate-400">
            Nenhum funcionário encontrado para os critérios selecionados.
          </div>
        ) : (
          <div id="passes-print-grid" data-passes-grid="true" className="space-y-6 print:space-y-0">
            {paginasStaffPasses.map((grupoPagina, pageIndex) => (
              <div
                key={`staff-passes-page-${pageIndex}`}
                data-passes-page="true"
                className="passes-sheet-page bg-white/80 dark:bg-slate-900/50 print:bg-white p-3 sm:p-4 rounded-2xl border border-gray-200 dark:border-slate-800 print:border-0 pb-5 mb-4 print:pb-4 print:mb-0"
              >
                <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-slate-400 font-semibold mb-2 px-1 no-print tabular-nums">
                  <span>
                    Folha {pageIndex + 1} de {paginasStaffPasses.length} (A4 · {staffPassesPorPagina === 1 ? 'Passe Individual' : `${staffPassesPorPagina} passes por página`})
                  </span>
                  <span>
                    Passes {pageIndex * staffPassesPorPagina + 1} a {pageIndex * staffPassesPorPagina + grupoPagina.length}
                  </span>
                </div>
                <div
                  className={`passes-sheet-grid grid gap-3 print:gap-2.5 ${
                    staffPassesPorPagina === 1
                      ? 'grid-cols-1 max-w-md mx-auto'
                      : 'grid-cols-1 md:grid-cols-2 print:grid-cols-2'
                  }`}
                >
                  {grupoPagina.map((func, idxInPage) => {
                    const numeroSequencial = pageIndex * staffPassesPorPagina + idxInPage + 1;
                    return (
                      <StaffPassCard
                        key={func.id}
                        funcionario={func}
                        escola={escola}
                        passConfig={staffPassConfig}
                        configSistema={configSistema}
                        atribuicoes={atribuicoesEscola}
                        visualizacao={staffVisualizacao}
                        numeroSequencial={numeroSequencial}
                        dataEmissao={dataEmissao}
                        dataValidade={validadeStaffCalculada.dataValidadeISO}
                        rotuloPeriodoValidade={validadeStaffCalculada.rotuloTarja}
                        anosValidade={staffModoValidade === 'manual' ? undefined : validadeStaffCalculada.anosValidade}
                        nomeDiretorCompleto={nomeDiretorCompleto}
                        tituloDiretorOficial={tituloDiretorOficial}
                        fotoPosicao={staffFotoPosicao}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL CONFIGURADOR DE FORMATO, CORES & ELEMENTOS DO PASSE (DIREÇÃO)       */}
      {/* ========================================================================= */}
      {showConfigModal && (
        <div className="fixed inset-0 bg-gray-900/70 dark:bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto no-print">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-5xl w-full p-5 sm:p-6 shadow-2xl space-y-5 my-6 border border-gray-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center space-x-2">
                  <Palette className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  <span>Personalização de Formato & Cores dos Passes Escolares</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Configure o modelo autêntico da sua instituição, cores institucionais, fundo, disposição na folha e elementos visíveis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 font-bold text-lg cursor-pointer px-2"
              >
                ✕
              </button>
            </div>

            {configSalvaSucesso && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center space-x-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Configuração de formato, cores e elementos validada e gravada com sucesso!</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Coluna 1: Formato, Cores e Seleção de Elementos */}
              <div className="space-y-4 text-xs">
                {/* 1. Formato e Disposição */}
                <div className="p-4 bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 rounded-xl space-y-3">
                  <h4 className="font-black text-gray-900 dark:text-white flex items-center space-x-1.5">
                    <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Formato, Estilo & Disposição em A4</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Modelo de Layout</label>
                      <select
                        value={passConfig.formatoLayout || 'classico_horizontal'}
                        onChange={(e) => {
                          const fmt = e.target.value as ConfiguracaoPassesEscola['formatoLayout'];
                          setPassConfig(prev => ({
                            ...prev,
                            formatoLayout: fmt,
                            orientacao: fmt === 'vertical_cracha' ? 'vertical' : prev.orientacao
                          }));
                        }}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="classico_horizontal">Clássico Oficial MED</option>
                        <option value="moderno_faixa">Moderno com Faixa Lateral</option>
                        <option value="bicolor_institucional">Bicolor Cabeçalho Sólido</option>
                        <option value="vertical_cracha">Crachá Vertical</option>
                        <option value="minimalista_med">Minimalista Limpo</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Orientação do Cartão</label>
                      <select
                        value={passConfig.orientacao}
                        onChange={(e) => setPassConfig(prev => ({ ...prev, orientacao: e.target.value as any }))}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="horizontal">Horizontal (Cartão Padrão)</option>
                        <option value="vertical">Vertical (Crachá Alto)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Passes por Folha A4</label>
                      <select
                        value={passConfig.disposicaoGrade}
                        onChange={(e) => setPassConfig(prev => ({ ...prev, disposicaoGrade: e.target.value as any }))}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="8_por_folha">8 Passes por Folha A4</option>
                        <option value="4_por_folha">4 Passes por Folha A4</option>
                        <option value="individual">Individual (1 por Folha)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Estilo da Tarja</label>
                      <select
                        value={passConfig.estiloTarja}
                        onChange={(e) => setPassConfig(prev => ({ ...prev, estiloTarja: e.target.value as any }))}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="elegante_dourado">Elegante c/ Friso Secundário</option>
                        <option value="gradiente">Gradiente Institucional</option>
                        <option value="solido">Sólido Clássico</option>
                        <option value="minimalista">Minimalista Suave</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Fundo do Cartão</label>
                      <select
                        value={passConfig.tipoFundo || 'solido'}
                        onChange={(e) => setPassConfig(prev => ({ ...prev, tipoFundo: e.target.value as any }))}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="solido">Fundo Liso Uniforme</option>
                        <option value="gradiente_suave">Gradiente Suave da Escola</option>
                        <option value="marca_dagua">Com Marca d'Água do Logótipo</option>
                      </select>
                      {(passConfig.tipoFundo === 'marca_dagua' || escola.usarLogoFundoPasse) && (
                        <div className="mt-2 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-gray-700 dark:text-slate-300 tabular-nums">
                            <span>Opacidade da Marca d'Água</span>
                            <span className="text-blue-700 dark:text-blue-400">
                              {Math.max(0, Math.min(100, Number(passConfig.opacidadeMarcaDagua ?? 12)))}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={Math.max(0, Math.min(100, Number(passConfig.opacidadeMarcaDagua ?? 12)))}
                            onChange={(e) =>
                              setPassConfig(prev => ({ ...prev, opacidadeMarcaDagua: Number(e.target.value) }))
                            }
                            className="w-full accent-blue-600 cursor-pointer h-1.5"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Tamanho & Posição da Foto</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={passConfig.tamanhoFoto || 'padrao'}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, tamanhoFoto: e.target.value as any }))}
                          className="p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        >
                          <option value="padrao">Foto Padrão</option>
                          <option value="grande">Foto Grande</option>
                          <option value="maximo">Foto Máxima</option>
                        </select>
                        <select
                          value={fotoPosicao}
                          onChange={(e) => setFotoPosicao(e.target.value as any)}
                          className="p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        >
                          <option value="esquerda">À Esquerda</option>
                          <option value="direita">À Direita</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Cores Autênticas da Escola */}
                <div className="p-4 bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 rounded-xl space-y-3">
                  <h4 className="font-black text-gray-900 dark:text-white flex items-center space-x-1.5">
                    <Palette className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span>Cores Autênticas da Instituição</span>
                  </h4>

                  {/* Paletas Rápidas */}
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1.5">Paletas Institucionais:</label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { nome: 'Azul Real', prim: '#1e3a8a', sec: '#d97706', fundo: '#ffffff', txt: '#ffffff', txtCorpo: '#111827' },
                        { nome: 'Verde Esperança', prim: '#065f46', sec: '#f59e0b', fundo: '#ffffff', txt: '#ffffff', txtCorpo: '#064e3b' },
                        { nome: 'Bordô Académico', prim: '#881337', sec: '#d97706', fundo: '#fffafb', txt: '#ffffff', txtCorpo: '#1f2937' },
                        { nome: 'Dourado Imperial', prim: '#78350f', sec: '#f59e0b', fundo: '#fffdf7', txt: '#ffffff', txtCorpo: '#292524' },
                        { nome: 'Grafite Executivo', prim: '#0f172a', sec: '#0284c7', fundo: '#f8fafc', txt: '#ffffff', txtCorpo: '#0f172a' },
                        { nome: 'Angola Rubro-Ouro', prim: '#991b1b', sec: '#eab308', fundo: '#ffffff', txt: '#ffffff', txtCorpo: '#111827' }
                      ].map(paleta => (
                        <button
                          key={paleta.nome}
                          type="button"
                          onClick={() => setPassConfig(prev => ({
                            ...prev,
                            corPrimaria: paleta.prim,
                            corSecundaria: paleta.sec,
                            corFundoFrente: paleta.fundo,
                            corTexto: paleta.txt,
                            corTextoSecundario: paleta.txtCorpo,
                            corBorda: paleta.prim
                          }))}
                          className="px-2 py-1 rounded-lg border border-gray-300 dark:border-slate-700 text-[11px] font-bold flex items-center space-x-1.5 hover:shadow-2xs transition-all cursor-pointer bg-white dark:bg-slate-900 text-gray-800 dark:text-slate-200"
                        >
                          <span className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: paleta.prim }} />
                          <span className="h-2.5 w-2.5 rounded-full border border-black/10" style={{ backgroundColor: paleta.sec }} />
                          <span>{paleta.nome}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 dark:text-slate-300 mb-1">Cor Primária</label>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="color"
                          value={passConfig.corPrimaria}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corPrimaria: e.target.value, corBorda: e.target.value }))}
                          className="h-7 w-9 border border-gray-300 dark:border-slate-700 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={passConfig.corPrimaria}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corPrimaria: e.target.value }))}
                          className="w-full p-1 border border-gray-300 dark:border-slate-700 rounded font-mono text-[11px] bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 dark:text-slate-300 mb-1">Cor Secundária</label>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="color"
                          value={passConfig.corSecundaria}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corSecundaria: e.target.value }))}
                          className="h-7 w-9 border border-gray-300 dark:border-slate-700 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={passConfig.corSecundaria}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corSecundaria: e.target.value }))}
                          className="w-full p-1 border border-gray-300 dark:border-slate-700 rounded font-mono text-[11px] bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 dark:text-slate-300 mb-1">Fundo da Frente</label>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="color"
                          value={passConfig.corFundoFrente || '#ffffff'}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corFundoFrente: e.target.value }))}
                          className="h-7 w-9 border border-gray-300 dark:border-slate-700 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={passConfig.corFundoFrente || '#ffffff'}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corFundoFrente: e.target.value }))}
                          className="w-full p-1 border border-gray-300 dark:border-slate-700 rounded font-mono text-[11px] bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 dark:text-slate-300 mb-1">Texto da Tarja</label>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="color"
                          value={passConfig.corTexto || '#ffffff'}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corTexto: e.target.value }))}
                          className="h-7 w-9 border border-gray-300 dark:border-slate-700 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={passConfig.corTexto || '#ffffff'}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corTexto: e.target.value }))}
                          className="w-full p-1 border border-gray-300 dark:border-slate-700 rounded font-mono text-[11px] bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 dark:text-slate-300 mb-1">Texto do Cartão</label>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="color"
                          value={passConfig.corTextoSecundario || '#111827'}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corTextoSecundario: e.target.value }))}
                          className="h-7 w-9 border border-gray-300 dark:border-slate-700 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={passConfig.corTextoSecundario || '#111827'}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corTextoSecundario: e.target.value }))}
                          className="w-full p-1 border border-gray-300 dark:border-slate-700 rounded font-mono text-[11px] bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 dark:text-slate-300 mb-1">Cor da Borda</label>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="color"
                          value={passConfig.corBorda || passConfig.corPrimaria}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corBorda: e.target.value }))}
                          className="h-7 w-9 border border-gray-300 dark:border-slate-700 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={passConfig.corBorda || passConfig.corPrimaria}
                          onChange={(e) => setPassConfig(prev => ({ ...prev, corBorda: e.target.value }))}
                          className="w-full p-1 border border-gray-300 dark:border-slate-700 rounded font-mono text-[11px] bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Upload e Ajuste da Assinatura do Diretor Geral */}
                  {(() => {
                    const logoNorm = (escola.logotipoUrl || (escola as { logotipo?: string }).logotipo || '').trim();
                    const sigBruta = passConfig.assinaturaDiretorUrl === undefined ? (escola.assinaturaDiretorUrl || '') : passConfig.assinaturaDiretorUrl;
                    const sigTrim = (sigBruta || '').trim();
                    const sigPreview = sigTrim && sigTrim !== logoNorm && sigTrim !== '__idb_media__' && sigTrim !== '[CHUNKED]' ? sigTrim : '';
                    const alturaVal = passConfig.assinaturaAlturaPx ?? 32;
                    const larguraVal = passConfig.assinaturaLarguraPx ?? 96;
                    const offsetYVal = passConfig.assinaturaOffsetYPx ?? 0;

                    return (
                      <div className="pt-2 border-t border-gray-200 dark:border-slate-700 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-bold text-gray-800 dark:text-slate-200">
                            Assinatura Digital do Director Geral
                          </label>
                          <label className="flex items-center space-x-1.5 text-[11px] text-gray-700 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={passConfig.chancelaDigitalAtiva !== false}
                              onChange={(e) => setPassConfig(prev => ({ ...prev, chancelaDigitalAtiva: e.target.checked }))}
                              className="rounded text-blue-600"
                            />
                            <span>Assinatura activa</span>
                          </label>
                        </div>
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          Carregue apenas a rubrica/assinatura (recomendado PNG com fundo transparente). O logotipo da escola nunca é usado neste campo.
                        </p>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="cursor-pointer px-3 py-1.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors">
                            <Upload className="h-3.5 w-3.5" />
                            <span>{sigPreview ? 'Substituir Assinatura' : 'Carregar Assinatura'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const res = await processarAssinaturaUpload(file, 480);
                                  if (res.sucesso && res.dataUrl) {
                                    setPassConfig(prev => ({ ...prev, assinaturaDiretorUrl: res.dataUrl }));
                                  }
                                }
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {sigPreview && (
                            <button
                              type="button"
                              onClick={() => setPassConfig(prev => ({ ...prev, assinaturaDiretorUrl: '' }))}
                              className="px-2.5 py-1.5 text-[11px] text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-100 font-bold cursor-pointer"
                            >
                              Remover
                            </button>
                          )}
                        </div>

                        {sigPreview && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg p-3">
                            <div className="space-y-2">
                              <div>
                                <div className="flex justify-between text-[10px] font-bold text-gray-700 dark:text-slate-300">
                                  <span>Altura</span>
                                  <span>{alturaVal}px</span>
                                </div>
                                <input
                                  type="range"
                                  min={14}
                                  max={72}
                                  value={alturaVal}
                                  onChange={(e) => setPassConfig(prev => ({ ...prev, assinaturaAlturaPx: Number(e.target.value) }))}
                                  className="w-full accent-blue-600 cursor-pointer"
                                />
                              </div>
                              <div>
                                <div className="flex justify-between text-[10px] font-bold text-gray-700 dark:text-slate-300">
                                  <span>Comprimento (Largura)</span>
                                  <span>{larguraVal}px</span>
                                </div>
                                <input
                                  type="range"
                                  min={40}
                                  max={180}
                                  value={larguraVal}
                                  onChange={(e) => setPassConfig(prev => ({ ...prev, assinaturaLarguraPx: Number(e.target.value) }))}
                                  className="w-full accent-blue-600 cursor-pointer"
                                />
                              </div>
                              <div>
                                <div className="flex justify-between text-[10px] font-bold text-gray-700 dark:text-slate-300">
                                  <span>Posição Vertical</span>
                                  <span>{offsetYVal}px</span>
                                </div>
                                <input
                                  type="range"
                                  min={-24}
                                  max={20}
                                  value={offsetYVal}
                                  onChange={(e) => setPassConfig(prev => ({ ...prev, assinaturaOffsetYPx: Number(e.target.value) }))}
                                  className="w-full accent-blue-600 cursor-pointer"
                                />
                              </div>
                            </div>
                            <div className="flex flex-col items-center justify-center rounded border border-dashed border-gray-300 dark:border-slate-600 bg-slate-50/80 p-3 min-h-[96px]">
                              <div className="relative flex flex-col items-center justify-center w-full">
                                <span className="text-[9px] font-bold text-gray-800 relative z-0">O Director</span>
                                <div className="w-28 border-b border-gray-700 mt-5 relative z-0" />
                                <img
                                  src={sigPreview}
                                  alt="Pré-visualização Assinatura"
                                  style={{
                                    height: `${alturaVal}px`,
                                    maxWidth: `${larguraVal}px`,
                                    width: 'auto',
                                    transform: `translate(-50%, calc(-50% + ${offsetYVal}px))`
                                  }}
                                  className="pointer-events-none absolute left-1/2 top-1/2 object-contain z-10 mix-blend-multiply"
                                />
                              </div>
                              <span className="text-[9px] text-gray-500 mt-2">Pré-visualização no passe</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* 3. Seleção de Informações a Incluir */}
                <div className="p-4 bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 rounded-xl space-y-2.5">
                  <h4 className="font-black text-gray-900 dark:text-white flex items-center space-x-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Informações a Incluir no Passe Escolar</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 max-h-48 overflow-y-auto custom-scrollbar">
                    {passConfig.elementos.map(elem => (
                      <label
                        key={elem.id}
                        className={`flex items-center space-x-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                          elem.ativo
                            ? 'bg-blue-50/70 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-950 dark:text-blue-200 font-bold'
                            : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700 text-gray-500 dark:text-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={elem.ativo}
                          onChange={() => toggleElemento(elem.chave)}
                          className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                        <span className="text-[11px] truncate">{elem.rotulo}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Coluna 2: Pré-visualização em Tempo Real + Normas do Verso */}
              <div className="space-y-4">
                <div className="border border-gray-200 dark:border-slate-700 rounded-xl p-4 bg-slate-100 dark:bg-slate-950 flex flex-col items-center justify-center space-y-3">
                  <div className="w-full flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-black uppercase text-gray-700 dark:text-slate-200 tracking-wider">
                        Pré-Visualização em Tempo Real
                      </span>
                      <p className="text-[10px] text-gray-500 dark:text-slate-400">
                        Modelo: {passConfig.formatoLayout || 'classico_horizontal'} • Cores exactas na impressão
                      </p>
                    </div>
                    <div className="flex bg-white dark:bg-slate-800 p-0.5 rounded-lg border border-gray-300 dark:border-slate-700 text-[10px] font-bold">
                      {(['frente', 'verso', 'ambos'] as const).map(face => (
                        <button
                          key={face}
                          type="button"
                          onClick={() => setPreviewFaceModal(face)}
                          className={`px-2 py-1 rounded-md capitalize cursor-pointer ${
                            previewFaceModal === face
                              ? 'bg-blue-600 text-white'
                              : 'text-gray-600 dark:text-slate-300'
                          }`}
                        >
                          {face}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={passConfig.orientacao === 'vertical' || passConfig.formatoLayout === 'vertical_cracha' ? 'w-[260px]' : 'w-[340px]'}>
                    <SchoolPassCard
                      aluno={alunoExemplo}
                      turma={turmaExemplo}
                      escola={{ ...escola, usarLogoFundoPasse: passConfig.tipoFundo === 'marca_dagua' }}
                      passConfig={passConfig}
                      configSistema={configSistema}
                      visualizacao={previewFaceModal}
                      numeroSequencial={mapaNumeroSequencial.get(alunoExemplo.id) || 1}
                      dataEmissao={dataEmissao}
                      dataValidade={dataValidade}
                      nomeDiretorCompleto={nomeDiretorCompleto}
                      tituloDiretorOficial={tituloDiretorOficial}
                      fotoPosicao={fotoPosicao}
                    />
                  </div>
                </div>

                {/* Normas do Verso */}
                <div className="p-4 bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 rounded-xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="font-black text-gray-900 dark:text-white">Normas do Verso do Cartão</h4>
                    <label className="flex items-center space-x-1.5 text-[11px] font-bold text-gray-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={passConfig.mostrarVerso !== false}
                        onChange={(e) => setPassConfig(prev => ({ ...prev, mostrarVerso: e.target.checked }))}
                        className="rounded text-blue-600"
                      />
                      <span>Incluir Verso</span>
                    </label>
                  </div>

                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {(passConfig.regrasVerso || []).map((regra, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={regra}
                          onChange={(e) => {
                            const copia = [...(passConfig.regrasVerso || [])];
                            copia[idx] = e.target.value;
                            setPassConfig(prev => ({ ...prev, regrasVerso: copia }));
                          }}
                          className="flex-1 p-1.5 text-[11px] border border-gray-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const copia = (passConfig.regrasVerso || []).filter((_, i) => i !== idx);
                            setPassConfig(prev => ({ ...prev, regrasVerso: copia }));
                          }}
                          className="px-2 py-1 text-[10px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={novaRegraVerso}
                      onChange={(e) => setNovaRegraVerso(e.target.value)}
                      placeholder="Adicionar norma para o verso do passe..."
                      className="flex-1 p-1.5 text-[11px] border border-gray-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!novaRegraVerso.trim()) return;
                        setPassConfig(prev => ({
                          ...prev,
                          regrasVerso: [...(prev.regrasVerso || []), novaRegraVerso.trim()]
                        }));
                        setNovaRegraVerso('');
                      }}
                      className="px-3 py-1.5 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-xl text-xs text-blue-900 dark:text-blue-200">
                  <strong>Validação Institucional:</strong> Ao salvar, todas as cores, o modelo visual e a disposição escolhidos aplicam-se automaticamente aos passes desta escola e à central de impressão.
                </div>
              </div>
            </div>

            {/* Rodapé do Modal */}
            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-gray-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="px-4 py-2 border border-gray-300 dark:border-slate-700 rounded-xl text-gray-700 dark:text-slate-200 font-bold text-xs hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarConfiguracao}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>Validar e Salvar Configuração Oficial</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL CONFIGURADOR DE PASSES DOS FUNCIONÁRIOS (CAMPOS, CORES & 1-5 ANOS)  */}
      {/* ========================================================================= */}
      {showStaffConfigModal && (
        <div className="fixed inset-0 bg-gray-900/70 dark:bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto no-print">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-5xl w-full p-5 sm:p-6 shadow-2xl space-y-5 my-6 border border-gray-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center space-x-2">
                  <Palette className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  <span>Configuração do Passe de Funcionários (Formato, Campos & 1–5 Anos)</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Escolha o modelo visual, cores, validade de 1 a 5 anos (letivos ou civis) e quais informações aparecem no passe dos funcionários.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStaffConfigModal(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 font-bold text-lg cursor-pointer px-2"
              >
                ✕
              </button>
            </div>

            {staffConfigSalvaSucesso && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center space-x-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Configuração dos passes de funcionários gravada e sincronizada com sucesso!</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Coluna 1: Formato, Validade 1-5 Anos, Cores e Campos */}
              <div className="space-y-4 text-xs">
                {/* 1. Formato, Disposição & Validade Plurianual */}
                <div className="p-4 bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 rounded-xl space-y-3">
                  <h4 className="font-black text-gray-900 dark:text-white flex items-center space-x-1.5">
                    <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Formato, Disposição A4 & Validade (1 a 5 Anos)</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Modelo de Layout</label>
                      <select
                        value={staffPassConfig.formatoLayout || 'classico_horizontal'}
                        onChange={(e) => {
                          const fmt = e.target.value as ConfiguracaoPassesFuncionariosEscola['formatoLayout'];
                          setStaffPassConfig(prev => ({
                            ...prev,
                            formatoLayout: fmt,
                            orientacao: fmt === 'vertical_cracha' ? 'vertical' : prev.orientacao
                          }));
                        }}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="classico_horizontal">Clássico Oficial MED</option>
                        <option value="moderno_faixa">Moderno com Faixa Lateral</option>
                        <option value="bicolor_institucional">Bicolor Cabeçalho Sólido</option>
                        <option value="vertical_cracha">Crachá Vertical</option>
                        <option value="minimalista_med">Minimalista Limpo</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Orientação do Cartão</label>
                      <select
                        value={staffPassConfig.orientacao}
                        onChange={(e) => setStaffPassConfig(prev => ({ ...prev, orientacao: e.target.value as any }))}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="horizontal">Horizontal (Cartão Padrão)</option>
                        <option value="vertical">Vertical (Crachá Alto)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Passes por Folha A4</label>
                      <select
                        value={staffPassConfig.disposicaoGrade}
                        onChange={(e) => setStaffPassConfig(prev => ({ ...prev, disposicaoGrade: e.target.value as any }))}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="8_por_folha">8 Passes por Folha A4</option>
                        <option value="4_por_folha">4 Passes por Folha A4</option>
                        <option value="individual">Individual (1 por Folha)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Estilo da Tarja</label>
                      <select
                        value={staffPassConfig.estiloTarja}
                        onChange={(e) => setStaffPassConfig(prev => ({ ...prev, estiloTarja: e.target.value as any }))}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="elegante_dourado">Elegante c/ Friso Secundário</option>
                        <option value="gradiente">Gradiente Institucional</option>
                        <option value="solido">Sólido Clássico</option>
                        <option value="minimalista">Minimalista Suave</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Fundo do Cartão</label>
                      <select
                        value={staffPassConfig.tipoFundo || 'solido'}
                        onChange={(e) => setStaffPassConfig(prev => ({ ...prev, tipoFundo: e.target.value as any }))}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="solido">Fundo Liso Uniforme</option>
                        <option value="gradiente_suave">Gradiente Suave da Escola</option>
                        <option value="marca_dagua">Com Marca d'Água do Logótipo</option>
                      </select>
                      {(staffPassConfig.tipoFundo === 'marca_dagua' || escola.usarLogoFundoPasse) && (
                        <div className="mt-2 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-gray-700 dark:text-slate-300 tabular-nums">
                            <span>Opacidade da Marca d'Água</span>
                            <span className="text-blue-700 dark:text-blue-400">
                              {Math.max(0, Math.min(100, Number(staffPassConfig.opacidadeMarcaDagua ?? 12)))}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={Math.max(0, Math.min(100, Number(staffPassConfig.opacidadeMarcaDagua ?? 12)))}
                            onChange={(e) =>
                              setStaffPassConfig(prev => ({ ...prev, opacidadeMarcaDagua: Number(e.target.value) }))
                            }
                            className="w-full accent-blue-600 cursor-pointer h-1.5"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Tamanho & Posição da Foto</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={staffPassConfig.tamanhoFoto || 'padrao'}
                          onChange={(e) => setStaffPassConfig(prev => ({ ...prev, tamanhoFoto: e.target.value as any }))}
                          className="p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        >
                          <option value="padrao">Foto Padrão</option>
                          <option value="grande">Foto Grande</option>
                          <option value="maximo">Foto Máxima</option>
                        </select>
                        <select
                          value={staffFotoPosicao}
                          onChange={(e) => setStaffFotoPosicao(e.target.value as any)}
                          className="p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        >
                          <option value="esquerda">À Esquerda</option>
                          <option value="direita">À Direita</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Validade Padrão (1 a 5 Anos)</label>
                      <select
                        value={staffValidadeAnos}
                        onChange={(e) => setStaffValidadeAnos(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 tabular-nums"
                      >
                        <option value={1}>1 Ano / Ano Letivo</option>
                        <option value={2}>2 Anos / Anos Letivos</option>
                        <option value={3}>3 Anos / Anos Letivos</option>
                        <option value={4}>4 Anos / Anos Letivos</option>
                        <option value={5}>5 Anos / Anos Letivos</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1">Modo de Contagem</label>
                      <select
                        value={staffModoValidade}
                        onChange={(e) => setStaffModoValidade(e.target.value as ModoValidadePasseFuncionario)}
                        className="w-full p-2 border border-gray-300 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                      >
                        <option value="anos_letivos">Anos Letivos Oficiais</option>
                        <option value="anos_civis">Anos Civis (Calendário)</option>
                        <option value="manual">Data Definida Manualmente</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 2. Cores Autênticas da Escola */}
                <div className="p-4 bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 rounded-xl space-y-3">
                  <h4 className="font-black text-gray-900 dark:text-white flex items-center space-x-1.5">
                    <Palette className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span>Cores & Assinatura Institucional</span>
                  </h4>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 dark:text-slate-300 mb-1.5">Paletas Institucionais:</label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { nome: 'Grafite Executivo', prim: '#0f172a', sec: '#d97706', fundo: '#ffffff', txt: '#ffffff', txtCorpo: '#0f172a' },
                        { nome: 'Azul Real', prim: '#1e3a8a', sec: '#d97706', fundo: '#ffffff', txt: '#ffffff', txtCorpo: '#111827' },
                        { nome: 'Verde Esperança', prim: '#065f46', sec: '#f59e0b', fundo: '#ffffff', txt: '#ffffff', txtCorpo: '#064e3b' },
                        { nome: 'Bordô Académico', prim: '#881337', sec: '#d97706', fundo: '#fffafb', txt: '#ffffff', txtCorpo: '#1f2937' },
                        { nome: 'Dourado Imperial', prim: '#78350f', sec: '#f59e0b', fundo: '#fffdf7', txt: '#ffffff', txtCorpo: '#292524' }
                      ].map(paleta => (
                        <button
                          key={paleta.nome}
                          type="button"
                          onClick={() => setStaffPassConfig(prev => ({
                            ...prev,
                            corPrimaria: paleta.prim,
                            corSecundaria: paleta.sec,
                            corFundoFrente: paleta.fundo,
                            corTexto: paleta.txt,
                            corTextoSecundario: paleta.txtCorpo,
                            corBorda: paleta.prim
                          }))}
                          className="px-2 py-1 rounded-lg border border-gray-300 dark:border-slate-700 text-[11px] font-bold flex items-center space-x-1.5 hover:shadow-2xs transition-all cursor-pointer bg-white dark:bg-slate-900 text-gray-800 dark:text-slate-200"
                        >
                          <span className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: paleta.prim }} />
                          <span className="h-2.5 w-2.5 rounded-full border border-black/10" style={{ backgroundColor: paleta.sec }} />
                          <span>{paleta.nome}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 dark:text-slate-300 mb-1">Cor Primária</label>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="color"
                          value={staffPassConfig.corPrimaria}
                          onChange={(e) => setStaffPassConfig(prev => ({ ...prev, corPrimaria: e.target.value, corBorda: e.target.value }))}
                          className="h-7 w-9 border border-gray-300 dark:border-slate-700 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={staffPassConfig.corPrimaria}
                          onChange={(e) => setStaffPassConfig(prev => ({ ...prev, corPrimaria: e.target.value }))}
                          className="w-full p-1 border border-gray-300 dark:border-slate-700 rounded font-mono text-[11px] bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 dark:text-slate-300 mb-1">Cor Secundária</label>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="color"
                          value={staffPassConfig.corSecundaria}
                          onChange={(e) => setStaffPassConfig(prev => ({ ...prev, corSecundaria: e.target.value }))}
                          className="h-7 w-9 border border-gray-300 dark:border-slate-700 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={staffPassConfig.corSecundaria}
                          onChange={(e) => setStaffPassConfig(prev => ({ ...prev, corSecundaria: e.target.value }))}
                          className="w-full p-1 border border-gray-300 dark:border-slate-700 rounded font-mono text-[11px] bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 dark:text-slate-300 mb-1">Fundo da Frente</label>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="color"
                          value={staffPassConfig.corFundoFrente || '#ffffff'}
                          onChange={(e) => setStaffPassConfig(prev => ({ ...prev, corFundoFrente: e.target.value }))}
                          className="h-7 w-9 border border-gray-300 dark:border-slate-700 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={staffPassConfig.corFundoFrente || '#ffffff'}
                          onChange={(e) => setStaffPassConfig(prev => ({ ...prev, corFundoFrente: e.target.value }))}
                          className="w-full p-1 border border-gray-300 dark:border-slate-700 rounded font-mono text-[11px] bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Assinatura Digitalizada */}
                  {(() => {
                    const logoNorm = (escola.logotipoUrl || (escola as { logotipo?: string }).logotipo || '').trim();
                    const sigBruta = staffPassConfig.assinaturaDiretorUrl === undefined ? (escola.assinaturaDiretorUrl || '') : staffPassConfig.assinaturaDiretorUrl;
                    const sigTrim = (sigBruta || '').trim();
                    const sigPreview = sigTrim && sigTrim !== logoNorm && sigTrim !== '__idb_media__' && sigTrim !== '[CHUNKED]' ? sigTrim : '';
                    const alturaVal = staffPassConfig.assinaturaAlturaPx ?? 32;
                    const larguraVal = staffPassConfig.assinaturaLarguraPx ?? 96;
                    const offsetYVal = staffPassConfig.assinaturaOffsetYPx ?? 0;

                    return (
                      <div className="pt-2 border-t border-gray-200 dark:border-slate-700 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-bold text-gray-800 dark:text-slate-200">
                            Assinatura Digital do Director Geral
                          </label>
                          <label className="flex items-center space-x-1.5 text-[11px] text-gray-700 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={staffPassConfig.chancelaDigitalAtiva !== false}
                              onChange={(e) => setStaffPassConfig(prev => ({ ...prev, chancelaDigitalAtiva: e.target.checked }))}
                              className="rounded text-blue-600"
                            />
                            <span>Assinatura activa</span>
                          </label>
                        </div>
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          Carregue apenas a rubrica/assinatura (recomendado PNG transparente). O logotipo da escola nunca é usado neste campo.
                        </p>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="cursor-pointer px-3 py-1.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors">
                            <Upload className="h-3.5 w-3.5" />
                            <span>{sigPreview ? 'Substituir Assinatura' : 'Carregar Assinatura'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const res = await processarAssinaturaUpload(file, 480);
                                  if (res.sucesso && res.dataUrl) {
                                    setStaffPassConfig(prev => ({ ...prev, assinaturaDiretorUrl: res.dataUrl }));
                                  }
                                }
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {sigPreview && (
                            <button
                              type="button"
                              onClick={() => setStaffPassConfig(prev => ({ ...prev, assinaturaDiretorUrl: '' }))}
                              className="px-2.5 py-1.5 text-[11px] text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-100 font-bold cursor-pointer"
                            >
                              Remover
                            </button>
                          )}
                        </div>

                        {sigPreview && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg p-3">
                            <div className="space-y-2">
                              <div>
                                <div className="flex justify-between text-[10px] font-bold text-gray-700 dark:text-slate-300">
                                  <span>Altura</span>
                                  <span>{alturaVal}px</span>
                                </div>
                                <input
                                  type="range"
                                  min={14}
                                  max={72}
                                  value={alturaVal}
                                  onChange={(e) => setStaffPassConfig(prev => ({ ...prev, assinaturaAlturaPx: Number(e.target.value) }))}
                                  className="w-full accent-blue-600 cursor-pointer"
                                />
                              </div>
                              <div>
                                <div className="flex justify-between text-[10px] font-bold text-gray-700 dark:text-slate-300">
                                  <span>Comprimento (Largura)</span>
                                  <span>{larguraVal}px</span>
                                </div>
                                <input
                                  type="range"
                                  min={40}
                                  max={180}
                                  value={larguraVal}
                                  onChange={(e) => setStaffPassConfig(prev => ({ ...prev, assinaturaLarguraPx: Number(e.target.value) }))}
                                  className="w-full accent-blue-600 cursor-pointer"
                                />
                              </div>
                              <div>
                                <div className="flex justify-between text-[10px] font-bold text-gray-700 dark:text-slate-300">
                                  <span>Posição Vertical</span>
                                  <span>{offsetYVal}px</span>
                                </div>
                                <input
                                  type="range"
                                  min={-24}
                                  max={20}
                                  value={offsetYVal}
                                  onChange={(e) => setStaffPassConfig(prev => ({ ...prev, assinaturaOffsetYPx: Number(e.target.value) }))}
                                  className="w-full accent-blue-600 cursor-pointer"
                                />
                              </div>
                            </div>
                            <div className="flex flex-col items-center justify-center rounded border border-dashed border-gray-300 dark:border-slate-600 bg-slate-50/80 p-3 min-h-[96px]">
                              <div className="relative flex flex-col items-center justify-center w-full">
                                <span className="text-[9px] font-bold text-gray-800 relative z-0">O Director</span>
                                <div className="w-28 border-b border-gray-700 mt-5 relative z-0" />
                                <img
                                  src={sigPreview}
                                  alt="Pré-visualização Assinatura"
                                  style={{
                                    height: `${alturaVal}px`,
                                    maxWidth: `${larguraVal}px`,
                                    width: 'auto',
                                    transform: `translate(-50%, calc(-50% + ${offsetYVal}px))`
                                  }}
                                  className="pointer-events-none absolute left-1/2 top-1/2 object-contain z-10 mix-blend-multiply"
                                />
                              </div>
                              <span className="text-[9px] text-gray-500 mt-2">Pré-visualização no passe</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* 3. Seleção de Informações a Incluir no Passe do Funcionário */}
                <div className="p-4 bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 rounded-xl space-y-2.5">
                  <h4 className="font-black text-gray-900 dark:text-white flex items-center space-x-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Informações a Incluir no Passe do Funcionário</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 max-h-52 overflow-y-auto custom-scrollbar">
                    {staffPassConfig.elementos.map(elem => (
                      <label
                        key={elem.id}
                        className={`flex items-center space-x-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                          elem.ativo
                            ? 'bg-blue-50/70 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-950 dark:text-blue-200 font-bold'
                            : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700 text-gray-500 dark:text-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={elem.ativo}
                          onChange={() => toggleStaffElemento(elem.chave)}
                          className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                        />
                        <span className="text-[11px] truncate">{elem.rotulo}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Coluna 2: Pré-visualização em Tempo Real + Normas do Verso */}
              <div className="space-y-4">
                <div className="border border-gray-200 dark:border-slate-700 rounded-xl p-4 bg-slate-100 dark:bg-slate-950 flex flex-col items-center justify-center space-y-3">
                  <div className="w-full flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-black uppercase text-gray-700 dark:text-slate-200 tracking-wider">
                        Pré-Visualização em Tempo Real
                      </span>
                      <p className="text-[10px] text-gray-500 dark:text-slate-400">
                        {validadeStaffCalculada.rotuloResumo}
                      </p>
                    </div>
                    <div className="flex bg-white dark:bg-slate-800 p-0.5 rounded-lg border border-gray-300 dark:border-slate-700 text-[10px] font-bold">
                      {(['frente', 'verso', 'ambos'] as const).map(face => (
                        <button
                          key={face}
                          type="button"
                          onClick={() => setPreviewStaffFaceModal(face)}
                          className={`px-2 py-1 rounded-md capitalize cursor-pointer ${
                            previewStaffFaceModal === face
                              ? 'bg-blue-600 text-white'
                              : 'text-gray-600 dark:text-slate-300'
                          }`}
                        >
                          {face}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={staffPassConfig.orientacao === 'vertical' || staffPassConfig.formatoLayout === 'vertical_cracha' ? 'w-[260px]' : 'w-[340px]'}>
                    <StaffPassCard
                      funcionario={funcionarioExemplo}
                      escola={{ ...escola, usarLogoFundoPasse: staffPassConfig.tipoFundo === 'marca_dagua' }}
                      passConfig={staffPassConfig}
                      configSistema={configSistema}
                      atribuicoes={atribuicoesEscola}
                      visualizacao={previewStaffFaceModal}
                      numeroSequencial={1}
                      dataEmissao={dataEmissao}
                      dataValidade={validadeStaffCalculada.dataValidadeISO}
                      rotuloPeriodoValidade={validadeStaffCalculada.rotuloTarja}
                      anosValidade={staffModoValidade === 'manual' ? undefined : validadeStaffCalculada.anosValidade}
                      nomeDiretorCompleto={nomeDiretorCompleto}
                      tituloDiretorOficial={tituloDiretorOficial}
                      fotoPosicao={staffFotoPosicao}
                    />
                  </div>
                </div>

                {/* Normas do Verso */}
                <div className="p-4 bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 rounded-xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="font-black text-gray-900 dark:text-white">Normas do Verso do Cartão Funcional</h4>
                    <label className="flex items-center space-x-1.5 text-[11px] font-bold text-gray-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={staffPassConfig.mostrarVerso !== false}
                        onChange={(e) => setStaffPassConfig(prev => ({ ...prev, mostrarVerso: e.target.checked }))}
                        className="rounded text-blue-600"
                      />
                      <span>Incluir Verso</span>
                    </label>
                  </div>

                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {(staffPassConfig.regrasVerso || []).map((regra, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={regra}
                          onChange={(e) => {
                            const copia = [...(staffPassConfig.regrasVerso || [])];
                            copia[idx] = e.target.value;
                            setStaffPassConfig(prev => ({ ...prev, regrasVerso: copia }));
                          }}
                          className="flex-1 p-1.5 text-[11px] border border-gray-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const copia = (staffPassConfig.regrasVerso || []).filter((_, i) => i !== idx);
                            setStaffPassConfig(prev => ({ ...prev, regrasVerso: copia }));
                          }}
                          className="px-2 py-1 text-[10px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={novaStaffRegraVerso}
                      onChange={(e) => setNovaStaffRegraVerso(e.target.value)}
                      placeholder="Adicionar norma para o verso funcional..."
                      className="flex-1 p-1.5 text-[11px] border border-gray-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!novaStaffRegraVerso.trim()) return;
                        setStaffPassConfig(prev => ({
                          ...prev,
                          regrasVerso: [...(prev.regrasVerso || []), novaStaffRegraVerso.trim()]
                        }));
                        setNovaStaffRegraVerso('');
                      }}
                      className="px-3 py-1.5 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-xl text-xs text-blue-900 dark:text-blue-200">
                  <strong>Validação Institucional:</strong> Ao salvar, todas as informações selecionadas, validade de 1 a 5 anos e layout passam a vigorar nos passes de funcionários desta escola.
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-gray-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowStaffConfigModal(false)}
                className="px-4 py-2 border border-gray-300 dark:border-slate-700 rounded-xl text-gray-700 dark:text-slate-200 font-bold text-xs hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarStaffConfiguracao}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>Validar e Salvar Passe de Funcionários</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
