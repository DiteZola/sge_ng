import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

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
    escolaCabecalho: { type: 'string', description: 'Nome oficial da escola ou cabeçalho institucional lido acima da tabela, se existir.' },
    tituloPauta: { type: 'string', description: 'Título do documento acima da tabela (ex: Pauta Geral, Mini-Pauta Trimestral, Pauta Final).' },
    colunasDetectadas: {
      type: 'array',
      items: { type: 'string' },
      description: 'Títulos exatos da linha de cabeçalho onde começam os dados da tabela (ex: Nº, Nome Completo, Sexo, MAC, NPP, NPT, MT).'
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
          mac: { type: 'number', description: 'Nota MAC se visível. Omitir se vazia ou ilegível.' },
          npp: { type: 'number', description: 'Nota NPP (Prova do Professor) se visível. Omitir se vazia ou ilegível.' },
          npt: { type: 'number', description: 'Nota NPT (Prova Trimestral) se visível. Omitir se vazia ou ilegível.' },
          mt: { type: 'number', description: 'Média Trimestral (MT) se visível. Omitir se vazia ou ilegível.' },
          exame: { type: 'number', description: 'Nota de Exame/NE se visível. Omitir se vazia ou ilegível.' },
          mf: { type: 'number', description: 'Média Final (MF/CFD) se visível. Omitir se vazia ou ilegível.' },
          observacao: { type: 'string' },
          confiancaLinha: { type: 'string', enum: ['alta', 'media', 'baixa'] },
          notasPorDisciplina: {
            type: 'array',
            description: 'Para pautas gerais com várias disciplinas, inclui as notas de cada coluna/disciplina para este aluno.',
            items: {
              type: 'object',
              properties: {
                disciplina: { type: 'string' },
                mac: { type: 'number', description: 'Nota MAC se visível. Omitir se vazia.' },
                npp: { type: 'number', description: 'Nota NPP se visível. Omitir se vazia.' },
                npt: { type: 'number', description: 'Nota NPT se visível. Omitir se vazia.' },
                mt: { type: 'number', description: 'Média Trimestral (MT) se visível. Omitir se vazia.' },
                exame: { type: 'number', description: 'Nota de Exame/NE se visível. Omitir se vazia.' },
                mf: { type: 'number', description: 'Média Final (MF/CFD) se visível. Omitir se vazia.' },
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
  const padraoLinhaResumo = /^(?:total|subtotal|m[eé]dia(?:\s+geral|\s+da\s+turma)?|aproveitamento|aprovados?|reprovados?|desistentes?|transferidos?|observa[cç][õo]es?|resumo|estat[ií]stica|assinatura|o\s+professor|a\s+professora|o\s+director|o\s+diretor|subdirector|subdiretor|chefe\s+de\s+secretaria|n[ºo°]\s*$|nome\s+completo$)/i;
  const alunos = rawAlunos
    .slice(0, MAX_ALUNOS)
    .map((item, idx) => {
      const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const nomeCompleto = limparTexto(r.nomeCompleto, 140);
      if (!nomeCompleto || padraoLinhaResumo.test(nomeCompleto.trim())) return null;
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

  const colunasDetectadas = Array.isArray(raw.colunasDetectadas)
    ? Array.from(
        new Set(
          raw.colunasDetectadas
            .slice(0, 40)
            .map((c) => limparTexto(c, 50))
            .filter(Boolean)
        )
      )
    : [];

  return {
    tipoPauta,
    tipoEscrita,
    escolaCabecalho: limparTexto(raw.escolaCabecalho, 140),
    tituloPauta: limparTexto(raw.tituloPauta, 120),
    colunasDetectadas,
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
    output_text?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
      text?: string;
    }>;
    outputs?: Array<{ type?: string; text?: string }>;
  };

  if (typeof inter?.output_text === 'string' && inter.output_text.trim()) {
    return inter.output_text.trim();
  }

  // Gemini Interactions API: passos tipados (model_output)
  if (Array.isArray(inter?.steps)) {
    for (let i = inter.steps.length - 1; i >= 0; i--) {
      const step = inter.steps[i];
      if (!step) continue;
      if (step.type === 'model_output') {
        if (Array.isArray(step.content)) {
          const joined = step.content
            .filter((b) => b && (b.type === 'text' || typeof b.text === 'string') && typeof b.text === 'string')
            .map((b) => String(b.text))
            .join('\n')
            .trim();
          if (joined) return joined;
        }
        if (typeof step.text === 'string' && step.text.trim()) {
          return step.text.trim();
        }
      }
    }
  }

  // Fallback para respostas com array outputs
  if (Array.isArray(inter?.outputs)) {
    for (let i = inter.outputs.length - 1; i >= 0; i--) {
      const out = inter.outputs[i];
      if ((out?.type === 'text' || typeof out?.text === 'string') && typeof out.text === 'string' && out.text.trim()) {
        return out.text.trim();
      }
    }
  }

  return '';
}

function extrairJsonObjeto(texto: string): Record<string, unknown> | null {
  const limpo = texto
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(limpo);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const inicio = limpo.indexOf('{');
    const fim = limpo.lastIndexOf('}');
    if (inicio >= 0 && fim > inicio) {
      try {
        const parsed = JSON.parse(limpo.slice(inicio, fim + 1));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {}
    }
  }
  return null;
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
      `Segue obrigatoriamente esta ordem de leitura:`,
      `1. CABEÇALHO INSTITUCIONAL (se existir acima da tabela): lê e adapta escolaCabecalho, tituloPauta, anoLectivo, classe, turma, curso (ou área de formação, sobretudo 10ª-13ª / IIº Ciclo), turno (Manhã/Tarde/Noite), sala, disciplina (se pauta de 1 disciplina), trimestre (1, 2, 3 ou anual/final) e escalaMaxima (10 para Primário 1ª-6ª, 20 para Secundário 7ª-13ª). Se NÃO houver cabeçalho na folha, deixa esses campos vazios sem inventar.`,
      `2. INÍCIO DOS TÍTULOS DOS DADOS: localiza com exatidão a linha de cabeçalho da tabela onde começam os títulos das colunas (ex: Nº, Nome Completo, Sexo/Gén, Proc, BI, MAC, NPP, NPT, MT, NE/Exame, MF/CFD, ou siglas/nomes de disciplinas como LP, MAT, FIS, QUI, BIO, HIS, GEO, ING...). Regista os títulos dessa linha em "colunasDetectadas".`,
      `3. LINHAS DE ALUNOS (exclusivamente ABAIXO dessa linha de títulos): ignora brasões, logótipos, carimbos, linhas em branco e linhas de resumo/rodapé ("Total", "Média", "Aproveitamento", "Aprovados", "Reprovados", "Assinatura", "O Professor", "O Director"). Nunca incluas títulos de colunas nem totais no array "alunos".`,
      `- Para pauta de 1 disciplina: preenche "disciplina" e, por aluno, mac, npp (Prova do Professor), npt (Prova Trimestral / PT / CPP), mt (Média Trimestral), exame (NE/Exame se existir) e mf (Média Final / CFD).`,
      `- Para pauta geral (conjunto de disciplinas, trimestral ou anual): lista TODAS as disciplinas/siglas de colunas em "disciplinasDetectadas" (expande siglas óbvias de Angola quando claro, ex: LP -> Língua Portuguesa, MAT -> Matemática, FIS -> Física, QUI -> Química, BIO -> Biologia, HIS -> História, GEO -> Geografia, ING -> Inglês, EDF -> Educação Física, EMC -> Educação Moral e Cívica, FIL -> Filosofia, INF -> Informática, ou mantém o texto da coluna). Em cada aluno, preenche "notasPorDisciplina" com cada disciplina e as notas visíveis (se houver apenas uma nota final/trimestral por coluna de disciplina, coloca em mt quando trimestral ou mf quando anual).`,
      `- Por aluno, extrai também: numero (Nº de ordem), nomeCompleto (preservando acentos), genero (M ou F), numeroProcesso (se visível), numeroBI (se visível) e observacao (Aprovado, Reprovado, Transita, Não Transita, Desistente, etc.).`,
      `- Omite o campo (ou não o preenchas) quando uma célula de nota estiver vazia, riscada ou ilegível. NUNCA inventes notas nem nomes.`,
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

      const base64Data = base64Clean.replace(/\s+/g, '');

      const executarLeituraOcr = async (usarSchemaEstrito: boolean) => {
        const requestPayload: Record<string, unknown> = {
          model: 'gemini-helium',
          store: false,
          generation_config: {
            thinking_level: 'low'
          },
          input: [
            {
              type: 'image',
              mime_type: mimeType,
              data: base64Data
            },
            {
              type: 'text',
              text: usarSchemaEstrito
                ? promptText
                : `${promptText}\n\nDEVOLVE APENAS UM OBJETO JSON VÁLIDO (sem markdown nem texto extra) com as chaves: tipoPauta ("disciplina"|"geral"), tipoEscrita ("manuscrita"|"impressa"|"mista"), escolaCabecalho, tituloPauta, colunasDetectadas (array de strings com os títulos da linha de cabeçalho da tabela), anoLectivo, classe, turma, curso, turno, sala, disciplina, disciplinasDetectadas (array de strings), trimestre ("1"|"2"|"3"|"anual"), escalaMaxima (10|20), confiancaGeral ("alta"|"media"|"baixa"), observacoesLeitura, alunos (array de {numero, nomeCompleto, genero, numeroProcesso, numeroBI, mac, npp, npt, mt, exame, mf, observacao, confiancaLinha, notasPorDisciplina: [{disciplina, mac, npp, npt, mt, exame, mf, observacao}]}).`
            }
          ],
          response_format: usarSchemaEstrito
            ? {
                type: 'text',
                mime_type: 'application/json',
                schema: OCR_PAUTA_SCHEMA
              }
            : {
                type: 'text',
                mime_type: 'application/json'
              }
        };
        return await ai.interactions.create(requestPayload as Parameters<typeof ai.interactions.create>[0]);
      };

      let interaction: unknown;
      let parsed: Record<string, unknown> | null = null;
      let lastErr: unknown = null;

      // Tentativa 1: schema estruturado estrito. Tentativa 2 (fallback se vazio/erro transiente/schema): JSON livre validado.
      for (const tentativaEstrita of [true, false]) {
        try {
          interaction = await executarLeituraOcr(tentativaEstrita);
          const textoJson = extrairTextoResposta(interaction);
          if (textoJson) {
            parsed = extrairJsonObjeto(textoJson);
            if (parsed) break;
          }
          const status = (interaction as { status?: string })?.status;
          console.warn(
            `[SGE OCR] Resposta sem JSON válido (estrito=${tentativaEstrita}, status=${status || 'n/a'}, len=${textoJson.length}).`
          );
        } catch (errTentativa) {
          lastErr = errTentativa;
          const errMsg = errTentativa instanceof Error ? errTentativa.message : String(errTentativa);
          console.warn(`[SGE OCR] Tentativa (estrito=${tentativaEstrita}) falhou:`, errMsg);
          const low = errMsg.toLowerCase();
          if (low.includes('401') || low.includes('403') || low.includes('api key') || low.includes('429') || low.includes('quota')) {
            throw errTentativa;
          }
        }
      }

      if (!parsed) {
        if (lastErr) throw lastErr;
        const status = (interaction as { status?: string })?.status;
        res.status(502).json({
          erro: status && status !== 'completed'
            ? `A leitura foi interrompida (${status}). Tente fotografar a pauta com melhor iluminação e sem reflexos.`
            : 'O serviço de leitura não conseguiu extrair dados legíveis desta imagem. Aproxime a câmara da tabela e garanta boa nitidez.'
        });
        return;
      }

      const resultado = sanitizarResultadoOcr(parsed, anoSugerido, tipoPautaSolicitado);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, resultado });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      const statusProp = Number((err as { status?: number; statusCode?: number })?.status || (err as { statusCode?: number })?.statusCode || 0);
      const lower = msg.toLowerCase();
      console.error('[SGE OCR] Erro ao processar imagem de pauta:', statusProp || 'n/a', msg);

      if (statusProp === 429 || lower.includes('429') || lower.includes('quota') || lower.includes('rate')) {
        res.status(429).json({
          erro: 'Limite temporário de leituras atingido. Aguarde um minuto e tente novamente.'
        });
        return;
      }
      if (statusProp === 401 || statusProp === 403 || lower.includes('401') || lower.includes('403') || lower.includes('api key')) {
        res.status(502).json({
          erro: 'Não foi possível autenticar no serviço de leitura óptica. Verifique a configuração do servidor.'
        });
        return;
      }
      if (statusProp === 400 || lower.includes('invalid_argument') || lower.includes('invalid argument')) {
        res.status(400).json({
          erro: 'A imagem enviada não pôde ser processada pelo leitor. Tente capturar novamente em boa qualidade (JPEG/PNG).'
        });
        return;
      }
      if (statusProp >= 500 || lower.includes('timeout') || lower.includes('unavailable') || lower.includes('overloaded')) {
        res.status(503).json({
          erro: 'O serviço de leitura óptica está temporariamente ocupado. Aguarde alguns segundos e tente novamente.'
        });
        return;
      }
      res.status(500).json({
        erro: 'Falha ao ler a fotografia da pauta. Verifique a nitidez da imagem e tente novamente.'
      });
    }
  });

  if (!IS_PROD) {
    app.use((req, res, next) => {
      const p = req.path || '/';
      if (
        p === '/' ||
        p.endsWith('.html') ||
        p === '/sw-notifications.js' ||
        p.startsWith('/src/') ||
        p.startsWith('/docs') ||
        p.startsWith('/documentos')
      ) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const setNoStore = (res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    };

    // Reescrever subcaminhos /docs e /documentos exatamente como em dev/preview
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const urlPath = req.path || '/';
      const qIdx = req.originalUrl.indexOf('?');
      const querySuffix = qIdx >= 0 ? req.originalUrl.slice(qIdx) : '';

      if (
        urlPath === '/' ||
        urlPath.endsWith('.html') ||
        urlPath === '/version.json' ||
        urlPath.endsWith('/version.json') ||
        urlPath === '/offline-chunks.json' ||
        urlPath.endsWith('/offline-chunks.json') ||
        urlPath === '/sw.js' ||
        urlPath.endsWith('/sw.js') ||
        urlPath === '/sw-notifications.js' ||
        urlPath.endsWith('/sw-notifications.js') ||
        urlPath === '/manifest.json' ||
        urlPath.endsWith('/manifest.json')
      ) {
        setNoStore(res);
      }

      if (
        urlPath === '/docs' ||
        urlPath === '/docs/' ||
        urlPath === '/documentos' ||
        urlPath === '/documentos/' ||
        urlPath === '/docs/documentos' ||
        urlPath === '/docs/documentos/'
      ) {
        setNoStore(res);
        req.url = '/index.html' + querySuffix;
      } else if (urlPath.startsWith('/docs/documentos/')) {
        req.url = urlPath.slice('/docs/documentos'.length) + querySuffix;
      } else if (urlPath.startsWith('/docs/')) {
        req.url = urlPath.slice('/docs'.length) + querySuffix;
      } else if (urlPath.startsWith('/documentos/')) {
        req.url = urlPath.slice('/documentos'.length) + querySuffix;
      }
      next();
    });

    const COMPRESSIBLE_EXT_MIME: Record<string, string> = {
      '.js': 'application/javascript; charset=UTF-8',
      '.mjs': 'application/javascript; charset=UTF-8',
      '.css': 'text/css; charset=UTF-8',
      '.html': 'text/html; charset=UTF-8',
      '.json': 'application/json; charset=UTF-8',
      '.svg': 'image/svg+xml; charset=UTF-8',
      '.xml': 'application/xml; charset=UTF-8',
      '.txt': 'text/plain; charset=UTF-8'
    };
    const compressedCache = new Map<string, { mtimeMs: number; br: Buffer; gz: Buffer }>();
    const sendCompressedStatic = (req: Request, res: Response, filePath: string, isImmutable: boolean): boolean => {
      const ext = path.extname(filePath).toLowerCase();
      const mime = COMPRESSIBLE_EXT_MIME[ext];
      if (!mime) return false;
      const accept = String(req.headers['accept-encoding'] || '');
      const wantsBr = /\bbr\b/i.test(accept);
      const wantsGz = /\bgzip\b/i.test(accept);
      if (!wantsBr && !wantsGz) return false;
      try {
        const stat = fs.statSync(filePath);
        if (!stat.isFile() || stat.size < 1024 || stat.size > 4 * 1024 * 1024) return false;
        let entry = compressedCache.get(filePath);
        if (!entry || entry.mtimeMs !== stat.mtimeMs) {
          const raw = fs.readFileSync(filePath);
          const br = zlib.brotliCompressSync(raw, {
            params: { [zlib.constants.BROTLI_PARAM_QUALITY]: isImmutable ? 5 : 4 }
          });
          const gz = zlib.gzipSync(raw, { level: 6 });
          entry = { mtimeMs: stat.mtimeMs, br, gz };
          if (compressedCache.size > 250) compressedCache.clear();
          compressedCache.set(filePath, entry);
        }
        const encoding = wantsBr ? 'br' : 'gzip';
        const body = wantsBr ? entry.br : entry.gz;
        const base = path.basename(filePath);
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Encoding', encoding);
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(body.length));
        if (
          filePath.endsWith('.html') ||
          base === 'sw.js' ||
          base === 'sw-notifications.js' ||
          base === 'version.json' ||
          base === 'offline-chunks.json' ||
          base === 'manifest.json'
        ) {
          setNoStore(res);
        } else if (isImmutable) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
        if (req.method === 'HEAD') {
          res.status(200).end();
        } else {
          res.status(200).end(body);
        }
        return true;
      } catch {
        return false;
      }
    };

    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) {
        next();
        return;
      }
      let decodedPath = req.path || '/';
      try {
        decodedPath = decodeURIComponent(decodedPath);
      } catch {
        next();
        return;
      }
      const safeRel = path.normalize(decodedPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const fullPath = path.join(distDir, safeRel === path.sep ? 'index.html' : safeRel);
      if (!fullPath.startsWith(distDir)) {
        next();
        return;
      }
      const isImmutable = fullPath.includes(`${path.sep}assets${path.sep}`);
      if (sendCompressedStatic(req, res, fullPath, isImmutable)) {
        return;
      }
      next();
    });

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            filePath.endsWith('.html') ||
            base === 'sw.js' ||
            base === 'sw-notifications.js' ||
            base === 'version.json' ||
            base === 'offline-chunks.json' ||
            base === 'manifest.json'
          ) {
            setNoStore(res);
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        }
      })
    );

    // Nunca devolver index.html para assets JS/CSS/imagens em falta (evita ecrã preso por MIME text/html)
    app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
      const reqPath = req.path || '/';
      if (
        reqPath.startsWith('/assets/') ||
        /\.(?:js|mjs|css|map|json|png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot)$/i.test(reqPath)
      ) {
        res.status(404).end('Not Found');
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        setNoStore(res);
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SGE-NG] Servidor ativo em http://0.0.0.0:${PORT} (${IS_PROD ? 'produção' : 'desenvolvimento'})`);
  });
}

startServer().catch((err) => {
  console.error('[SGE-NG] Erro fatal ao iniciar servidor:', err);
  process.exit(1);
});
