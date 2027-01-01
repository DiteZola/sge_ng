import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  RotateCw,
  RotateCcw,
  RefreshCw,
  Plus,
  Trash2,
  FileCheck2,
  ShieldCheck,
  Sparkles,
  ScanLine,
  ChevronDown,
  ChevronUp,
  Layers,
  Lock,
  Files,
  Maximize2,
  Minimize2,
  RectangleHorizontal,
  RectangleVertical,
  UserPlus,
  Link2
} from 'lucide-react';
import {
  Aluno,
  Disciplina,
  Escola,
  Funcionario,
  NotaTrimestralConsolidada,
  Turma
} from '../types';
import { dbService } from '../services/storage';
import {
  calcularNotaTrimestralDinamica,
  calcularMediaFinal3Trimestre,
  isClasseFinal,
  obterInformacaoEscala
} from '../services/macEngine';
import {
  CURSOS_SEGUNDO_CICLO,
  TODAS_CLASSES_OFICIAIS_MED,
  formatarCicloPorClasse,
  getNivelEnsinoPorClasse,
  isSegundoCiclo,
  normalizarClasse
} from '../services/academicHierarchyService';
import {
  MatchStatusAlunoOcr,
  ModoInsercaoOcr,
  OcrRespostaFolha,
  compararAlunoComEscola,
  criarAlunoPreCadastroPadraoOcr,
  mesclarDadosAlunoOcr,
  mesclarFolhasOcr,
  mesclarNotaConsolidadaOcr,
  normalizarNomeComparacao,
  parseNotaInput,
  similaridadeNomes
} from '../utils/pautaOcrMerge';

interface OcrFolhaCapturada {
  id: string;
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64: string;
  rotacao: number;
  status: 'pendente' | 'lendo' | 'lida' | 'erro';
  erro?: string;
  resultado?: OcrRespostaFolha;
  alunosCount?: number;
}

interface OcrNotaDisciplinaCell {
  mac: string;
  npp: string;
  npt: string;
  mt: string;
  exame: string;
  mf: string;
}

interface OcrDisciplinaColuna {
  key: string;
  nomeDetectado: string;
  disciplinaIdDestino: string; // id existente, '__NOVA__', ou '__IGNORAR__'
}

interface OcrAlunoRow {
  tempId: string;
  selecionado: boolean;
  numero: number;
  nomeCompleto: string;
  genero: 'M' | 'F' | '';
  numeroProcesso: string;
  numeroBI: string;
  mac: string;
  npp: string;
  npt: string;
  mt: string;
  exame: string;
  mf: string;
  observacao: string;
  confiancaLinha: 'alta' | 'media' | 'baixa';
  folhasOrigem: number[];
  matchedAlunoId?: string;
  matchStatus?: MatchStatusAlunoOcr;
  matchScore?: number;
  matchCriterio?: 'bi' | 'processo' | 'nome' | 'manual';
  sugestaoAlunoId?: string;
  sugestaoAlunoNome?: string;
  sugestaoTurmaId?: string;
  associacaoManual?: boolean;
  notasPorDisciplina: Record<string, OcrNotaDisciplinaCell>;
}

interface PautaOcrImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  escola: Escola;
  currentUser: Funcionario;
  turmas: Turma[];
  disciplinas: Disciplina[];
  alunos: Aluno[];
  initialTurmaId?: string;
  initialDisciplinaId?: string;
  initialTrimestre?: '1' | '2' | '3';
  onImportacaoConcluida?: (mensagem: string) => void;
}

function emptyCell(): OcrNotaDisciplinaCell {
  return { mac: '', npp: '', npt: '', mt: '', exame: '', mf: '' };
}

function gerarSiglaDisciplina(nome: string): string {
  const palavras = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'EM'].includes(w));
  if (palavras.length === 0) return 'DSC';
  if (palavras.length === 1) return palavras[0].slice(0, 4);
  return palavras.map((w) => w[0]).join('').slice(0, 5);
}

function redimensionarParaOcr(
  source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  maxDim = 2048,
  rotacaoGraus = 0
): { dataUrl: string; mimeType: 'image/jpeg'; base64: string } {
  const sw =
    source instanceof HTMLImageElement
      ? source.naturalWidth
      : source.width;
  const sh =
    source instanceof HTMLImageElement
      ? source.naturalHeight
      : source.height;
  if (!sw || !sh) {
    throw new Error('Dimensões inválidas da imagem capturada.');
  }
  const rotNorm = ((rotacaoGraus % 360) + 360) % 360;
  const swap = rotNorm === 90 || rotNorm === 270;
  const effW = swap ? sh : sw;
  const effH = swap ? sw : sh;
  const scale = Math.min(1, maxDim / Math.max(effW, effH));
  const tw = Math.max(1, Math.round(effW * scale));
  const th = Math.max(1, Math.round(effH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto gráfico indisponível no navegador.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tw, th);
  ctx.translate(tw / 2, th / 2);
  ctx.rotate((rotNorm * Math.PI) / 180);
  const drawW = Math.round(sw * scale);
  const drawH = Math.round(sh * scale);
  ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return { dataUrl, mimeType: 'image/jpeg', base64 };
}

function encontrarMelhorDisciplina(nome: string, disciplinas: Disciplina[]): Disciplina | undefined {
  const alvo = normalizarNomeComparacao(nome);
  if (!alvo) return undefined;
  let melhor: Disciplina | undefined;
  let melhorScore = 0;
  for (const d of disciplinas) {
    const scNome = similaridadeNomes(d.nome, alvo);
    const scSigla = d.sigla && normalizarNomeComparacao(d.sigla) === alvo ? 0.95 : 0;
    const sc = Math.max(scNome, scSigla);
    if (sc > melhorScore) {
      melhorScore = sc;
      melhor = d;
    }
  }
  return melhorScore >= 0.58 ? melhor : undefined;
}

export const PautaOcrImportModal: React.FC<PautaOcrImportModalProps> = ({
  isOpen,
  onClose,
  escola,
  currentUser,
  turmas,
  disciplinas,
  alunos,
  initialTurmaId,
  initialDisciplinaId,
  initialTrimestre = '1',
  onImportacaoConcluida
}) => {
  const podeDigitalizar = dbService.isRoleDigitalizarPauta(currentUser.role);
  const ehDirecaoPedagogica = dbService.isRoleDirecaoPedagogica(currentUser.role);
  const podeConfirmarPreCadastro = dbService.isRoleConfirmarPreCadastro(currentUser.role);
  const podeCriarEstrutura = podeDigitalizar && currentUser.role !== 'Professor';

  const [etapa, setEtapa] = useState<'captura' | 'revisao'>('captura');
  const [modoCaptura, setModoCaptura] = useState<'camera' | 'ficheiro'>('camera');
  const [formatoFolha, setFormatoFolha] = useState<'auto' | 'A4' | 'A3'>('auto');
  const [tipoPautaOpt, setTipoPautaOpt] = useState<'auto' | 'disciplina' | 'geral'>('auto');
  const [tipoEscritaOpt, setTipoEscritaOpt] = useState<'auto' | 'manuscrita' | 'impressa'>('auto');

  // Orientação horizontal (padrão para pautas A4/A3) e captura em ecrã inteiro
  const [orientacaoCaptura, setOrientacaoCaptura] = useState<'horizontal' | 'vertical'>('horizontal');
  const [rotacaoAoVivo, setRotacaoAoVivo] = useState<0 | 90 | 270>(0);
  const [cameraTelaCheia, setCameraTelaCheia] = useState(false);
  const [cameraEhVertical, setCameraEhVertical] = useState(false);
  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [cameraErro, setCameraErro] = useState<string | null>(null);

  // Fila multi-folha
  const [folhas, setFolhas] = useState<OcrFolhaCapturada[]>([]);
  const [folhaAtivaId, setFolhaAtivaId] = useState<string | null>(null);
  const [mostrarCameraAtiva, setMostrarCameraAtiva] = useState(true);

  const [processando, setProcessando] = useState(false);
  const [progressoTexto, setProgressoTexto] = useState<string>('');
  const [erroOcr, setErroOcr] = useState<string | null>(null);
  const [observacoesLeitura, setObservacoesLeitura] = useState<string>('');
  const [confiancaGeral, setConfiancaGeral] = useState<'alta' | 'media' | 'baixa'>('media');
  const [totalFolhasConsolidadas, setTotalFolhasConsolidadas] = useState<number>(0);

  // Resultado detectado e campos de confirmação
  const [tipoPautaFinal, setTipoPautaFinal] = useState<'disciplina' | 'geral'>('disciplina');
  const [tipoEscritaFinal, setTipoEscritaFinal] = useState<'manuscrita' | 'impressa' | 'mista'>('impressa');
  const [anoLectivoConfirmado, setAnoLectivoConfirmado] = useState<string>(escola.anoLectivoActivo || '');
  const [classeConfirmada, setClasseConfirmada] = useState<string>('');
  const [turmaIdConfirmada, setTurmaIdConfirmada] = useState<string>(initialTurmaId || turmas[0]?.id || '');
  const [novaTurmaNome, setNovaTurmaNome] = useState<string>('');
  const [cursoConfirmado, setCursoConfirmado] = useState<string>('');
  const [turnoConfirmado, setTurnoConfirmado] = useState<string>('Manhã');
  const [salaConfirmada, setSalaConfirmada] = useState<string>('');
  const [disciplinaIdConfirmada, setDisciplinaIdConfirmada] = useState<string>(initialDisciplinaId || disciplinas[0]?.id || '');
  const [novaDisciplinaNome, setNovaDisciplinaNome] = useState<string>('');
  const [trimestreConfirmado, setTrimestreConfirmado] = useState<'1' | '2' | '3' | 'anual'>(initialTrimestre);
  const [escalaConfirmada, setEscalaConfirmada] = useState<10 | 20>(20);
  const [modoInsercao, setModoInsercao] = useState<ModoInsercaoOcr>('preencher_faltas');
  const [criarNovosAlunos, setCriarNovosAlunos] = useState<boolean>(true);
  const [confirmarPreCadastrosNaImportacao, setConfirmarPreCadastrosNaImportacao] = useState<boolean>(false);
  const [criarEstruturaEmFalta, setCriarEstruturaEmFalta] = useState<boolean>(podeCriarEstrutura);

  const [colunasDisciplinas, setColunasDisciplinas] = useState<OcrDisciplinaColuna[]>([]);
  const [linhas, setLinhas] = useState<OcrAlunoRow[]>([]);
  const [linhaExpandida, setLinhaExpandida] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);

  const [metaDetetado, setMetaDetetado] = useState<{
    escolaCabecalho?: string;
    tituloPauta?: string;
    colunasDetectadas?: string[];
    anoLectivo?: string;
    classe?: string;
    turma?: string;
    curso?: string;
    turno?: string;
    sala?: string;
    disciplina?: string;
  }>({});

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  // Lista completa de TODOS os alunos da escola (mesmo se a vista pai tiver filtrado por turma)
  const todosAlunosEscola = useMemo(() => {
    const map = new Map<string, Aluno>();
    const doDb = dbService.getAlunos(escola.id);
    for (const a of doDb) {
      if (a && a.id) map.set(a.id, a);
    }
    for (const a of alunos) {
      if (a && a.id && (!a.escolaId || a.escolaId === escola.id) && !map.has(a.id)) {
        map.set(a.id, a);
      }
    }
    return Array.from(map.values());
  }, [escola.id, alunos, isOpen]);

  const mapaTurmasNome = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of turmas) {
      map.set(t.id, `${t.nome}${t.classe ? ` (${t.classe})` : ''}`);
    }
    for (const t of dbService.getTurmas(escola.id)) {
      if (!map.has(t.id)) map.set(t.id, `${t.nome}${t.classe ? ` (${t.classe})` : ''}`);
    }
    return map;
  }, [escola.id, turmas]);

  const folhaAtiva = useMemo(
    () => (folhaAtivaId ? folhas.find((f) => f.id === folhaAtivaId) : undefined),
    [folhas, folhaAtivaId]
  );

  const totalPendentes = useMemo(
    () => folhas.filter((f) => f.status !== 'lida').length,
    [folhas]
  );
  const totalLidas = useMemo(
    () => folhas.filter((f) => f.status === 'lida').length,
    [folhas]
  );

  const anosDisponiveis = useMemo(() => {
    const lista = dbService.getAnosLectivos(escola.id);
    const set = new Set<string>(lista);
    if (escola.anoLectivoActivo) set.add(escola.anoLectivoActivo);
    if (anoLectivoConfirmado) set.add(anoLectivoConfirmado);
    return Array.from(set).filter(Boolean).sort((a, b) => b.localeCompare(a));
  }, [escola.id, escola.anoLectivoActivo, anoLectivoConfirmado]);

  const cursosDisponiveis = useMemo(() => {
    const set = new Set<string>(CURSOS_SEGUNDO_CICLO);
    dbService
      .getCursos(escola.id)
      .filter((c) => c.ativo !== false)
      .forEach((c) => {
        if (c.nome) set.add(c.nome);
      });
    turmas.forEach((t) => {
      if (t.curso) set.add(t.curso);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));
  }, [escola.id, turmas]);

  const turmaSelecionada = useMemo(
    () => (turmaIdConfirmada !== '__NOVA__' ? turmas.find((t) => t.id === turmaIdConfirmada) : undefined),
    [turmas, turmaIdConfirmada]
  );

  const ehSegundoCicloClasse = useMemo(() => isSegundoCiclo(classeConfirmada), [classeConfirmada]);

  const triGravarAtual: '1' | '2' | '3' = trimestreConfirmado === 'anual' ? '3' : trimestreConfirmado;

  const bloqueioPeriodoAtual = useMemo(() => {
    return dbService.verificarBloqueioPeriodo(
      escola.id,
      anoLectivoConfirmado || escola.anoLectivoActivo,
      triGravarAtual,
      currentUser.id,
      currentUser.role
    );
  }, [escola.id, escola.anoLectivoActivo, anoLectivoConfirmado, triGravarAtual, currentUser.id, currentUser.role]);

  const gravacaoBloqueadaPorPeriodo = bloqueioPeriodoAtual.bloqueado && !ehDirecaoPedagogica;

  const liberarOrientacaoEcra = () => {
    try {
      const ori = (screen as any)?.orientation;
      if (ori && typeof ori.unlock === 'function') ori.unlock();
    } catch {}
  };

  const pararCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    setCameraAtiva(false);
    setCameraEhVertical(false);
  };

  const abrirCameraTelaCheia = async () => {
    setCameraTelaCheia(true);
    setModoCaptura('camera');
    setMostrarCameraAtiva(true);
    setFolhaAtivaId(null);
    if (orientacaoCaptura === 'horizontal') {
      try {
        const ori = (screen as any)?.orientation;
        if (ori && typeof ori.lock === 'function') {
          await ori.lock('landscape').catch(() => {});
        }
      } catch {}
    }
    if (!streamRef.current) {
      await iniciarCamera();
    }
  };

  const fecharCameraTelaCheia = () => {
    setCameraTelaCheia(false);
    liberarOrientacaoEcra();
  };

  useEffect(() => {
    if (cameraAtiva && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [cameraTelaCheia, cameraAtiva]);

  useEffect(() => {
    if (!isOpen) {
      pararCamera();
      return;
    }
    setAnoLectivoConfirmado(escola.anoLectivoActivo || '');
    const tInit = turmas.find((t) => t.id === (initialTurmaId || turmas[0]?.id));
    if (tInit) {
      setTurmaIdConfirmada(tInit.id);
      setClasseConfirmada(normalizarClasse(tInit.classe));
      setCursoConfirmado(tInit.curso || '');
      setTurnoConfirmado(tInit.turno || 'Manhã');
      setSalaConfirmada(tInit.sala || '');
      const escInf = obterInformacaoEscala(tInit.classe, tInit.nivelEnsino as any);
      setEscalaConfirmada(escInf.escalaMaxima === 10 ? 10 : 20);
    }
    if (initialDisciplinaId) setDisciplinaIdConfirmada(initialDisciplinaId);
    setTrimestreConfirmado(initialTrimestre);
    setErroOcr(null);
    if (modoCaptura === 'camera' && mostrarCameraAtiva && etapa === 'captura') {
      iniciarCamera();
    }
    return () => pararCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const iniciarCamera = async (orientacaoOverride?: 'horizontal' | 'vertical') => {
    const oriAlvo = orientacaoOverride || orientacaoCaptura;
    pararCamera();
    setCameraErro(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraErro('Este navegador não disponibiliza acesso direto à câmara. Utilize "Carregar Fotografias".');
      setModoCaptura('ficheiro');
      setMostrarCameraAtiva(false);
      setCameraTelaCheia(false);
      return;
    }
    try {
      const constraintsPreferidas: MediaStreamConstraints = {
        video:
          oriAlvo === 'horizontal'
            ? {
                facingMode: { ideal: 'environment' },
                width: { ideal: 2560, min: 1024 },
                height: { ideal: 1440, min: 576 },
                aspectRatio: { ideal: 1.414 }
              }
            : {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1440 },
                height: { ideal: 2560 }
              }
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraintsPreferidas);
      } catch {
        // Fallback compatível com todos os telemóveis/navegadores
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          }
        });
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
          setCameraEhVertical(videoRef.current.videoHeight > videoRef.current.videoWidth);
        }
      }
      setCameraAtiva(true);
      setMostrarCameraAtiva(true);
      setFolhaAtivaId(null);
    } catch {
      setCameraErro('Não foi possível abrir a câmara (verifique as permissões). Pode carregar fotografias da galeria ou do computador.');
      setModoCaptura('ficheiro');
      setMostrarCameraAtiva(false);
      setCameraTelaCheia(false);
    }
  };

  const capturarFoto = (continuarEmTelaCheia = false) => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      setErroOcr('A câmara ainda está a focar. Aguarde um segundo e toque novamente em Capturar (ou use "Câmara do Telemóvel").');
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setErroOcr('Contexto gráfico indisponível para capturar a fotografia.');
        return;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      // Aplica a rotação selecionada pelo utilizador para guardar a pauta horizontal já direita
      const { dataUrl, mimeType, base64 } = redimensionarParaOcr(canvas, 2048, rotacaoAoVivo);
      const novaFolha: OcrFolhaCapturada = {
        id: `folha-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl,
        mimeType,
        base64,
        rotacao: rotacaoAoVivo,
        status: 'pendente'
      };
      setFolhas((prev) => [...prev, novaFolha]);
      setErroOcr(null);
      if (continuarEmTelaCheia && cameraTelaCheia) {
        return;
      }
      setFolhaAtivaId(novaFolha.id);
      setMostrarCameraAtiva(false);
      fecharCameraTelaCheia();
      pararCamera();
    } catch {
      setErroOcr('Não foi possível capturar a fotografia. Tente usar "Câmara do Telemóvel" ou "Carregar Fotos".');
    }
  };

  const handleUploadArquivos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const extImagem = /\.(jpe?g|png|webp|gif|bmp|heic|heif|jfif|avif)$/i;
    const validFiles = Array.from(fileList).filter((f) => {
      const t = (f.type || '').toLowerCase();
      return t.startsWith('image/') || t === '' || extImagem.test(f.name || '');
    });
    if (validFiles.length === 0) {
      setErroOcr('Formato inválido. Selecione uma ou mais imagens (JPEG, PNG, WebP ou foto da galeria).');
      e.target.value = '';
      return;
    }
    if (validFiles.length < fileList.length) {
      setErroOcr('Alguns ficheiros não eram imagens válidas e foram ignorados.');
    } else {
      setErroOcr(null);
    }

    const carregarUm = async (file: File): Promise<OcrFolhaCapturada | null> => {
      // Caminho 1: createImageBitmap (respeita orientação EXIF em telemóveis modernos)
      if (typeof createImageBitmap === 'function') {
        try {
          const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
          try {
            const { dataUrl, mimeType, base64 } = redimensionarParaOcr(bitmap, 2048, 0);
            return {
              id: `folha-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              dataUrl,
              mimeType,
              base64,
              rotacao: 0,
              status: 'pendente'
            };
          } finally {
            bitmap.close?.();
          }
        } catch {
          // Fallback para Image/FileReader
        }
      }

      // Caminho 2: FileReader + HTMLImageElement (compatibilidade total)
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const img = new Image();
          img.onload = () => {
            try {
              const { dataUrl, mimeType, base64 } = redimensionarParaOcr(img, 2048, 0);
              resolve({
                id: `folha-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                dataUrl,
                mimeType,
                base64,
                rotacao: 0,
                status: 'pendente'
              });
            } catch {
              resolve(null);
            }
          };
          img.onerror = () => resolve(null);
          img.src = result;
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
    };

    Promise.all(validFiles.map(carregarUm)).then((novas) => {
      const ok = novas.filter((x): x is OcrFolhaCapturada => x !== null);
      if (ok.length > 0) {
        setFolhas((prev) => [...prev, ...ok]);
        setFolhaAtivaId(ok[ok.length - 1].id);
        setMostrarCameraAtiva(false);
        fecharCameraTelaCheia();
        pararCamera();
      } else {
        setErroOcr('Não foi possível abrir a imagem selecionada. Se for HEIC, guarde ou tire a foto em JPEG/PNG e tente novamente.');
      }
    });

    e.target.value = '';
  };

  const handleRodarFolha = (id: string, deltaGraus: 90 | 270 = 90) => {
    const alvo = folhas.find((f) => f.id === id);
    if (!alvo) return;
    const img = new Image();
    img.onload = () => {
      try {
        const { dataUrl, mimeType, base64 } = redimensionarParaOcr(img, 2400, deltaGraus);
        setFolhas((prev) =>
          prev.map((f) =>
            f.id === id
              ? {
                  ...f,
                  dataUrl,
                  mimeType,
                  base64,
                  rotacao: (f.rotacao + deltaGraus) % 360,
                  status: 'pendente',
                  erro: undefined,
                  resultado: undefined,
                  alunosCount: undefined
                }
              : f
          )
        );
      } catch {}
    };
    img.src = alvo.dataUrl;
  };

  const handleRemoverFolha = (id: string) => {
    setFolhas((prev) => {
      const rest = prev.filter((f) => f.id !== id);
      if (folhaAtivaId === id) {
        const proxima = rest[rest.length - 1];
        setFolhaAtivaId(proxima ? proxima.id : null);
        if (!proxima && modoCaptura === 'camera') {
          setMostrarCameraAtiva(true);
          setTimeout(() => iniciarCamera(), 50);
        }
      }
      return rest;
    });
  };

  const handleLimparTodasFolhas = () => {
    setFolhas([]);
    setFolhaAtivaId(null);
    setLinhas([]);
    setColunasDisciplinas([]);
    setTotalFolhasConsolidadas(0);
    setErroOcr(null);
    setObservacoesLeitura('');
    if (modoCaptura === 'camera') {
      setMostrarCameraAtiva(true);
      iniciarCamera();
    }
  };

  const handleAdicionarProximaFolha = () => {
    setEtapa('captura');
    setErroOcr(null);
    if (modoCaptura === 'camera') {
      setFolhaAtivaId(null);
      setMostrarCameraAtiva(true);
      iniciarCamera();
    } else {
      fileInputRef.current?.click();
    }
  };

  const reemparelharAlunos = (rows: OcrAlunoRow[], targetTurmaId: string) => {
    return rows.map((row) => {
      if (row.associacaoManual) return row;
      const res = compararAlunoComEscola(
        {
          nomeCompleto: row.nomeCompleto,
          numeroBI: row.numeroBI,
          numeroProcesso: row.numeroProcesso
        },
        todosAlunosEscola,
        targetTurmaId
      );
      return {
        ...row,
        matchedAlunoId: res.matchedAlunoId,
        matchStatus: res.matchStatus,
        matchScore: res.matchScore,
        matchCriterio: res.matchCriterio,
        sugestaoAlunoId: res.sugestaoAlunoId,
        sugestaoAlunoNome: res.sugestaoAlunoNome,
        sugestaoTurmaId: res.sugestaoTurmaId
      };
    });
  };

  const handleAssociarAlunoManual = (tempId: string, alunoIdDestino: string) => {
    setLinhas((prev) =>
      prev.map((row) => {
        if (row.tempId !== tempId) return row;
        if (!alunoIdDestino) {
          return {
            ...row,
            matchedAlunoId: undefined,
            matchStatus: 'novo',
            matchScore: 0,
            matchCriterio: 'manual',
            associacaoManual: true
          };
        }
        const alvo = todosAlunosEscola.find((a) => a.id === alunoIdDestino);
        const mesmaTurma = Boolean(alvo && turmaIdConfirmada !== '__NOVA__' && alvo.turmaId === turmaIdConfirmada);
        return {
          ...row,
          matchedAlunoId: alunoIdDestino,
          matchStatus: mesmaTurma ? 'mesma_turma' : 'outra_turma',
          matchScore: 1,
          matchCriterio: 'manual',
          sugestaoAlunoId: alvo?.id,
          sugestaoAlunoNome: alvo?.nomeCompleto,
          sugestaoTurmaId: alvo?.turmaId,
          associacaoManual: true
        };
      })
    );
  };

  const aplicarResultadoUnificado = (folhasLidas: OcrRespostaFolha[]) => {
    const r = mesclarFolhasOcr(folhasLidas);
    setTotalFolhasConsolidadas(r.totalFolhas);
    setTipoPautaFinal(r.tipoPauta);
    setTipoEscritaFinal(r.tipoEscrita);
    setMetaDetetado({
      escolaCabecalho: r.escolaCabecalho,
      tituloPauta: r.tituloPauta,
      colunasDetectadas: r.colunasDetectadas,
      anoLectivo: r.anoLectivo,
      classe: r.classe,
      turma: r.turma,
      curso: r.curso,
      turno: r.turno,
      sala: r.sala,
      disciplina: r.disciplina
    });
    setObservacoesLeitura(r.observacoesLeitura || '');
    setConfiancaGeral(r.confiancaGeral);

    if (r.anoLectivo) setAnoLectivoConfirmado(String(r.anoLectivo).trim());
    if (r.escalaMaxima === 10 || r.escalaMaxima === 20) setEscalaConfirmada(r.escalaMaxima);
    if (r.trimestre === '1' || r.trimestre === '2' || r.trimestre === '3' || r.trimestre === 'anual') {
      setTrimestreConfirmado(r.trimestre);
    }
    if (r.curso) setCursoConfirmado(String(r.curso).trim());
    if (r.turno) setTurnoConfirmado(String(r.turno).trim());
    if (r.sala) setSalaConfirmada(String(r.sala).trim());

    // Classe & Turma
    const classeNorm = r.classe ? normalizarClasse(r.classe) : '';
    if (classeNorm) {
      setClasseConfirmada(classeNorm);
      const nivelDet = getNivelEnsinoPorClasse(classeNorm);
      const escInf = obterInformacaoEscala(classeNorm, nivelDet);
      setEscalaConfirmada(escInf.escalaMaxima === 10 ? 10 : 20);
    }

    let matchedTurmaId = turmaIdConfirmada;
    if (classeNorm || r.turma) {
      const alvoTrm = normalizarNomeComparacao(r.turma || '');
      const foundT =
        turmas.find((t) => {
          const okCls = !classeNorm || normalizarClasse(t.classe) === classeNorm;
          const tNome = normalizarNomeComparacao(t.nome);
          const okNome = !alvoTrm || tNome.includes(alvoTrm) || alvoTrm.includes(tNome);
          return okCls && okNome;
        }) || turmas.find((t) => classeNorm && normalizarClasse(t.classe) === classeNorm && !alvoTrm);

      if (foundT) {
        matchedTurmaId = foundT.id;
        setTurmaIdConfirmada(foundT.id);
        setClasseConfirmada(normalizarClasse(foundT.classe));
        if (!r.curso && foundT.curso) setCursoConfirmado(foundT.curso);
        if (!r.turno && foundT.turno) setTurnoConfirmado(foundT.turno);
        if (!r.sala && foundT.sala) setSalaConfirmada(foundT.sala);
        const escInf = obterInformacaoEscala(foundT.classe, foundT.nivelEnsino as any);
        setEscalaConfirmada(escInf.escalaMaxima === 10 ? 10 : 20);
      } else if (podeCriarEstrutura && (r.turma || classeNorm)) {
        matchedTurmaId = '__NOVA__';
        setTurmaIdConfirmada('__NOVA__');
        setNovaTurmaNome(
          r.turma
            ? classeNorm && !String(r.turma).includes(classeNorm)
              ? `${classeNorm} ${r.turma}`
              : String(r.turma)
            : `${classeNorm} A`
        );
      }
    }

    // Disciplinas (modo geral vs modo disciplina)
    const colunas: OcrDisciplinaColuna[] = r.disciplinasDetectadas.map((nome, i) => {
      const key = `d-${i}`;
      const best = encontrarMelhorDisciplina(nome, disciplinas);
      return {
        key,
        nomeDetectado: nome,
        disciplinaIdDestino: best ? best.id : podeCriarEstrutura ? '__NOVA__' : '__IGNORAR__'
      };
    });
    setColunasDisciplinas(colunas);

    if (r.disciplina) {
      const bestDisc = encontrarMelhorDisciplina(r.disciplina, disciplinas);
      if (bestDisc) {
        setDisciplinaIdConfirmada(bestDisc.id);
        setNovaDisciplinaNome('');
      } else if (podeCriarEstrutura) {
        setDisciplinaIdConfirmada('__NOVA__');
        setNovaDisciplinaNome(String(r.disciplina).trim());
      }
    }

    const rawRows: OcrAlunoRow[] = r.alunos.map((al, idx) => {
      const mapaNotas: Record<string, OcrNotaDisciplinaCell> = {};
      for (const col of colunas) {
        mapaNotas[col.key] = emptyCell();
      }
      for (const nd of al.notasPorDisciplina) {
        const ndNorm = normalizarNomeComparacao(nd.disciplina || '');
        const col =
          colunas.find((c) => normalizarNomeComparacao(c.nomeDetectado) === ndNorm) ||
          colunas.find((c) => similaridadeNomes(c.nomeDetectado, ndNorm) >= 0.72);
        if (!col) continue;
        mapaNotas[col.key] = {
          mac: nd.mac !== null && nd.mac !== undefined ? String(nd.mac) : '',
          npp: nd.npp !== null && nd.npp !== undefined ? String(nd.npp) : '',
          npt: nd.npt !== null && nd.npt !== undefined ? String(nd.npt) : '',
          mt: nd.mt !== null && nd.mt !== undefined ? String(nd.mt) : '',
          exame: nd.exame !== null && nd.exame !== undefined ? String(nd.exame) : '',
          mf: nd.mf !== null && nd.mf !== undefined ? String(nd.mf) : ''
        };
      }

      return {
        tempId: `ocr-${Date.now()}-${idx}`,
        selecionado: true,
        numero: Number(al.numero) || idx + 1,
        nomeCompleto: String(al.nomeCompleto || '').trim(),
        genero: al.genero === 'F' ? 'F' : al.genero === 'M' ? 'M' : '',
        numeroProcesso: String(al.numeroProcesso || '').trim(),
        numeroBI: String(al.numeroBI || '').trim(),
        mac: al.mac !== null && al.mac !== undefined ? String(al.mac) : '',
        npp: al.npp !== null && al.npp !== undefined ? String(al.npp) : '',
        npt: al.npt !== null && al.npt !== undefined ? String(al.npt) : '',
        mt: al.mt !== null && al.mt !== undefined ? String(al.mt) : '',
        exame: al.exame !== null && al.exame !== undefined ? String(al.exame) : '',
        mf: al.mf !== null && al.mf !== undefined ? String(al.mf) : '',
        observacao: String(al.observacao || '').trim(),
        confiancaLinha: al.confiancaLinha === 'alta' || al.confiancaLinha === 'baixa' ? al.confiancaLinha : 'media',
        folhasOrigem: Array.isArray(al.folhasOrigem) && al.folhasOrigem.length > 0 ? al.folhasOrigem : [1],
        notasPorDisciplina: mapaNotas
      };
    });

    setLinhas(reemparelharAlunos(rawRows, matchedTurmaId));
    setLinhaExpandida(null);
    setEtapa('revisao');
  };

  const handleAnalisarTodasFolhas = async () => {
    if (folhas.length === 0) {
      setErroOcr('Capture ou carregue pelo menos uma fotografia da pauta.');
      return;
    }

    pararCamera();
    setProcessando(true);
    setErroOcr(null);

    const estadoLocal = [...folhas];
    const folhasComErro: string[] = [];

    for (let i = 0; i < estadoLocal.length; i++) {
      const f = estadoLocal[i];
      if (f.status === 'lida' && f.resultado) {
        continue;
      }

      setProgressoTexto(`A ler folha ${i + 1} de ${estadoLocal.length}...`);
      setFolhas((prev) =>
        prev.map((item) => (item.id === f.id ? { ...item, status: 'lendo', erro: undefined } : item))
      );

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 75000) : null;
      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          throw new Error('Sem ligação à internet. A leitura automática da imagem requer ligação ativa ao servidor.');
        }

        const resp = await fetch('/api/ocr/pauta', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller?.signal,
          body: JSON.stringify({
            imageBase64: f.base64,
            mimeType: f.mimeType,
            formatoFolha,
            tipoPauta: tipoPautaOpt,
            tipoEscrita: tipoEscritaOpt,
            anoLectivoSugerido: anoLectivoConfirmado || escola.anoLectivoActivo || '',
            escolaNome: escola.nomeOficial || ''
          })
        });

        const ct = resp.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          throw new Error(
            'O serviço de leitura óptica não está disponível neste endereço estático. Abra o SKOLA360 pelo endereço principal do servidor.'
          );
        }

        const data = await resp.json();
        if (!resp.ok || !data?.ok || !data?.resultado) {
          throw new Error(data?.erro || 'Não foi possível ler os dados desta folha.');
        }

        const resFolha = data.resultado as OcrRespostaFolha;
        const qtdAlunos = Array.isArray(resFolha.alunos) ? resFolha.alunos.length : 0;
        estadoLocal[i] = {
          ...f,
          status: 'lida',
          resultado: resFolha,
          alunosCount: qtdAlunos,
          erro: undefined
        };
        setFolhas((prev) =>
          prev.map((item) =>
            item.id === f.id
              ? { ...item, status: 'lida', resultado: resFolha, alunosCount: qtdAlunos, erro: undefined }
              : item
          )
        );
      } catch (err) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const msg = isAbort
          ? 'Tempo esgotado ao ler esta folha. Verifique a ligação à internet e tente novamente.'
          : err instanceof Error
            ? err.message
            : 'Erro ao ler esta folha.';
        estadoLocal[i] = { ...f, status: 'erro', erro: msg };
        folhasComErro.push(`Folha ${i + 1}: ${msg}`);
        setFolhas((prev) =>
          prev.map((item) => (item.id === f.id ? { ...item, status: 'erro', erro: msg } : item))
        );
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    setProcessando(false);
    setProgressoTexto('');

    const lidas = estadoLocal
      .filter((f) => f.status === 'lida' && f.resultado)
      .map((f) => f.resultado as OcrRespostaFolha);

    if (folhasComErro.length > 0) {
      setErroOcr(
        `Algumas folhas não puderam ser lidas (${folhasComErro.join(' | ')}). Pode rodar/remover e tentar novamente ou avançar com as ${lidas.length} folha(s) lida(s).`
      );
    }

    if (lidas.length > 0 && folhasComErro.length === 0) {
      aplicarResultadoUnificado(lidas);
    }
  };

  const handleAvancarComLidas = () => {
    const lidas = folhas
      .filter((f) => f.status === 'lida' && f.resultado)
      .map((f) => f.resultado as OcrRespostaFolha);
    if (lidas.length === 0) {
      setErroOcr('Nenhuma folha foi lida com sucesso ainda.');
      return;
    }
    aplicarResultadoUnificado(lidas);
  };

  const handleAlterarTurmaConfirmada = (novoTurmaId: string) => {
    setTurmaIdConfirmada(novoTurmaId);
    const t = turmas.find((x) => x.id === novoTurmaId);
    if (t) {
      const cls = normalizarClasse(t.classe);
      setClasseConfirmada(cls);
      setCursoConfirmado(t.curso || '');
      setTurnoConfirmado(t.turno || 'Manhã');
      setSalaConfirmada(t.sala || '');
      const escInf = obterInformacaoEscala(cls, t.nivelEnsino as any);
      setEscalaConfirmada(escInf.escalaMaxima === 10 ? 10 : 20);
    }
    setLinhas((prev) => reemparelharAlunos(prev, novoTurmaId));
  };

  const handleAlterarClasseConfirmada = (novaClasse: string) => {
    const cls = normalizarClasse(novaClasse);
    setClasseConfirmada(cls);
    const escInf = obterInformacaoEscala(cls, getNivelEnsinoPorClasse(cls));
    setEscalaConfirmada(escInf.escalaMaxima === 10 ? 10 : 20);
  };

  const handleAtualizarLinha = (tempId: string, campo: keyof OcrAlunoRow, valor: string | boolean) => {
    setLinhas((prev) =>
      prev.map((row) => {
        if (row.tempId !== tempId) return row;
        const atualizado = { ...row, [campo]: valor };
        if (campo === 'nomeCompleto' || campo === 'numeroBI' || campo === 'numeroProcesso') {
          atualizado.associacaoManual = false;
          return reemparelharAlunos([atualizado], turmaIdConfirmada)[0];
        }
        return atualizado;
      })
    );
  };

  const handleAtualizarNotaMatriz = (
    tempId: string,
    colKey: string,
    campo: keyof OcrNotaDisciplinaCell,
    valor: string
  ) => {
    setLinhas((prev) =>
      prev.map((row) => {
        if (row.tempId !== tempId) return row;
        const atual = row.notasPorDisciplina[colKey] || emptyCell();
        return {
          ...row,
          notasPorDisciplina: {
            ...row.notasPorDisciplina,
            [colKey]: { ...atual, [campo]: valor }
          }
        };
      })
    );
  };

  const handleAdicionarLinhaManual = () => {
    const mapa: Record<string, OcrNotaDisciplinaCell> = {};
    colunasDisciplinas.forEach((c) => {
      mapa[c.key] = emptyCell();
    });
    setLinhas((prev) => [
      ...prev,
      {
        tempId: `ocr-man-${Date.now()}`,
        selecionado: true,
        numero: prev.length + 1,
        nomeCompleto: '',
        genero: '',
        numeroProcesso: '',
        numeroBI: '',
        mac: '',
        npp: '',
        npt: '',
        mt: '',
        exame: '',
        mf: '',
        observacao: '',
        confiancaLinha: 'alta',
        folhasOrigem: [],
        notasPorDisciplina: mapa
      }
    ]);
  };

  const handleRemoverLinha = (tempId: string) => {
    setLinhas((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const resolverOuCriarDisciplina = (
    nome: string,
    classeFinal: string,
    cursoFinal: string,
    anoFinal: string,
    disciplinasCache: Disciplina[]
  ): { disc: Disciplina; criada: boolean } => {
    const existente = encontrarMelhorDisciplina(nome, disciplinasCache);
    if (existente) return { disc: existente, criada: false };

    const nivel = getNivelEnsinoPorClasse(classeFinal);
    const nova: Disciplina = {
      id: `disc-ocr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      escolaId: escola.id,
      nome: nome.trim(),
      sigla: gerarSiglaDisciplina(nome),
      nivelEnsino: nivel,
      ciclo: formatarCicloPorClasse(classeFinal),
      classe: classeFinal || undefined,
      classes: classeFinal ? [classeFinal] : undefined,
      curso: isSegundoCiclo(classeFinal) && cursoFinal ? cursoFinal : undefined,
      cursos: isSegundoCiclo(classeFinal) && cursoFinal ? [cursoFinal] : undefined,
      anoLectivo: anoFinal
    };
    dbService.salvarDisciplina(nova);
    disciplinasCache.push(nova);
    return { disc: nova, criada: true };
  };

  const handleConfirmarInsercao = () => {
    if (!podeDigitalizar) {
      setErroOcr('O seu perfil não tem permissão para digitalizar ou inserir pautas.');
      return;
    }

    const anoFinal = anoLectivoConfirmado.trim();
    if (!anoFinal) {
      setErroOcr('Confirme o Ano Letivo antes de inserir os dados no sistema.');
      return;
    }

    const triGravar: '1' | '2' | '3' = trimestreConfirmado === 'anual' ? '3' : trimestreConfirmado;
    const bloqueio = dbService.verificarBloqueioPeriodo(
      escola.id,
      anoFinal,
      triGravar,
      currentUser.id,
      currentUser.role
    );
    if (bloqueio.bloqueado && !ehDirecaoPedagogica) {
      setErroOcr(`Operação bloqueada: ${bloqueio.motivo}`);
      return;
    }

    const classeFinal = normalizarClasse(classeConfirmada || turmaSelecionada?.classe || '');
    if (!classeFinal) {
      setErroOcr('Confirme a Classe de destino (ex: 6ª, 9ª, 10ª, 12ª).');
      return;
    }

    if (isSegundoCiclo(classeFinal) && !cursoConfirmado.trim() && !turmaSelecionada?.curso) {
      setErroOcr('Para o IIº Ciclo (10ª a 13ª Classe), confirme o Curso / Área de Formação.');
      return;
    }

    if (turmaIdConfirmada === '__NOVA__' && (!podeCriarEstrutura || !criarEstruturaEmFalta || !novaTurmaNome.trim())) {
      setErroOcr('Selecione uma turma existente ou indique o nome da nova turma a criar.');
      return;
    }

    if (tipoPautaFinal === 'disciplina' && !disciplinaIdConfirmada) {
      setErroOcr('Selecione a Disciplina de destino.');
      return;
    }
    if (
      tipoPautaFinal === 'disciplina' &&
      disciplinaIdConfirmada === '__NOVA__' &&
      (!podeCriarEstrutura || !criarEstruturaEmFalta || !novaDisciplinaNome.trim())
    ) {
      setErroOcr('Indique o nome da nova disciplina ou selecione uma disciplina existente.');
      return;
    }

    const selecionadas = linhas.filter((l) => l.selecionado && l.nomeCompleto.trim().length > 0);
    if (selecionadas.length === 0) {
      setErroOcr('Selecione pelo menos um estudante válido para inserir no sistema.');
      return;
    }

    setGravando(true);
    setErroOcr(null);

    try {
      const anosAtuais = dbService.getAnosLectivos(escola.id);
      if (!anosAtuais.includes(anoFinal) && ehDirecaoPedagogica) {
        dbService.adicionarAnoLectivo(anoFinal);
      }

      let turmaObj = turmaIdConfirmada !== '__NOVA__' ? turmas.find((t) => t.id === turmaIdConfirmada) : undefined;
      let turmaCriada = false;
      const cursoEfetivo = isSegundoCiclo(classeFinal)
        ? cursoConfirmado.trim() || turmaObj?.curso || ''
        : turmaObj?.curso || cursoConfirmado.trim() || '';

      if (!turmaObj && podeCriarEstrutura && criarEstruturaEmFalta) {
        const nivelEnsino = getNivelEnsinoPorClasse(classeFinal);
        const novaTurma: Turma = {
          id: `trm-ocr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          escolaId: escola.id,
          nome: novaTurmaNome.trim(),
          classe: classeFinal,
          nivelEnsino,
          curso: cursoEfetivo || undefined,
          turno: turnoConfirmado || 'Manhã',
          sala: salaConfirmada.trim() || '1',
          anoLectivo: anoFinal
        };
        dbService.salvarTurma(novaTurma);
        turmaObj = novaTurma;
        turmaCriada = true;
      }

      if (!turmaObj) {
        setErroOcr('Turma de destino inválida.');
        setGravando(false);
        return;
      }

      const ehFinal = isClasseFinal(classeFinal);
      const regras = dbService.obterRegrasMAC();
      const regraNivel = regras.find((r) => r.nivelEnsino === turmaObj!.nivelEnsino) || regras[0];

      const calcularMT = (mac: number, npp?: number, npt?: number): number | undefined => {
        if (!regraNivel) return undefined;
        return calcularNotaTrimestralDinamica(
          mac,
          npp,
          npt,
          regraNivel,
          Number(triGravar),
          classeFinal,
          escola.nppAtivo !== false
        )?.mediaTrimestral;
      };

      const calcularMF = (mt: number, exame?: number): number | undefined => {
        if (!regraNivel) return undefined;
        return calcularMediaFinal3Trimestre(
          undefined,
          undefined,
          mt,
          exame,
          regraNivel,
          classeFinal,
          undefined,
          { trimestresEsperados: [3], exameEsperado: exame !== undefined }
        )?.mediaFinal;
      };

      const disciplinasCache = [...dbService.getDisciplinas(escola.id)];
      let disciplinasCriadas = 0;

      const alvosDisciplinas: Array<{ colKey: string; disc: Disciplina }> = [];
      if (tipoPautaFinal === 'disciplina') {
        let discUnica: Disciplina | undefined;
        if (disciplinaIdConfirmada === '__NOVA__' && podeCriarEstrutura && criarEstruturaEmFalta) {
          const resD = resolverOuCriarDisciplina(novaDisciplinaNome.trim(), classeFinal, cursoEfetivo, anoFinal, disciplinasCache);
          discUnica = resD.disc;
          if (resD.criada) disciplinasCriadas++;
        } else {
          discUnica = disciplinasCache.find((d) => d.id === disciplinaIdConfirmada);
        }
        if (!discUnica) {
          setErroOcr('Disciplina de destino não encontrada.');
          setGravando(false);
          return;
        }
        alvosDisciplinas.push({ colKey: '__UNICA__', disc: discUnica });
      } else {
        for (const col of colunasDisciplinas) {
          if (col.disciplinaIdDestino === '__IGNORAR__') continue;
          if (col.disciplinaIdDestino === '__NOVA__') {
            if (!podeCriarEstrutura || !criarEstruturaEmFalta) continue;
            const resD = resolverOuCriarDisciplina(col.nomeDetectado, classeFinal, cursoEfetivo, anoFinal, disciplinasCache);
            if (resD.criada) disciplinasCriadas++;
            alvosDisciplinas.push({ colKey: col.key, disc: resD.disc });
          } else {
            const discEx = disciplinasCache.find((d) => d.id === col.disciplinaIdDestino);
            if (discEx) alvosDisciplinas.push({ colKey: col.key, disc: discEx });
          }
        }
        if (alvosDisciplinas.length === 0) {
          setErroOcr('Mapeie pelo menos uma disciplina válida antes de confirmar.');
          setGravando(false);
          return;
        }
      }

      const notasExistentesLista = dbService.getNotasConsolidadas(escola.id, anoFinal);
      const mapaNotasExistentes = new Map<string, NotaTrimestralConsolidada>();
      for (const n of notasExistentesLista) {
        mapaNotasExistentes.set(`${n.alunoId}::${n.disciplinaId}::${String(n.trimestre)}::${n.anoLectivo || anoFinal}`, n);
      }

      const alunosExistentes = dbService.getAlunos(escola.id);
      const mapaAlunosExistentes = new Map<string, Aluno>();
      for (const a of alunosExistentes) {
        mapaAlunosExistentes.set(a.id, a);
      }

      const confirmarPreCadastroAgora = podeConfirmarPreCadastro && confirmarPreCadastrosNaImportacao;

      const notasParaSalvar: NotaTrimestralConsolidada[] = [];
      let alunosCriados = 0;
      let preCadastrosPendentesCriados = 0;
      let alunosAtualizados = 0;
      let notasGravadas = 0;
      let notasPreservadas = 0;

      for (let i = 0; i < selecionadas.length; i++) {
        const row = selecionadas[i];
        let alunoId = row.matchedAlunoId;

        // Segurança extra contra duplicados: recompara na hora de gravar contra todos os alunos da escola
        if (!alunoId && !row.associacaoManual) {
          const recheck = compararAlunoComEscola(
            {
              nomeCompleto: row.nomeCompleto,
              numeroBI: row.numeroBI,
              numeroProcesso: row.numeroProcesso
            },
            Array.from(mapaAlunosExistentes.values()),
            turmaObj.id
          );
          if (recheck.matchedAlunoId) {
            alunoId = recheck.matchedAlunoId;
          }
        }

        if (!alunoId) {
          if (!criarNovosAlunos) continue;
          const novoId = `al-ocr-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`;
          const novoAluno = criarAlunoPreCadastroPadraoOcr({
            id: novoId,
            sequencia: alunosExistentes.length + alunosCriados + 1,
            nomeCompleto: row.nomeCompleto,
            genero: row.genero,
            numeroOrdem: row.numero || i + 1,
            numeroProcesso: row.numeroProcesso,
            numeroBI: row.numeroBI,
            escolaId: escola.id,
            escolaMunicipio: escola.municipio,
            escolaProvincia: escola.provincia,
            turmaId: turmaObj.id,
            classeFinal,
            cursoEfetivo: cursoEfetivo || undefined,
            turno: turnoConfirmado || turmaObj.turno,
            sala: salaConfirmada.trim() || turmaObj.sala,
            anoFinal,
            criadoPorId: currentUser.id,
            criadoPorNome: currentUser.nomeCompleto,
            criadoPorCargo: currentUser.cargo || currentUser.role,
            confirmarImediatamente: confirmarPreCadastroAgora
          });
          dbService.salvarAluno(novoAluno);
          mapaAlunosExistentes.set(novoId, novoAluno);
          alunoId = novoId;
          alunosCriados++;
          if (novoAluno.preCadastroPendente) {
            preCadastrosPendentesCriados++;
          }
        } else {
          const alPrev = mapaAlunosExistentes.get(alunoId);
          if (alPrev) {
            const { aluno: alMerged, alterado } = mesclarDadosAlunoOcr(
              alPrev,
              {
                genero: row.genero,
                numeroBI: row.numeroBI,
                numeroProcesso: row.numeroProcesso,
                curso: cursoEfetivo
              },
              modoInsercao
            );
            if (alterado) {
              dbService.salvarAluno(alMerged);
              mapaAlunosExistentes.set(alunoId, alMerged);
              alunosAtualizados++;
            }
          }
        }

        for (const alvo of alvosDisciplinas) {
          const cell =
            alvo.colKey === '__UNICA__'
              ? { mac: row.mac, npp: row.npp, npt: row.npt, mt: row.mt, exame: row.exame, mf: row.mf }
              : row.notasPorDisciplina[alvo.colKey] || emptyCell();

          const lidas = {
            mac: parseNotaInput(cell.mac, escalaConfirmada),
            npp: parseNotaInput(cell.npp, escalaConfirmada),
            npt: parseNotaInput(cell.npt, escalaConfirmada),
            mt: parseNotaInput(cell.mt, escalaConfirmada),
            exame: ehFinal ? parseNotaInput(cell.exame, escalaConfirmada) : undefined,
            mf: parseNotaInput(cell.mf, escalaConfirmada)
          };

          const temNota = Object.values(lidas).some((v) => v !== undefined);
          if (!temNota) continue;

          const chave = `${alunoId}::${alvo.disc.id}::${triGravar}::${anoFinal}`;
          const existente = mapaNotasExistentes.get(chave);

          const mesclada = mesclarNotaConsolidadaOcr({
            existente,
            baseNova: {
              id: existente?.id || `nota-ocr-${alunoId}-${alvo.disc.id}-${triGravar}-${anoFinal.replace(/[^0-9]/g, '')}`,
              escolaId: escola.id,
              alunoId,
              turmaId: turmaObj.id,
              disciplinaId: alvo.disc.id,
              disciplinaNome: alvo.disc.nome,
              trimestre: triGravar,
              anoLectivo: anoFinal,
              ehAnual: trimestreConfirmado === 'anual',
              validadaPelaDirecao: ehDirecaoPedagogica
            },
            lidas,
            calcularMT,
            calcularMF,
            modo: modoInsercao
          });

          if (mesclada) {
            notasParaSalvar.push(mesclada);
            mapaNotasExistentes.set(chave, mesclada);
            notasGravadas++;
          } else {
            notasPreservadas++;
          }
        }
      }

      if (notasParaSalvar.length > 0) {
        dbService.salvarNotasConsolidadas(notasParaSalvar);
      }

      const numFolhas = totalFolhasConsolidadas || folhas.length || 1;
      dbService.registarLog(
        'Digitalização OCR de Pauta',
        `${currentUser.nomeCompleto} (${currentUser.role}) confirmou ${numFolhas} folha(s) e inseriu ${notasGravadas} registo(s) de nota(s) [${modoInsercao === 'preencher_faltas' ? 'apenas em falta' : 'substituição'}], preservou ${notasPreservadas} já preenchido(s), criou ${alunosCriados} aluno(s)${turmaCriada ? ', criou a turma' : ''}${disciplinasCriadas > 0 ? `, criou ${disciplinasCriadas} disciplina(s)` : ''} • Pauta ${tipoPautaFinal === 'geral' ? 'Geral' : 'de Disciplina'} (${tipoEscritaFinal}, ${formatoFolha.toUpperCase()}) • ${turmaObj.nome} (${classeFinal}${cursoEfetivo ? ` • ${cursoEfetivo}` : ''}) • ${trimestreConfirmado === 'anual' ? 'Anual' : `${triGravar}º Trimestre`} • Ano ${anoFinal}.`,
        escola.id
      );

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sge_dados_atualizados_remoto'));
      }

      const detalhes: string[] = [
        `${numFolhas} folha(s)`,
        `${notasGravadas} nota(s) ${modoInsercao === 'preencher_faltas' ? 'preenchida(s) onde faltavam' : 'atualizada(s)'}`
      ];
      if (notasGravadas > 0 && notasPreservadas > 0) {
        detalhes.push(`${notasPreservadas} mantida(s) intacta(s)`);
      } else if (notasPreservadas > 0) {
        detalhes.push(`${notasPreservadas} mantida(s) intacta(s)`);
      }
      if (preCadastrosPendentesCriados > 0) {
        detalhes.push(`${preCadastrosPendentesCriados} pré-cadastro(s) criado(s) a aguardar confirmação (Direção/Subdireção/Secretaria)`);
      } else if (alunosCriados > 0) {
        detalhes.push(`${alunosCriados} novo(s) aluno(s) confirmado(s)`);
      }
      if (alunosAtualizados > 0) detalhes.push(`${alunosAtualizados} cadastro(s) completado(s)`);
      if (turmaCriada) detalhes.push(`turma "${turmaObj.nome}" criada`);
      if (disciplinasCriadas > 0) detalhes.push(`${disciplinasCriadas} disciplina(s) criada(s)`);

      onImportacaoConcluida?.(`Pauta digitalizada com sucesso: ${detalhes.join(' · ')} (Ano ${anoFinal}).`);
      fecharCameraTelaCheia();
      pararCamera();
      onClose();
    } catch (err) {
      setErroOcr(err instanceof Error ? err.message : 'Erro ao gravar os dados confirmados.');
    } finally {
      setGravando(false);
    }
  };

  if (!isOpen) return null;

  const totalSelecionados = linhas.filter((l) => l.selecionado && l.nomeCompleto.trim()).length;
  const totalNovos = linhas.filter((l) => l.selecionado && l.nomeCompleto.trim() && !l.matchedAlunoId).length;
  const totalNaTurma = linhas.filter((l) => l.selecionado && l.matchStatus === 'mesma_turma').length;
  const totalOutraTurma = linhas.filter((l) => l.selecionado && l.matchStatus === 'outra_turma').length;
  const totalProvaveis = linhas.filter((l) => l.selecionado && !l.matchedAlunoId && l.matchStatus === 'provavel').length;
  const colunasAtivas = colunasDisciplinas.filter((c) => c.disciplinaIdDestino !== '__IGNORAR__');

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl w-full max-w-[96vw] xl:max-w-7xl max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-white/10 border border-white/20">
              <ScanLine className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black tracking-tight">
                Digitalizar Pauta Multi-Folha (A4 / A3 • Manuscrita ou Impressa)
              </h3>
              <p className="text-[11px] text-blue-100/90">
                Digitalize quantas folhas compuserem a pauta (trimestral ou anual) e confirme todos os dados de uma só vez no final.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              pararCamera();
              onClose();
            }}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer shrink-0"
            aria-label="Fechar leitor de pautas"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {!podeDigitalizar && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-900 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Apenas Direção, Subdiretores, Secretaria e Professores podem digitalizar pautas.</span>
            </div>
          )}

          {erroOcr && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-900 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{erroOcr}</span>
            </div>
          )}

          {etapa === 'captura' && (
            <div className="space-y-4">
              {/* Barra de opções */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="inline-flex p-1 bg-white rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setModoCaptura('camera');
                      setFolhaAtivaId(null);
                      setMostrarCameraAtiva(true);
                      iniciarCamera();
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      modoCaptura === 'camera' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Câmara Direta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModoCaptura('ficheiro');
                      setMostrarCameraAtiva(false);
                      pararCamera();
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      modoCaptura === 'ficheiro' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Carregar Fotografias</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-600">Tipo:</span>
                    <select
                      value={tipoPautaOpt}
                      onChange={(e) => setTipoPautaOpt(e.target.value as any)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-slate-800"
                    >
                      <option value="auto">Automático</option>
                      <option value="disciplina">1 Disciplina</option>
                      <option value="geral">Várias Disciplinas (Geral)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-600">Escrita:</span>
                    <select
                      value={tipoEscritaOpt}
                      onChange={(e) => setTipoEscritaOpt(e.target.value as any)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-slate-800"
                    >
                      <option value="auto">Automático</option>
                      <option value="manuscrita">Manuscrita</option>
                      <option value="impressa">Impressa / Computador</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="font-bold text-slate-600">Folha:</span>
                    {(['auto', 'A4', 'A3'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setFormatoFolha(fmt)}
                        className={`px-2 py-1 rounded-lg font-bold border cursor-pointer ${
                          formatoFolha === fmt
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {fmt === 'auto' ? 'Auto' : fmt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {cameraErro && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                  {cameraErro}
                </div>
              )}

              {/* Barra dedicada de Orientação da Folha (Horizontal/Vertical) e Câmara */}
              {modoCaptura === 'camera' && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/80 border border-indigo-200 rounded-xl px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-indigo-950">Orientação da Pauta:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setOrientacaoCaptura('horizontal');
                        if (cameraAtiva) iniciarCamera('horizontal');
                      }}
                      className={`px-2.5 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                        orientacaoCaptura === 'horizontal'
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <RectangleHorizontal className="w-4 h-4" />
                      <span>Horizontal (Paisagem)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOrientacaoCaptura('vertical');
                        if (cameraAtiva) iniciarCamera('vertical');
                      }}
                      className={`px-2.5 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                        orientacaoCaptura === 'vertical'
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <RectangleVertical className="w-4 h-4" />
                      <span>Vertical (Retrato)</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setRotacaoAoVivo((prev) => (prev === 0 ? 90 : prev === 90 ? 270 : 0))
                      }
                      className={`px-2.5 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                        rotacaoAoVivo !== 0
                          ? 'bg-amber-500 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                      title="Se segurar o telemóvel na vertical para fotografar uma pauta horizontal, rode aqui para guardar a foto já direita"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>
                        {rotacaoAoVivo === 0
                          ? 'Rodar captura (0°)'
                          : `Auto-rodar foto (${rotacaoAoVivo === 90 ? '+90°' : '-90°'})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={abrirCameraTelaCheia}
                      className="px-3 py-1.5 rounded-lg font-black bg-slate-900 hover:bg-slate-800 text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Ecrã Inteiro</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Área principal: câmara ao vivo, pré-visualização da folha ativa, ou dropzone multi-ficheiro */}
              {modoCaptura === 'camera' && mostrarCameraAtiva && !cameraTelaCheia ? (
                <div className="space-y-2">
                  {orientacaoCaptura === 'horizontal' && cameraEhVertical && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2">
                      <span>
                        A câmara está na vertical enquanto a pauta é <strong>horizontal</strong>. Vire o telemóvel de lado (ou toque em <strong>Ecrã Inteiro</strong> / <strong>Auto-rodar foto</strong>).
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setRotacaoAoVivo(rotacaoAoVivo === 90 ? 270 : 90)}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <RotateCw className="w-3 h-3" />
                          <span>Rodar p/ Horizontal</span>
                        </button>
                        <button
                          type="button"
                          onClick={abrirCameraTelaCheia}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Maximize2 className="w-3 h-3" />
                          <span>Abrir Paisagem</span>
                        </button>
                      </div>
                    </div>
                  )}
                  <div
                    className={`relative rounded-2xl overflow-hidden bg-slate-950 border-2 border-slate-800 mx-auto flex items-center justify-center ${
                      orientacaoCaptura === 'horizontal'
                        ? 'w-full aspect-[1.414/1] max-h-[56vh]'
                        : 'aspect-[3/4] max-h-[56vh] max-w-md'
                    }`}
                  >
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-contain transition-transform duration-200"
                      style={
                        rotacaoAoVivo !== 0
                          ? { transform: `rotate(${rotacaoAoVivo}deg) scale(0.72)` }
                          : undefined
                      }
                    />
                    <div
                      className={`pointer-events-none absolute border-2 border-dashed border-sky-300/80 rounded-xl flex items-end justify-center pb-2 ${
                        orientacaoCaptura === 'horizontal' ? 'inset-3 sm:inset-5' : 'inset-4 sm:inset-6'
                      }`}
                    >
                      <span className="px-3 py-1 rounded-full bg-slate-950/80 text-sky-200 text-[11px] font-bold text-center">
                        Folha {folhas.length + 1} · {orientacaoCaptura === 'horizontal' ? 'Modo Horizontal (Paisagem)' : 'Modo Vertical'} · Enquadre toda a folha {formatoFolha === 'auto' ? 'A4/A3' : formatoFolha}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={abrirCameraTelaCheia}
                      className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-slate-950/75 hover:bg-slate-900 text-white text-[11px] font-bold inline-flex items-center gap-1 border border-white/20 cursor-pointer"
                      title="Expandir câmara em ecrã inteiro para enquadrar melhor a folha horizontal"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Expandir</span>
                    </button>
                  </div>
                </div>
              ) : modoCaptura === 'camera' && mostrarCameraAtiva && cameraTelaCheia ? (
                <div className="p-6 rounded-2xl bg-slate-100 border border-slate-300 text-center text-xs font-bold text-slate-700">
                  Câmara aberta em modo ecrã inteiro. Capture as folhas e toque em &quot;Concluir&quot; quando terminar.
                </div>
              ) : folhaAtiva ? (
                <div className="rounded-2xl border border-slate-300 bg-slate-900 p-2 relative">
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[11px] font-black border border-white/15">
                    Folha {folhas.findIndex((f) => f.id === folhaAtiva.id) + 1} de {folhas.length}
                    {folhaAtiva.status === 'lida' && ` • Lida (${folhaAtiva.alunosCount || 0} aluno(s))`}
                  </div>
                  <img
                    src={folhaAtiva.dataUrl}
                    alt="Pré-visualização da folha capturada"
                    className="max-h-[48vh] mx-auto rounded-xl object-contain"
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() => handleRodarFolha(folhaAtiva.id, 270)}
                      className="px-3 py-1.5 bg-white/15 hover:bg-white/25 disabled:opacity-50 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Rodar Esq. 90°</span>
                    </button>
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() => handleRodarFolha(folhaAtiva.id, 90)}
                      className="px-3 py-1.5 bg-white/15 hover:bg-white/25 disabled:opacity-50 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Rodar Dir. 90° ({folhaAtiva.rotacao}°)</span>
                    </button>
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() => handleRemoverFolha(folhaAtiva.id)}
                      className="px-3 py-1.5 bg-red-600/80 hover:bg-red-600 disabled:opacity-50 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remover esta Folha</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-2xl border-2 border-dashed border-blue-400 bg-blue-50/50 hover:bg-blue-50 transition-colors p-10 text-center cursor-pointer space-y-2"
                >
                  <Upload className="w-10 h-10 text-blue-600 mx-auto" />
                  <p className="text-sm font-black text-slate-900">
                    Clique para escolher uma ou várias fotografias da pauta (A4 ou A3)
                  </p>
                  <p className="text-xs text-slate-600">
                    Pode selecionar várias folhas na horizontal ou vertical (ex: Frente/Verso, Folha 1, 2, 3...) e rodar cada uma antes da leitura.
                  </p>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadArquivos}
                className="hidden"
              />
              <input
                ref={nativeCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleUploadArquivos}
                className="hidden"
              />

              {/* Botões de ação da captura / continuidade */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {modoCaptura === 'camera' && mostrarCameraAtiva && !cameraTelaCheia && (
                  <button
                    type="button"
                    disabled={!cameraAtiva || !podeDigitalizar || processando}
                    onClick={() => capturarFoto(false)}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-black inline-flex items-center gap-2 shadow-md cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capturar Folha {folhas.length + 1}</span>
                  </button>
                )}

                {folhas.length > 0 && !(modoCaptura === 'camera' && mostrarCameraAtiva) && (
                  <button
                    type="button"
                    disabled={processando || !podeDigitalizar}
                    onClick={handleAdicionarProximaFolha}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-black inline-flex items-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Escanear / Adicionar Próxima Folha ({folhas.length + 1})</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={processando || !podeDigitalizar}
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  title="Usar a aplicação nativa da câmara do telemóvel para melhor foco e nitidez"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Câmara do Telemóvel</span>
                </button>

                {modoCaptura === 'camera' && mostrarCameraAtiva && (
                  <button
                    type="button"
                    disabled={processando || !podeDigitalizar}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Ou Carregar Fotos</span>
                  </button>
                )}

                {folhas.length > 0 && totalPendentes > 0 && (
                  <button
                    type="button"
                    disabled={processando || !podeDigitalizar}
                    onClick={handleAnalisarTodasFolhas}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-black inline-flex items-center gap-2 shadow-md cursor-pointer"
                  >
                    {processando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>
                      {processando
                        ? progressoTexto || 'A ler folhas...'
                        : totalLidas > 0
                          ? `Concluir e Ler Novas Folhas (${totalPendentes})`
                          : `Concluir e Ler ${folhas.length === 1 ? 'a Folha' : `Todas as Folhas (${folhas.length})`}`}
                    </span>
                  </button>
                )}

                {folhas.length > 0 && totalLidas > 0 && !processando && (
                  <button
                    type="button"
                    onClick={handleAvancarComLidas}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black inline-flex items-center gap-2 shadow-sm cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4" />
                    <span>Rever e Confirmar ({totalLidas} Lida{totalLidas > 1 ? 's' : ''})</span>
                  </button>
                )}
              </div>

              {/* Fila de miniaturas das folhas */}
              {folhas.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-black text-slate-800 inline-flex items-center gap-1.5">
                      <Files className="w-4 h-4 text-blue-700" />
                      <span>
                        Folhas desta pauta: {folhas.length} ({totalLidas} lida{totalLidas === 1 ? '' : 's'}, {totalPendentes} pendente{totalPendentes === 1 ? '' : 's'})
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={processando}
                      onClick={handleLimparTodasFolhas}
                      className="text-[11px] font-bold text-red-700 hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      Limpar todas
                    </button>
                  </div>

                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {folhas.map((f, idx) => {
                      const ativa = f.id === folhaAtivaId && !mostrarCameraAtiva;
                      return (
                        <div
                          key={f.id}
                          onClick={() => {
                            pararCamera();
                            setMostrarCameraAtiva(false);
                            setFolhaAtivaId(f.id);
                          }}
                          className={`relative shrink-0 w-28 rounded-xl border-2 overflow-hidden bg-white cursor-pointer transition-all ${
                            ativa
                              ? 'border-blue-600 ring-2 ring-blue-200'
                              : f.status === 'erro'
                                ? 'border-red-400'
                                : f.status === 'lida'
                                  ? 'border-emerald-400'
                                  : 'border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <img src={f.dataUrl} alt={`Folha ${idx + 1}`} className="w-full h-20 object-cover" />
                          <div className="p-1.5 text-center space-y-0.5">
                            <div className="text-[10px] font-black text-slate-900">Folha {idx + 1}</div>
                            {f.status === 'pendente' && (
                              <div className="text-[9px] font-bold text-slate-500">Pronta p/ ler</div>
                            )}
                            {f.status === 'lendo' && (
                              <div className="text-[9px] font-bold text-blue-600 inline-flex items-center gap-0.5">
                                <Loader2 className="w-2.5 h-2.5 animate-spin" /> A ler...
                              </div>
                            )}
                            {f.status === 'lida' && (
                              <div className="text-[9px] font-bold text-emerald-700 inline-flex items-center gap-0.5">
                                <CheckCircle2 className="w-2.5 h-2.5" /> {f.alunosCount || 0} aluno(s)
                              </div>
                            )}
                            {f.status === 'erro' && (
                              <div className="text-[9px] font-bold text-red-600 truncate" title={f.erro}>
                                Erro (toque)
                              </div>
                            )}
                          </div>
                          {!processando && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoverFolha(f.id);
                              }}
                              className="absolute top-1 right-1 p-0.5 rounded-full bg-slate-900/75 hover:bg-red-600 text-white cursor-pointer"
                              title="Remover folha"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {/* Atalho para adicionar mais */}
                    <button
                      type="button"
                      disabled={processando || !podeDigitalizar}
                      onClick={handleAdicionarProximaFolha}
                      className="shrink-0 w-24 min-h-[112px] rounded-xl border-2 border-dashed border-blue-300 hover:border-blue-500 hover:bg-blue-50/70 text-blue-700 flex flex-col items-center justify-center gap-1 text-[10px] font-black cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-5 h-5" />
                      <span>Folha {folhas.length + 1}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {etapa === 'revisao' && (
            <div className="space-y-4">
              {/* Resumo da leitura unificada */}
              <div
                className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  confiancaGeral === 'alta'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : confiancaGeral === 'baixa'
                      ? 'bg-red-50 border-red-200 text-red-950'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                <div>
                  <strong>
                    {totalFolhasConsolidadas} folha(s) reunida(s)
                  </strong>{' '}
                  · Confiança: <strong>{confiancaGeral.toUpperCase()}</strong> ·{' '}
                  <span>
                    {tipoPautaFinal === 'geral'
                      ? `Pauta Geral (${colunasDisciplinas.length} disciplina(s))`
                      : 'Pauta de 1 Disciplina'}
                  </span>{' '}
                  · Escrita: <strong>{tipoEscritaFinal}</strong> · <strong>{linhas.length}</strong> aluno(s) único(s).
                  {observacoesLeitura && <p className="text-[11px] mt-0.5 opacity-90">{observacoesLeitura}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdicionarProximaFolha()}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Escanear Mais Folhas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoPautaFinal((t) => (t === 'disciplina' ? 'geral' : 'disciplina'))}
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-bold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>{tipoPautaFinal === 'geral' ? 'Ver como 1 Disciplina' : 'Ver como Várias Disciplinas'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEtapa('captura');
                      setMostrarCameraAtiva(false);
                    }}
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-bold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Ver Folhas ({folhas.length})</span>
                  </button>
                </div>
              </div>

              {/* Aviso de bloqueio de período para perfis não-direção */}
              {gravacaoBloqueadaPorPeriodo && (
                <div className="p-3 rounded-xl bg-red-50 border-2 border-red-300 text-red-900 text-xs font-bold flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {bloqueioPeriodoAtual.motivo} Selecione um trimestre aberto ou peça à Direção/Subdiretor Pedagógico para reabrir o período.
                  </span>
                </div>
              )}

              {/* Resumo de cabeçalho institucional e linha de títulos detetados para adaptação antes da confirmação */}
              {(metaDetetado.escolaCabecalho || metaDetetado.tituloPauta || (metaDetetado.colunasDetectadas && metaDetetado.colunasDetectadas.length > 0)) && (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-black text-sky-900">Cabeçalho adaptado da folha:</span>
                    {metaDetetado.tituloPauta && (
                      <span className="font-semibold text-sky-800">{metaDetetado.tituloPauta}</span>
                    )}
                    {metaDetetado.escolaCabecalho && (
                      <span className="text-sky-700">· {metaDetetado.escolaCabecalho}</span>
                    )}
                  </div>
                  {metaDetetado.colunasDetectadas && metaDetetado.colunasDetectadas.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] font-bold text-sky-800">Títulos das colunas lidos:</span>
                      {metaDetetado.colunasDetectadas.map((col, idx) => (
                        <span
                          key={`${col}-${idx}`}
                          className="px-2 py-0.5 rounded-md bg-white border border-sky-300 text-[10px] font-bold text-sky-900"
                        >
                          {col}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-[11px] text-sky-800/90">
                    Os dados abaixo foram adequados a partir do cabeçalho e iniciam na linha dos títulos das colunas. Confirme ou ajuste antes de gravar.
                  </p>
                </div>
              )}

              {/* Confirmação completa de metadados */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-black text-slate-800 mb-1">Ano Letivo *</label>
                    <input
                      list="ocr-anos-list"
                      value={anoLectivoConfirmado}
                      onChange={(e) => setAnoLectivoConfirmado(e.target.value)}
                      placeholder="Ex: 2025/2026"
                      className="w-full px-2.5 py-2 border-2 border-blue-400 rounded-lg bg-white font-bold text-slate-900"
                    />
                    <datalist id="ocr-anos-list">
                      {anosDisponiveis.map((a) => (
                        <option key={a} value={a} />
                      ))}
                    </datalist>
                    {metaDetetado.anoLectivo && (
                      <span className="text-[10px] text-slate-500">Lido: {metaDetetado.anoLectivo}</span>
                    )}
                  </div>

                  <div>
                    <label className="block font-black text-slate-800 mb-1">Classe *</label>
                    <select
                      value={classeConfirmada}
                      onChange={(e) => handleAlterarClasseConfirmada(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                    >
                      <option value="">Selecione a classe...</option>
                      {TODAS_CLASSES_OFICIAIS_MED.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls} Classe
                        </option>
                      ))}
                    </select>
                    {metaDetetado.classe && (
                      <span className="text-[10px] text-slate-500">Lido: {metaDetetado.classe}</span>
                    )}
                  </div>

                  <div>
                    <label className="block font-black text-slate-800 mb-1">Turma *</label>
                    <select
                      value={turmaIdConfirmada}
                      onChange={(e) => handleAlterarTurmaConfirmada(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                    >
                      {turmas.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nome} ({t.classe}
                          {t.curso ? ` · ${t.curso}` : ''})
                        </option>
                      ))}
                      {podeCriarEstrutura && <option value="__NOVA__">+ Criar nova turma em falta</option>}
                    </select>
                    {turmaIdConfirmada === '__NOVA__' && (
                      <input
                        type="text"
                        value={novaTurmaNome}
                        onChange={(e) => setNovaTurmaNome(e.target.value)}
                        placeholder="Nome da nova turma (ex: 10ª A)"
                        className="mt-1.5 w-full px-2.5 py-1.5 border border-indigo-400 rounded-lg bg-white font-bold text-slate-900"
                      />
                    )}
                    {metaDetetado.turma && (
                      <span className="text-[10px] text-slate-500">Lido: {metaDetetado.turma}</span>
                    )}
                  </div>

                  <div>
                    <label className="block font-black text-slate-800 mb-1">Período *</label>
                    <select
                      value={trimestreConfirmado}
                      onChange={(e) => setTrimestreConfirmado(e.target.value as any)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                    >
                      <option value="1">1º Trimestre</option>
                      <option value="2">2º Trimestre</option>
                      <option value="3">3º Trimestre</option>
                      <option value="anual">Pauta Anual / Final</option>
                    </select>
                    <span
                      className={`text-[10px] font-bold ${
                        gravacaoBloqueadaPorPeriodo ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {gravacaoBloqueadaPorPeriodo ? 'Período fechado para este perfil' : 'Período disponível para gravação'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  <div className={ehSegundoCicloClasse ? 'ring-2 ring-indigo-300 rounded-lg p-1.5 bg-indigo-50/40' : ''}>
                    <label className="block font-black text-slate-800 mb-1">
                      Curso / Área {ehSegundoCicloClasse ? '(IIº Ciclo *)' : '(Opcional)'}
                    </label>
                    <input
                      list="ocr-cursos-list"
                      value={cursoConfirmado}
                      onChange={(e) => setCursoConfirmado(e.target.value)}
                      placeholder={ehSegundoCicloClasse ? 'Ex: Ciências Físicas e Biológicas' : 'Tronco comum'}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                    />
                    <datalist id="ocr-cursos-list">
                      {cursosDisponiveis.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                    {metaDetetado.curso && (
                      <span className="text-[10px] text-slate-500">Lido: {metaDetetado.curso}</span>
                    )}
                  </div>

                  <div>
                    <label className="block font-black text-slate-800 mb-1">Turno</label>
                    <select
                      value={turnoConfirmado}
                      onChange={(e) => setTurnoConfirmado(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                    >
                      <option value="Manhã">Manhã</option>
                      <option value="Tarde">Tarde</option>
                      <option value="Noite">Noite</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-black text-slate-800 mb-1">Sala</label>
                    <input
                      type="text"
                      value={salaConfirmada}
                      onChange={(e) => setSalaConfirmada(e.target.value)}
                      placeholder="Ex: Sala 04"
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-black text-slate-800 mb-1">Escala</label>
                    <select
                      value={escalaConfirmada}
                      onChange={(e) => setEscalaConfirmada(Number(e.target.value) === 10 ? 10 : 20)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                    >
                      <option value={10}>0 a 10 (Primário)</option>
                      <option value={20}>0 a 20 (Secundário)</option>
                    </select>
                  </div>
                </div>

                {/* Disciplina única */}
                {tipoPautaFinal === 'disciplina' && (
                  <div className="pt-1 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-black text-slate-800 mb-1">Disciplina *</label>
                      <select
                        value={disciplinaIdConfirmada}
                        onChange={(e) => setDisciplinaIdConfirmada(e.target.value)}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                      >
                        {disciplinas.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.nome}
                          </option>
                        ))}
                        {podeCriarEstrutura && <option value="__NOVA__">+ Criar nova disciplina</option>}
                      </select>
                      {metaDetetado.disciplina && (
                        <span className="text-[10px] text-slate-500">Lido na folha: {metaDetetado.disciplina}</span>
                      )}
                    </div>
                    {disciplinaIdConfirmada === '__NOVA__' && (
                      <div>
                        <label className="block font-black text-slate-800 mb-1">Nome da Nova Disciplina *</label>
                        <input
                          type="text"
                          value={novaDisciplinaNome}
                          onChange={(e) => setNovaDisciplinaNome(e.target.value)}
                          placeholder="Ex: Matemática Aplicada"
                          className="w-full px-2.5 py-2 border border-indigo-400 rounded-lg bg-white font-bold text-slate-900"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Mapeamento de disciplinas em pauta geral */}
                {tipoPautaFinal === 'geral' && (
                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-slate-800">
                        Mapeamento das Disciplinas Detetadas ({colunasAtivas.length} ativa(s))
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Associe cada coluna a uma disciplina existente ou crie automaticamente.
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {colunasDisciplinas.map((col, idx) => (
                        <div key={col.key} className="bg-white border border-slate-200 rounded-lg p-2 space-y-1">
                          <div className="text-[11px] font-black text-indigo-900 truncate" title={col.nomeDetectado}>
                            {col.nomeDetectado}
                          </div>
                          <select
                            value={col.disciplinaIdDestino}
                            onChange={(e) =>
                              setColunasDisciplinas((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, disciplinaIdDestino: e.target.value } : c))
                              )
                            }
                            className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold bg-white"
                          >
                            {disciplinas.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.nome}
                              </option>
                            ))}
                            {podeCriarEstrutura && <option value="__NOVA__">+ Criar nova ("{col.nomeDetectado}")</option>}
                            <option value="__IGNORAR__">— Ignorar esta coluna —</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Modo de inserção */}
              <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black text-blue-950">Modo de inserção:</span>
                  <button
                    type="button"
                    onClick={() => setModoInsercao('preencher_faltas')}
                    className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                      modoInsercao === 'preencher_faltas'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Preencher apenas dados em falta (Recomendado)
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoInsercao('substituir')}
                    className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                      modoInsercao === 'substituir'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Atualizar/substituir notas com a folha
                  </button>
                </div>
                <span className="text-[11px] text-blue-900">
                  {modoInsercao === 'preencher_faltas'
                    ? 'As notas e dados já existentes no sistema NÃO serão apagados nem alterados.'
                    : 'Os valores lidos das folhas substituirão as notas existentes nos mesmos campos.'}
                </span>
              </div>

              {/* Resumo da comparação de nomes com toda a escola */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-slate-900">
                    Comparação automática com os {todosAlunosEscola.length} aluno(s) registados na escola:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {totalNaTurma} na turma
                    </span>
                    {totalOutraTurma > 0 && (
                      <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800">
                        {totalOutraTurma} noutra turma
                      </span>
                    )}
                    {totalProvaveis > 0 && (
                      <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                        {totalProvaveis} semelhante(s) p/ rever
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                      {totalNovos} novo(s) → pré-cadastro padrão
                    </span>
                  </div>
                </div>
                {totalNovos > 0 && (
                  <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    {podeConfirmarPreCadastro
                      ? `Os ${totalNovos} estudante(s) não encontrados serão criados como Pré-Cadastro Padrão (código PRE-) para confirmação na lista de Estudantes pelo Diretor, Subdiretor Pedagógico ou Secretaria — ou marque a opção abaixo para confirmar já.`
                      : `Os ${totalNovos} estudante(s) não encontrados serão criados como Pré-Cadastro Padrão (código PRE-) e ficarão a aguardar confirmação oficial do Diretor, Subdiretor Pedagógico ou Secretaria.`}
                  </p>
                )}
              </div>

              {/* Opções de criação automática */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={criarNovosAlunos}
                      onChange={(e) => setCriarNovosAlunos(e.target.checked)}
                      className="rounded text-blue-600"
                    />
                    <span>Criar pré-cadastro padrão p/ não encontrados ({totalNovos})</span>
                  </label>
                  {podeConfirmarPreCadastro && criarNovosAlunos && totalNovos > 0 && (
                    <label className="inline-flex items-center gap-2 font-semibold text-emerald-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmarPreCadastrosNaImportacao}
                        onChange={(e) => setConfirmarPreCadastrosNaImportacao(e.target.checked)}
                        className="rounded text-emerald-600"
                      />
                      <span>Confirmar pré-cadastros imediatamente</span>
                    </label>
                  )}
                  {podeCriarEstrutura && (
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={criarEstruturaEmFalta}
                        onChange={(e) => setCriarEstruturaEmFalta(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <span>Criar turma/disciplinas em falta automaticamente</span>
                    </label>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleAdicionarLinhaManual}
                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Linha</span>
                </button>
              </div>

              {/* Tabela editável — 1 disciplina */}
              {tipoPautaFinal === 'disciplina' && (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900 text-white text-[10px] uppercase font-bold">
                      <tr>
                        <th className="p-2 w-8 text-center">✓</th>
                        <th className="p-2 w-12">Nº</th>
                        <th className="p-2 min-w-[210px]">Nome Completo</th>
                        <th className="p-2 w-14">Gén.</th>
                        <th className="p-2 w-28">BI / Doc.</th>
                        <th className="p-2 w-16">MAC</th>
                        <th className="p-2 w-16">NPP</th>
                        <th className="p-2 w-16">NPT</th>
                        <th className="p-2 w-16">MT</th>
                        <th className="p-2 w-16">Exame</th>
                        <th className="p-2 w-16">MF</th>
                        <th className="p-2 w-24">Estado</th>
                        <th className="p-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {linhas.map((row) => (
                        <tr key={row.tempId} className={row.confiancaLinha === 'baixa' ? 'bg-amber-50/70' : 'bg-white'}>
                          <td className="p-1.5 text-center">
                            <input
                              type="checkbox"
                              checked={row.selecionado}
                              onChange={(e) => handleAtualizarLinha(row.tempId, 'selecionado', e.target.checked)}
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              value={row.numero}
                              onChange={(e) => handleAtualizarLinha(row.tempId, 'numero', e.target.value)}
                              className="w-11 px-1 py-1 border border-slate-200 rounded text-center font-mono"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.nomeCompleto}
                              onChange={(e) => handleAtualizarLinha(row.tempId, 'nomeCompleto', e.target.value)}
                              className="w-full px-2 py-1 border border-slate-200 rounded font-semibold text-slate-900"
                            />
                            {totalFolhasConsolidadas > 1 && row.folhasOrigem.length > 0 && (
                              <span className="inline-block mt-0.5 text-[10px] font-bold text-indigo-700">
                                Origem: {row.folhasOrigem.map((n) => `F${n}`).join('+')}
                              </span>
                            )}
                          </td>
                          <td className="p-1.5">
                            <select
                              value={row.genero}
                              onChange={(e) => handleAtualizarLinha(row.tempId, 'genero', e.target.value)}
                              className="w-12 px-1 py-1 border border-slate-200 rounded"
                            >
                              <option value="">—</option>
                              <option value="M">M</option>
                              <option value="F">F</option>
                            </select>
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.numeroBI}
                              onChange={(e) => handleAtualizarLinha(row.tempId, 'numeroBI', e.target.value)}
                              className="w-24 px-1.5 py-1 border border-slate-200 rounded text-[11px]"
                              placeholder="Opcional"
                            />
                          </td>
                          {(['mac', 'npp', 'npt', 'mt', 'exame', 'mf'] as const).map((campo) => (
                            <td key={campo} className="p-1.5">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={row[campo]}
                                onChange={(e) => handleAtualizarLinha(row.tempId, campo, e.target.value)}
                                className="w-14 px-1.5 py-1 border border-slate-200 rounded text-center font-mono font-bold"
                                placeholder="—"
                              />
                            </td>
                          ))}
                          <td className="p-1.5 min-w-[165px]">
                            {row.matchedAlunoId ? (
                              <div className="space-y-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                    row.matchStatus === 'outra_turma'
                                      ? 'bg-sky-100 text-sky-900'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  {row.matchStatus === 'outra_turma'
                                    ? `Outra turma (${mapaTurmasNome.get(row.sugestaoTurmaId || '') || 'Escola'})`
                                    : 'Existente na turma'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAssociarAlunoManual(row.tempId, '')}
                                  className="block text-[10px] font-bold text-slate-500 hover:text-amber-800 hover:underline cursor-pointer"
                                >
                                  Tratar como novo
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                  <UserPlus className="w-3 h-3 shrink-0" />
                                  {row.matchStatus === 'provavel' ? 'Rever / Pré-Cadastro' : 'Pré-Cadastro'}
                                </span>
                                {row.sugestaoAlunoId && row.sugestaoAlunoNome && (
                                  <button
                                    type="button"
                                    onClick={() => handleAssociarAlunoManual(row.tempId, row.sugestaoAlunoId!)}
                                    className="block text-left text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer leading-tight"
                                    title={`Associar a ${row.sugestaoAlunoNome}`}
                                  >
                                    <Link2 className="w-2.5 h-2.5 inline mr-0.5" />
                                    É {row.sugestaoAlunoNome}?
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoverLinha(row.tempId)}
                              className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Remover linha"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tabela editável — pauta geral (várias disciplinas) */}
              {tipoPautaFinal === 'geral' && (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-900 text-white text-[10px] uppercase font-bold">
                      <tr>
                        <th className="p-2 w-8 text-center">✓</th>
                        <th className="p-2 w-10">Nº</th>
                        <th className="p-2 min-w-[210px]">Nome Completo</th>
                        <th className="p-2 w-12">Gén.</th>
                        {colunasAtivas.map((col) => (
                          <th key={col.key} className="p-2 text-center min-w-[78px]" title={col.nomeDetectado}>
                            <div className="truncate max-w-[90px] mx-auto">{col.nomeDetectado}</div>
                            <div className="text-[9px] text-sky-300 font-normal">
                              {trimestreConfirmado === 'anual' ? 'MF' : 'MT'}
                            </div>
                          </th>
                        ))}
                        <th className="p-2 w-20 text-center">Detalhe</th>
                        <th className="p-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {linhas.map((row) => {
                        const expandida = linhaExpandida === row.tempId;
                        const campoPrincipal: 'mf' | 'mt' = trimestreConfirmado === 'anual' ? 'mf' : 'mt';
                        return (
                          <React.Fragment key={row.tempId}>
                            <tr className={row.confiancaLinha === 'baixa' ? 'bg-amber-50/70' : 'bg-white'}>
                              <td className="p-1.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={row.selecionado}
                                  onChange={(e) => handleAtualizarLinha(row.tempId, 'selecionado', e.target.checked)}
                                />
                              </td>
                              <td className="p-1.5 text-center font-mono">{row.numero}</td>
                              <td className="p-1.5">
                                <input
                                  type="text"
                                  value={row.nomeCompleto}
                                  onChange={(e) => handleAtualizarLinha(row.tempId, 'nomeCompleto', e.target.value)}
                                  className="w-full px-2 py-1 border border-slate-200 rounded font-semibold text-slate-900"
                                />
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                  {row.matchedAlunoId ? (
                                    <>
                                      <span
                                        className={`text-[10px] font-bold ${
                                          row.matchStatus === 'outra_turma' ? 'text-sky-800' : 'text-emerald-700'
                                        }`}
                                      >
                                        {row.matchStatus === 'outra_turma'
                                          ? `Existente (${mapaTurmasNome.get(row.sugestaoTurmaId || '') || 'outra turma'})`
                                          : 'Existente na turma'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleAssociarAlunoManual(row.tempId, '')}
                                        className="text-[10px] text-slate-500 hover:text-amber-800 underline cursor-pointer"
                                      >
                                        Novo
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <span className="text-[10px] font-bold text-amber-800">
                                        {row.matchStatus === 'provavel' ? 'Semelhante / Pré-Cadastro' : 'Pré-Cadastro padrão'}
                                      </span>
                                      {row.sugestaoAlunoId && row.sugestaoAlunoNome && (
                                        <button
                                          type="button"
                                          onClick={() => handleAssociarAlunoManual(row.tempId, row.sugestaoAlunoId!)}
                                          className="text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                                        >
                                          Associar a {row.sugestaoAlunoNome}
                                        </button>
                                      )}
                                    </>
                                  )}
                                  {totalFolhasConsolidadas > 1 && row.folhasOrigem.length > 0 && (
                                    <span className="text-[10px] font-bold text-indigo-700">
                                      {row.folhasOrigem.map((n) => `F${n}`).join('+')}
                                    </span>
                                  )}
                                  {row.numeroBI && <span className="text-[10px] text-slate-500">BI: {row.numeroBI}</span>}
                                </div>
                              </td>
                              <td className="p-1.5">
                                <select
                                  value={row.genero}
                                  onChange={(e) => handleAtualizarLinha(row.tempId, 'genero', e.target.value)}
                                  className="w-12 px-1 py-1 border border-slate-200 rounded"
                                >
                                  <option value="">—</option>
                                  <option value="M">M</option>
                                  <option value="F">F</option>
                                </select>
                              </td>
                              {colunasAtivas.map((col) => {
                                const cell = row.notasPorDisciplina[col.key] || emptyCell();
                                const valorVisivel = cell[campoPrincipal] || cell.mt || cell.mf || '';
                                return (
                                  <td key={col.key} className="p-1.5 text-center">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      value={valorVisivel}
                                      onChange={(e) =>
                                        handleAtualizarNotaMatriz(row.tempId, col.key, campoPrincipal, e.target.value)
                                      }
                                      className="w-14 px-1.5 py-1 border border-slate-200 rounded text-center font-mono font-bold"
                                      placeholder="—"
                                    />
                                  </td>
                                );
                              })}
                              <td className="p-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => setLinhaExpandida(expandida ? null : row.tempId)}
                                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  {expandida ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                  <span>MAC</span>
                                </button>
                              </td>
                              <td className="p-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoverLinha(row.tempId)}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                            {expandida && (
                              <tr className="bg-slate-50">
                                <td colSpan={colunasAtivas.length + 6} className="p-3">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                    {colunasAtivas.map((col) => {
                                      const cell = row.notasPorDisciplina[col.key] || emptyCell();
                                      return (
                                        <div key={col.key} className="bg-white border border-slate-200 rounded-lg p-2">
                                          <div className="text-[10px] font-black text-slate-800 mb-1 truncate">
                                            {col.nomeDetectado}
                                          </div>
                                          <div className="grid grid-cols-6 gap-1">
                                            {(['mac', 'npp', 'npt', 'mt', 'exame', 'mf'] as const).map((cp) => (
                                              <div key={cp}>
                                                <label className="block text-[9px] uppercase text-slate-500 text-center">
                                                  {cp}
                                                </label>
                                                <input
                                                  type="text"
                                                  inputMode="decimal"
                                                  value={cell[cp]}
                                                  onChange={(e) =>
                                                    handleAtualizarNotaMatriz(row.tempId, col.key, cp, e.target.value)
                                                  }
                                                  className="w-full px-1 py-0.5 border border-slate-200 rounded text-center font-mono text-[11px]"
                                                  placeholder="—"
                                                />
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                      {linhas.length === 0 && (
                        <tr>
                          <td colSpan={colunasAtivas.length + 6} className="p-6 text-center text-slate-500 italic">
                            Nenhum estudante foi detetado nas folhas. Adicione mais folhas ou insira linhas manualmente.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-slate-600 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
            {etapa === 'revisao' ? (
              <span>
                <strong>{totalFolhasConsolidadas}</strong> folha(s) · <strong>{totalSelecionados}</strong> selecionado(s) ·{' '}
                <strong>
                  {turmaIdConfirmada === '__NOVA__' ? novaTurmaNome || 'Nova Turma' : turmaSelecionada?.nome || 'Turma'}
                </strong>{' '}
                ({classeConfirmada || '—'}) · Ano <strong>{anoLectivoConfirmado || '—'}</strong> · Modo:{' '}
                <strong>{modoInsercao === 'preencher_faltas' ? 'Apenas em falta' : 'Substituir'}</strong>
              </span>
            ) : (
              <span>
                {folhas.length > 0
                  ? `${folhas.length} folha(s) adicionada(s). Continue a escanear ou conclua para confirmar tudo de uma só vez.`
                  : 'Pode digitalizar várias folhas (A4/A3) e confirmar todos os dados de uma única vez.'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                pararCamera();
                onClose();
              }}
              className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl text-xs font-bold cursor-pointer"
            >
              Fechar
            </button>
            {etapa === 'revisao' && (
              <button
                type="button"
                disabled={gravando || !podeDigitalizar || gravacaoBloqueadaPorPeriodo || totalSelecionados === 0}
                onClick={handleConfirmarInsercao}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                {gravando ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />}
                <span>
                  {gravando
                    ? 'A gravar...'
                    : `Confirmar Tudo (${totalFolhasConsolidadas} folha${totalFolhasConsolidadas === 1 ? '' : 's'})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Câmara em Ecrã Inteiro (Paisagem / Horizontal otimizada para folhas A4 e A3) */}
      {cameraTelaCheia && (
        <div className="fixed inset-0 z-[70] bg-black flex flex-col">
          {/* Topo */}
          <div className="px-4 py-2.5 bg-black/80 text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="text-xs font-black flex items-center gap-2">
              <Camera className="w-4 h-4 text-sky-400" />
              <span>
                Folha {folhas.length + 1} · {orientacaoCaptura === 'horizontal' ? 'Horizontal (Paisagem)' : 'Vertical'}
              </span>
              {folhas.length > 0 && (
                <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px]">
                  {folhas.length} capturada(s)
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nova = orientacaoCaptura === 'horizontal' ? 'vertical' : 'horizontal';
                  setOrientacaoCaptura(nova);
                  iniciarCamera(nova);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                {orientacaoCaptura === 'horizontal' ? (
                  <>
                    <RectangleVertical className="w-3.5 h-3.5" />
                    <span>Vertical</span>
                  </>
                ) : (
                  <>
                    <RectangleHorizontal className="w-3.5 h-3.5" />
                    <span>Horizontal</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  setRotacaoAoVivo((prev) => (prev === 0 ? 90 : prev === 90 ? 270 : 0))
                }
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  rotacaoAoVivo !== 0 ? 'bg-amber-500 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{rotacaoAoVivo}°</span>
              </button>
              <button
                type="button"
                onClick={fecharCameraTelaCheia}
                className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>

          {/* Área de vídeo ocupando todo o espaço */}
          <div className="relative flex-1 overflow-hidden flex items-center justify-center bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-contain transition-transform duration-200"
              style={
                rotacaoAoVivo !== 0
                  ? { transform: `rotate(${rotacaoAoVivo}deg) scale(0.75)` }
                  : undefined
              }
            />
            <div className="pointer-events-none absolute inset-4 sm:inset-8 flex items-center justify-center">
              <div
                className={`border-2 border-dashed border-sky-300/85 rounded-xl flex items-end justify-center pb-2 ${
                  orientacaoCaptura === 'horizontal'
                    ? 'w-full max-w-5xl aspect-[1.414/1] max-h-full'
                    : 'h-full max-h-[82vh] aspect-[1/1.414] max-w-full'
                }`}
              >
                <span className="px-3 py-1 rounded-full bg-black/75 text-sky-200 text-[11px] font-bold text-center">
                  {orientacaoCaptura === 'horizontal' && cameraEhVertical && rotacaoAoVivo === 0
                    ? 'Vire o telemóvel na horizontal ou toque no botão de rotação acima'
                    : `Alinhe os 4 cantos da folha ${formatoFolha === 'auto' ? 'A4/A3' : formatoFolha}`}
                </span>
              </div>
            </div>
          </div>

          {/* Rodapé com disparo contínuo */}
          <div className="px-4 py-3 bg-black/90 flex items-center justify-center gap-4 shrink-0">
            <button
              type="button"
              disabled={!cameraAtiva || !podeDigitalizar || processando}
              onClick={() => capturarFoto(true)}
              className="px-7 py-3 rounded-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-black inline-flex items-center gap-2 shadow-lg cursor-pointer"
            >
              <Camera className="w-5 h-5" />
              <span>Capturar Folha {folhas.length + 1}</span>
            </button>
            {folhas.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const ultima = folhas[folhas.length - 1];
                  if (ultima) setFolhaAtivaId(ultima.id);
                  setMostrarCameraAtiva(false);
                  fecharCameraTelaCheia();
                  pararCamera();
                }}
                className="px-5 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Concluir ({folhas.length})</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
