import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  RotateCw,
  RefreshCw,
  Plus,
  Trash2,
  FileCheck2,
  ShieldCheck,
  Sparkles,
  ScanLine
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
import { normalizarClasse } from '../services/academicHierarchyService';

interface OcrAlunoRow {
  tempId: string;
  selecionado: boolean;
  numero: number;
  nomeCompleto: string;
  genero: 'M' | 'F' | '';
  mac: string;
  npp: string;
  npt: string;
  mt: string;
  exame: string;
  mf: string;
  observacao: string;
  confiancaLinha: 'alta' | 'media' | 'baixa';
  matchedAlunoId?: string;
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

function normalizarNomeComparacao(txt: string): string {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function similaridadeNomes(a: string, b: string): number {
  const na = normalizarNomeComparacao(a);
  const nb = normalizarNomeComparacao(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  const pa = new Set(na.split(' ').filter((w) => w.length > 1));
  const pb = new Set(nb.split(' ').filter((w) => w.length > 1));
  if (pa.size === 0 || pb.size === 0) return 0;
  let comuns = 0;
  pa.forEach((w) => {
    if (pb.has(w)) comuns++;
  });
  return comuns / Math.max(pa.size, pb.size);
}

function parseNotaInput(val: string, escalaMax: number): number | undefined {
  const limpa = val.replace(/,/g, '.').trim();
  if (!limpa) return undefined;
  const num = Number(limpa);
  if (!Number.isFinite(num) || num < 0 || num > escalaMax) return undefined;
  return Math.round(num * 10) / 10;
}

function redimensionarParaOcr(
  source: HTMLImageElement | HTMLCanvasElement,
  maxDim = 2400,
  rotacaoGraus = 0
): { dataUrl: string; mimeType: 'image/jpeg'; base64: string } {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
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

  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return { dataUrl, mimeType: 'image/jpeg', base64 };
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
  const podeConfirmar = dbService.isRoleDirecaoPedagogica(currentUser.role);

  const [etapa, setEtapa] = useState<'captura' | 'revisao'>('captura');
  const [modoCaptura, setModoCaptura] = useState<'camera' | 'ficheiro'>('camera');
  const [formatoFolha, setFormatoFolha] = useState<'auto' | 'A4' | 'A3'>('auto');
  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [cameraErro, setCameraErro] = useState<string | null>(null);
  const [imagemPreview, setImagemPreview] = useState<string | null>(null);
  const [imagemMime, setImagemMime] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [imagemBase64, setImagemBase64] = useState<string>('');
  const [rotacao, setRotacao] = useState(0);
  const [processando, setProcessando] = useState(false);
  const [erroOcr, setErroOcr] = useState<string | null>(null);
  const [observacoesLeitura, setObservacoesLeitura] = useState<string>('');
  const [confiancaGeral, setConfiancaGeral] = useState<'alta' | 'media' | 'baixa'>('media');

  // Campos de confirmação para destino dos dados
  const [anoLectivoConfirmado, setAnoLectivoConfirmado] = useState<string>(escola.anoLectivoActivo || '');
  const [turmaIdConfirmada, setTurmaIdConfirmada] = useState<string>(initialTurmaId || turmas[0]?.id || '');
  const [disciplinaIdConfirmada, setDisciplinaIdConfirmada] = useState<string>(initialDisciplinaId || disciplinas[0]?.id || '');
  const [trimestreConfirmado, setTrimestreConfirmado] = useState<'1' | '2' | '3' | 'anual'>(initialTrimestre);
  const [escalaConfirmada, setEscalaConfirmada] = useState<10 | 20>(20);
  const [criarNovosAlunos, setCriarNovosAlunos] = useState<boolean>(true);
  const [linhas, setLinhas] = useState<OcrAlunoRow[]>([]);
  const [gravando, setGravando] = useState(false);
  const [metaDetetado, setMetaDetetado] = useState<{
    anoLectivo?: string;
    classe?: string;
    turma?: string;
    curso?: string;
    disciplina?: string;
  }>({});

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const anosDisponiveis = useMemo(() => {
    const lista = dbService.getAnosLectivos(escola.id);
    const set = new Set<string>(lista);
    if (escola.anoLectivoActivo) set.add(escola.anoLectivoActivo);
    if (anoLectivoConfirmado) set.add(anoLectivoConfirmado);
    return Array.from(set).filter(Boolean).sort((a, b) => b.localeCompare(a));
  }, [escola.id, escola.anoLectivoActivo, anoLectivoConfirmado]);

  const turmaSelecionada = useMemo(
    () => turmas.find((t) => t.id === turmaIdConfirmada),
    [turmas, turmaIdConfirmada]
  );

  const alunosDaTurma = useMemo(
    () => alunos.filter((a) => (!a.escolaId || a.escolaId === escola.id) && (!turmaIdConfirmada || a.turmaId === turmaIdConfirmada)),
    [alunos, escola.id, turmaIdConfirmada]
  );

  const pararCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      streamRef.current = null;
    }
    setCameraAtiva(false);
  };

  useEffect(() => {
    if (!isOpen) {
      pararCamera();
      return;
    }
    setAnoLectivoConfirmado(escola.anoLectivoActivo || '');
    if (initialTurmaId) setTurmaIdConfirmada(initialTurmaId);
    if (initialDisciplinaId) setDisciplinaIdConfirmada(initialDisciplinaId);
    setTrimestreConfirmado(initialTrimestre);
    if (modoCaptura === 'camera' && !imagemPreview && etapa === 'captura') {
      iniciarCamera();
    }
    return () => pararCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const iniciarCamera = async () => {
    pararCamera();
    setCameraErro(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraErro('Este navegador não disponibiliza acesso direto à câmara. Utilize "Carregar Fotografia".');
      setModoCaptura('ficheiro');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 2560 },
          height: { ideal: 1440 }
        }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraAtiva(true);
    } catch {
      setCameraErro('Não foi possível abrir a câmara (verifique as permissões). Pode carregar uma foto da galeria ou do computador.');
      setModoCaptura('ficheiro');
    }
  };

  const capturarFoto = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1920;
    canvas.height = video.videoHeight || 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { dataUrl, mimeType, base64 } = redimensionarParaOcr(canvas, 2400, 0);
    setImagemPreview(dataUrl);
    setImagemMime(mimeType);
    setImagemBase64(base64);
    setRotacao(0);
    setErroOcr(null);
    pararCamera();
  };

  const handleUploadArquivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErroOcr('Formato inválido. Selecione uma imagem JPEG, PNG ou WebP.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        try {
          const { dataUrl, mimeType, base64 } = redimensionarParaOcr(img, 2400, 0);
          setImagemPreview(dataUrl);
          setImagemMime(mimeType);
          setImagemBase64(base64);
          setRotacao(0);
          setErroOcr(null);
          pararCamera();
        } catch {
          setErroOcr('Não foi possível preparar a imagem selecionada.');
        }
      };
      img.onerror = () => setErroOcr('Ficheiro de imagem corrompido ou não suportado.');
      img.src = result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRodarImagem = () => {
    if (!imagemPreview) return;
    const img = new Image();
    img.onload = () => {
      try {
        const { dataUrl, mimeType, base64 } = redimensionarParaOcr(img, 2400, 90);
        setImagemPreview(dataUrl);
        setImagemMime(mimeType);
        setImagemBase64(base64);
        setRotacao((r) => (r + 90) % 360);
      } catch {}
    };
    img.src = imagemPreview;
  };

  const reemparelharAlunos = (rows: OcrAlunoRow[], targetTurmaId: string) => {
    const candidatos = alunos.filter((a) => !a.escolaId || a.escolaId === escola.id);
    const daTurma = targetTurmaId ? candidatos.filter((a) => a.turmaId === targetTurmaId) : candidatos;
    return rows.map((row) => {
      let melhorId: string | undefined;
      let melhorScore = 0;
      const pool = daTurma.length > 0 ? daTurma : candidatos;
      for (const al of pool) {
        const sc = similaridadeNomes(row.nomeCompleto, al.nomeCompleto);
        if (sc > melhorScore) {
          melhorScore = sc;
          melhorId = al.id;
        }
      }
      return {
        ...row,
        matchedAlunoId: melhorScore >= 0.72 ? melhorId : undefined
      };
    });
  };

  const handleAnalisarImagem = async () => {
    if (!imagemBase64) {
      setErroOcr('Capture ou carregue primeiro a fotografia da pauta impressa.');
      return;
    }
    setProcessando(true);
    setErroOcr(null);
    try {
      const resp = await fetch('/api/ocr/pauta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imagemBase64,
          mimeType: imagemMime,
          formatoFolha,
          anoLectivoSugerido: anoLectivoConfirmado || escola.anoLectivoActivo || '',
          escolaNome: escola.nomeOficial || ''
        })
      });

      const ct = resp.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error(
          'O serviço de leitura óptica não está disponível neste ambiente estático. Execute o SGE-NG no servidor principal para ler pautas por fotografia.'
        );
      }

      const data = await resp.json();
      if (!resp.ok || !data?.ok || !data?.resultado) {
        throw new Error(data?.erro || 'Não foi possível ler os dados da fotografia.');
      }

      const r = data.resultado;
      setMetaDetetado({
        anoLectivo: r.anoLectivo,
        classe: r.classe,
        turma: r.turma,
        curso: r.curso,
        disciplina: r.disciplina
      });
      setObservacoesLeitura(r.observacoesLeitura || '');
      setConfiancaGeral(r.confiancaGeral === 'alta' || r.confiancaGeral === 'baixa' ? r.confiancaGeral : 'media');

      if (r.anoLectivo) setAnoLectivoConfirmado(String(r.anoLectivo).trim());
      if (r.escalaMaxima === 10 || r.escalaMaxima === 20) setEscalaConfirmada(r.escalaMaxima);
      if (r.trimestre === '1' || r.trimestre === '2' || r.trimestre === '3' || r.trimestre === 'anual') {
        setTrimestreConfirmado(r.trimestre);
      }

      // Tentar corresponder turma
      let matchedTurmaId = turmaIdConfirmada;
      if (r.classe || r.turma) {
        const alvoCls = r.classe ? normalizarClasse(r.classe) : '';
        const alvoTrm = normalizarNomeComparacao(r.turma || '');
        const foundT = turmas.find((t) => {
          const okCls = !alvoCls || normalizarClasse(t.classe) === alvoCls;
          const okNome = !alvoTrm || normalizarNomeComparacao(t.nome).includes(alvoTrm) || alvoTrm.includes(normalizarNomeComparacao(t.nome));
          return okCls && okNome;
        }) || turmas.find((t) => alvoCls && normalizarClasse(t.classe) === alvoCls);
        if (foundT) {
          matchedTurmaId = foundT.id;
          setTurmaIdConfirmada(foundT.id);
          const escInf = obterInformacaoEscala(foundT.classe, foundT.nivelEnsino as any);
          setEscalaConfirmada(escInf.escalaMaxima === 10 ? 10 : 20);
        }
      }

      // Tentar corresponder disciplina
      if (r.disciplina) {
        const discAlvo = normalizarNomeComparacao(r.disciplina);
        let bestDisc: Disciplina | undefined;
        let bestSc = 0;
        for (const d of disciplinas) {
          const sc = similaridadeNomes(d.nome, discAlvo);
          if (sc > bestSc) {
            bestSc = sc;
            bestDisc = d;
          }
        }
        if (bestDisc && bestSc >= 0.55) {
          setDisciplinaIdConfirmada(bestDisc.id);
        }
      }

      const rawRows: OcrAlunoRow[] = (Array.isArray(r.alunos) ? r.alunos : []).map((al: any, idx: number) => ({
        tempId: `ocr-${Date.now()}-${idx}`,
        selecionado: true,
        numero: Number(al.numero) || idx + 1,
        nomeCompleto: String(al.nomeCompleto || '').trim(),
        genero: al.genero === 'F' ? 'F' : al.genero === 'M' ? 'M' : '',
        mac: al.mac !== null && al.mac !== undefined ? String(al.mac) : '',
        npp: al.npp !== null && al.npp !== undefined ? String(al.npp) : '',
        npt: al.npt !== null && al.npt !== undefined ? String(al.npt) : '',
        mt: al.mt !== null && al.mt !== undefined ? String(al.mt) : '',
        exame: al.exame !== null && al.exame !== undefined ? String(al.exame) : '',
        mf: al.mf !== null && al.mf !== undefined ? String(al.mf) : '',
        observacao: String(al.observacao || '').trim(),
        confiancaLinha: al.confiancaLinha === 'alta' || al.confiancaLinha === 'baixa' ? al.confiancaLinha : 'media'
      }));

      setLinhas(reemparelharAlunos(rawRows, matchedTurmaId));
      setEtapa('revisao');
    } catch (err) {
      setErroOcr(err instanceof Error ? err.message : 'Erro ao analisar a imagem.');
    } finally {
      setProcessando(false);
    }
  };

  const handleAlterarTurmaConfirmada = (novoTurmaId: string) => {
    setTurmaIdConfirmada(novoTurmaId);
    const t = turmas.find((x) => x.id === novoTurmaId);
    if (t) {
      const escInf = obterInformacaoEscala(t.classe, t.nivelEnsino as any);
      setEscalaConfirmada(escInf.escalaMaxima === 10 ? 10 : 20);
    }
    setLinhas((prev) => reemparelharAlunos(prev, novoTurmaId));
  };

  const handleAtualizarLinha = (tempId: string, campo: keyof OcrAlunoRow, valor: string | boolean) => {
    setLinhas((prev) =>
      prev.map((row) => {
        if (row.tempId !== tempId) return row;
        const atualizado = { ...row, [campo]: valor };
        if (campo === 'nomeCompleto' && typeof valor === 'string') {
          let bestId: string | undefined;
          let bestSc = 0;
          const pool = alunosDaTurma.length > 0 ? alunosDaTurma : alunos;
          for (const al of pool) {
            const sc = similaridadeNomes(valor, al.nomeCompleto);
            if (sc > bestSc) {
              bestSc = sc;
              bestId = al.id;
            }
          }
          atualizado.matchedAlunoId = bestSc >= 0.72 ? bestId : undefined;
        }
        return atualizado;
      })
    );
  };

  const handleAdicionarLinhaManual = () => {
    setLinhas((prev) => [
      ...prev,
      {
        tempId: `ocr-man-${Date.now()}`,
        selecionado: true,
        numero: prev.length + 1,
        nomeCompleto: '',
        genero: '',
        mac: '',
        npp: '',
        npt: '',
        mt: '',
        exame: '',
        mf: '',
        observacao: '',
        confiancaLinha: 'alta'
      }
    ]);
  };

  const handleRemoverLinha = (tempId: string) => {
    setLinhas((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const handleConfirmarInsercao = () => {
    if (!podeConfirmar) {
      setErroOcr('Apenas o Diretor Geral ou Subdiretor Pedagógico pode confirmar e inserir notas lidas por fotografia.');
      return;
    }
    const anoFinal = anoLectivoConfirmado.trim();
    if (!anoFinal) {
      setErroOcr('Confirme o Ano Letivo antes de inserir os dados no sistema.');
      return;
    }
    if (!turmaIdConfirmada) {
      setErroOcr('Selecione a Turma de destino.');
      return;
    }
    if (!disciplinaIdConfirmada) {
      setErroOcr('Selecione a Disciplina de destino.');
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
      const turmaObj = turmas.find((t) => t.id === turmaIdConfirmada);
      const discObj = disciplinas.find((d) => d.id === disciplinaIdConfirmada);
      const triGravar: '1' | '2' | '3' = trimestreConfirmado === 'anual' ? '3' : trimestreConfirmado;
      const ehFinal = isClasseFinal(turmaObj?.classe || '');
      const regras = dbService.obterRegrasMAC();
      const regraNivel = regras.find((r) => r.nivelEnsino === (turmaObj?.nivelEnsino || 'ICiclo')) || regras[0];

      // Garantir que o ano letivo existe nas listas
      const anosAtuais = dbService.getAnosLectivos(escola.id);
      if (!anosAtuais.includes(anoFinal)) {
        dbService.salvarAnoLectivo(anoFinal, escola.id, true);
      }

      const notasParaSalvar: NotaTrimestralConsolidada[] = [];
      let alunosCriados = 0;
      let notasInseridas = 0;
      const alunosExistentes = dbService.getAlunos(escola.id);

      for (let i = 0; i < selecionadas.length; i++) {
        const row = selecionadas[i];
        let alunoId = row.matchedAlunoId;

        if (!alunoId) {
          if (!criarNovosAlunos) continue;
          const novoId = `al-ocr-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`;
          const novoAluno: Aluno = {
            id: novoId,
            codigoMatricula: `OCR-${anoFinal.replace(/[^0-9]/g, '').slice(0, 4)}-${String(alunosExistentes.length + alunosCriados + 1).padStart(4, '0')}`,
            numeroOrdem: row.numero || i + 1,
            nomeCompleto: row.nomeCompleto.trim(),
            genero: row.genero === 'F' ? 'F' : 'M',
            dataNascimento: '',
            naturalidade: escola.municipio || '',
            provinciaOrigem: escola.provincia || '',
            numeroBI: '',
            telefone: '',
            fotoUrl: '',
            encarregadoNome: '',
            encarregadoParentesco: '',
            encarregadoTelefone: '',
            estado: 'Ativo',
            turmaId: turmaIdConfirmada,
            classeId: turmaObj?.classe || '',
            escolaId: escola.id,
            curso: turmaObj?.curso,
            anoLectivo: anoFinal,
            anoMatricula: anoFinal,
            propinaStatus: 'Regularizada'
          };
          dbService.salvarAluno(novoAluno);
          alunoId = novoId;
          alunosCriados++;
        }

        const mac = parseNotaInput(row.mac, escalaConfirmada);
        const npp = parseNotaInput(row.npp, escalaConfirmada);
        const npt = parseNotaInput(row.npt, escalaConfirmada);
        const mtLida = parseNotaInput(row.mt, escalaConfirmada);
        const exame = ehFinal ? parseNotaInput(row.exame, escalaConfirmada) : undefined;
        const mfLida = parseNotaInput(row.mf, escalaConfirmada);

        const macEfetivo = mac ?? 0;
        const calcTri = regraNivel && (mac !== undefined || npp !== undefined || npt !== undefined)
          ? calcularNotaTrimestralDinamica(
              macEfetivo,
              npp,
              npt,
              regraNivel,
              Number(triGravar),
              turmaObj?.classe || '',
              escola.nppAtivo !== false
            )
          : null;

        const mtFinal = mtLida ?? calcTri?.mediaTrimestral ?? (mfLida ?? mac);
        let notaFinalVal = mfLida ?? mtFinal;
        if (trimestreConfirmado === 'anual' && mfLida !== undefined) {
          notaFinalVal = mfLida;
        } else if (triGravar === '3' && mfLida === undefined && regraNivel && mtFinal !== undefined) {
          const calcMf = calcularMediaFinal3Trimestre(
            undefined,
            undefined,
            mtFinal,
            exame,
            regraNivel,
            turmaObj?.classe || '',
            undefined,
            { trimestresEsperados: [3], exameEsperado: Boolean(exame !== undefined) }
          );
          notaFinalVal = calcMf.mediaFinal;
        }

        if (
          mac === undefined &&
          npp === undefined &&
          npt === undefined &&
          mtFinal === undefined &&
          exame === undefined &&
          notaFinalVal === undefined
        ) {
          continue;
        }

        notasParaSalvar.push({
          id: `nota-ocr-${alunoId}-${disciplinaIdConfirmada}-${triGravar}-${anoFinal.replace(/[^0-9]/g, '')}`,
          escolaId: escola.id,
          alunoId,
          turmaId: turmaIdConfirmada,
          disciplinaId: disciplinaIdConfirmada,
          disciplinaNome: discObj?.nome || metaDetetado.disciplina || '',
          trimestre: triGravar,
          anoLectivo: anoFinal,
          mac: mac ?? 0,
          npp,
          provaTrimestral: npt,
          npt,
          mediaTrimestral: mtFinal ?? 0,
          notaExame: exame,
          notaFinal: notaFinalVal ?? mtFinal ?? 0,
          faltas: 0,
          validadaPelaDirecao: true,
          origemNota: 'IMPORTACAO_EXCEL' as any
        });
        notasInseridas++;
      }

      if (notasParaSalvar.length > 0) {
        dbService.salvarNotasConsolidadas(notasParaSalvar);
      }

      dbService.registarLog(
        'Importação OCR de Pauta Impressa',
        `${currentUser.nomeCompleto} confirmou e inseriu ${notasInseridas} registo(s) de nota(s) (${alunosCriados} novo(s) aluno(s)) lidos de pauta ${formatoFolha.toUpperCase()} para ${turmaObj?.nome || turmaIdConfirmada} • ${discObj?.nome || disciplinaIdConfirmada} • ${trimestreConfirmado === 'anual' ? 'Anual' : `${triGravar}º Trimestre`} • Ano ${anoFinal}.`,
        escola.id
      );

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sge_dados_atualizados_remoto'));
      }

      const msg = `Pauta importada com sucesso! ${notasInseridas} registo(s) de nota(s) gravado(s)${alunosCriados > 0 ? ` e ${alunosCriados} novo(s) estudante(s) matriculado(s)` : ''} para o Ano Letivo ${anoFinal}.`;
      onImportacaoConcluida?.(msg);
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

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl w-full max-w-6xl max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-white/10 border border-white/20">
              <ScanLine className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black tracking-tight">
                Leitura Óptica de Pauta Impressa (Folha A4 / A3)
              </h3>
              <p className="text-[11px] text-blue-100/90">
                Fotografe diretamente a pauta ou carregue uma imagem. Todos os dados são revistos e confirmados pela Direção antes de entrar no sistema.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => { pararCamera(); onClose(); }}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer shrink-0"
            aria-label="Fechar leitor de pautas"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {!podeConfirmar && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>A confirmação final para inserir notas lidas por fotografia é reservada ao Diretor Geral ou Subdiretor Pedagógico.</span>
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
                    onClick={() => { setModoCaptura('camera'); setImagemPreview(null); iniciarCamera(); }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      modoCaptura === 'camera' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Câmara Direta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setModoCaptura('ficheiro'); pararCamera(); }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      modoCaptura === 'ficheiro' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Carregar Fotografia</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-slate-600">Formato da folha:</span>
                  {(['auto', 'A4', 'A3'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormatoFolha(fmt)}
                      className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                        formatoFolha === fmt
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {fmt === 'auto' ? 'Automático' : fmt}
                    </button>
                  ))}
                </div>
              </div>

              {cameraErro && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                  {cameraErro}
                </div>
              )}

              {/* Área de câmara ou preview */}
              {!imagemPreview ? (
                modoCaptura === 'camera' ? (
                  <div className="relative rounded-2xl overflow-hidden bg-slate-950 border-2 border-slate-800 aspect-[16/10] max-h-[54vh] mx-auto flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-contain"
                    />
                    {/* Guia visual de enquadramento A4/A3 */}
                    <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-sky-300/70 rounded-xl flex items-end justify-center pb-2">
                      <span className="px-3 py-1 rounded-full bg-slate-950/75 text-sky-200 text-[11px] font-bold">
                        Enquadre toda a folha {formatoFolha === 'auto' ? 'A4 ou A3' : formatoFolha} bem iluminada e paralela ao ecrã
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-2xl border-2 border-dashed border-blue-400 bg-blue-50/50 hover:bg-blue-50 transition-colors p-10 text-center cursor-pointer space-y-2"
                  >
                    <Upload className="w-10 h-10 text-blue-600 mx-auto" />
                    <p className="text-sm font-black text-slate-900">Clique para escolher uma fotografia da pauta (A4 ou A3)</p>
                    <p className="text-xs text-slate-600">Aceita JPEG, PNG ou WebP • Recomendamos boa iluminação e foco nítido sobre os nomes e notas.</p>
                  </div>
                )
              ) : (
                <div className="rounded-2xl border border-slate-300 bg-slate-900 p-2 relative">
                  <img
                    src={imagemPreview}
                    alt="Pré-visualização da pauta capturada"
                    className="max-h-[52vh] mx-auto rounded-xl object-contain"
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleRodarImagem}
                      className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Rodar 90° ({rotacao}°)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImagemPreview(null);
                        setImagemBase64('');
                        setErroOcr(null);
                        if (modoCaptura === 'camera') iniciarCamera();
                      }}
                      className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Tirar Nova Foto</span>
                    </button>
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handleUploadArquivo}
                className="hidden"
              />

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {!imagemPreview && modoCaptura === 'camera' && (
                  <button
                    type="button"
                    disabled={!cameraAtiva}
                    onClick={capturarFoto}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-black inline-flex items-center gap-2 shadow-md cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capturar Fotografia da Pauta</span>
                  </button>
                )}
                {imagemPreview && (
                  <button
                    type="button"
                    disabled={processando}
                    onClick={handleAnalisarImagem}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-black inline-flex items-center gap-2 shadow-md cursor-pointer"
                  >
                    {processando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>{processando ? 'A ler nomes e notas da folha...' : 'Ler Dados da Pauta Agora'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {etapa === 'revisao' && (
            <div className="space-y-4">
              {/* Resumo da leitura */}
              <div className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                confiancaGeral === 'alta'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : confiancaGeral === 'baixa'
                    ? 'bg-red-50 border-red-200 text-red-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}>
                <div>
                  <strong>Confiança da leitura: {confiancaGeral.toUpperCase()}</strong> · {linhas.length} aluno(s) extraído(s).
                  {observacoesLeitura && <p className="text-[11px] mt-0.5 opacity-90">{observacoesLeitura}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setEtapa('captura')}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  Refazer Fotografia
                </button>
              </div>

              {/* Confirmação de Ano Letivo e Destino */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <div>
                  <label className="block font-black text-slate-800 mb-1">
                    Ano Letivo *
                  </label>
                  <input
                    list="ocr-anos-list"
                    value={anoLectivoConfirmado}
                    onChange={(e) => setAnoLectivoConfirmado(e.target.value)}
                    placeholder="Ex: 2025/2026"
                    className="w-full px-2.5 py-2 border-2 border-blue-400 rounded-lg bg-white font-bold text-slate-900"
                  />
                  <datalist id="ocr-anos-list">
                    {anosDisponiveis.map((a) => <option key={a} value={a} />)}
                  </datalist>
                  {metaDetetado.anoLectivo && (
                    <span className="text-[10px] text-slate-500">Lido na folha: {metaDetetado.anoLectivo}</span>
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
                        {t.nome} ({t.classe})
                      </option>
                    ))}
                  </select>
                  {(metaDetetado.classe || metaDetetado.turma) && (
                    <span className="text-[10px] text-slate-500">Lido: {metaDetetado.classe} {metaDetetado.turma}</span>
                  )}
                </div>

                <div>
                  <label className="block font-black text-slate-800 mb-1">Disciplina *</label>
                  <select
                    value={disciplinaIdConfirmada}
                    onChange={(e) => setDisciplinaIdConfirmada(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold text-slate-900"
                  >
                    {disciplinas.map((d) => (
                      <option key={d.id} value={d.id}>{d.nome}</option>
                    ))}
                  </select>
                  {metaDetetado.disciplina && (
                    <span className="text-[10px] text-slate-500">Lido: {metaDetetado.disciplina}</span>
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

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={criarNovosAlunos}
                    onChange={(e) => setCriarNovosAlunos(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>Criar automaticamente estudantes novos não encontrados nesta turma ({totalNovos})</span>
                </label>
                <button
                  type="button"
                  onClick={handleAdicionarLinhaManual}
                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Linha</span>
                </button>
              </div>

              {/* Tabela editável */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-900 text-white text-[10px] uppercase font-bold">
                    <tr>
                      <th className="p-2 w-8 text-center">✓</th>
                      <th className="p-2 w-12">Nº</th>
                      <th className="p-2 min-w-[200px]">Nome Completo</th>
                      <th className="p-2 w-14">Gén.</th>
                      <th className="p-2 w-16">MAC</th>
                      <th className="p-2 w-16">NPP</th>
                      <th className="p-2 w-16">NPT</th>
                      <th className="p-2 w-16">MT</th>
                      <th className="p-2 w-16">Exame</th>
                      <th className="p-2 w-16">MF</th>
                      <th className="p-2 w-28">Estado</th>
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
                        <td className="p-1.5">
                          {row.matchedAlunoId ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" /> Existente
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Novo aluno
                            </span>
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
                    {linhas.length === 0 && (
                      <tr>
                        <td colSpan={12} className="p-6 text-center text-slate-500 italic">
                          Nenhum estudante foi detetado na imagem. Refaça a fotografia com maior nitidez ou adicione linhas manualmente.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-slate-600 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
            {etapa === 'revisao' ? (
              <span>
                <strong>{totalSelecionados}</strong> selecionado(s) para <strong>{turmaSelecionada?.nome || 'Turma'}</strong> · Ano Letivo <strong>{anoLectivoConfirmado || '—'}</strong>
              </span>
            ) : (
              <span>Nenhum dado é gravado sem revisão e confirmação prévia da Direção.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { pararCamera(); onClose(); }}
              className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl text-xs font-bold cursor-pointer"
            >
              Fechar
            </button>
            {etapa === 'revisao' && (
              <button
                type="button"
                disabled={gravando || !podeConfirmar || totalSelecionados === 0}
                onClick={handleConfirmarInsercao}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                {gravando ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />}
                <span>{gravando ? 'A gravar...' : 'Confirmar e Inserir no Sistema'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
