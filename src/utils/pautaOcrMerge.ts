import type { Aluno, NotaTrimestralConsolidada } from '../types';

export type ModoInsercaoOcr = 'preencher_faltas' | 'substituir';

export interface CamposNotaOcr {
  mac?: number;
  npp?: number;
  npt?: number;
  mt?: number;
  exame?: number;
  mf?: number;
}

export interface CamposAlunoOcr {
  genero?: 'M' | 'F' | '';
  numeroBI?: string;
  numeroProcesso?: string;
  curso?: string;
  turno?: string;
}

export function normalizarNomeComparacao(txt: string): string {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function similaridadeNomes(a: string, b: string): number {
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

export function parseNotaInput(val: string, escalaMax: number): number | undefined {
  const limpa = String(val ?? '').replace(/,/g, '.').trim();
  if (!limpa) return undefined;
  const num = Number(limpa);
  if (!Number.isFinite(num) || num < 0 || num > escalaMax) return undefined;
  return Math.round(num * 10) / 10;
}

function temNumeroValido(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

/**
 * Detecta se um campo obrigatório (ex: mac, mediaTrimestral) está efectivamente em falta
 * num registo existente (evita tratar um placeholder vazio `{ mac: 0, mediaTrimestral: 0 }` como nota preenchida).
 */
function notaObrigatoriaEmFalta(prev: NotaTrimestralConsolidada, campo: 'mac' | 'mediaTrimestral'): boolean {
  const val = prev[campo];
  if (!temNumeroValido(val)) return true;
  if (val > 0) return false;
  const temAlgumaOutraNota =
    (temNumeroValido(prev.mac) && prev.mac > 0) ||
    (temNumeroValido(prev.npp) && prev.npp > 0) ||
    (temNumeroValido(prev.npt) && prev.npt > 0) ||
    (temNumeroValido(prev.provaTrimestral) && prev.provaTrimestral > 0) ||
    (temNumeroValido(prev.mediaTrimestral) && prev.mediaTrimestral > 0) ||
    (temNumeroValido(prev.notaExame) && prev.notaExame > 0) ||
    (temNumeroValido(prev.notaFinal) && prev.notaFinal > 0);
  return !temAlgumaOutraNota;
}

/**
 * Mescla dados cadastrais de um estudante existente sem sobrescrever campos já preenchidos
 * quando o modo é 'preencher_faltas'.
 */
export function mesclarDadosAlunoOcr(
  existente: Aluno,
  novos: CamposAlunoOcr,
  modo: ModoInsercaoOcr
): { aluno: Aluno; alterado: boolean } {
  const patch: Partial<Aluno> = {};
  let alterado = false;

  const preencherTexto = (campo: 'numeroBI' | 'numeroProcesso' | 'curso', val?: string) => {
    const limpo = (val || '').trim();
    if (!limpo) return;
    const atual = String(existente[campo] || '').trim();
    if (modo === 'preencher_faltas' && atual) return;
    if (atual !== limpo) {
      patch[campo] = limpo;
      alterado = true;
    }
  };

  preencherTexto('numeroBI', novos.numeroBI);
  preencherTexto('numeroProcesso', novos.numeroProcesso);
  preencherTexto('curso', novos.curso);

  if (novos.genero === 'M' || novos.genero === 'F') {
    const atualGen = String(existente.genero || '').trim();
    if ((modo === 'substituir' || !atualGen) && atualGen !== novos.genero) {
      patch.genero = novos.genero;
      alterado = true;
    }
  }

  return {
    aluno: alterado ? { ...existente, ...patch } : existente,
    alterado
  };
}

/**
 * Mescla uma nota consolidada lida por OCR com um registo já existente no sistema.
 * Em 'preencher_faltas' mantém intactas todas as notas já preenchidas e completa apenas o que estiver vazio/em falta.
 * Devolve `null` se não houver qualquer alteração a gravar.
 */
export function mesclarNotaConsolidadaOcr(params: {
  existente?: NotaTrimestralConsolidada;
  baseNova: {
    id: string;
    escolaId: string;
    alunoId: string;
    turmaId: string;
    disciplinaId: string;
    disciplinaNome: string;
    trimestre: '1' | '2' | '3';
    anoLectivo: string;
    ehAnual: boolean;
    validadaPelaDirecao: boolean;
  };
  lidas: CamposNotaOcr;
  calcularMT: (mac: number, npp?: number, npt?: number) => number | undefined;
  calcularMF?: (mt: number, exame?: number) => number | undefined;
  modo: ModoInsercaoOcr;
}): NotaTrimestralConsolidada | null {
  const { existente, baseNova, lidas, calcularMT, calcularMF, modo } = params;
  const temAlgumValorLido =
    lidas.mac !== undefined ||
    lidas.npp !== undefined ||
    lidas.npt !== undefined ||
    lidas.mt !== undefined ||
    lidas.exame !== undefined ||
    lidas.mf !== undefined;

  if (!temAlgumValorLido) return null;

  if (!existente) {
    const macVal = lidas.mac;
    const nppVal = lidas.npp;
    const nptVal = lidas.npt;
    const mtCalc =
      macVal !== undefined || nppVal !== undefined || nptVal !== undefined
        ? calcularMT(macVal ?? 0, nppVal, nptVal)
        : undefined;
    const mtFinal = lidas.mt ?? mtCalc ?? (lidas.mf ?? macVal ?? 0);
    let notaFinalVal = lidas.mf ?? mtFinal;
    if (!baseNova.ehAnual && baseNova.trimestre === '3' && lidas.mf === undefined && calcularMF && temNumeroValido(mtFinal)) {
      notaFinalVal = calcularMF(mtFinal, lidas.exame) ?? mtFinal;
    }

    return {
      id: baseNova.id,
      escolaId: baseNova.escolaId,
      alunoId: baseNova.alunoId,
      turmaId: baseNova.turmaId,
      disciplinaId: baseNova.disciplinaId,
      disciplinaNome: baseNova.disciplinaNome,
      trimestre: baseNova.trimestre,
      anoLectivo: baseNova.anoLectivo,
      mac: macVal ?? 0,
      npp: nppVal,
      provaTrimestral: nptVal,
      npt: nptVal,
      mediaTrimestral: mtFinal,
      notaExame: lidas.exame,
      notaFinal: notaFinalVal,
      faltas: 0,
      validadaPelaDirecao: baseNova.validadaPelaDirecao,
      origemNota: 'Direcao'
    };
  }

  let alterou = false;
  const merged: NotaTrimestralConsolidada = { ...existente };

  // MAC
  if (lidas.mac !== undefined) {
    if (modo === 'substituir' || notaObrigatoriaEmFalta(existente, 'mac')) {
      if (merged.mac !== lidas.mac) {
        merged.mac = lidas.mac;
        alterou = true;
      }
    }
  }

  // NPP
  if (lidas.npp !== undefined) {
    if (modo === 'substituir' || !temNumeroValido(existente.npp)) {
      if (merged.npp !== lidas.npp) {
        merged.npp = lidas.npp;
        alterou = true;
      }
    }
  }

  // NPT / provaTrimestral
  if (lidas.npt !== undefined) {
    const semNptPrev = !temNumeroValido(existente.npt) && !temNumeroValido(existente.provaTrimestral);
    if (modo === 'substituir' || semNptPrev) {
      if (merged.npt !== lidas.npt || merged.provaTrimestral !== lidas.npt) {
        merged.npt = lidas.npt;
        merged.provaTrimestral = lidas.npt;
        alterou = true;
      }
    }
  }

  // Exame
  if (lidas.exame !== undefined) {
    if (modo === 'substituir' || !temNumeroValido(existente.notaExame)) {
      if (merged.notaExame !== lidas.exame) {
        merged.notaExame = lidas.exame;
        alterou = true;
      }
    }
  }

  // MT (Média Trimestral)
  const mtEstavaVazio = !temNumeroValido(existente.mediaTrimestral) || existente.mediaTrimestral === 0;
  if (lidas.mt !== undefined) {
    if (modo === 'substituir' || notaObrigatoriaEmFalta(existente, 'mediaTrimestral') || (mtEstavaVazio && alterou)) {
      if (merged.mediaTrimestral !== lidas.mt) {
        merged.mediaTrimestral = lidas.mt;
        alterou = true;
      }
    }
  } else if (alterou && (modo === 'substituir' || notaObrigatoriaEmFalta(existente, 'mediaTrimestral') || mtEstavaVazio)) {
    const mtCalc = calcularMT(merged.mac ?? 0, merged.npp, merged.npt ?? merged.provaTrimestral);
    if (temNumeroValido(mtCalc) && merged.mediaTrimestral !== mtCalc) {
      merged.mediaTrimestral = mtCalc;
      alterou = true;
    }
  }

  // MF (Nota Final)
  const mfEstavaVazio = !temNumeroValido(existente.notaFinal) || existente.notaFinal === 0;
  if (lidas.mf !== undefined) {
    const semMfPrev = !temNumeroValido(existente.notaFinal) || (existente.notaFinal === 0 && (notaObrigatoriaEmFalta(existente, 'mediaTrimestral') || alterou));
    if (modo === 'substituir' || semMfPrev) {
      if (merged.notaFinal !== lidas.mf) {
        merged.notaFinal = lidas.mf;
        alterou = true;
      }
    }
  } else if (alterou && (modo === 'substituir' || mfEstavaVazio)) {
    const baseMt = temNumeroValido(merged.mediaTrimestral) ? merged.mediaTrimestral : undefined;
    const novaMf =
      !baseNova.ehAnual && baseNova.trimestre === '3' && calcularMF && baseMt !== undefined
        ? calcularMF(baseMt, merged.notaExame) ?? baseMt
        : baseMt;
    if (temNumeroValido(novaMf) && merged.notaFinal !== novaMf) {
      merged.notaFinal = novaMf;
      alterou = true;
    }
  }

  if (!alterou) return null;

  merged.disciplinaNome = merged.disciplinaNome || baseNova.disciplinaNome;
  merged.validadaPelaDirecao = merged.validadaPelaDirecao || baseNova.validadaPelaDirecao;
  return merged;
}

export interface OcrNotaPorDisciplinaRaw {
  disciplina: string;
  mac?: number | null;
  npp?: number | null;
  npt?: number | null;
  mt?: number | null;
  exame?: number | null;
  mf?: number | null;
  observacao?: string;
}

export interface OcrAlunoRaw {
  numero?: number;
  nomeCompleto: string;
  genero?: string;
  numeroProcesso?: string;
  numeroBI?: string;
  mac?: number | null;
  npp?: number | null;
  npt?: number | null;
  mt?: number | null;
  exame?: number | null;
  mf?: number | null;
  observacao?: string;
  confiancaLinha?: 'alta' | 'media' | 'baixa';
  notasPorDisciplina?: OcrNotaPorDisciplinaRaw[];
}

export interface OcrRespostaFolha {
  tipoPauta?: 'disciplina' | 'geral';
  tipoEscrita?: 'manuscrita' | 'impressa' | 'mista';
  anoLectivo?: string;
  classe?: string;
  turma?: string;
  curso?: string;
  turno?: string;
  sala?: string;
  disciplina?: string;
  disciplinasDetectadas?: string[];
  trimestre?: string;
  escalaMaxima?: number;
  confiancaGeral?: 'alta' | 'media' | 'baixa';
  observacoesLeitura?: string;
  alunos?: OcrAlunoRaw[];
}

export interface OcrAlunoUnificado extends OcrAlunoRaw {
  folhasOrigem: number[];
  notasPorDisciplina: OcrNotaPorDisciplinaRaw[];
}

export interface OcrResultadoUnificado {
  totalFolhas: number;
  tipoPauta: 'disciplina' | 'geral';
  tipoEscrita: 'manuscrita' | 'impressa' | 'mista';
  anoLectivo: string;
  classe: string;
  turma: string;
  curso: string;
  turno: string;
  sala: string;
  disciplina: string;
  disciplinasDetectadas: string[];
  trimestre: '1' | '2' | '3' | 'anual' | '';
  escalaMaxima: 10 | 20;
  confiancaGeral: 'alta' | 'media' | 'baixa';
  observacoesLeitura: string;
  alunos: OcrAlunoUnificado[];
}

const RANK_CONFIANCA: Record<'alta' | 'media' | 'baixa', number> = {
  baixa: 0,
  media: 1,
  alta: 2
};

function preencherSeNulo<T>(atual: T | null | undefined, novo: T | null | undefined): T | null {
  if (atual !== null && atual !== undefined && atual !== '') return atual;
  if (novo !== null && novo !== undefined && novo !== '') return novo;
  return null;
}

/**
 * Une os resultados OCR de várias folhas da mesma pauta (trimestral ou anual):
 * - Preserva o cabeçalho detetado na primeira folha válida e completa campos vazios com as seguintes.
 * - Unifica todas as colunas de disciplinas detetadas sem duplicar (útil quando uma pauta A3 larga foi fotografada em partes).
 * - Emparelha alunos repetidos entre folhas (por BI, Nº de processo ou nome muito semelhante) e completa apenas notas/campos em falta.
 * - Acrescenta em ordem os novos alunos das folhas de continuação.
 */
export function mesclarFolhasOcr(folhas: OcrRespostaFolha[]): OcrResultadoUnificado {
  const validas = Array.isArray(folhas) ? folhas.filter(Boolean) : [];
  if (validas.length === 0) {
    return {
      totalFolhas: 0,
      tipoPauta: 'disciplina',
      tipoEscrita: 'impressa',
      anoLectivo: '',
      classe: '',
      turma: '',
      curso: '',
      turno: '',
      sala: '',
      disciplina: '',
      disciplinasDetectadas: [],
      trimestre: '',
      escalaMaxima: 20,
      confiancaGeral: 'media',
      observacoesLeitura: '',
      alunos: []
    };
  }

  let anoLectivo = '';
  let classe = '';
  let turma = '';
  let curso = '';
  let turno = '';
  let sala = '';
  let disciplina = '';
  let trimestre: '1' | '2' | '3' | 'anual' | '' = '';
  let escalaMaxima: 10 | 20 = 20;
  let temEscala = false;
  let tipoPauta: 'disciplina' | 'geral' = 'disciplina';
  let confiancaGeral: 'alta' | 'media' | 'baixa' = 'alta';
  const escritasSet = new Set<string>();
  const obsLista: string[] = [];

  // Mapa normalizado -> nome canónico da disciplina
  const disciplinasMap = new Map<string, string>();
  const registarDisciplina = (nome?: string): string => {
    const limpo = String(nome || '').trim();
    if (!limpo) return '';
    const chave = normalizarNomeComparacao(limpo);
    if (!chave) return '';
    if (!disciplinasMap.has(chave)) {
      disciplinasMap.set(chave, limpo);
    }
    return disciplinasMap.get(chave) || limpo;
  };

  const alunosUnificados: OcrAlunoUnificado[] = [];

  const encontrarAlunoExistente = (cand: OcrAlunoRaw): OcrAlunoUnificado | undefined => {
    const biCand = normalizarNomeComparacao(cand.numeroBI || '');
    if (biCand) {
      const m = alunosUnificados.find((a) => normalizarNomeComparacao(a.numeroBI || '') === biCand);
      if (m) return m;
    }
    const procCand = normalizarNomeComparacao(cand.numeroProcesso || '');
    if (procCand) {
      const m = alunosUnificados.find((a) => normalizarNomeComparacao(a.numeroProcesso || '') === procCand);
      if (m) return m;
    }
    const nomeCand = String(cand.nomeCompleto || '').trim();
    if (!nomeCand) return undefined;
    let melhor: OcrAlunoUnificado | undefined;
    let melhorScore = 0;
    for (const a of alunosUnificados) {
      const sc = similaridadeNomes(nomeCand, a.nomeCompleto);
      if (sc > melhorScore) {
        melhorScore = sc;
        melhor = a;
      }
    }
    // Limiar conservador para não fundir homónimos diferentes em folhas de continuação
    return melhorScore >= 0.86 ? melhor : undefined;
  };

  validas.forEach((folha, idx) => {
    const numFolha = idx + 1;
    if (!anoLectivo && folha.anoLectivo) anoLectivo = String(folha.anoLectivo).trim();
    if (!classe && folha.classe) classe = String(folha.classe).trim();
    if (!turma && folha.turma) turma = String(folha.turma).trim();
    if (!curso && folha.curso) curso = String(folha.curso).trim();
    if (!turno && folha.turno) turno = String(folha.turno).trim();
    if (!sala && folha.sala) sala = String(folha.sala).trim();
    if (!disciplina && folha.disciplina) disciplina = String(folha.disciplina).trim();
    if (!trimestre && (folha.trimestre === '1' || folha.trimestre === '2' || folha.trimestre === '3' || folha.trimestre === 'anual')) {
      trimestre = folha.trimestre;
    }
    if (!temEscala && (folha.escalaMaxima === 10 || folha.escalaMaxima === 20)) {
      escalaMaxima = folha.escalaMaxima;
      temEscala = true;
    }
    if (folha.tipoPauta === 'geral') tipoPauta = 'geral';
    if (folha.tipoEscrita) escritasSet.add(folha.tipoEscrita);

    if (folha.confiancaGeral && RANK_CONFIANCA[folha.confiancaGeral] < RANK_CONFIANCA[confiancaGeral]) {
      confiancaGeral = folha.confiancaGeral;
    }
    const obsTxt = String(folha.observacoesLeitura || '').trim();
    if (obsTxt) {
      obsLista.push(validas.length > 1 ? `[Folha ${numFolha}] ${obsTxt}` : obsTxt);
    }

    if (Array.isArray(folha.disciplinasDetectadas)) {
      for (const d of folha.disciplinasDetectadas) registarDisciplina(d);
    }

    const listaAlunos = Array.isArray(folha.alunos) ? folha.alunos : [];
    for (const al of listaAlunos) {
      const nomeLimpo = String(al?.nomeCompleto || '').trim();
      if (!nomeLimpo) continue;

      const notasDiscNorm: OcrNotaPorDisciplinaRaw[] = (Array.isArray(al.notasPorDisciplina) ? al.notasPorDisciplina : [])
        .filter((nd) => nd && String(nd.disciplina || '').trim().length > 0)
        .map((nd) => ({
          disciplina: registarDisciplina(nd.disciplina),
          mac: nd.mac ?? null,
          npp: nd.npp ?? null,
          npt: nd.npt ?? null,
          mt: nd.mt ?? null,
          exame: nd.exame ?? null,
          mf: nd.mf ?? null,
          observacao: nd.observacao || ''
        }));

      const existente = encontrarAlunoExistente(al);
      if (!existente) {
        alunosUnificados.push({
          numero: al.numero && al.numero > 0 ? al.numero : alunosUnificados.length + 1,
          nomeCompleto: nomeLimpo,
          genero: al.genero || '',
          numeroProcesso: al.numeroProcesso || '',
          numeroBI: al.numeroBI || '',
          mac: al.mac ?? null,
          npp: al.npp ?? null,
          npt: al.npt ?? null,
          mt: al.mt ?? null,
          exame: al.exame ?? null,
          mf: al.mf ?? null,
          observacao: al.observacao || '',
          confiancaLinha: al.confiancaLinha || 'media',
          folhasOrigem: [numFolha],
          notasPorDisciplina: notasDiscNorm
        });
      } else {
        if (!existente.folhasOrigem.includes(numFolha)) {
          existente.folhasOrigem.push(numFolha);
        }
        if (!existente.genero && al.genero) existente.genero = al.genero;
        if (!existente.numeroProcesso && al.numeroProcesso) existente.numeroProcesso = al.numeroProcesso;
        if (!existente.numeroBI && al.numeroBI) existente.numeroBI = al.numeroBI;
        if (!existente.observacao && al.observacao) existente.observacao = al.observacao;

        existente.mac = preencherSeNulo(existente.mac, al.mac);
        existente.npp = preencherSeNulo(existente.npp, al.npp);
        existente.npt = preencherSeNulo(existente.npt, al.npt);
        existente.mt = preencherSeNulo(existente.mt, al.mt);
        existente.exame = preencherSeNulo(existente.exame, al.exame);
        existente.mf = preencherSeNulo(existente.mf, al.mf);

        const confNova = al.confiancaLinha || 'media';
        const confAtual = existente.confiancaLinha || 'media';
        if (RANK_CONFIANCA[confNova] < RANK_CONFIANCA[confAtual]) {
          existente.confiancaLinha = confNova;
        }

        for (const nd of notasDiscNorm) {
          const chaveNd = normalizarNomeComparacao(nd.disciplina);
          const alvoNd = existente.notasPorDisciplina.find((x) => normalizarNomeComparacao(x.disciplina) === chaveNd);
          if (!alvoNd) {
            existente.notasPorDisciplina.push({ ...nd });
          } else {
            alvoNd.mac = preencherSeNulo(alvoNd.mac, nd.mac);
            alvoNd.npp = preencherSeNulo(alvoNd.npp, nd.npp);
            alvoNd.npt = preencherSeNulo(alvoNd.npt, nd.npt);
            alvoNd.mt = preencherSeNulo(alvoNd.mt, nd.mt);
            alvoNd.exame = preencherSeNulo(alvoNd.exame, nd.exame);
            alvoNd.mf = preencherSeNulo(alvoNd.mf, nd.mf);
            if (!alvoNd.observacao && nd.observacao) alvoNd.observacao = nd.observacao;
          }
        }
      }
    }
  });

  const disciplinasDetectadas = Array.from(disciplinasMap.values());
  if (disciplinasDetectadas.length > 1) {
    tipoPauta = 'geral';
  }
  const tipoEscrita: 'manuscrita' | 'impressa' | 'mista' =
    escritasSet.size > 1 || escritasSet.has('mista')
      ? 'mista'
      : escritasSet.has('manuscrita')
        ? 'manuscrita'
        : 'impressa';

  return {
    totalFolhas: validas.length,
    tipoPauta,
    tipoEscrita,
    anoLectivo,
    classe,
    turma,
    curso,
    turno,
    sala,
    disciplina: disciplina || (disciplinasDetectadas.length === 1 ? disciplinasDetectadas[0] : ''),
    disciplinasDetectadas,
    trimestre,
    escalaMaxima,
    confiancaGeral,
    observacoesLeitura: obsLista.join(' | '),
    alunos: alunosUnificados
  };
}

