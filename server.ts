import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function lerVersaoApp(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
    return typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : '2.0.12';
  } catch {
    return '2.0.12';
  }
}

const APP_VERSION = lerVersaoApp();

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_BYTES = 8 * 1024 * 1024; // 8 MB decoded
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const MAX_ALUNOS = 120;
const MAX_DISCIPLINAS = 25;

const rateLimitStore = new Map<string, number[]>();

function verificarRateLimit(chave: string): boolean {
  const agora = Date.now();
  const registros = (rateLimitStore.get(chave) || []).filter((ts) => agora - ts < RATE_LIMIT_WINDOW_MS);
  if (registros.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitStore.set(chave, registros);
    return false;
  }
  registros.push(agora);
  rateLimitStore.set(chave, registros);
  // Limpeza periódica para evitar crescimento em memória
  if (rateLimitStore.size > 500) {
    for (const [k, arr] of rateLimitStore.entries()) {
      const ativos = arr.filter((ts) => agora - ts < RATE_LIMIT_WINDOW_MS);
      if (ativos.length === 0) rateLimitStore.delete(k);
      else rateLimitStore.set(k, ativos);
    }
  }
  return true;
}

const OCR_PAUTA_SCHEMA = {
  type: 'object',
  properties: {
    tipoPauta: {
      type: 'string',
      enum: ['disciplina', 'geral'],
      description: 'disciplina para pauta/mini-pauta de 1 disciplina; geral para pauta de conjunto de disciplinas (várias colunas de disciplinas).'
    },
    tipoEscrita: {
      type: 'string',
      enum: ['manuscrita', 'impressa', 'mista'],
      description: 'Indica se a folha foi preenchida à mão, impressa/computadorizada ou mista.'
    },
    anoLectivo: { type: 'string', description: 'Ano letivo encontrado no cabeçalho (ex: 2025/2026 ou 2025).' },
    classe: { type: 'string', description: 'Classe identificada (ex: 6ª Classe, 10ª Classe, 12ª).' },
    turma: { type: 'string', description: 'Turma identificada (ex: A, B, 10ª A, 12ª CFB-1).' },
    curso: { type: 'string', description: 'Curso ou área de formação para o IIº Ciclo (ex: Ciências Físicas e Biológicas, Económico-Jurídicas, Informática, Enfermagem).' },
    turno: { type: 'string', description: 'Turno identificado (Manhã, Tarde, Noite).' },
    sala: { type: 'string', description: 'Número ou nome da sala se indicado.' },
    disciplina: { type: 'string', description: 'Disciplina principal quando tipoPauta = disciplina.' },
    disciplinasDetectadas: {
      type: 'array',
      items: { type: 'string' },
      description: 'Lista ordenada das disciplinas encontradas como colunas quando tipoPauta = geral.'
    },
    trimestre: { type: 'string', description: 'Trimestre/período detetado: 1, 2, 3, ou anual.' },
    escalaMaxima: { type: 'number', description: 'Escala máxima inferida: 10 (Primário 1ª-6ª) ou 20 (Secundário 7ª-13ª).' },
    confiancaGeral: { type: 'string', enum: ['alta', 'media', 'baixa'] },
    observacoesLeitura: {
      type: 'string',
      description: 'Resumo curto de dificuldades de leitura (caligrafia, rasuras, sombra, ângulo, colunas em falta).'
    },
    alunos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          numero: { type: 'number' },
          nomeCompleto: { type: 'string' },
          genero: { type: 'string', description: 'M, F, ou vazio se não indicado.' },
          numeroProcesso: { type: 'string', description: 'Número de processo/matrícula se visível.' },
          numeroBI: { type: 'string', description: 'Número do BI/documento se visível.' },
          mac: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
          npp: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
          npt: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
          mt: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
          exame: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
          mf: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
          observacao: { type: 'string' },
          confiancaLinha: { type: 'string', enum: ['alta', 'media', 'baixa'] },
          notasPorDisciplina: {
            type: 'array',
            description: 'Para pautas gerais com várias disciplinas, inclui as notas de cada coluna/disciplina para este aluno.',
            items: {
              type: 'object',
              properties: {
                disciplina: { type: 'string' },
                mac: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
                npp: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
                npt: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
                mt: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
                exame: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
                mf: { type: 'number', description: 'Omitir se vazio ou ilegível.' },
                observacao: { type: 'string' }
              },
              required: ['disciplina']
            }
          }
        },
        required: ['nomeCompleto', 'confiancaLinha']
      }
    }
  },
  required: ['tipoPauta', 'tipoEscrita', 'alunos', 'confiancaGeral', 'observacoesLeitura']
};

function limparTexto(val: unknown, maxLen = 120): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLen);
}

function normalizarNota(val: unknown, escalaMax: number): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number(String(val).replace(',', '.').trim());
  if (!Number.isFinite(num)) return null;
  if (num < 0 || num > escalaMax) return null;
  return Math.round(num * 10) / 10;
}

export function sanitizarResultadoOcr(raw: Record<string, unknown>, anoSugerido: string, tipoPautaSolicitado = 'auto') {
  const escalaInferida = Number(raw.escalaMaxima) === 10 ? 10 : 20;

  const disciplinasSet = new Map<string, string>();
  if (Array.isArray(raw.disciplinasDetectadas)) {
    for (const d of raw.disciplinasDetectadas.slice(0, MAX_DISCIPLINAS)) {
      const nome = limparTexto(d, 80);
      if (!nome) continue;
      const key = nome.toLowerCase();
      if (!disciplinasSet.has(key)) disciplinasSet.set(key, nome);
    }
  }

  const rawAlunos = Array.isArray(raw.alunos) ? raw.alunos : [];
  const alunos = rawAlunos
    .slice(0, MAX_ALUNOS)
    .map((item, idx) => {
      const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const nomeCompleto = limparTexto(r.nomeCompleto, 140);
      if (!nomeCompleto) return null;
      const gRaw = limparTexto(r.genero, 12).toUpperCase();
      const genero = gRaw.startsWith('F') ? 'F' : gRaw.startsWith('M') ? 'M' : '';
      const conf = r.confiancaLinha === 'alta' || r.confiancaLinha === 'baixa' ? r.confiancaLinha : 'media';

      const notasPorDisciplinaRaw = Array.isArray(r.notasPorDisciplina) ? r.notasPorDisciplina : [];
      const notasPorDisciplina = notasPorDisciplinaRaw
        .slice(0, MAX_DISCIPLINAS)
        .map((entry) => {
          const e = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
          const discNome = limparTexto(e.disciplina, 80);
          if (!discNome) return null;
          const key = discNome.toLowerCase();
          if (!disciplinasSet.has(key)) disciplinasSet.set(key, discNome);
          return {
            disciplina: disciplinasSet.get(key) || discNome,
            mac: normalizarNota(e.mac, escalaInferida),
            npp: normalizarNota(e.npp, escalaInferida),
            npt: normalizarNota(e.npt, escalaInferida),
            mt: normalizarNota(e.mt, escalaInferida),
            exame: normalizarNota(e.exame, escalaInferida),
            mf: normalizarNota(e.mf, escalaInferida),
            observacao: limparTexto(e.observacao, 60)
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      return {
        numero: Number.isFinite(Number(r.numero)) && Number(r.numero) > 0 ? Math.floor(Number(r.numero)) : idx + 1,
        nomeCompleto,
        genero,
        numeroProcesso: limparTexto(r.numeroProcesso, 40),
        numeroBI: limparTexto(r.numeroBI, 32),
        mac: normalizarNota(r.mac, escalaInferida),
        npp: normalizarNota(r.npp, escalaInferida),
        npt: normalizarNota(r.npt, escalaInferida),
        mt: normalizarNota(r.mt, escalaInferida),
        exame: normalizarNota(r.exame, escalaInferida),
        mf: normalizarNota(r.mf, escalaInferida),
        observacao: limparTexto(r.observacao, 100),
        confiancaLinha: conf,
        notasPorDisciplina
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const disciplinasDetectadas = Array.from(disciplinasSet.values()).slice(0, MAX_DISCIPLINAS);
  const temMultiNotas = disciplinasDetectadas.length > 1 || alunos.some((a) => a.notasPorDisciplina.length > 1);
  const tipoPauta: 'disciplina' | 'geral' =
    tipoPautaSolicitado === 'geral'
      ? 'geral'
      : tipoPautaSolicitado === 'disciplina'
        ? 'disciplina'
        : raw.tipoPauta === 'geral' || temMultiNotas
          ? 'geral'
          : 'disciplina';

  const tipoEscritaRaw = limparTexto(raw.tipoEscrita, 20).toLowerCase();
  const tipoEscrita: 'manuscrita' | 'impressa' | 'mista' =
    tipoEscritaRaw === 'manuscrita' || tipoEscritaRaw === 'mista' ? tipoEscritaRaw : 'impressa';

  const trimRaw = limparTexto(raw.trimestre, 20).toLowerCase();
  const trimestre = trimRaw.includes('anual') || trimRaw.includes('final')
    ? 'anual'
    : trimRaw.includes('3')
      ? '3'
      : trimRaw.includes('2')
        ? '2'
        : trimRaw.includes('1')
          ? '1'
          : '';

  const turnoRaw = limparTexto(raw.turno, 24).toLowerCase();
  const turno = turnoRaw.includes('manh') || turnoRaw.includes('matin')
    ? 'Manhã'
    : turnoRaw.includes('tard') || turnoRaw.includes('vesp')
      ? 'Tarde'
      : turnoRaw.includes('noit') || turnoRaw.includes('notur')
        ? 'Noite'
        : limparTexto(raw.turno, 24);

  const confiancaGeral =
    raw.confiancaGeral === 'alta' || raw.confiancaGeral === 'baixa' ? raw.confiancaGeral : 'media';

  const disciplinaPrincipal = limparTexto(raw.disciplina, 80) || (disciplinasDetectadas.length === 1 ? disciplinasDetectadas[0] : '');

  return {
    tipoPauta,
    tipoEscrita,
    anoLectivo: limparTexto(raw.anoLectivo, 24) || anoSugerido,
    classe: limparTexto(raw.classe, 40),
    turma: limparTexto(raw.turma, 40),
    curso: limparTexto(raw.curso, 80),
    turno,
    sala: limparTexto(raw.sala, 30),
    disciplina: disciplinaPrincipal,
    disciplinasDetectadas: disciplinasDetectadas.length > 0
      ? disciplinasDetectadas
      : disciplinaPrincipal
        ? [disciplinaPrincipal]
        : [],
    trimestre,
    escalaMaxima: escalaInferida,
    confiancaGeral,
    observacoesLeitura: limparTexto(raw.observacoesLeitura, 400),
    alunos
  };
}

function extrairTextoResposta(interaction: unknown): string {
  const inter = interaction as {
    outputs?: Array<{ type?: string; text?: string }>;
    output_text?: string;
  };
  if (typeof inter?.output_text === 'string' && inter.output_text.trim()) {
    return inter.output_text.trim();
  }
  if (Array.isArray(inter?.outputs)) {
    for (let i = inter.outputs.length - 1; i >= 0; i--) {
      const out = inter.outputs[i];
      if (out?.type === 'text' && typeof out.text === 'string' && out.text.trim()) {
        return out.text.trim();
      }
    }
  }
  return '';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  // Endpoint de saúde leve para diagnóstico
  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      appVersion: APP_VERSION,
      ocrConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim())
    });
  });

  // Leitura OCR de pautas impressas ou manuscritas (A4 / A3), disciplina única ou geral
  app.post('/api/ocr/pauta', async (req: Request, res: Response) => {
    const clientKey = req.ip || req.socket.remoteAddress || 'local';
    if (!verificarRateLimit(String(clientKey))) {
      res.status(429).json({
        erro: 'Demasiados pedidos de leitura em pouco tempo. Aguarde alguns instantes e tente novamente.'
      });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        erro: 'Serviço de leitura óptica não está configurado neste servidor (chave Gemini ausente).'
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const mimeType = limparTexto(body.mimeType, 40).toLowerCase();
    const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const formatoFolhaRaw = limparTexto(body.formatoFolha, 12).toUpperCase();
    const formatoFolha = formatoFolhaRaw === 'A3' ? 'A3' : formatoFolhaRaw === 'A4' ? 'A4' : 'A4/A3';
    const tipoPautaRaw = limparTexto(body.tipoPauta, 20).toLowerCase();
    const tipoPautaSolicitado: 'auto' | 'disciplina' | 'geral' =
      tipoPautaRaw === 'geral' ? 'geral' : tipoPautaRaw === 'disciplina' ? 'disciplina' : 'auto';
    const tipoEscritaRaw = limparTexto(body.tipoEscrita, 20).toLowerCase();
    const tipoEscritaSolicitado: 'auto' | 'manuscrita' | 'impressa' =
      tipoEscritaRaw === 'manuscrita' ? 'manuscrita' : tipoEscritaRaw === 'impressa' ? 'impressa' : 'auto';
    const anoSugerido = limparTexto(body.anoLectivoSugerido, 20);
    const escolaNome = limparTexto(body.escolaNome, 100);

    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({
        erro: 'Formato de imagem inválido. Envie uma fotografia JPEG, PNG ou WebP.'
      });
      return;
    }

    const base64Clean = rawBase64.includes(',') ? rawBase64.slice(rawBase64.indexOf(',') + 1).trim() : rawBase64;
    if (!base64Clean || !/^[A-Za-z0-9+/=\s]+$/.test(base64Clean)) {
      res.status(400).json({
        erro: 'Dados da imagem inválidos ou incompletos.'
      });
      return;
    }

    const decodedSize = Buffer.byteLength(base64Clean, 'base64');
    if (decodedSize === 0 || decodedSize > MAX_BASE64_BYTES) {
      res.status(413).json({
        erro: 'A imagem excede o limite permitido de 8 MB. Reduza a resolução ou corte as margens da folha.'
      });
      return;
    }

    const instrucaoTipo =
      tipoPautaSolicitado === 'geral'
        ? 'Trata esta folha como PAUTA GERAL (várias disciplinas em colunas): extrai TODAS as colunas de disciplinas em disciplinasDetectadas e preenche notasPorDisciplina para cada aluno.'
        : tipoPautaSolicitado === 'disciplina'
          ? 'Trata esta folha como PAUTA/MINI-PAUTA DE 1 DISCIPLINA: extrai mac, npp, npt, mt, exame, mf para cada aluno e o nome da disciplina.'
          : 'Deteta automaticamente se é uma pauta de 1 disciplina ("disciplina") ou pauta geral com várias disciplinas ("geral").';

    const instrucaoEscrita =
      tipoEscritaSolicitado === 'manuscrita'
        ? 'A folha contém texto e notas MANUSCRITAS (escritas à mão). Lê com cuidado a caligrafia e sinaliza com confiancaLinha="baixa" qualquer célula duvidosa.'
        : tipoEscritaSolicitado === 'impressa'
          ? 'A folha é impressa/computadorizada. Extrai com máxima fidelidade cada valor impresso.'
          : 'A folha pode ser manuscrita, impressa/computadorizada ou mista (ex: cabeçalho/nomes impressos e notas escritas à mão). Indica tipoEscrita corretamente.';

    const promptText = [
      `És um especialista em leitura óptica (OCR) de pautas escolares oficiais de Angola (Ministério da Educação - MED).`,
      `Analisa esta fotografia de uma folha formato ${formatoFolha}${escolaNome ? ` da instituição "${escolaNome}"` : ''}.`,
      instrucaoTipo,
      instrucaoEscrita,
      `Extrai com máxima precisão TODOS os dados visíveis:`,
      `- Cabeçalho: anoLectivo, classe, turma, curso (ou área de formação, sobretudo para 10ª, 11ª, 12ª e 13ª Classe / IIº Ciclo), turno (Manhã/Tarde/Noite), sala, trimestre (1, 2, 3 ou anual/final) e escalaMaxima (10 para Ensino Primário 1ª-6ª, 20 para Iº/IIº Ciclo 7ª-13ª).`,
      `- Para pauta de 1 disciplina: preenche "disciplina" e, por aluno, mac, npp (Prova do Professor), npt (Prova Trimestral / PT / CPP), mt (Média Trimestral), exame (NE/Exame se existir) e mf (Média Final / CFD).`,
      `- Para pauta geral (conjunto de disciplinas, trimestral ou anual): lista TODAS as disciplinas/siglas de colunas em "disciplinasDetectadas" (expande siglas óbvias de Angola quando claro, ex: LP -> Língua Portuguesa, MAT -> Matemática, FIS -> Física, QUI -> Química, BIO -> Biologia, HIS -> História, GEO -> Geografia, ING -> Inglês, EDF -> Educação Física, EMC -> Educação Moral e Cívica, FIL -> Filosofia, INF -> Informática, ou mantém o texto da coluna). Em cada aluno, preenche "notasPorDisciplina" com cada disciplina e as notas visíveis (se houver apenas uma nota final/trimestral por coluna de disciplina, coloca em mt quando trimestral ou mf quando anual).`,
      `- Por aluno, extrai também: numero (Nº de ordem), nomeCompleto (preservando acentos), genero (M ou F), numeroProcesso (se visível), numeroBI (se visível) e observacao (Aprovado, Reprovado, Transita, Não Transita, Desistente, etc.).`,
      `- Omite a propriedade numérica da nota quando a célula estiver vazia, riscada ou ilegível. NUNCA inventes notas nem nomes.`,
      `- Em confiancaLinha e confiancaGeral indica "alta", "media" ou "baixa".`,
      `- Em observacoesLeitura descreve brevemente se houve sombra, ângulo inclinado, rasuras, caligrafia difícil ou colunas cortadas.`,
      `- Se a folha estiver orientada na horizontal (paisagem) ou ligeiramente inclinada/rodada, interpreta correctamente a grelha completa mantendo o alinhamento exacto entre o nome do aluno e as respectivas colunas de notas.`,
      anoSugerido ? `Nota de contexto: o ano letivo selecionado atualmente é "${anoSugerido}", mas dá prioridade ao ano escrito no documento.` : ''
    ].filter(Boolean).join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Clean.replace(/\s+/g, '')
          },
          {
            type: 'text',
            text: promptText
          }
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: OCR_PAUTA_SCHEMA
        }
      });

      const textoJson = extrairTextoResposta(interaction);
      if (!textoJson) {
        res.status(502).json({
          erro: 'O serviço de leitura não devolveu dados estruturados. Tente tirar uma fotografia mais nítida e bem iluminada.'
        });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(textoJson) as Record<string, unknown>;
      } catch {
        const inicio = textoJson.indexOf('{');
        const fim = textoJson.lastIndexOf('}');
        if (inicio >= 0 && fim > inicio) {
          parsed = JSON.parse(textoJson.slice(inicio, fim + 1)) as Record<string, unknown>;
        } else {
          res.status(502).json({
            erro: 'Não foi possível interpretar o resultado da leitura automática. Tente fotografar a folha de frente e com boa luz.'
          });
          return;
        }
      }

      const resultado = sanitizarResultadoOcr(parsed, anoSugerido, tipoPautaSolicitado);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, resultado });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const lower = msg.toLowerCase();
      if (lower.includes('429') || lower.includes('quota') || lower.includes('rate')) {
        res.status(429).json({
          erro: 'Limite temporário de leituras atingido. Aguarde um minuto e tente novamente.'
        });
        return;
      }
      if (lower.includes('401') || lower.includes('403') || lower.includes('api key')) {
        res.status(502).json({
          erro: 'Não foi possível autenticar no serviço de leitura óptica. Verifique a configuração do servidor.'
        });
        return;
      }
      console.error('[SGE OCR] Erro ao processar imagem de pauta:', msg);
      res.status(500).json({
        erro: 'Falha ao ler a fotografia da pauta. Verifique a nitidez da imagem e tente novamente.'
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const NO_STORE_FILES = new Set([
      '/',
      '/index.html',
      '/404.html',
      '/version.json',
      '/offline-chunks.json',
      '/sw.js',
      '/sw-notifications.js',
      '/manifest.json'
    ]);
    const COMPRESSIBLE_EXT_MIME: Record<string, string> = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.svg': 'image/svg+xml; charset=utf-8',
      '.txt': 'text/plain; charset=utf-8',
      '.xml': 'application/xml; charset=utf-8'
    };
    const MISSING_ASSET_EXT_RE = /\.(js|mjs|css|map|json|png|jpg|jpeg|webp|svg|ico|woff|woff2|ttf|otf|webmanifest)$/i;
    const compressionCache = new Map<string, { mtimeMs: number; size: number; br: Buffer; gz: Buffer }>();
    const MAX_CACHE_ENTRIES = 250;
    const MIN_COMPRESS_BYTES = 1024;
    const MAX_COMPRESS_BYTES = 4 * 1024 * 1024;

    const setNoStore = (res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    };

    const normalizeSubpath = (rawPath: string): string => {
      const stripped = rawPath.replace(/^\/(?:docs\/documentos|documentos|docs)(?=\/|$)/i, '');
      return stripped === '' ? '/' : stripped;
    };

    const sendCompressedStatic = (filePath: string, req: Request, res: Response, isImmutable: boolean): boolean => {
      const baseName = path.basename(filePath).toLowerCase();
      // Manter service workers sem compressão manual para máxima compatibilidade com atualizações em mobile/proxies
      if (baseName === 'sw.js' || baseName === 'sw-notifications.js' || baseName.startsWith('workbox-')) {
        return false;
      }
      const ext = path.extname(filePath).toLowerCase();
      const mime = COMPRESSIBLE_EXT_MIME[ext];
      if (!mime) return false;
      const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
      const wantsGz = /\bgzip\b/.test(acceptEncoding);
      if (!wantsGz) return false;

      let stat: fs.Stats;
      try {
        stat = fs.statSync(filePath);
        if (!stat.isFile()) return false;
      } catch {
        return false;
      }
      if (stat.size < MIN_COMPRESS_BYTES || stat.size > MAX_COMPRESS_BYTES) return false;

      let entry = compressionCache.get(filePath);
      if (!entry || entry.mtimeMs !== stat.mtimeMs || entry.size !== stat.size) {
        const raw = fs.readFileSync(filePath);
        entry = {
          mtimeMs: stat.mtimeMs,
          size: stat.size,
          br: Buffer.alloc(0),
          gz: zlib.gzipSync(raw, { level: isImmutable ? 6 : 5 })
        };
        if (compressionCache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = compressionCache.keys().next().value;
          if (oldestKey) compressionCache.delete(oldestKey);
        }
        compressionCache.set(filePath, entry);
      }

      res.setHeader('Content-Type', mime);
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('ETag', `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`);
      if (isImmutable) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        setNoStore(res);
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(entry.gz.length));
      res.end(entry.gz);
      return true;
    };

    app.use((req, res, next) => {
      if (req.path.startsWith('/api/') || req.path === '/api') {
        next();
        return;
      }

      const rewrittenPath = normalizeSubpath(req.path);
      const isNoStore =
        NO_STORE_FILES.has(rewrittenPath) ||
        rewrittenPath.endsWith('.html') ||
        rewrittenPath.endsWith('/version.json') ||
        rewrittenPath.endsWith('/offline-chunks.json') ||
        rewrittenPath.endsWith('/sw.js') ||
        rewrittenPath.endsWith('/sw-notifications.js') ||
        rewrittenPath.endsWith('/manifest.json');
      const isImmutable = rewrittenPath.startsWith('/assets/') && !isNoStore;

      if (isNoStore) {
        setNoStore(res);
      } else if (isImmutable) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }

      if (req.method === 'GET' && COMPRESSIBLE_EXT_MIME[path.extname(rewrittenPath === '/' ? '/index.html' : rewrittenPath).toLowerCase()]) {
        let decodedRel: string;
        try {
          decodedRel = decodeURIComponent(rewrittenPath === '/' ? '/index.html' : rewrittenPath);
        } catch {
          res.status(400).send('Bad Request');
          return;
        }
        const candidate = path.resolve(distDir, `.${decodedRel}`);
        if (candidate.startsWith(distDir + path.sep) || candidate === path.join(distDir, 'index.html')) {
          if (sendCompressedStatic(candidate, req, res, isImmutable)) {
            return;
          }
        }
      }

      if (rewrittenPath !== req.path) {
        req.url = rewrittenPath + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
      }
      next();
    });

    app.use(
      express.static(distDir, {
        etag: true,
        lastModified: true,
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (
            normalized.endsWith('.html') ||
            normalized.endsWith('/version.json') ||
            normalized.endsWith('/offline-chunks.json') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/sw-notifications.js') ||
            normalized.endsWith('/manifest.json')
          ) {
            setNoStore(res);
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        }
      })
    );

    app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
      if (req.path.startsWith('/assets/') || MISSING_ASSET_EXT_RE.test(req.path)) {
        res.status(404).setHeader('Cache-Control', 'no-store');
        res.type('text/plain').send('Not Found');
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        setNoStore(res);
        if (!sendCompressedStatic(indexFile, req, res, false)) {
          res.sendFile(indexFile);
        }
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SKOLA360] Servidor v${APP_VERSION} ativo em http://0.0.0.0:${PORT} (${IS_PROD ? 'produção' : 'desenvolvimento'})`);
  });
}

startServer().catch((err) => {
  console.error('[SKOLA360] Erro fatal ao iniciar servidor:', err);
  process.exit(1);
});
