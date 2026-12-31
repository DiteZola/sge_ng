import { 
  collection, 
  doc, 
  getDoc, 
  getDocFromServer,
  getDocs, 
  setDoc, 
  deleteDoc, 
  writeBatch,
  query, 
  where,
  limit,
  onSnapshot,
  Unsubscribe,
  deleteField
} from "firebase/firestore";
import { firestoreDb, isFirestoreAssertionError, reativarRedeFirestore } from "./firebaseClient";
import { offlineStorage, base64ToBlob } from "./offlineStorage";
import { getCachedLocal, getCachedRawMarker, invalidateLocalCache, setCachedLocalEntry } from "./localCache";
import { Funcionario, ConfiguracaoSistema, Escola, Aluno, Turma, NotaTrimestralConsolidada, SolicitacaoApoioTecnico, Mensagem, DocumentoBiblioteca } from "../types";
import { comprimirImagemBase64 } from "../utils/imageOptimizer";
import {
  filtrarCandidatosLogin,
  normalizarDocumentoBI,
  normalizarEmailIdentidade,
  temConflitoBI,
  temConflitoEscola
} from "../utils/identityMatcher";

const PDF_CHUNK_SIZE = 300000;

export interface SyncStatus {
  isOnline: boolean;
  modoOffline: boolean;
  firestoreDisponivel: boolean;
  emSincronizacao: boolean;
  progressoPercentual: number;
  etapaAtual: string;
  ultimaSincronizacao: string;
  totalUsuariosSincronizados: number;
  totalPendentes: number;
  configSincronizada: boolean;
  errosRecentes?: string;
  permissaoNegada?: boolean;
}

const STORAGE_KEYS = {
  FUNCIONARIOS: 'sge_funcionarios',
  CONFIGURACAO_SISTEMA: 'sge_configuracao_sistema',
  ESCOLAS: 'sge_escolas',
  ALUNOS: 'sge_alunos',
  TURMAS: 'sge_turmas',
  DISCIPLINAS: 'sge_disciplinas',
  AVALIACOES: 'sge_avaliacoes',
  NOTAS: 'sge_notas',
  NOTAS_CONSOLIDADAS: 'sge_notas_consolidadas',
  SOLICITACOES_APOIO: 'sge_solicitacoes_apoio',
  MENSAGENS: 'sge_mensagens',
  AUDITORIA: 'sge_auditoria',
  ATRIBUICOES: 'sge_atribuicoes',
  JURIS: 'sge_juris',
  TERMOS_EXAME: 'sge_termos_exame',
  ANOS_LECTIVOS: 'sge_anos_lectivos',
  ANOS_LECTIVOS_CONFIGS: 'sge_anos_lectivos_configs',
  TURNOS_CONFIGS: 'sge_turnos_configs',
  CLASSES_CONFIGS: 'sge_classes_configs',
  CURSOS: 'sge_cursos',
  AREAS_FORMACAO: 'sge_areas_formacao',
  SALAS_AULAS: 'sge_salas_aulas',
  REGRAS_MAC: 'sge_regras_mac',
  TIPOS_AVALIACAO: 'sge_tipos_avaliacao',
  SOLICITACOES_NOTA: 'sge_solicitacoes_nota',
  PRESENCAS: 'sge_presencas',
  PRESENCAS_ALUNOS: 'sge_presencas_alunos',
  HORARIOS: 'sge_horarios',
  BIBLIOTECA: 'sge_biblioteca',
  BIBLIOTECA_ACESSOS: 'sge_biblioteca_acessos',
  RECIBOS: 'sge_recibos',
  CONFIGURACOES_FINANCEIRAS: 'sge_configuracoes_financeiras',
  TRANSACOES_FINANCEIRAS: 'sge_transacoes_financeiras',
  DESPESAS_ESCOLARES: 'sge_despesas_escolares',
  PATRIMONIO: 'sge_patrimonio',
  HISTORICO_COMPLETO: 'sge_historico_completo',
  CONFIGURACOES_PASSES: 'sge_configuracoes_passes',
  ALTERACOES_NOTAS_DIRECAO: 'sge_alteracoes_notas_direcao',
  CONFIGURACOES_DOCUMENTOS: 'sge_configuracoes_documentos',
  DELEGACOES_COBRANCA: 'sge_delegacoes_cobranca',
  DELEGACOES_PODERES: 'sge_delegacoes_poderes',
  ACOES_DELEGADAS_LOGS: 'sge_acoes_delegadas_logs',
  SESSOES_ATIVAS: 'sge_sessoes_ativas',
  RELATORIOS_ACONTECIMENTOS: 'sge_relatorios_acontecimentos',
  COORDENACOES: 'sge_coordenacoes',
  TIPOS_COORDENACAO: 'sge_tipos_coordenacao',
  RELATORIOS_PEDAGOGICOS: 'sge_relatorios_pedagogicos',
  PLANOS_ATIVIDADES: 'sge_planos_atividades',
  FINANCAS_PESSOAIS: 'sge_financas_pessoais',
  HORARIOS_PROVAS: 'sge_horarios_provas',
  MAPAS_FISCALIZACAO: 'sge_mapas_fiscalizacao',
  ATAS_PROVAS: 'sge_atas_provas',
  MAPAS_FERIAS: 'sge_mapas_ferias',
  ESTOQUE_LIMPEZA: 'sge_estoque_limpeza',
  MOVIMENTOS_LIMPEZA: 'sge_movimentos_limpeza',
  CONSULTAS_ADMISSAO: 'sge_consultas_admissao',
  REGISTOS_SALARIOS: 'sge_registo_salarios',
  COMISSOES_TRABALHO: 'sge_comissoes_trabalho',
  REUNIOES_COMISSOES: 'sge_reunioes_comissoes',
  VISITAS_SUPERVISAO: 'sge_visitas_supervisao',
  FICHAS_AVALIACAO_DESEMPENHO: 'sge_fichas_avaliacao_desempenho',
  REGRAS_JURI_PERSONALIZADAS: 'sge_regras_juri_personalizadas',
  RELATORIOS_ENCERRAMENTO_ANO: 'sge_relatorios_encerramento_ano'
};

const isDemoFunc = (f: Funcionario) => {
  if (!f || !f.id) return true;
  const id = String(f.id).trim();
  // Bloquear apenas IDs estritamente sintéticos de demonstração antiga — NUNCA bloquear contas reais (func-admin-*, dir-*, nomes reais)
  return (
    id === 'func-001' ||
    id === 'func-002' ||
    id === 'func-003' ||
    id === 'func-004' ||
    id === 'func-005' ||
    id === 'func-006' ||
    id === 'func-007' ||
    id === 'func-008' ||
    id === 'func-subadmin-01' ||
    id === 'test_admin'
  );
};

const isDemoEscola = (e: Escola) => !e || !e.id || e.id === 'esc-001' || e.id === 'esc-002' || e.id === 'esc-003';

const isDemoAluno = (a: Aluno) => 
  !a || !a.id || 
  a.id.startsWith('aluno-00') ||
  a.id.startsWith('aluno-goncalves') ||
  a.id.startsWith('aluno-ndilu') ||
  a.id.startsWith('aluno-nzinga') ||
  a.id === 'exemplo-01' ||
  ['kiese manuel domingos', 'ndilu manuel sebastião', 'manuel gonçalves', 'madalena fineza nzinga', 'afonso domingos cambuta'].includes((a.nomeCompleto || '').toLowerCase().trim());

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw || raw === 'undefined' || raw === 'null') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

const FIRESTORE_TIMEOUT_TOKEN = '__SGE_FIRESTORE_TIMEOUT__' as const;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | typeof FIRESTORE_TIMEOUT_TOKEN> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<typeof FIRESTORE_TIMEOUT_TOKEN>((resolve) => {
        timer = setTimeout(() => resolve(FIRESTORE_TIMEOUT_TOKEN), ms);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function sanitizarValorFirestore(val: any, depth: number = 0): any {
  if (val === undefined || typeof val === 'function' || typeof val === 'symbol') return undefined;
  if (val === null) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof Blob !== 'undefined' && val instanceof Blob) return undefined;
  if (typeof File !== 'undefined' && val instanceof File) return undefined;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val.toISOString();
  if (depth > 8) return undefined;

  if (Array.isArray(val)) {
    const arr: any[] = [];
    for (const item of val) {
      const cleaned = sanitizarValorFirestore(item, depth + 1);
      if (cleaned !== undefined) {
        // Firestore rejeita arrays aninhados (invalid-argument); serializar de forma segura
        arr.push(Array.isArray(cleaned) ? JSON.stringify(cleaned) : cleaned);
      }
    }
    return arr;
  }

  if (typeof val === 'object') {
    const clean: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (!k || (k.startsWith('__') && k.endsWith('__'))) continue;
      const cleaned = sanitizarValorFirestore(v, depth + 1);
      if (cleaned !== undefined) {
        clean[k] = cleaned;
      }
    }
    return clean;
  }

  return val;
}

function sanitizarParaFirestore<T extends Record<string, any>>(obj: T): Record<string, any> {
  const res = sanitizarValorFirestore(obj, 0);
  return (res && typeof res === 'object' && !Array.isArray(res)) ? res : {};
}

function bumpIsoTimestamp(prevIso?: string): string {
  const now = Date.now();
  const prev = prevIso ? Date.parse(prevIso) : NaN;
  const nextMs = !isNaN(prev) && prev >= now ? prev + 1 : now;
  return new Date(nextMs).toISOString();
}

function persistirJsonComFallback<T>(storageKey: string, value: T, serializedInput?: string): boolean {
  const nowIso = bumpIsoTimestamp();
  const serialized = serializedInput ?? JSON.stringify(value);
  setCachedLocalEntry(storageKey, serialized, value, false);
  // Gravar primeiro a cópia completa no IndexedDB
  offlineStorage.gravarChaveNoIndexedDB(storageKey, serialized, nowIso).catch(() => {});
  if (typeof localStorage === 'undefined') return true;
  try {
    localStorage.setItem(storageKey, serialized);
    // Só atualizar timestamp do localStorage DEPOIS de gravação confirmada!
    offlineStorage.marcarTimestampLocalStorage(storageKey, nowIso);
    return true;
  } catch {
    // Falha de quota no localStorage: manter cópia completa em RAM + IndexedDB sem envenenar sge_ls_timestamps
    setCachedLocalEntry(storageKey, serialized, value, true);
    return false;
  }
}

class FirebaseSyncEngine {
  private emSincronizacao = false;
  private progressoPercentual = 0;
  private etapaAtual = '';
  private ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
  private permissaoNegadaDetectada = false;
  private listeners: Array<(status: SyncStatus) => void> = [];

  private pullPromise: Promise<{ sucesso: boolean; mensagem: string }> | null = null;
  private syncPromise: Promise<{ sucesso: boolean; mensagem: string }> | null = null;
  private bootstrapLevePromise: Promise<void> | null = null;
  private cicloInicialPromise: Promise<void> | null = null;
  private configFetchPromise: Promise<ConfiguracaoSistema | null> | null = null;
  private lastConfigFetchTs = 0;
  private backgroundWavePromise: Promise<void> | null = null;
  private secondaryListenersTimer: ReturnType<typeof setTimeout> | null = null;
  private secondaryListenerTimers: Array<ReturnType<typeof setTimeout>> = [];
  private escutasAtivas = false;
  private unsubRealtime: Unsubscribe[] = [];
  private remoteNotifyTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private processingQueuePromise: Promise<void> | null = null;
  private rerunQueueAfterCurrent = false;
  private queueMutationSeq = 0;
  private retryAttemptCount = 0;
  private lastBackgroundPullTs = 0;
  private lastRemoteToastTs = 0;
  private initialOpenNotified = false;
  private readonly REMOTE_NOTIFY_INTERVAL_MS = 10 * 60 * 1000;
  private wasOfflineBefore = false;
  private lastConnectivityCheckTs = 0;
  private connectivityCheckPromise: Promise<boolean> | null = null;
  private syncChannel: BroadcastChannel | null = null;

  constructor() {
    this.wasOfflineBefore = typeof navigator !== 'undefined' ? !navigator.onLine : false;
    this.iniciarObservadoresDeRede();
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      try {
        this.syncChannel = new BroadcastChannel('sge_director_school_sync');
        this.syncChannel.onmessage = (ev) => {
          if (ev?.data?.type === 'DIRETOR_ESCOLA_SYNC') {
            this.agendarNotificacaoRemota(true);
          }
        };
      } catch {}
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('sge_idb_hydrated', () => {
        if (this.canUseFirestore() && offlineStorage.obterTotalPendentes() > 0) {
          this.processarPendenciasOffline().catch(() => {});
        }
      }, { once: true });
    }
  }

  public atualizarProgresso(percentual: number, etapa: string) {
    this.progressoPercentual = percentual;
    this.etapaAtual = etapa;
    this.notificarStatus();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sge_sync_progresso', {
        detail: {
          percentual,
          etapa,
          emSincronizacao: this.emSincronizacao
        }
      }));
    }
  }

  public registrarErroPermissao(err: any) {
    if (err?.code === 'permission-denied' || String(err).includes('PERMISSION_DENIED') || String(err).includes('Missing or insufficient permissions')) {
      if (!this.permissaoNegadaDetectada) {
        this.permissaoNegadaDetectada = true;
        this.notificarStatus();
      }
    }
  }

  public isPermissaoNegada(): boolean {
    return this.permissaoNegadaDetectada;
  }

  public isOnline(): boolean {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  }

  public canUseFirestore(): boolean {
    return this.isOnline() && !!firestoreDb;
  }

  /**
   * Verifica conectividade real com a internet (evita falsos positivos do navigator.onLine
   * e deteta prontamente quando a internet volta mesmo antes ou após o evento 'online').
   */
  public async verificarConectividadeReal(force: boolean = false): Promise<boolean> {
    if (typeof window === 'undefined') return true;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.wasOfflineBefore = true;
      return false;
    }
    if (!force && Date.now() - this.lastConnectivityCheckTs < 6000) {
      return true;
    }
    if (this.connectivityCheckPromise) {
      return this.connectivityCheckPromise;
    }

    this.connectivityCheckPromise = (async () => {
      const urlsParaPing = new Set<string>();
      const ts = Date.now();
      try {
        urlsParaPing.add(new URL(`./version.json?ping=${ts}`, document.baseURI).href);
      } catch {}
      try {
        const p = window.location.pathname || '/';
        const origin = window.location.origin;
        const idxDocs = p.indexOf('/docs/');
        if (idxDocs !== -1) {
          urlsParaPing.add(`${origin}${p.slice(0, idxDocs + 6)}version.json?ping=${ts}`);
        }
        if (/\/documentos\/?$/i.test(p)) {
          urlsParaPing.add(`${origin}${p.replace(/\/documentos\/?$/i, '/')}version.json?ping=${ts}`);
        }
        urlsParaPing.add(`${origin}/version.json?ping=${ts}`);
      } catch {}

      for (const pingUrl of Array.from(urlsParaPing)) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
        try {
          const resp = await fetch(pingUrl, {
            method: 'GET',
            cache: 'no-store',
            signal: controller?.signal,
            headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate', Pragma: 'no-cache' }
          });
          if (timer) clearTimeout(timer);
          if (resp.ok) {
            this.lastConnectivityCheckTs = Date.now();
            this.connectivityCheckPromise = null;
            return true;
          }
        } catch {
          if (timer) clearTimeout(timer);
        }
      }

      if (firestoreDb) {
        try {
          const probe = await withTimeout(
            getDocFromServer(doc(firestoreDb, 'test', 'connection'))
              .then(() => true)
              .catch((err: any) => {
                if (isFirestoreAssertionError(err)) {
                  this.pararEscutasEmTempoReal();
                  return false;
                }
                const code = String(err?.code || '').toLowerCase();
                const msg = String(err?.message || '').toLowerCase();
                // Qualquer resposta do servidor Firestore confirma que há internet ativa
                if (code === 'permission-denied' || code === 'not-found' || msg.includes('missing or insufficient permissions')) {
                  return true;
                }
                return false;
              }),
            6000
          );
          if (probe === true) {
            this.lastConnectivityCheckTs = Date.now();
            this.connectivityCheckPromise = null;
            return true;
          }
        } catch {}
      }

      this.connectivityCheckPromise = null;
      return false;
    })();

    return this.connectivityCheckPromise;
  }

  private emitirBroadcastDiretorEscola() {
    if (this.syncChannel) {
      try {
        this.syncChannel.postMessage({ type: 'DIRETOR_ESCOLA_SYNC', ts: Date.now() });
      } catch {}
    }
  }

  private agendarNotificacaoRemota(imediato: boolean = false) {
    if (typeof window === 'undefined') return;
    if (this.remoteNotifyTimer) {
      clearTimeout(this.remoteNotifyTimer);
      this.remoteNotifyTimer = null;
    }
    if (imediato) {
      window.dispatchEvent(new CustomEvent('sge_dados_atualizados_remoto'));
      return;
    }
    this.remoteNotifyTimer = setTimeout(() => {
      this.remoteNotifyTimer = null;
      window.dispatchEvent(new CustomEvent('sge_dados_atualizados_remoto'));
    }, 120);
  }

  private agendarProcessamentoPendencias(useBackoff: boolean = false) {
    if (typeof window === 'undefined' || !this.canUseFirestore()) return;
    if (this.processingQueuePromise) {
      // Garantir que itens adicionados durante a drenagem atual serão processados imediatamente ao concluir
      this.rerunQueueAfterCurrent = true;
      return;
    }
    if (this.pendingSyncTimer) {
      clearTimeout(this.pendingSyncTimer);
      this.pendingSyncTimer = null;
    }
    const backoffDelays = [1200, 2500, 4500, 7500, 10000];
    const pendentes = offlineStorage.obterPendencias();
    const apenasPermissaoNegada =
      useBackoff &&
      pendentes.length > 0 &&
      pendentes.every(p => String(p.ultimoErro || '').toLowerCase().includes('permission-denied'));
    const delayMs = apenasPermissaoNegada
      ? 60000
      : useBackoff
        ? backoffDelays[Math.min(this.retryAttemptCount, backoffDelays.length - 1)]
        : 350;
    this.pendingSyncTimer = setTimeout(() => {
      this.pendingSyncTimer = null;
      if (this.canUseFirestore() && offlineStorage.obterTotalPendentes() > 0) {
        this.processarPendenciasOffline();
      }
    }, delayMs);
  }

  private obterIdsSincronizados(colecao: string): Set<string> {
    if (typeof localStorage === 'undefined') return new Set();
    const list = safeParseJson<string[]>(localStorage.getItem(`sge_synced_ids_${colecao}`), []);
    return new Set(Array.isArray(list) ? list.filter(Boolean) : []);
  }

  private obterMapaTimestampsSincronizados(colecao: string): Record<string, number> {
    if (typeof localStorage === 'undefined') return {};
    const obj = safeParseJson<Record<string, number>>(localStorage.getItem(`sge_synced_ts_${colecao}`), {});
    return obj && typeof obj === 'object' ? obj : {};
  }

  private registrarIdsSincronizados(colecao: string, idsAdicionar: string[], idsRemover?: string[]) {
    if (typeof localStorage === 'undefined') return;
    try {
      const set = this.obterIdsSincronizados(colecao);
      const tsMap = this.obterMapaTimestampsSincronizados(colecao);
      const agora = Date.now();
      for (const id of idsAdicionar) {
        if (id) {
          set.add(id);
          tsMap[id] = agora;
        }
      }
      if (idsRemover) {
        for (const id of idsRemover) {
          if (id) {
            set.delete(id);
            delete tsMap[id];
          }
        }
      }
      localStorage.setItem(`sge_synced_ids_${colecao}`, JSON.stringify(Array.from(set)));
      localStorage.setItem(`sge_synced_ts_${colecao}`, JSON.stringify(tsMap));
    } catch {}
  }

  private isConexaoLentaOuMovel(): boolean {
    try {
      const conn = (navigator as any)?.connection;
      if (!conn) return false;
      return Boolean(
        conn.saveData ||
        conn.effectiveType === 'slow-2g' ||
        conn.effectiveType === '2g' ||
        conn.effectiveType === '3g'
      );
    } catch {
      return false;
    }
  }

  private async prepararPayloadComLimiteDeTamanho(dados: Record<string, any>, colecaoHint?: string): Promise<Record<string, any>> {
    const colLower = (colecaoHint || '').toLowerCase();
    const deveLimparSessaoApoio =
      (colLower === 'escolas' || colLower === 'schools') &&
      Object.prototype.hasOwnProperty.call(dados, 'sessaoApoioTecnicoAtiva') &&
      (dados.sessaoApoioTecnicoAtiva === null || dados.sessaoApoioTecnicoAtiva === undefined);

    const deveLimparDiretor =
      (colLower === 'escolas' || colLower === 'schools') &&
      Object.prototype.hasOwnProperty.call(dados, 'diretorGeralId') &&
      (!dados.diretorGeralId || dados.diretorGeralId === null) &&
      (!dados.diretorGeralNome ||
        String(dados.diretorGeralNome).trim().toLowerCase() === 'não atribuído' ||
        String(dados.diretorGeralNome).trim().toLowerCase() === 'nao atribuido');

    const payload = sanitizarParaFirestore({
      ...dados,
      atualizadoEm: dados.atualizadoEm || new Date().toISOString()
    });
    if (deveLimparSessaoApoio) {
      delete payload.sessaoApoioTecnicoAtiva;
    }
    if (deveLimparDiretor) {
      delete payload.diretorGeralId;
      delete payload.diretorGeralEmail;
      delete payload.diretorGeralTelefone;
      payload.diretorGeralNome = '';
    }

    // Se fotoUrl veio como Blob/File ou placeholder __idb_media__, recuperar/converter antes de sanitizar (com timeout curto para nunca travar a fila)
    const rawBlobFoto = (dados as any).fotoBlob ?? (typeof Blob !== 'undefined' && (dados as any).fotoUrl instanceof Blob ? (dados as any).fotoUrl : undefined);
    if (rawBlobFoto && typeof Blob !== 'undefined' && rawBlobFoto instanceof Blob) {
      try {
        const b64Res = await withTimeout(offlineStorage.converterFonteParaBase64Portatil(rawBlobFoto, 420, 0.78), 2500);
        if (b64Res !== FIRESTORE_TIMEOUT_TOKEN && b64Res) payload.fotoUrl = b64Res;
      } catch {}
    }

    const mediaId = payload.id || payload.escolaId || 'global';
    const mediaKeys = [
      'fotoUrl',
      'foto',
      'logotipo',
      'logotipoUrl',
      'assinaturaDiretorUrl',
      'assinaturaSubdiretorPedagogicoUrl',
      'assinaturaSubdiretorAdministrativoUrl',
      'insigniaNacionalUrl'
    ];
    for (const mk of mediaKeys) {
      if ((payload[mk] === '__idb_media__' || (mk === 'insigniaNacionalUrl' && payload[mk] === '[CHUNKED]')) && mediaId) {
        const col = (colecaoHint || '').toLowerCase();
        const ordemTipos: Array<'funcionario' | 'aluno' | 'escola' | 'config'> =
          col === 'funcionarios' || col === 'users'
            ? ['funcionario', 'aluno', 'escola', 'config']
            : col === 'alunos' || col === 'students'
            ? ['aluno', 'funcionario', 'escola', 'config']
            : col === 'escolas' || col === 'schools'
            ? ['escola', 'config', 'funcionario', 'aluno']
            : ['config', 'escola', 'funcionario', 'aluno'];

        let recuperada = '';
        for (const tipo of ordemTipos) {
          const midiaRes = await withTimeout(offlineStorage.obterMidia(tipo, mediaId, mk), 2000);
          recuperada = midiaRes !== FIRESTORE_TIMEOUT_TOKEN ? midiaRes : '';
          if (!recuperada && tipo === 'config' && mk === 'insigniaNacionalUrl') {
            const globalRes = await withTimeout(offlineStorage.obterMidia('config', 'global', mk), 1500);
            recuperada = globalRes !== FIRESTORE_TIMEOUT_TOKEN ? globalRes : '';
            if (!recuperada) {
              const sisRes = await withTimeout(offlineStorage.obterMidia('config', 'sistema', mk), 1500);
              recuperada = sisRes !== FIRESTORE_TIMEOUT_TOKEN ? sisRes : '';
            }
          }
          if (recuperada) break;
        }
        payload[mk] = recuperada || '';
      }
    }
    delete payload.fotoBlob;

    // Converter blob: URLs e comprimir imagens base64 pesadas para caberem com segurança no Firestore (< 150KB)
    const imageKeys = [
      'fotoUrl',
      'foto',
      'logotipo',
      'logotipoUrl',
      'assinaturaDiretorUrl',
      'assinaturaSubdiretorPedagogicoUrl',
      'assinaturaSubdiretorAdministrativoUrl',
      'insigniaNacionalUrl'
    ];
    for (const imgKey of imageKeys) {
      const val = payload[imgKey];
      if (typeof val === 'string' && val.startsWith('blob:')) {
        try {
          const b64Res = await withTimeout(offlineStorage.converterFonteParaBase64Portatil(val, 420, 0.78), 2500);
          payload[imgKey] = b64Res !== FIRESTORE_TIMEOUT_TOKEN && b64Res ? b64Res : '';
        } catch {
          payload[imgKey] = '';
        }
      } else if (typeof val === 'string' && val.length > 130000 && (val.startsWith('data:image') || val.includes(';base64,'))) {
        try {
          const compRes = await withTimeout(comprimirImagemBase64(val, 420, 0.78), 2500);
          if (compRes !== FIRESTORE_TIMEOUT_TOKEN && compRes && compRes.length < val.length) {
            payload[imgKey] = compRes;
          }
        } catch {}
      }
    }

    const comprimirImagensRecursivo = async (node: any, maxDim: number, qualidade: number, depth: number = 0): Promise<any> => {
      if (!node || typeof node !== 'object' || depth > 4) return node;
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
          if (typeof node[i] === 'string' && node[i].startsWith('blob:')) {
            try {
              node[i] = (await offlineStorage.converterFonteParaBase64Portatil(node[i], maxDim, qualidade)) || '';
            } catch {
              node[i] = '';
            }
          } else if (typeof node[i] === 'string' && node[i].length > 120000 && (node[i].startsWith('data:image') || node[i].includes(';base64,'))) {
            try {
              const comp = await comprimirImagemBase64(node[i], maxDim, qualidade);
              if (comp && comp.length < node[i].length) node[i] = comp;
            } catch {}
          } else if (node[i] && typeof node[i] === 'object') {
            await comprimirImagensRecursivo(node[i], maxDim, qualidade, depth + 1);
          }
        }
        return node;
      }
      for (const key of Object.keys(node)) {
        const val = node[key];
        if (typeof val === 'string') {
          if (val.startsWith('blob:')) {
            try {
              node[key] = (await offlineStorage.converterFonteParaBase64Portatil(val, maxDim, qualidade)) || '';
            } catch {
              node[key] = '';
            }
          } else if (val.length > 120000 && (val.startsWith('data:image') || val.includes(';base64,'))) {
            try {
              const comp = await comprimirImagemBase64(val, maxDim, qualidade);
              if (comp && comp.length < val.length) node[key] = comp;
            } catch {}
          }
        } else if (val && typeof val === 'object') {
          await comprimirImagensRecursivo(val, maxDim, qualidade, depth + 1);
        }
      }
      return node;
    };

    if (payload.configuracaoPasses && typeof payload.configuracaoPasses === 'object') {
      try {
        const serPasses = JSON.stringify(payload.configuracaoPasses);
        if (serPasses.length > 110000 || serPasses.includes('blob:')) {
          payload.configuracaoPasses = await comprimirImagensRecursivo({ ...payload.configuracaoPasses }, 360, 0.75);
        }
      } catch {
        payload.configuracaoPasses = await comprimirImagensRecursivo({ ...payload.configuracaoPasses }, 360, 0.75);
      }
    }
    if (payload.configuracaoPassesFuncionarios && typeof payload.configuracaoPassesFuncionarios === 'object') {
      try {
        const serPassesFunc = JSON.stringify(payload.configuracaoPassesFuncionarios);
        if (serPassesFunc.length > 110000 || serPassesFunc.includes('blob:')) {
          payload.configuracaoPassesFuncionarios = await comprimirImagensRecursivo({ ...payload.configuracaoPassesFuncionarios }, 360, 0.75);
        }
      } catch {
        payload.configuracaoPassesFuncionarios = await comprimirImagensRecursivo({ ...payload.configuracaoPassesFuncionarios }, 360, 0.75);
      }
    }

    if ((colecaoHint || '').toLowerCase() === 'biblioteca') {
      if (typeof payload.url === 'string' && payload.url.startsWith('data:') && payload.url.length > 2048) {
        payload.url = '__idb_pdf__';
      }
      if (typeof payload.arquivoUrl === 'string' && payload.arquivoUrl.startsWith('data:') && payload.arquivoUrl.length > 2048) {
        payload.arquivoUrl = '__idb_pdf__';
      }
      delete payload.arquivoBase64;
      delete payload.pdfBase64;
    }

    // Proteção final contra limite rígido de 1MB do Firestore (campo individual + tamanho total do documento)
    for (const [k, v] of Object.entries(payload)) {
      if (typeof v === 'string' && v.length > 600000) {
        if (imageKeys.includes(k) || v.startsWith('data:image')) {
          try {
            payload[k] = await comprimirImagemBase64(v, 300, 0.65);
          } catch {
            delete payload[k];
          }
        } else {
          payload[k] = v.slice(0, 600000);
        }
      }
    }

    try {
      const approxLen = JSON.stringify(payload).length;
      if (approxLen > 860000) {
        await comprimirImagensRecursivo(payload, 240, 0.55);
      }
      if (JSON.stringify(payload).length > 920000) {
        for (const k of imageKeys) {
          if (typeof payload[k] === 'string' && payload[k].length > 220000) {
            try {
              payload[k] = await comprimirImagemBase64(payload[k], 180, 0.45);
            } catch {
              delete payload[k];
            }
          }
        }
      }
      // Salvaguarda rígida final: garantir que nenhum campo não-essencial ultrapasse 1MB no Firestore
      if (JSON.stringify(payload).length > 950000) {
        for (const [k, v] of Object.entries(payload)) {
          if (k === 'id' || k === 'escolaId' || k === 'atualizadoEm' || k === '_mutId') continue;
          if (typeof v === 'string' && v.length > 180000) {
            payload[k] = v.startsWith('data:image') ? '' : v.slice(0, 120000);
          } else if (Array.isArray(v) && v.length > 150) {
            payload[k] = v.slice(-150);
          }
        }
      }
    } catch {}

    if (deveLimparSessaoApoio) {
      payload.sessaoApoioTecnicoAtiva = deleteField();
    }
    if (deveLimparDiretor) {
      payload.diretorGeralId = deleteField();
      payload.diretorGeralEmail = deleteField();
      payload.diretorGeralTelefone = deleteField();
      payload.diretorGeralNome = '';
    }

    return payload;
  }

  /**
   * Persistência Imediata e Garantida:
   * Enfileira de imediato no dispositivo antes de tentar gravar no Firebase Firestore.
   * Quando ONLINE e gravação confirmada -> remove a pendência; se falhar ou offline -> fica segura para retry automático.
   */
  public async gravarDocumentoDireto(
    colecao: string,
    docId: string,
    dados: Record<string, any>,
    extraColecoes?: string[],
    descricao?: string
  ): Promise<boolean> {
    if (!docId) return false;

    const novoAtualizadoEm = bumpIsoTimestamp(dados.atualizadoEm);
    const dadosComId = {
      ...dados,
      id: dados.id || docId,
      atualizadoEm: novoAtualizadoEm
    };
    // Enfileira sincronamente ANTES de qualquer await (protege contra fecho imediato do separador)
    const pendId = offlineStorage.adicionarPendencia(
      colecao,
      'ATUALIZAR',
      descricao || `Alteração em ${colecao} (${docId})`,
      dadosComId,
      docId,
      extraColecoes
    );
    const timestampEnfileirado = new Date().toISOString();
    this.queueMutationSeq++;
    this.notificarStatus();

    let payload: Record<string, any>;
    try {
      payload = await this.prepararPayloadComLimiteDeTamanho(dadosComId, colecao);
    } catch {
      payload = sanitizarParaFirestore(dadosComId);
    }
    payload.sincronizadoEm = new Date().toISOString();
    if (pendId) {
      payload._mutId = pendId;
    }

    if (this.canUseFirestore() && firestoreDb) {
      try {
        const tasks = [
          setDoc(doc(firestoreDb, colecao, docId), payload, { merge: true })
        ];
        if (extraColecoes && extraColecoes.length > 0) {
          for (const extraCol of extraColecoes) {
            tasks.push(setDoc(doc(firestoreDb, extraCol, docId), payload, { merge: true }));
          }
        }

        const results = await withTimeout(Promise.allSettled(tasks), 12000);
        if (results === FIRESTORE_TIMEOUT_TOKEN) {
          console.warn(`[SGE Firebase Sync] Timeout ao gravar '${colecao}/${docId}', mantido na fila offline.`);
          this.queueMutationSeq++;
          this.agendarProcessamentoPendencias(true);
          return false;
        }
        const primaryResult = results[0];
        const allSucceeded = results.every((r) => r.status === 'fulfilled');

        if (allSucceeded) {
          offlineStorage.removerPendenciasEmLote(
            pendId ? [pendId] : [],
            [{ entidade: colecao, docId, timestampLimite: timestampEnfileirado }]
          );
          this.registrarIdsSincronizados(colecao, [docId]);
          this.wasOfflineBefore = false;
          this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
          this.notificarStatus();
          return true;
        }
        if (primaryResult.status === 'fulfilled') {
          this.registrarIdsSincronizados(colecao, [docId]);
          this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
          // Coleção espelho pendente: manter na fila para nova tentativa segura
          this.agendarProcessamentoPendencias(true);
          return true;
        }

        this.registrarErroPermissao(primaryResult.reason);
        console.warn(`[SGE Firebase Sync] Erro ao gravar '${colecao}/${docId}', mantido na fila de retry:`, primaryResult.reason);
      } catch (err) {
        this.registrarErroPermissao(err);
        console.warn(`[SGE Firebase Sync] Exceção ao gravar '${colecao}/${docId}', mantido na fila de retry:`, err);
      }
    }

    this.queueMutationSeq++;
    this.agendarProcessamentoPendencias(true);
    return false;
  }

  /**
   * Gravação em Lote (writeBatch) respeitando os limites do Firestore (<= 200 ops e <= 1.5MB por lote)
   * com fallback automático por documento em caso de erro no lote.
   */
  public async gravarLoteDireto(
    colecao: string,
    itens: Array<{ id: string; dados: Record<string, any> }>,
    extraColecoes?: string[],
    options?: { preserveTimestamps?: boolean }
  ): Promise<boolean> {
    if (!itens || itens.length === 0) return true;

    const agora = new Date().toISOString();
    const preserveTs = Boolean(options?.preserveTimestamps);
    const itensComTimestamp = itens
      .filter((item) => Boolean(item && item.id))
      .map((item) => ({
        id: item.id,
        dados: {
          ...item.dados,
          id: item.dados.id || item.id,
          atualizadoEm: preserveTs
            ? (item.dados.atualizadoEm || agora)
            : bumpIsoTimestamp(item.dados.atualizadoEm)
        }
      }));
    if (itensComTimestamp.length === 0) return true;

    // CRÍTICO: Enfileirar sincronamente ANTES de qualquer await (protege contra rede fraca/instável ou fecho imediato da aba)
    const pendIdsByDoc = offlineStorage.adicionarPendenciasEmLote(
      itensComTimestamp.map((item) => ({
        entidade: colecao,
        acao: 'ATUALIZAR',
        descricao: `Lote ${colecao} (${item.id})`,
        dados: item.dados,
        docId: item.id,
        extraColecoes
      }))
    );
    const timestampLoteQueue = new Date().toISOString();
    this.notificarStatus();

    if (!this.canUseFirestore() || !firestoreDb) {
      this.queueMutationSeq++;
      this.agendarProcessamentoPendencias(true);
      return false;
    }

    const payloads = await Promise.all(
      itensComTimestamp.map(async (item) => {
        const payload = await this.prepararPayloadComLimiteDeTamanho(item.dados, colecao);
        payload.sincronizadoEm = agora;
        if (pendIdsByDoc[item.id]) {
          payload._mutId = pendIdsByDoc[item.id];
        }
        return {
          id: item.id,
          dadosOriginais: item.dados,
          payload
        };
      })
    );

    const opsPorItem = 1 + (extraColecoes?.length || 0);
    const MAX_OPS_PER_BATCH = 36;
    const MAX_BYTES_PER_BATCH = 700_000;

    // Agrupar dinamicamente por limite seguro de operações e bytes
    const batches: Array<typeof payloads> = [];
    let currentSlice: typeof payloads = [];
    let currentOps = 0;
    let currentBytes = 0;

    for (const entry of payloads) {
      const approxBytes = JSON.stringify(entry.payload).length * opsPorItem;
      if (
        currentSlice.length > 0 &&
        (currentOps + opsPorItem > MAX_OPS_PER_BATCH || currentBytes + approxBytes > MAX_BYTES_PER_BATCH)
      ) {
        batches.push(currentSlice);
        currentSlice = [];
        currentOps = 0;
        currentBytes = 0;
      }
      currentSlice.push(entry);
      currentOps += opsPorItem;
      currentBytes += approxBytes;
    }
    if (currentSlice.length > 0) batches.push(currentSlice);

    let allOk = true;
    const syncedIds: string[] = [];

    for (const slice of batches) {
      try {
        const batch = writeBatch(firestoreDb);
        for (const entry of slice) {
          batch.set(doc(firestoreDb, colecao, entry.id), entry.payload, { merge: true });
          if (extraColecoes) {
            for (const extraCol of extraColecoes) {
              batch.set(doc(firestoreDb, extraCol, entry.id), entry.payload, { merge: true });
            }
          }
        }
        const commitRes = await withTimeout(batch.commit(), 16000);
        if (commitRes === FIRESTORE_TIMEOUT_TOKEN) {
          throw new Error('Timeout ao confirmar lote no Firestore');
        }
        for (const entry of slice) {
          syncedIds.push(entry.id);
        }
      } catch (err) {
        this.registrarErroPermissao(err);
        console.warn(`[SGE Firebase Sync] Batch falhou em '${colecao}' (${slice.length} itens), tentando em sub-lotes seguros:`, err);
        const INDIV_CONCURRENCY = 4;
        for (let idx = 0; idx < slice.length; idx += INDIV_CONCURRENCY) {
          const sub = slice.slice(idx, idx + INDIV_CONCURRENCY);
          const indivResults = await Promise.allSettled(
            sub.map(async (entry) => {
              const tasks = [setDoc(doc(firestoreDb!, colecao, entry.id), entry.payload, { merge: true })];
              if (extraColecoes) {
                for (const ec of extraColecoes) {
                  tasks.push(setDoc(doc(firestoreDb!, ec, entry.id), entry.payload, { merge: true }));
                }
              }
              const res = await withTimeout(Promise.allSettled(tasks), 12000);
              if (res !== FIRESTORE_TIMEOUT_TOKEN && res.every((r) => r.status === 'fulfilled')) {
                syncedIds.push(entry.id);
                return true;
              }
              throw res === FIRESTORE_TIMEOUT_TOKEN
                ? new Error('Timeout individual')
                : (res[0].status === 'rejected' ? res[0].reason : new Error('Falha de escrita espelho'));
            })
          );
          indivResults.forEach((r) => {
            if (r.status === 'rejected') {
              allOk = false;
            }
          });
        }
      }
    }

    if (syncedIds.length > 0) {
      const confirmedPendIds = syncedIds.map(id => pendIdsByDoc[id]).filter(Boolean);
      offlineStorage.removerPendenciasEmLote(
        confirmedPendIds,
        syncedIds.map(id => ({ entidade: colecao, docId: id, timestampLimite: timestampLoteQueue }))
      );
      this.registrarIdsSincronizados(colecao, syncedIds);
      this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
    }

    if (!allOk) {
      this.queueMutationSeq++;
      this.agendarProcessamentoPendencias(true);
    }
    this.notificarStatus();
    return allOk;
  }

  /**
   * Executa eliminações em lote via writeBatch respeitando o limite de 400 operações por batch
   * com fallback individual em caso de erro pontual.
   */
  private async executarWriteBatchDeletes(refs: Array<ReturnType<typeof doc>>): Promise<{ ok: boolean; deletedCount: number }> {
    if (!firestoreDb || !refs || refs.length === 0) return { ok: true, deletedCount: 0 };
    const MAX_OPS = 400;
    let allOk = true;
    let deletedCount = 0;

    for (let i = 0; i < refs.length; i += MAX_OPS) {
      const slice = refs.slice(i, i + MAX_OPS);
      try {
        const batch = writeBatch(firestoreDb);
        for (const r of slice) batch.delete(r);
        const res = await withTimeout(batch.commit(), 10000);
        if (res === FIRESTORE_TIMEOUT_TOKEN) {
          throw new Error('Timeout ao eliminar lote no Firestore');
        }
        deletedCount += slice.length;
      } catch (err) {
        this.registrarErroPermissao(err);
        const indiv = await withTimeout(Promise.allSettled(slice.map(r => deleteDoc(r))), 10000);
        if (indiv === FIRESTORE_TIMEOUT_TOKEN) {
          allOk = false;
        } else {
          indiv.forEach(r => {
            if (r.status === 'fulfilled') deletedCount++;
            else allOk = false;
          });
        }
      }
    }
    return { ok: allOk, deletedCount };
  }

  /**
   * Eliminação em Lote com fila offline síncrona antes de qualquer await
   */
  public async eliminarLoteDireto(
    colecao: string,
    ids: string[],
    extraColecoes?: string[],
    descricaoBase?: string
  ): Promise<boolean> {
    const cleanIds = Array.from(new Set((ids || []).filter(Boolean)));
    if (cleanIds.length === 0) return true;

    offlineStorage.adicionarPendenciasEmLote(
      cleanIds.map(docId => ({
        entidade: colecao,
        acao: 'ELIMINAR',
        descricao: `${descricaoBase || `Remoção em ${colecao}`} (${docId})`,
        dados: { id: docId },
        docId,
        extraColecoes
      }))
    );
    const timestampLoteQueue = new Date().toISOString();
    this.notificarStatus();

    if (!this.canUseFirestore() || !firestoreDb) {
      this.queueMutationSeq++;
      this.agendarProcessamentoPendencias(true);
      return false;
    }

    const refs: Array<ReturnType<typeof doc>> = [];
    for (const docId of cleanIds) {
      refs.push(doc(firestoreDb, colecao, docId));
      if (extraColecoes) {
        for (const extraCol of extraColecoes) {
          refs.push(doc(firestoreDb, extraCol, docId));
        }
      }
    }

    const res = await this.executarWriteBatchDeletes(refs);
    if (res.ok) {
      offlineStorage.removerPendenciasEmLote(
        [],
        cleanIds.map(docId => ({ entidade: colecao, docId, timestampLimite: timestampLoteQueue }))
      );
      this.registrarIdsSincronizados(colecao, [], cleanIds);
      this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
      this.notificarStatus();
      return true;
    }

    this.queueMutationSeq++;
    this.notificarStatus();
    this.agendarProcessamentoPendencias(true);
    return false;
  }

  /**
   * Eliminação Imediata e Garantida no Firestore + fila offline caso desconectado
   */
  public async eliminarDocumentoDireto(
    colecao: string,
    docId: string,
    extraColecoes?: string[],
    descricao?: string
  ): Promise<boolean> {
    if (!docId) return false;

    offlineStorage.adicionarPendencia(
      colecao,
      'ELIMINAR',
      descricao || `Eliminação em ${colecao} (${docId})`,
      { id: docId },
      docId,
      extraColecoes
    );
    const timestampEnfileirado = new Date().toISOString();
    this.queueMutationSeq++;
    this.notificarStatus();

    if (this.canUseFirestore() && firestoreDb) {
      try {
        const tasks = [deleteDoc(doc(firestoreDb, colecao, docId))];
        if (extraColecoes && extraColecoes.length > 0) {
          for (const extraCol of extraColecoes) {
            tasks.push(deleteDoc(doc(firestoreDb, extraCol, docId)));
          }
        }
        const results = await withTimeout(Promise.allSettled(tasks), 10000);
        if (results !== FIRESTORE_TIMEOUT_TOKEN && results.every((r) => r.status === 'fulfilled')) {
          offlineStorage.removerPendenciasEmLote([], [{ entidade: colecao, docId, timestampLimite: timestampEnfileirado }]);
          this.registrarIdsSincronizados(colecao, [], [docId]);
          this.wasOfflineBefore = false;
          this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
          this.notificarStatus();
          return true;
        }
        if (results !== FIRESTORE_TIMEOUT_TOKEN && results[0].status === 'rejected') {
          this.registrarErroPermissao(results[0].reason);
        }
      } catch (err) {
        this.registrarErroPermissao(err);
        console.warn(`[SGE Firebase Sync] Erro ao eliminar '${colecao}/${docId}':`, err);
      }
    }

    this.queueMutationSeq++;
    this.agendarProcessamentoPendencias(true);
    return false;
  }

  /**
   * Processa em lotes agrupados (writeBatch) e paralelo todas as pendências acumuladas offline,
   * drenando novas alterações sem reiniciar a barra de progresso repetidamente.
   */
  public async processarPendenciasOffline(): Promise<void> {
    if (this.processingQueuePromise) return this.processingQueuePromise;
    if (!this.canUseFirestore() || !firestoreDb) return;

    if (this.pendingSyncTimer) {
      clearTimeout(this.pendingSyncTimer);
      this.pendingSyncTimer = null;
    }

    this.processingQueuePromise = (async () => {
      let totalSyncedCount = 0;
      let hadFailures = false;
      const estavaEmSyncExterna = this.emSincronizacao;
      const syncedDocKeysGlobal: Array<{ entidade: string; docId: string; timestampLimite?: string }> = [];

      try {
        await offlineStorage.hidratarArmazenamentoDoIndexedDB();

        const MAX_DRAIN_ROUNDS = 25;
        const failedInSession = new Set<string>();
        for (let round = 0; round < MAX_DRAIN_ROUNDS; round++) {
          if (!this.canUseFirestore() || !firestoreDb) break;

          const pendentesTodos = offlineStorage.obterPendencias();
          if (pendentesTodos.length === 0) {
            this.retryAttemptCount = 0;
            hadFailures = false;
            break;
          }

          // Filtrar itens que já falharam nesta execução para não travar novos itens elegíveis
          const pendentes = pendentesTodos.filter((p) => {
            const k = `${(p.entidade || '').toLowerCase()}::${p.docId || p.dados?.id || p.id}`;
            return !failedInSession.has(k);
          });
          if (pendentes.length === 0) {
            hadFailures = true;
            break;
          }
          const seqNoInicioRonda = this.queueMutationSeq;

          if (!estavaEmSyncExterna) {
            this.emSincronizacao = true;
            if (round === 0) {
              this.atualizarProgresso(10, `A sincronizar ${pendentes.length} registo(s) da fila offline...`);
            } else {
              this.atualizarProgresso(Math.max(this.progressoPercentual, 75), `A concluir mais ${pendentes.length} registo(s) em fila...`);
            }
          }

          const invalidPendIds: string[] = [];
          const syncedPendIds: string[] = [];
          const syncedDocKeys: Array<{ entidade: string; docId: string; timestampLimite?: string }> = [];
          const retryUpdates: Array<{ id: string; tentativas: number; ultimoErro?: string }> = [];
          let roundFailedCount = 0;

          // Separar operações especiais das operações padrão agrupáveis em writeBatch
          const especiais: typeof pendentes = [];
          const padraoUpsertGroups = new Map<string, { col: string; extraColecoes?: string[]; itens: typeof pendentes }>();

          for (const p of pendentes) {
            const col = (p.entidade || '').toLowerCase();
            const docId = p.docId || p.dados?.id;
            if (!col || !docId || docId.includes('/')) {
              invalidPendIds.push(p.id);
              continue;
            }
            if (
              p.acao === 'ELIMINAR_ESCOLA_CASCATA' ||
              p.acao === 'ELIMINAR' ||
              !p.dados ||
              (col === 'configuracao_sistema' && docId === 'global') ||
              col === 'biblioteca'
            ) {
              especiais.push(p);
            } else {
              const extraKey = (p.extraColecoes || []).join('|');
              const groupKey = `${col}::${extraKey}`;
              const existingGroup = padraoUpsertGroups.get(groupKey);
              if (existingGroup) {
                existingGroup.itens.push(p);
              } else {
                padraoUpsertGroups.set(groupKey, { col, extraColecoes: p.extraColecoes, itens: [p] });
              }
            }
          }

          if (invalidPendIds.length > 0) {
            offlineStorage.removerPendenciasEmLote(invalidPendIds);
            syncedPendIds.push(...invalidPendIds);
          }

          const totalTrabalho = pendentes.length;
          let processadosRonda = invalidPendIds.length;

          const deveDescartarErro = (msg: string, acao: string, tentativas: number): boolean => {
            const lower = (msg || '').toLowerCase();
            // Remoção de documento já inexistente no servidor pode sair da fila
            if (acao === 'ELIMINAR' && lower.includes('not-found')) return true;
            // Erro permanente de schema/argumento inválido após 3 tentativas -> mover para quarentena local (sem perder dados)
            if (
              tentativas >= 3 &&
              (lower.includes('invalid-argument') || lower.includes('nested arrays') || lower.includes('longer than 1048487'))
            ) {
              return true;
            }
            return false;
          };

          const arquivarQuarentenaLocal = (pItem: typeof pendentes[number], motivo: string) => {
            try {
              if (typeof localStorage === 'undefined') return;
              const raw = localStorage.getItem('sge_sync_quarantine');
              const lista = raw ? JSON.parse(raw) : [];
              const arr = Array.isArray(lista) ? lista : [];
              arr.unshift({ ...pItem, motivoQuarentena: motivo, arquivadoEm: new Date().toISOString() });
              localStorage.setItem('sge_sync_quarantine', JSON.stringify(arr.slice(0, 50)));
            } catch {}
          };

          const sanitizarPayloadEmergencia = (dadosObj: Record<string, any>, fallbackId: string): Record<string, any> => {
            const limpo = sanitizarParaFirestore(dadosObj || {});
            limpo.id = limpo.id || fallbackId;
            limpo.atualizadoEm = limpo.atualizadoEm || new Date().toISOString();
            limpo.sincronizadoEm = new Date().toISOString();
            for (const [k, v] of Object.entries(limpo)) {
              if (typeof v === 'string' && v.length > 200000) {
                limpo[k] = v.startsWith('data:image') ? '' : v.slice(0, 100000);
              }
            }
            return limpo;
          };

          // 1) Processar grupos padrão em lotes enxutos (<= 16 ops e <= 550KB por batch) removendo da fila imediatamente após cada commit
          const groupEntries = Array.from(padraoUpsertGroups.values());
          for (const grp of groupEntries) {
            if (!this.canUseFirestore() || !firestoreDb) break;
            const preparedAll: Array<{ pend: typeof pendentes[number]; docId: string; payload: Record<string, any>; approxBytes: number }> = [];
            for (const p of grp.itens) {
              const dId = p.docId || p.dados?.id || p.id;
              try {
                const dadosAjustados = {
                  ...p.dados,
                  id: p.dados.id || dId,
                  sincronizadoEm: new Date().toISOString(),
                  _mutId: p.id
                };
                const payload = await this.prepararPayloadComLimiteDeTamanho(dadosAjustados, grp.col);
                payload._mutId = p.id;
                let approxBytes = 2048;
                try {
                  approxBytes = JSON.stringify(payload).length * (1 + (grp.extraColecoes?.length || 0));
                } catch {}
                preparedAll.push({ pend: p, docId: dId, payload, approxBytes });
              } catch (prepErr: any) {
                const tent = (p.tentativas || 0) + 1;
                const msg = String(prepErr?.message || prepErr || 'prep-error');
                if (deveDescartarErro(msg, p.acao || 'ATUALIZAR', tent)) {
                  if ((p.acao || 'ATUALIZAR') !== 'ELIMINAR') arquivarQuarentenaLocal(p, msg);
                  syncedPendIds.push(p.id);
                  offlineStorage.removerPendenciasEmLote([p.id], [{ entidade: grp.col, docId: dId, timestampLimite: p.timestamp }]);
                } else {
                  failedInSession.add(`${grp.col}::${dId}`);
                  retryUpdates.push({ id: p.id, tentativas: tent, ultimoErro: msg });
                  offlineStorage.atualizarTentativasPendencias([{ id: p.id, tentativas: tent, ultimoErro: msg }]);
                  roundFailedCount++;
                }
                processadosRonda++;
              }
            }

            const conexaoLenta = this.isConexaoLentaOuMovel();
            const MAX_OPS_CHUNK = conexaoLenta ? 6 : 10;
            const MAX_BYTES_CHUNK = conexaoLenta ? 180_000 : 320_000;
            const BATCH_TIMEOUT_MS = conexaoLenta ? 8500 : 10500;
            const SUB_CONC = conexaoLenta ? 3 : 5;
            const SUB_TIMEOUT_MS = conexaoLenta ? 8000 : 9500;
            const chunks: Array<typeof preparedAll> = [];
            let curChunk: typeof preparedAll = [];
            let curBytes = 0;
            const opsFactor = 1 + (grp.extraColecoes?.length || 0);
            for (const entry of preparedAll) {
              if (
                curChunk.length > 0 &&
                (curChunk.length * opsFactor + opsFactor > MAX_OPS_CHUNK || curBytes + entry.approxBytes > MAX_BYTES_CHUNK)
              ) {
                chunks.push(curChunk);
                curChunk = [];
                curBytes = 0;
              }
              curChunk.push(entry);
              curBytes += entry.approxBytes;
            }
            if (curChunk.length > 0) chunks.push(curChunk);

            for (const prepared of chunks) {
              if (!this.canUseFirestore() || !firestoreDb) break;

              const chunkSyncedIds: string[] = [];
              const chunkDocKeys: Array<{ entidade: string; docId: string; timestampLimite?: string }> = [];
              const chunkRetries: Array<{ id: string; tentativas: number; ultimoErro?: string }> = [];

              try {
                const batch = writeBatch(firestoreDb);
                for (const entry of prepared) {
                  batch.set(doc(firestoreDb, grp.col, entry.docId), entry.payload, { merge: true });
                  if (grp.extraColecoes) {
                    for (const ec of grp.extraColecoes) {
                      batch.set(doc(firestoreDb, ec, entry.docId), entry.payload, { merge: true });
                    }
                  }
                }
                const batchRes = await withTimeout(batch.commit(), BATCH_TIMEOUT_MS);
                if (batchRes === FIRESTORE_TIMEOUT_TOKEN) {
                  throw new Error('Timeout no lote da fila offline');
                }
                const syncedIdsCol: string[] = [];
                for (const entry of prepared) {
                  syncedPendIds.push(entry.pend.id);
                  chunkSyncedIds.push(entry.pend.id);
                  chunkDocKeys.push({ entidade: grp.col, docId: entry.docId, timestampLimite: entry.pend.timestamp });
                  syncedDocKeys.push({ entidade: grp.col, docId: entry.docId, timestampLimite: entry.pend.timestamp });
                  syncedIdsCol.push(entry.docId);
                  totalSyncedCount++;
                }
                this.registrarIdsSincronizados(grp.col, syncedIdsCol);
              } catch (batchErr: any) {
                this.registrarErroPermissao(batchErr);
                // Fallback rápido em paralelo controlado para não saturar Long Polling e não bloquear registos válidos
                for (let subIdx = 0; subIdx < prepared.length; subIdx += SUB_CONC) {
                  const subPrepared = prepared.slice(subIdx, subIdx + SUB_CONC);
                  await Promise.allSettled(
                    subPrepared.map(async (entry) => {
                      const tasks = [setDoc(doc(firestoreDb!, grp.col, entry.docId), entry.payload, { merge: true })];
                      if (grp.extraColecoes) {
                        for (const ec of grp.extraColecoes) {
                          tasks.push(setDoc(doc(firestoreDb!, ec, entry.docId), entry.payload, { merge: true }));
                        }
                      }
                      const r = await withTimeout(Promise.allSettled(tasks), SUB_TIMEOUT_MS);
                      if (r !== FIRESTORE_TIMEOUT_TOKEN && r[0].status === 'fulfilled') {
                        syncedPendIds.push(entry.pend.id);
                        chunkSyncedIds.push(entry.pend.id);
                        chunkDocKeys.push({ entidade: grp.col, docId: entry.docId, timestampLimite: entry.pend.timestamp });
                        syncedDocKeys.push({ entidade: grp.col, docId: entry.docId, timestampLimite: entry.pend.timestamp });
                        this.registrarIdsSincronizados(grp.col, [entry.docId]);
                        totalSyncedCount++;
                        return true;
                      }
                      const reasonMsg =
                        r === FIRESTORE_TIMEOUT_TOKEN
                          ? 'timeout'
                          : String((r[0].status === 'rejected' && (r[0].reason?.code || r[0].reason?.message)) || 'erro');
                      const lowerReason = reasonMsg.toLowerCase();
                      if (
                        r !== FIRESTORE_TIMEOUT_TOKEN &&
                        r[0].status === 'rejected' &&
                        (lowerReason.includes('invalid-argument') || lowerReason.includes('nested arrays') || lowerReason.includes('longer than'))
                      ) {
                        try {
                          const emergPayload = sanitizarPayloadEmergencia(entry.payload, entry.docId);
                          emergPayload._mutId = entry.pend.id;
                          const rEmerg = await withTimeout(setDoc(doc(firestoreDb!, grp.col, entry.docId), emergPayload, { merge: true }), 10000);
                          if (rEmerg !== FIRESTORE_TIMEOUT_TOKEN) {
                            syncedPendIds.push(entry.pend.id);
                            chunkSyncedIds.push(entry.pend.id);
                            chunkDocKeys.push({ entidade: grp.col, docId: entry.docId, timestampLimite: entry.pend.timestamp });
                            syncedDocKeys.push({ entidade: grp.col, docId: entry.docId, timestampLimite: entry.pend.timestamp });
                            this.registrarIdsSincronizados(grp.col, [entry.docId]);
                            totalSyncedCount++;
                            return true;
                          }
                        } catch (emergErr) {
                          console.warn(`[SGE Firebase Sync] Falha na recuperação de schema em ${grp.col}/${entry.docId}:`, emergErr);
                        }
                      }
                      if (r !== FIRESTORE_TIMEOUT_TOKEN && r[0].status === 'rejected') {
                        this.registrarErroPermissao(r[0].reason);
                      }
                      console.warn(`[SGE Firebase Sync] Pendência ${grp.col}/${entry.docId} falhou (${reasonMsg}), tentativa ${(entry.pend.tentativas || 0) + 1}`);
                      const novasTentativas = (entry.pend.tentativas || 0) + 1;
                      if (deveDescartarErro(reasonMsg, entry.pend.acao || 'ATUALIZAR', novasTentativas)) {
                        if ((entry.pend.acao || 'ATUALIZAR') !== 'ELIMINAR') {
                          arquivarQuarentenaLocal(entry.pend, reasonMsg);
                        }
                        syncedPendIds.push(entry.pend.id);
                        chunkSyncedIds.push(entry.pend.id);
                        chunkDocKeys.push({ entidade: grp.col, docId: entry.docId, timestampLimite: entry.pend.timestamp });
                      } else {
                        failedInSession.add(`${grp.col}::${entry.docId}`);
                        chunkRetries.push({ id: entry.pend.id, tentativas: novasTentativas, ultimoErro: reasonMsg });
                        retryUpdates.push({ id: entry.pend.id, tentativas: novasTentativas, ultimoErro: reasonMsg });
                        roundFailedCount++;
                      }
                      return false;
                    })
                  );
                }
              }

              // Drain imediato do lote confirmado para reduzir fila em tempo real e evitar repetição
              if (chunkSyncedIds.length > 0 || chunkDocKeys.length > 0) {
                offlineStorage.removerPendenciasEmLote(chunkSyncedIds, chunkDocKeys);
              }
              if (chunkRetries.length > 0) {
                offlineStorage.atualizarTentativasPendencias(chunkRetries);
              }

              processadosRonda += prepared.length;
              const faltamAgora = offlineStorage.obterTotalPendentes();
              if (!estavaEmSyncExterna) {
                const pct = Math.min(92, 10 + Math.round((processadosRonda / Math.max(1, totalTrabalho)) * 82));
                this.atualizarProgresso(
                  pct,
                  faltamAgora > 0
                    ? `Sincronizados ${Math.min(processadosRonda, totalTrabalho)}/${totalTrabalho} • Restam ${faltamAgora}...`
                    : `Sincronizados ${totalTrabalho} de ${totalTrabalho} registos...`
                );
              } else {
                this.notificarStatus();
              }
            }
          }

          // 2) Processar itens especiais (eliminações, biblioteca com chunks, escola cascata, config global)
          // Ficheiros PDF da biblioteca são processados 1 de cada vez (3 chunks em paralelo cada) para não saturar HTTP/1.1 Long Polling
          const especiaisBiblioteca = especiais.filter(
            (p) => (p.entidade || '').toLowerCase() === 'biblioteca' && p.acao !== 'ELIMINAR' && p.acao !== 'ELIMINAR_ESCOLA_CASCATA'
          );
          const especiaisGerais = especiais.filter(
            (p) => !((p.entidade || '').toLowerCase() === 'biblioteca' && p.acao !== 'ELIMINAR' && p.acao !== 'ELIMINAR_ESCOLA_CASCATA')
          );

          const executarLoteEspeciais = async (lista: typeof pendentes, conc: number) => {
            for (let i = 0; i < lista.length; i += conc) {
              if (!this.canUseFirestore() || !firestoreDb) break;
              const fatia = lista.slice(i, i + conc);
              const fatiaSyncedIds: string[] = [];
              const fatiaDocKeys: Array<{ entidade: string; docId: string; timestampLimite?: string }> = [];
              const fatiaRetries: Array<{ id: string; tentativas: number; ultimoErro?: string }> = [];

              const registrarFalhaEspecial = (pItem: typeof pendentes[number], reason: any) => {
                const msg = String(reason?.code || reason?.message || reason || 'erro');
                const tent = (pItem.tentativas || 0) + 1;
                const colE = (pItem.entidade || '').toLowerCase();
                const dIdE = pItem.docId || pItem.dados?.id;
                if (deveDescartarErro(msg, pItem.acao || 'ATUALIZAR', tent)) {
                  if ((pItem.acao || 'ATUALIZAR') !== 'ELIMINAR') {
                    arquivarQuarentenaLocal(pItem, msg);
                  }
                  syncedPendIds.push(pItem.id);
                  fatiaSyncedIds.push(pItem.id);
                  if (colE && dIdE) {
                    fatiaDocKeys.push({ entidade: colE, docId: dIdE, timestampLimite: pItem.timestamp });
                  }
                } else {
                  if (colE && dIdE) {
                    failedInSession.add(`${colE}::${dIdE}`);
                  }
                  fatiaRetries.push({ id: pItem.id, tentativas: tent, ultimoErro: msg });
                  retryUpdates.push({ id: pItem.id, tentativas: tent, ultimoErro: msg });
                  roundFailedCount++;
                }
              };

              await Promise.allSettled(
                fatia.map(async (p) => {
                  try {
                    const col = (p.entidade || '').toLowerCase();
                    const docId = p.docId || p.dados?.id || p.id;
                    if (p.acao === 'ELIMINAR_ESCOLA_CASCATA') {
                      const okEsc = await this.eliminarEscola(docId, p.dados?.idsRelacionados);
                      if (okEsc) {
                        syncedPendIds.push(p.id);
                        fatiaSyncedIds.push(p.id);
                        fatiaDocKeys.push({ entidade: col, docId, timestampLimite: p.timestamp });
                        totalSyncedCount++;
                      } else {
                        registrarFalhaEspecial(p, 'eliminar-escola-falhou');
                      }
                    } else if (p.acao === 'ELIMINAR') {
                      const delTasks = [deleteDoc(doc(firestoreDb!, col, docId))];
                      if (p.extraColecoes) {
                        for (const ec of p.extraColecoes) {
                          delTasks.push(deleteDoc(doc(firestoreDb!, ec, docId)));
                        }
                      }
                      if (col === 'biblioteca') {
                        await offlineStorage.removerPdfBiblioteca(docId);
                        try {
                          const qChunks = query(collection(firestoreDb!, 'biblioteca_arquivos'), where('docId', '==', docId));
                          const snapChunks = await withTimeout(getDocs(qChunks), 6000);
                          if (snapChunks !== FIRESTORE_TIMEOUT_TOKEN && !snapChunks.empty) {
                            snapChunks.docs.forEach(d => delTasks.push(deleteDoc(d.ref)));
                          }
                        } catch {}
                      }
                      const delRes = await withTimeout(Promise.allSettled(delTasks), 9000);
                      if (delRes !== FIRESTORE_TIMEOUT_TOKEN && delRes[0].status === 'fulfilled') {
                        syncedPendIds.push(p.id);
                        fatiaSyncedIds.push(p.id);
                        fatiaDocKeys.push({ entidade: col, docId, timestampLimite: p.timestamp });
                        syncedDocKeys.push({ entidade: col, docId, timestampLimite: p.timestamp });
                        this.registrarIdsSincronizados(col, [], [docId]);
                        totalSyncedCount++;
                      } else {
                        const errR = delRes === FIRESTORE_TIMEOUT_TOKEN ? 'timeout' : (delRes[0].status === 'rejected' ? delRes[0].reason : 'erro');
                        if (delRes !== FIRESTORE_TIMEOUT_TOKEN && delRes[0].status === 'rejected') {
                          this.registrarErroPermissao(delRes[0].reason);
                        }
                        registrarFalhaEspecial(p, errR);
                      }
                    } else if (p.dados) {
                      if (col === 'configuracao_sistema' && docId === 'global') {
                        const okCfg = await this.gravarConfiguracaoNoFirestore(p.dados);
                        if (okCfg) {
                          syncedPendIds.push(p.id);
                          fatiaSyncedIds.push(p.id);
                          fatiaDocKeys.push({ entidade: col, docId, timestampLimite: p.timestamp });
                          totalSyncedCount++;
                        } else {
                          registrarFalhaEspecial(p, 'config-falhou');
                        }
                        return;
                      }
                      const dadosAjustados = { ...p.dados, id: p.dados.id || docId, sincronizadoEm: new Date().toISOString() };
                      if (col === 'biblioteca' && dadosAjustados.tipoRecurso !== 'Link') {
                        let b64Local = await offlineStorage.obterPdfBibliotecaBase64(docId);
                        if (!b64Local) {
                          const rawInline = dadosAjustados.arquivoUrl || dadosAjustados.url || '';
                          if (typeof rawInline === 'string' && rawInline.startsWith('data:')) {
                            b64Local = rawInline;
                          }
                        }
                        if (b64Local) {
                          const totalChunks = await this.enviarChunksPdfParaFirestore(
                            docId,
                            b64Local,
                            dadosAjustados.escolaId,
                            dadosAjustados.titulo || docId
                          );
                          if (totalChunks <= 0) {
                            registrarFalhaEspecial(p, 'pdf-chunks-falhou');
                            return;
                          }
                          dadosAjustados.arquivoChunksCount = totalChunks;
                          dadosAjustados.arquivoArmazenamentoId = docId;
                        } else {
                          if (dadosAjustados.url === '__idb_pdf__') delete dadosAjustados.url;
                          if (dadosAjustados.arquivoUrl === '__idb_pdf__') delete dadosAjustados.arquivoUrl;
                        }
                      }
                      const payload = await this.prepararPayloadComLimiteDeTamanho(dadosAjustados, col);
                      payload.sincronizadoEm = new Date().toISOString();
                      payload._mutId = p.id;
                      const setTasks = [setDoc(doc(firestoreDb!, col, docId), payload, { merge: true })];
                      if (p.extraColecoes) {
                        for (const ec of p.extraColecoes) {
                          setTasks.push(setDoc(doc(firestoreDb!, ec, docId), payload, { merge: true }));
                        }
                      }
                      const res = await withTimeout(Promise.allSettled(setTasks), 12000);
                      if (res !== FIRESTORE_TIMEOUT_TOKEN && res[0].status === 'fulfilled') {
                        if (col === 'biblioteca') {
                          try { localStorage.removeItem(`sge_pdf_chunks_done_${docId}`); } catch {}
                        }
                        syncedPendIds.push(p.id);
                        fatiaSyncedIds.push(p.id);
                        fatiaDocKeys.push({ entidade: col, docId, timestampLimite: p.timestamp });
                        syncedDocKeys.push({ entidade: col, docId, timestampLimite: p.timestamp });
                        this.registrarIdsSincronizados(col, [docId]);
                        totalSyncedCount++;
                      } else {
                        const errR = res === FIRESTORE_TIMEOUT_TOKEN ? 'timeout' : (res[0].status === 'rejected' ? res[0].reason : 'erro');
                        if (res !== FIRESTORE_TIMEOUT_TOKEN && res[0].status === 'rejected') {
                          this.registrarErroPermissao(res[0].reason);
                        }
                        registrarFalhaEspecial(p, errR);
                      }
                    } else {
                      syncedPendIds.push(p.id);
                      fatiaSyncedIds.push(p.id);
                    }
                  } catch (err) {
                    registrarFalhaEspecial(p, err);
                    console.warn(`[SGE Firebase Sync] Falha ao processar pendência ${p.id}:`, err);
                  }
                })
              );

              if (fatiaSyncedIds.length > 0 || fatiaDocKeys.length > 0) {
                offlineStorage.removerPendenciasEmLote(fatiaSyncedIds, fatiaDocKeys);
              }
              if (fatiaRetries.length > 0) {
                offlineStorage.atualizarTentativasPendencias(fatiaRetries);
              }

              processadosRonda += fatia.length;
              const faltamAgora = offlineStorage.obterTotalPendentes();
              if (!estavaEmSyncExterna) {
                const pct = Math.min(95, 10 + Math.round((processadosRonda / Math.max(1, totalTrabalho)) * 85));
                this.atualizarProgresso(
                  pct,
                  faltamAgora > 0
                    ? `Sincronizados ${Math.min(processadosRonda, totalTrabalho)}/${totalTrabalho} • Restam ${faltamAgora}...`
                    : `Sincronizados ${totalTrabalho} de ${totalTrabalho} registos...`
                );
              } else {
                this.notificarStatus();
              }
            }
          };

          if (especiaisGerais.length > 0) {
            await executarLoteEspeciais(especiaisGerais, 4);
          }
          if (especiaisBiblioteca.length > 0) {
            await executarLoteEspeciais(especiaisBiblioteca, 1);
          }

          if (syncedDocKeys.length > 0) {
            syncedDocKeysGlobal.push(...syncedDocKeys);
          }

          hadFailures = hadFailures || roundFailedCount > 0;
          const restantesAposRonda = offlineStorage.obterTotalPendentes();
          if (restantesAposRonda === 0) {
            this.retryAttemptCount = 0;
            hadFailures = false;
            break;
          }
          // Só interrompe antes se nenhuma nova mutação entrou e todos os itens restantes já foram avaliados nesta execução
          if (this.queueMutationSeq === seqNoInicioRonda && syncedPendIds.length === 0) break;
        }

        if (totalSyncedCount > 0 && typeof window !== 'undefined') {
          this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
          let finSyncedCount = 0;
          let finSyncedValorKz = 0;
          let finSyncedTipos: string[] = [];
          try {
            const rawFin = localStorage.getItem('sge_offline_financeiro_pendente');
            if (rawFin) {
              const listaFin: Array<{ docId: string; entidade: string; tipo: string; descricao: string; valorKz: number }> = JSON.parse(rawFin);
              if (Array.isArray(listaFin) && listaFin.length > 0) {
                const syncedSet = new Set(syncedDocKeysGlobal.map(k => `${String(k.entidade).toLowerCase()}::${String(k.docId)}`));
                const filaRestanteZero = offlineStorage.obterTotalPendentes() === 0;
                const aindaPendentes: typeof listaFin = [];
                const sincronizadosAgora: typeof listaFin = [];
                for (const itemFin of listaFin) {
                  const keyFin = `${String(itemFin.entidade).toLowerCase()}::${String(itemFin.docId)}`;
                  if (syncedSet.has(keyFin) || filaRestanteZero) {
                    sincronizadosAgora.push(itemFin);
                  } else {
                    aindaPendentes.push(itemFin);
                  }
                }
                if (sincronizadosAgora.length > 0) {
                  finSyncedCount = sincronizadosAgora.length;
                  finSyncedValorKz = sincronizadosAgora.reduce((acc, it) => acc + (Number(it.valorKz) || 0), 0);
                  finSyncedTipos = Array.from(new Set(sincronizadosAgora.map(it => it.tipo)));
                  localStorage.setItem('sge_offline_financeiro_pendente', JSON.stringify(aindaPendentes));
                  window.dispatchEvent(new CustomEvent('sge_financeiro_offline_sincronizado', {
                    detail: {
                      total: finSyncedCount,
                      totalValorKz: finSyncedValorKz,
                      tipos: finSyncedTipos,
                      itens: sincronizadosAgora,
                      hora: this.ultimaSincronizacao
                    }
                  }));
                }
              }
            }
          } catch {}

          window.dispatchEvent(new CustomEvent('sge_dados_atualizados_remoto'));
          window.dispatchEvent(new CustomEvent('sge_sync_notificacao', {
            detail: {
              sucesso: true,
              financeiroSincronizado: finSyncedCount > 0,
              finSyncedCount,
              finSyncedValorKz,
              mensagem: finSyncedCount > 0
                ? `${finSyncedCount} movimento(s) financeiro(s) offline (${finSyncedTipos.join(', ')} · ${finSyncedValorKz.toLocaleString('pt-AO')} Kz) sincronizado(s) com segurança no servidor Firebase!`
                : `${totalSyncedCount} alteração(ões) registada(s) sincronizada(s) com o Firebase!`,
              hora: this.ultimaSincronizacao
            }
          }));
        }
        if (totalSyncedCount > 0) {
          this.wasOfflineBefore = false;
          this.retryAttemptCount = 0;
        }
      } finally {
        this.processingQueuePromise = null;
        const deveReexecutarImediato = this.rerunQueueAfterCurrent;
        this.rerunQueueAfterCurrent = false;
        const restantes = offlineStorage.obterTotalPendentes();
        if (!estavaEmSyncExterna) {
          this.emSincronizacao = false;
          this.atualizarProgresso(restantes === 0 ? 100 : 0, '');
        }
        if (restantes === 0) {
          this.retryAttemptCount = 0;
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('sge_pending_sync_changed', { detail: { total: 0 } }));
          }
        } else if (this.canUseFirestore()) {
          if (deveReexecutarImediato || !hadFailures) {
            this.retryAttemptCount = 0;
            this.agendarProcessamentoPendencias(false);
          } else {
            this.retryAttemptCount = Math.min(this.retryAttemptCount + 1, 5);
            this.agendarProcessamentoPendencias(true);
          }
        }
        this.notificarStatus();
      }
    })();

    return this.processingQueuePromise;
  }

  private iniciarObservadoresDeRede() {
    if (typeof window === 'undefined') return;

    const tratarRetornoDeRede = async (tentativaExtra: number = 0) => {
      if (!this.isOnline()) return;
      // Só reativar rede explicitamente se houve queda real para offline (com cooldown interno)
      if (this.wasOfflineBefore) {
        await reativarRedeFirestore(false);
      }
      const temRedeReal = await this.verificarConectividadeReal(true);
      const pendentesAntes = offlineStorage.obterPendencias();
      const temPendencias = pendentesAntes.length > 0;
      if (!temRedeReal) {
        // Caso o ping HTTP tenha falhado por proxy/DNS em rede móvel lenta, tentar mesmo assim drenar a fila diretamente no Firestore
        let firestoreRespondeu = false;
        if (temPendencias && !this.processingQueuePromise && firestoreDb) {
          await this.processarPendenciasOffline().catch(() => {});
          if (offlineStorage.obterTotalPendentes() < pendentesAntes.length) {
            firestoreRespondeu = true;
          }
        }
        if (!firestoreRespondeu) {
          // Tentar novamente com intervalos progressivos até estabilizar a internet
          const retryDelays = [1500, 2500, 4000, 6000];
          if (tentativaExtra < retryDelays.length) {
            setTimeout(() => {
              if (this.isOnline()) tratarRetornoDeRede(tentativaExtra + 1);
            }, retryDelays[tentativaExtra]);
          }
          return;
        }
      }

      this.wasOfflineBefore = false;
      this.retryAttemptCount = 0;
      this.notificarStatus();
      window.dispatchEvent(new CustomEvent('sge_rede_status_changed', { detail: { online: true } }));

      const isAuth = typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true';
      try {
        // Prioridade máxima: esvaziar totalmente a fila offline antes de puxar alterações remotas
        if (offlineStorage.obterTotalPendentes() > 0) {
          await this.processarPendenciasOffline();
        }
        const restantesNaoPermissao = offlineStorage.obterPendencias().filter(
          (p) => !String(p.ultimoErro || '').toLowerCase().includes('permission-denied')
        );
        if (restantesNaoPermissao.length > 0) {
          // Não disputar ligações HTTP/Long Polling com downloads em massa enquanto a fila ainda tem itens graváveis
          return;
        }
        if (isAuth) {
          if (!this.escutasAtivas) {
            await this.iniciarCicloInicialOnline();
          } else {
            await this.puxarTudoDoFirebase(false);
          }
        } else {
          await this.iniciarCicloBootstrapLeve();
        }
      } catch {}
    };

    window.addEventListener('online', () => {
      console.log('[SGE Firebase Sync] Rede online detetada. A iniciar sincronização imediata...');
      this.notificarStatus();
      tratarRetornoDeRede(0);
    });

    window.addEventListener('offline', () => {
      console.log('[SGE Firebase Sync] Modo offline ativado. Dados guardados localmente com fila automática.');
      this.wasOfflineBefore = true;
      this.notificarStatus();
      window.dispatchEvent(new CustomEvent('sge_rede_status_changed', { detail: { online: false } }));
    });

    // Quando uma nova mutação entra na fila offline estando online, iniciar drenagem imediata sem esperar pelo ciclo periódico
    window.addEventListener('sge_pending_sync_changed', (ev: Event) => {
      const detail = (ev as CustomEvent<{ total?: number; item?: unknown }>).detail;
      if (detail && detail.item && (detail.total || 0) > 0 && this.canUseFirestore()) {
        this.agendarProcessamentoPendencias(false);
      }
    });

    const aoFocarApp = () => {
      if (!this.canUseFirestore()) return;
      if (this.wasOfflineBefore) {
        tratarRetornoDeRede(0);
        return;
      }
      if (offlineStorage.obterTotalPendentes() > 0 && !this.processingQueuePromise) {
        this.processarPendenciasOffline().catch(() => {});
      }
    };

    window.addEventListener('focus', aoFocarApp);
    window.addEventListener('pageshow', aoFocarApp);

    // Monitorar alterações na qualidade/interface de rede (Wi-Fi / Dados Móveis)
    try {
      const navConn = (navigator as any).connection;
      if (navConn && typeof navConn.addEventListener === 'function') {
        navConn.addEventListener('change', () => {
          if (this.isOnline()) {
            tratarRetornoDeRede(0);
          } else {
            this.wasOfflineBefore = true;
            this.notificarStatus();
          }
        });
      }
    } catch {}

    // Verificação periódica inteligente (a cada 4s): quando há fila offline, dá prioridade total de banda para escoar até zerar
    setInterval(async () => {
      if (!this.canUseFirestore()) {
        this.wasOfflineBefore = true;
        return;
      }
      const pendentesAgora = offlineStorage.obterPendencias();
      if (pendentesAgora.length > 0) {
        const apenasPermissao = pendentesAgora.every(p =>
          String(p.ultimoErro || '').toLowerCase().includes('permission-denied')
        );
        if (!apenasPermissao && !this.processingQueuePromise) {
          if (this.wasOfflineBefore) {
            await tratarRetornoDeRede(0);
          } else {
            this.processarPendenciasOffline().catch(() => {});
          }
        }
        // Evita downloads em massa concorrentes enquanto a fila offline ainda tem alterações para enviar
        if (!apenasPermissao) return;
      } else if (this.wasOfflineBefore) {
        await tratarRetornoDeRede(0);
        return;
      }
      const isAuth = typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true';
      if (isAuth && Date.now() - this.lastBackgroundPullTs > this.REMOTE_NOTIFY_INTERVAL_MS) {
        if (!this.escutasAtivas) {
          this.iniciarCicloInicialOnline().catch(() => {});
        } else {
          this.puxarTudoDoFirebase(false, false, { silent: true }).catch(() => {});
        }
      }
    }, 4000);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.canUseFirestore()) {
          aoFocarApp();
          const isAuth = typeof localStorage !== 'undefined' && localStorage.getItem('sge_authenticated') === 'true';
          if (isAuth && Date.now() - this.lastBackgroundPullTs > this.REMOTE_NOTIFY_INTERVAL_MS) {
            this.iniciarEscutasEmTempoReal();
            this.puxarTudoDoFirebase(false, false, { silent: true }).catch(() => {});
          }
        }
      });
    }
  }

  /**
   * Fase 1 (Ultra-Leve para Ecrã de Login / Dispositivo Novo):
   * Descarrega apenas o estritamente necessário antes da autenticação (configuração, escolas e anos letivos),
   * sem disparar 40 leituras nem abrir 40 listeners pesados no primeiro segundo de vida da página.
   */
  public iniciarCicloBootstrapLeve(): Promise<void> {
    if (this.bootstrapLevePromise) return this.bootstrapLevePromise;

    this.bootstrapLevePromise = (async () => {
      if (!this.canUseFirestore() || !firestoreDb) return;
      try {
        // Hidratação e pendências rápidas em paralelo com a busca mínima de login (configuração, escolas e anos letivos)
        await Promise.allSettled([
          offlineStorage.hidratarArmazenamentoDoIndexedDB(),
          this.buscarConfiguracaoSistema(),
          this.puxarColecaoArray<Escola>("escolas", STORAGE_KEYS.ESCOLAS, {
            filterValid: (esc) => Boolean(esc && esc.id && !isDemoEscola(esc)),
            preserveFieldFn: (existing, esc) => this.mergeEscolaRemota(existing, esc),
            uploadLocalIfRemoteEmpty: true,
            extraColecoes: ["schools"],
            timeoutMs: 6500
          }),
          (async () => {
            if (!firestoreDb) return;
            const snap = await withTimeout(getDoc(doc(firestoreDb, "configuracao_sistema", "anos_lectivos")), 6000);
            if (snap !== FIRESTORE_TIMEOUT_TOKEN && snap.exists() && Array.isArray(snap.data().anos)) {
              const serAnos = JSON.stringify(snap.data().anos);
              if (getCachedRawMarker(STORAGE_KEYS.ANOS_LECTIVOS) !== serAnos) {
                persistirJsonComFallback(STORAGE_KEYS.ANOS_LECTIVOS, snap.data().anos, serAnos);
              }
            }
          })()
        ]);
        if (offlineStorage.obterTotalPendentes() > 0) {
          this.processarPendenciasOffline().catch(() => {});
        }
        this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
        this.agendarNotificacaoRemota(true);
      } catch (err) {
        console.warn('[SGE Firebase Sync] Aviso no bootstrap leve:', err);
      } finally {
        this.notificarStatus();
        this.bootstrapLevePromise = null;
      }
    })();

    return this.bootstrapLevePromise;
  }

  /**
   * Fase 2 (Completa Pós-Autenticação):
   * Hidrata o IndexedDB, envia quaisquer pendências e registos locais em falta no Firebase,
   * descarrega a base em 3 ondas paralelas e ativa as escutas em tempo real.
   */
  public iniciarCicloInicialOnline(): Promise<void> {
    if (!this.canUseFirestore()) {
      return offlineStorage.hidratarArmazenamentoDoIndexedDB().then(() => undefined);
    }
    if (this.cicloInicialPromise) return this.cicloInicialPromise;

    this.cicloInicialPromise = (async () => {
      try {
        await offlineStorage.hidratarArmazenamentoDoIndexedDB();
        await this.processarPendenciasOffline();
        await this.puxarTudoDoFirebase();
        this.iniciarEscutasEmTempoReal();
      } catch (err) {
        console.warn('[SGE Firebase Sync] Erro no ciclo inicial:', err);
      } finally {
        this.cicloInicialPromise = null;
      }
    })();

    return this.cicloInicialPromise;
  }

  /**
   * Helper para mesclar coleção tipo Array entre Firestore e Dispositivo:
   * - Preserva itens locais pendentes ou recém-criados no dispositivo (que ainda não foram confirmados no Firebase),
   * - Respeita timestamps `atualizadoEm` mais recentes localmente,
   * - Identifica e devolve os itens locais em falta/mais recentes para subida imediata ao Firebase.
   */
  private aplicarSnapshotArray<T extends Record<string, any>>(
    storageKey: string,
    colecao: string,
    remotos: T[],
    fromCache: boolean,
    filterValid?: (item: T) => boolean,
    preserveFieldFn?: (local: T | undefined, remote: T) => T,
    getIdFn: (item: T) => string = (item) => item.id,
    onLocalToPush?: (itensParaSubir: T[]) => void
  ): T[] {
    const pendentes = offlineStorage.obterPendencias().filter(p => (p.entidade || '').toLowerCase() === colecao.toLowerCase());
    const pendingDeleteIds = new Set(pendentes.filter(p => p.acao === 'ELIMINAR').map(p => p.docId || p.dados?.id).filter(Boolean));
    const pendingUpsertIds = new Set(pendentes.filter(p => p.acao !== 'ELIMINAR').map(p => p.docId || p.dados?.id).filter(Boolean));
    const pendingByDocId = new Map<string, typeof pendentes[number]>();
    for (const p of pendentes) {
      const pDocId = p.docId || p.dados?.id;
      if (pDocId) pendingByDocId.set(pDocId, p);
    }

    const locaisRaw = getCachedLocal<T[]>(storageKey, []);
    const locaisValidos = filterValid ? locaisRaw.filter(filterValid) : locaisRaw;
    const remotosValidos = filterValid ? remotos.filter(filterValid) : remotos;

    const mapLocal = new Map<string, T>();
    for (const l of locaisValidos) {
      const id = getIdFn(l);
      if (id) mapLocal.set(id, l);
    }

    const mapRemote = new Map<string, T>();
    for (const r of remotosValidos) {
      const id = getIdFn(r);
      if (id) mapRemote.set(id, r);
    }

    // Reconciliar pendências de upsert SOMENTE com confirmação exata (_mutId === p.id) para impedir perda por desvio de relógio
    if (!fromCache && pendentes.length > 0) {
      const reconciledPendIds: string[] = [];
      const reconciledDocKeys: Array<{ entidade: string; docId: string; timestampLimite?: string }> = [];
      for (const p of pendentes) {
        const pDocId = p.docId || p.dados?.id;
        if (!pDocId) {
          reconciledPendIds.push(p.id);
          continue;
        }
        if (p.acao === 'ELIMINAR') {
          if (!mapRemote.has(pDocId)) {
            reconciledPendIds.push(p.id);
            reconciledDocKeys.push({ entidade: colecao, docId: pDocId, timestampLimite: p.timestamp });
            pendingDeleteIds.delete(pDocId);
          }
          continue;
        }
        const remoteDoc = mapRemote.get(pDocId);
        if (remoteDoc && remoteDoc._mutId && remoteDoc._mutId === p.id) {
          reconciledPendIds.push(p.id);
          reconciledDocKeys.push({ entidade: colecao, docId: pDocId, timestampLimite: p.timestamp });
          pendingUpsertIds.delete(pDocId);
          pendingByDocId.delete(pDocId);
        }
      }
      if (reconciledPendIds.length > 0) {
        offlineStorage.removerPendenciasEmLote(reconciledPendIds, reconciledDocKeys);
      }
    }

    const jaSincronizouAntes = localStorage.getItem(`sge_remote_synced_${colecao}`) === 'true';
    const previouslySyncedIds = this.obterIdsSincronizados(colecao);
    const resultMap = new Map<string, T>();
    const localToPush: T[] = [];

    const isLocalNewer = (localItem: T | undefined, remoteItem: T): boolean => {
      if (!localItem) return false;
      const tLocal = localItem.atualizadoEm ? Date.parse(String(localItem.atualizadoEm)) : NaN;
      const tRemote = remoteItem.atualizadoEm ? Date.parse(String(remoteItem.atualizadoEm)) : NaN;
      return !isNaN(tLocal) && !isNaN(tRemote) && tLocal > tRemote + 500;
    };

    // 1. Avaliar registos existentes localmente neste dispositivo
    for (const [id, l] of mapLocal.entries()) {
      if (pendingDeleteIds.has(id)) continue;
      const r = mapRemote.get(id);
      if (!r) {
        // Se este ID já tinha sido confirmado na nuvem e já houve sync anterior, foi removido remotamente por outro dispositivo — exceto se há pendente local
        const removidoRemotamente = jaSincronizouAntes && !fromCache && previouslySyncedIds.has(id) && !pendingUpsertIds.has(id);
        if (!removidoRemotamente) {
          resultMap.set(id, l);
          localToPush.push(l);
        }
      } else if (pendingUpsertIds.has(id) || isLocalNewer(l, r)) {
        resultMap.set(id, l);
        localToPush.push(l);
      }
    }

    // 2. Mesclar registos remotos do Firestore
    for (const r of remotosValidos) {
      const id = getIdFn(r);
      if (!id || pendingDeleteIds.has(id)) continue;
      if (resultMap.has(id)) continue; // local mais recente ou pendente preservado acima
      const existing = mapLocal.get(id);
      resultMap.set(id, preserveFieldFn ? preserveFieldFn(existing, r) : { ...existing, ...r });
    }

    let finalArray = Array.from(resultMap.values());
    if (colecao === 'auditoria') {
      const parseLogTime = (l: any): number => {
        if (l?.timestamp) {
          const t = Date.parse(String(l.timestamp));
          if (!isNaN(t)) return t;
        }
        if (l?.dataHora) {
          const s = String(l.dataHora).trim();
          const tIso = Date.parse(s.includes('T') ? s : s.replace(' ', 'T'));
          if (!isNaN(tIso)) return tIso;
          const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
          if (m) {
            return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0)).getTime();
          }
        }
        if (l?.atualizadoEm) {
          const tAt = Date.parse(String(l.atualizadoEm));
          if (!isNaN(tAt)) return tAt;
        }
        const mId = String(l?.id || '').match(/^log-(\d{10,})/);
        if (mId) return Number(mId[1]);
        return 0;
      };
      finalArray = [...finalArray].sort((a, b) => parseLogTime(b) - parseLogTime(a));
    }
    if (remotosValidos.length > 0 || finalArray.length > 0 || jaSincronizouAntes) {
      const serialized = JSON.stringify(finalArray);
      const existingRaw = getCachedRawMarker(storageKey);
      if (serialized !== existingRaw) {
        const persistedLs = persistirJsonComFallback(storageKey, finalArray, serialized);
        if (!persistedLs && (colecao === 'funcionarios' || colecao === 'alunos')) {
          const entityType = colecao === 'funcionarios' ? 'funcionario' : 'aluno';
          const slimmed = finalArray.map((item: any) => {
            if (item?.id && typeof item.fotoUrl === 'string' && item.fotoUrl.length > 2048 && item.fotoUrl !== '__idb_media__') {
              offlineStorage.definirMidiaEmCache(entityType, item.id, item.fotoUrl);
              offlineStorage.salvarMidia(entityType, item.id, item.fotoUrl, item.atualizadoEm);
              return { ...item, fotoUrl: '__idb_media__' };
            }
            return item;
          });
          try {
            localStorage.setItem(storageKey, JSON.stringify(slimmed));
          } catch {}
        }
      }
      if (!fromCache && (remotosValidos.length > 0 || jaSincronizouAntes)) {
        if (!jaSincronizouAntes && remotosValidos.length > 0) {
          try {
            localStorage.setItem(`sge_remote_synced_${colecao}`, 'true');
          } catch {}
        }
        try {
          localStorage.setItem(`sge_synced_ids_${colecao}`, JSON.stringify(Array.from(mapRemote.keys())));
        } catch {}
      }
    }

    if (onLocalToPush && localToPush.length > 0) {
      onLocalToPush(localToPush);
    }
    return finalArray;
  }

  public pararEscutasEmTempoReal() {
    this.escutasAtivas = false;
    if (this.secondaryListenersTimer) {
      clearTimeout(this.secondaryListenersTimer);
      this.secondaryListenersTimer = null;
    }
    for (const timer of this.secondaryListenerTimers) {
      clearTimeout(timer);
    }
    this.secondaryListenerTimers = [];
    for (const unsub of this.unsubRealtime) {
      try {
        unsub();
      } catch {}
    }
    this.unsubRealtime = [];
  }

  /**
   * Escutas em Tempo Real (onSnapshot) com tratamento de remoções e notificação com debounce
   */
  public iniciarEscutasEmTempoReal() {
    if (!this.canUseFirestore() || !firestoreDb || typeof window === 'undefined') return;
    if (this.escutasAtivas) return;
    this.escutasAtivas = true;

    const registrarEscutaArray = <T extends Record<string, any>>(
      colecao: string,
      storageKey: string,
      filterValid?: (item: T) => boolean,
      preserveFieldFn?: (local: T | undefined, remote: T) => T,
      afterApply?: (lista: T[]) => void,
      getIdFn: (item: T) => string = (item) => item.id,
      immediateNotify: boolean = false
    ) => {
      if (!firestoreDb) return;
      try {
        const unsub = onSnapshot(collection(firestoreDb, colecao), (snapshot) => {
          const remotos: T[] = [];
          snapshot.forEach(d => {
            const data = d.data() as T;
            if (data) {
              const item = { ...data, id: data.id || d.id };
              remotos.push(item);
            }
          });

          // Aplicar remoções explícitas em tempo real apenas quando confirmadas pelo servidor (!fromCache)
          const removedIds = new Set<string>();
          if (!snapshot.metadata.fromCache) {
            snapshot.docChanges().forEach(change => {
              if (change.type === 'removed') {
                const d = change.doc.data() as any;
                removedIds.add(d?.id || change.doc.id);
              }
            });
          }

          if (removedIds.size > 0) {
            const pendentes = offlineStorage.obterPendencias().filter(p => (p.entidade || '').toLowerCase() === colecao.toLowerCase() && p.acao !== 'ELIMINAR');
            const pendingUpsertIds = new Set(pendentes.map(p => p.docId || p.dados?.id));
            const atuais = getCachedLocal<T[]>(storageKey, []);
            const filtrados = atuais.filter(item => {
              const id = getIdFn(item);
              return !removedIds.has(id) || pendingUpsertIds.has(id);
            });
            const serFiltrados = JSON.stringify(filtrados);
            persistirJsonComFallback(storageKey, filtrados, serFiltrados);
          }

          const jaSincronizouAntes = localStorage.getItem(`sge_remote_synced_${colecao}`) === 'true';
          if (remotos.length > 0 || removedIds.size > 0 || (!snapshot.metadata.fromCache && jaSincronizouAntes)) {
            const rawBefore = getCachedRawMarker(storageKey);
            let orfaosParaSubir: T[] = [];
            const aplicados = this.aplicarSnapshotArray(
              storageKey,
              colecao,
              remotos,
              snapshot.metadata.fromCache,
              filterValid,
              preserveFieldFn,
              getIdFn,
              (lista) => {
                orfaosParaSubir = lista;
              }
            );
            if (!snapshot.metadata.fromCache && orfaosParaSubir.length > 0 && this.canUseFirestore()) {
              const pendAtuais = new Set(
                offlineStorage.obterPendencias()
                  .filter(p => (p.entidade || '').toLowerCase() === colecao.toLowerCase())
                  .map(p => p.docId || p.dados?.id)
                  .filter(Boolean)
              );
              const novosParaSubir = orfaosParaSubir
                .filter(item => {
                  const id = getIdFn(item);
                  return Boolean(id) && !pendAtuais.has(id);
                })
                .map(item => ({ id: getIdFn(item), dados: item }));
              if (novosParaSubir.length > 0) {
                this.gravarLoteDireto(colecao, novosParaSubir, undefined, { preserveTimestamps: true }).catch(() => {});
              }
            }
            const rawAfter = getCachedRawMarker(storageKey);
            if (rawBefore !== rawAfter || removedIds.size > 0) {
              if (afterApply) afterApply(aplicados);
              this.agendarNotificacaoRemota(immediateNotify);
            }
          }
        }, (err) => {
          if (isFirestoreAssertionError(err)) {
            this.pararEscutasEmTempoReal();
            return;
          }
          this.registrarErroPermissao(err);
        });
        this.unsubRealtime.push(unsub);
      } catch (e) {
        if (isFirestoreAssertionError(e)) {
          this.pararEscutasEmTempoReal();
          return;
        }
        console.warn(`[SGE Realtime] Falha ao iniciar escuta em ${colecao}:`, e);
      }
    };

    const registrarEscutaMapa = (
      colecao: string,
      storageKey: string,
      docToKeyFn?: (docId: string, data: any) => string,
      unwrapFn?: (data: any) => any
    ) => {
      if (!firestoreDb) return;
      try {
        const unsub = onSnapshot(collection(firestoreDb, colecao), (snapshot) => {
          const jaSincronizouAntes = localStorage.getItem(`sge_remote_synced_${colecao}`) === 'true';
          if (snapshot.empty && (snapshot.metadata.fromCache || !jaSincronizouAntes)) return;

          const localMap = { ...getCachedLocal<Record<string, any>>(storageKey, {}) };
          const pendentes = offlineStorage.obterPendencias().filter(p => (p.entidade || '').toLowerCase() === colecao.toLowerCase());
          const pendingMap = new Map(pendentes.map(p => [p.docId || p.dados?.id, p]));
          let changed = false;

          // Remoções em tempo real via docChanges (somente confirmadas do servidor)
          if (!snapshot.metadata.fromCache) {
            snapshot.docChanges().forEach(change => {
              if (change.type === 'removed') {
                const rawRemoved = change.doc.data();
                const mapKey = docToKeyFn ? docToKeyFn(change.doc.id, rawRemoved) : change.doc.id;
                const pend = pendingMap.get(change.doc.id) || pendingMap.get(mapKey);
                if (!pend || pend.acao === 'ELIMINAR') {
                  if (mapKey in localMap) {
                    delete localMap[mapKey];
                    changed = true;
                  }
                }
              }
            });
          }

          const remoteKeys = new Set<string>();
          snapshot.forEach(d => {
            const rawData = d.data();
            const mapKey = docToKeyFn ? docToKeyFn(d.id, rawData) : d.id;
            remoteKeys.add(mapKey);
            const pend = pendingMap.get(d.id) || pendingMap.get(mapKey);
            if (pend) {
              if (pend.acao === 'ELIMINAR' && mapKey in localMap) {
                delete localMap[mapKey];
                changed = true;
              }
              return;
            }

            const unwrapped = unwrapFn ? unwrapFn(rawData) : rawData;
            const localVal = localMap[mapKey];
            const tLocal = localVal && typeof localVal === 'object' && localVal.atualizadoEm ? Date.parse(String(localVal.atualizadoEm)) : NaN;
            const tRemote = rawData && typeof rawData === 'object' && rawData.atualizadoEm ? Date.parse(String(rawData.atualizadoEm)) : NaN;
            if (!isNaN(tLocal) && !isNaN(tRemote) && tLocal > tRemote + 500) {
              return;
            }
            if (JSON.stringify(localVal) !== JSON.stringify(unwrapped)) {
              localMap[mapKey] = unwrapped;
              changed = true;
            }
          });

          if (!snapshot.metadata.fromCache && jaSincronizouAntes) {
            const prevKeys = new Set(safeParseJson<string[]>(localStorage.getItem(`sge_synced_map_keys_${colecao}`), []));
            for (const k of Object.keys(localMap)) {
              if (!remoteKeys.has(k) && prevKeys.has(k)) {
                const pend = pendingMap.get(k);
                if (!pend || pend.acao === 'ELIMINAR') {
                  delete localMap[k];
                  changed = true;
                }
              }
            }
            try {
              localStorage.setItem(`sge_synced_map_keys_${colecao}`, JSON.stringify(Array.from(remoteKeys)));
            } catch {}
          }

          if (changed) {
            try {
              const serMap = JSON.stringify(localMap);
              persistirJsonComFallback(storageKey, localMap, serMap);
              if (!snapshot.empty) {
                try {
                  localStorage.setItem(`sge_remote_synced_${colecao}`, 'true');
                } catch {}
              }
            } catch {}
            this.agendarNotificacaoRemota();
          }
        }, (err) => {
          if (isFirestoreAssertionError(err)) {
            this.pararEscutasEmTempoReal();
            return;
          }
          this.registrarErroPermissao(err);
        });
        this.unsubRealtime.push(unsub);
      } catch (e) {
        if (isFirestoreAssertionError(e)) {
          this.pararEscutasEmTempoReal();
        }
      }
    };

    registrarEscutaArray<Funcionario>(
      "funcionarios",
      STORAGE_KEYS.FUNCIONARIOS,
      (f) => Boolean(f && f.id && f.nomeCompleto && !isDemoFunc(f)),
      (existing, rf) => {
        const fotoExistente =
          existing?.fotoUrl && existing.fotoUrl !== '__idb_media__'
            ? existing.fotoUrl
            : (existing?.id ? (offlineStorage.obterMidiaEmCache('funcionario', existing.id) || '') : '');
        const fotoFinal = rf.fotoUrl !== undefined ? rf.fotoUrl : fotoExistente;
        if (rf.id && rf.fotoUrl !== undefined) {
          offlineStorage.definirMidiaEmCache('funcionario', rf.id, rf.fotoUrl);
        }
        return {
          ...existing,
          ...rf,
          password: rf.password || existing?.password || '',
          fotoUrl: fotoFinal
        };
      },
      (mesclados) => {
        // Espelhar todos os funcionários e respetivas fotos imediatamente no IndexedDB local
        offlineStorage.salvarFuncionariosLoteNoIndexedDB(mesclados);
        // Reconciliar imediatamente diretores recebidos com as respetivas escolas
        this.reconciliarDiretoresLocal(false);
        const curRaw = localStorage.getItem('sge_current_user') || localStorage.getItem('sge_user');
        if (curRaw) {
          try {
            const cur = JSON.parse(curRaw);
            const updatedCur = mesclados.find(f => f.id === cur.id || (f.email && cur.email && f.email.toLowerCase() === cur.email.toLowerCase()));
            if (updatedCur) {
              const tCur = cur.atualizadoEm ? Date.parse(String(cur.atualizadoEm)) : 0;
              const tUpd = updatedCur.atualizadoEm ? Date.parse(String(updatedCur.atualizadoEm)) : 0;
              const mergedCur = tCur > tUpd + 500
                ? { ...updatedCur, ...cur }
                : { ...cur, ...updatedCur, fotoUrl: updatedCur.fotoUrl !== undefined ? updatedCur.fotoUrl : cur.fotoUrl };
              localStorage.setItem('sge_user', JSON.stringify(mergedCur));
              localStorage.setItem('sge_current_user', JSON.stringify(mergedCur));
            }
          } catch {}
        }
        if (mesclados.some(f => f.role === 'AdminGeral' && f.ativo !== false)) {
          localStorage.setItem('sge_admin_configured', 'true');
          localStorage.setItem('sge_setup_inicial_concluido', 'true');
        }
      },
      (item) => item.id,
      true
    );

    registrarEscutaArray<Escola>(
      "escolas",
      STORAGE_KEYS.ESCOLAS,
      (esc) => Boolean(esc && esc.id && !isDemoEscola(esc)),
      (existing, esc) => this.mergeEscolaRemota(existing, esc),
      () => {
        this.reconciliarDiretoresLocal(false);
      },
      (item) => item.id,
      true
    );

    // Escuta auxiliar na coleção espelho "users" para Diretores Gerais (garante propagação mesmo de clientes legados)
    try {
      const qUsersDir = query(collection(firestoreDb, "users"), where("role", "==", "DiretorGeral"));
      const unsubUsersDir = onSnapshot(qUsersDir, (snapshot) => {
        if (snapshot.empty) return;
        const locais = getCachedLocal<Funcionario[]>(STORAGE_KEYS.FUNCIONARIOS, []);
        const pendentesDel = new Set(
          offlineStorage.obterPendencias()
            .filter(p => p.entidade === 'funcionarios' && p.acao === 'ELIMINAR')
            .map(p => p.docId || p.dados?.id)
        );
        let mudou = false;
        snapshot.forEach(d => {
          const u = d.data() as Funcionario;
          const uid = u?.id || d.id;
          if (!u || !u.nomeCompleto || isDemoFunc({ ...u, id: uid }) || pendentesDel.has(uid)) return;
          const idx = locais.findIndex(f => f.id === uid);
          const uNorm: Funcionario = { ...u, id: uid };
          if (idx < 0) {
            locais.push(uNorm);
            mudou = true;
          } else {
            const tLoc = locais[idx].atualizadoEm ? Date.parse(String(locais[idx].atualizadoEm)) : 0;
            const tRem = uNorm.atualizadoEm ? Date.parse(String(uNorm.atualizadoEm)) : 0;
            if (tRem > tLoc + 500 || (locais[idx].escolaId !== uNorm.escolaId && tRem >= tLoc)) {
              locais[idx] = {
                ...locais[idx],
                ...uNorm,
                password: uNorm.password || locais[idx].password || '',
                fotoUrl: uNorm.fotoUrl !== undefined ? uNorm.fotoUrl : locais[idx].fotoUrl
              };
              mudou = true;
            }
          }
        });
        if (mudou) {
          persistirJsonComFallback(STORAGE_KEYS.FUNCIONARIOS, locais);
          offlineStorage.salvarFuncionariosLoteNoIndexedDB(locais);
          this.reconciliarDiretoresLocal(false);
          this.agendarNotificacaoRemota(true);
        }
      }, () => {});
      this.unsubRealtime.push(unsubUsersDir);
    } catch {}

    registrarEscutaArray<Turma>("turmas", STORAGE_KEYS.TURMAS, (t) => Boolean(t && t.id));
    registrarEscutaArray<any>("disciplinas", STORAGE_KEYS.DISCIPLINAS, (d) => Boolean(d && d.id));
    registrarEscutaArray<Aluno>(
      "alunos",
      STORAGE_KEYS.ALUNOS,
      (a) => Boolean(a && a.id && !isDemoAluno(a)),
      (existing, ra) => {
        const fotoExistente =
          existing?.fotoUrl && existing.fotoUrl !== '__idb_media__'
            ? existing.fotoUrl
            : (existing?.id ? (offlineStorage.obterMidiaEmCache('aluno', existing.id) || '') : '');
        const fotoFinal = ra.fotoUrl !== undefined ? ra.fotoUrl : fotoExistente;
        if (ra.id && ra.fotoUrl !== undefined && ra.fotoUrl !== '__idb_media__') {
          offlineStorage.salvarMidia('aluno', ra.id, ra.fotoUrl, ra.atualizadoEm);
        }
        return {
          ...existing,
          ...ra,
          fotoUrl: fotoFinal
        };
      }
    );
    registrarEscutaArray<any>("atribuicoes", STORAGE_KEYS.ATRIBUICOES, (at) => Boolean(at && at.id));
    registrarEscutaArray<any>("avaliacoes", STORAGE_KEYS.AVALIACOES, (av) => Boolean(av && av.id));
    registrarEscutaArray<any>("notas", STORAGE_KEYS.NOTAS_CONSOLIDADAS, (n) => Boolean(n && (n.id || n.alunoId)), undefined, undefined, (n) => n.id || `${n.alunoId}_${n.disciplinaId}_${n.trimestre}_${n.anoLectivo || 'padrao'}`);
    registrarEscutaArray<any>("notas_estudantes", STORAGE_KEYS.NOTAS, (n) => Boolean(n && (n.id || n.avaliacaoId)), undefined, undefined, (n) => n.id || `${n.avaliacaoId}_${n.alunoId}`);
    registrarEscutaArray<any>(
      "mensagens",
      STORAGE_KEYS.MENSAGENS,
      (m) => Boolean(m && m.id),
      (existing, remote) => {
        const mergedReadMap = { ...(remote?.lidaPorUsuarios || {}), ...(existing?.lidaPorUsuarios || {}) };
        const lidaFinal = Boolean(existing?.lida || remote?.lida || Object.keys(mergedReadMap).length > 0);
        return {
          ...existing,
          ...remote,
          lida: lidaFinal,
          ...(Object.keys(mergedReadMap).length > 0 ? { lidaPorUsuarios: mergedReadMap } : {})
        };
      }
    );
    registrarEscutaArray<any>(
      "solicitacoes_nota",
      STORAGE_KEYS.SOLICITACOES_NOTA,
      (s) => Boolean(s && s.id),
      (existing, remote) => {
        if (existing && (existing.estado === 'Aprovado' || existing.estado === 'Rejeitado') && remote?.estado === 'Pendente') {
          return { ...remote, ...existing };
        }
        return { ...existing, ...remote };
      }
    );

    // Escuta em tempo real de configuração global (Insígnia Nacional + parâmetros)
    const aplicarConfigRemota = async (rawCfg: ConfiguracaoSistema) => {
      const cfgReconstruida = await this.reconstruirConfiguracaoComChunks({ ...rawCfg });
      const localAntes = getCachedLocal<ConfiguracaoSistema | null>(STORAGE_KEYS.CONFIGURACAO_SISTEMA, null);
      const tLocal = localAntes?.atualizadoEm ? Date.parse(String(localAntes.atualizadoEm)) : 0;
      const tRemote = cfgReconstruida.atualizadoEm ? Date.parse(String(cfgReconstruida.atualizadoEm)) : 0;
      if (localAntes && !isNaN(tLocal) && !isNaN(tRemote) && tLocal > tRemote + 500) {
        return;
      }

      const isInsValida = (v?: string) =>
        Boolean(v && v.trim() !== '' && v !== '__idb_media__' && v !== '[CHUNKED]' && !v.startsWith('blob:'));

      const remoteIns = isInsValida(cfgReconstruida.insigniaNacionalUrl) ? cfgReconstruida.insigniaNacionalUrl.trim() : '';
      const localIns = isInsValida(localAntes?.insigniaNacionalUrl)
        ? localAntes!.insigniaNacionalUrl.trim()
        : (
            offlineStorage.obterMidiaEmCache('config', 'global', 'insigniaNacionalUrl') ||
            offlineStorage.obterMidiaEmCache('config', 'sistema', 'insigniaNacionalUrl') ||
            ''
          );

      const insigniaFinal = cfgReconstruida.insigniaExcluidaExplicitamente
        ? ''
        : (remoteIns || localIns || '');

      const mesclada: ConfiguracaoSistema = {
        ...(localAntes || {}),
        ...cfgReconstruida,
        insigniaNacionalUrl: insigniaFinal
      };

      if (insigniaFinal) {
        offlineStorage.definirMidiaEmCache('config', 'global', insigniaFinal, 'insigniaNacionalUrl');
        offlineStorage.definirMidiaEmCache('config', 'sistema', insigniaFinal, 'insigniaNacionalUrl');
        offlineStorage.salvarMidia('config', 'global', insigniaFinal, mesclada.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
        offlineStorage.salvarMidia('config', 'sistema', insigniaFinal, mesclada.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
      }

      const serCfg = JSON.stringify(mesclada);
      if (getCachedRawMarker(STORAGE_KEYS.CONFIGURACAO_SISTEMA) !== serCfg) {
        persistirJsonComFallback(STORAGE_KEYS.CONFIGURACAO_SISTEMA, mesclada, serCfg);
        offlineStorage.gravarChaveNoIndexedDB(STORAGE_KEYS.CONFIGURACAO_SISTEMA, serCfg, mesclada.atualizadoEm).catch(() => {});
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sge_configuracao_sistema_atualizada', { detail: mesclada }));
        }
        this.agendarNotificacaoRemota();
      }
    };
    try {
      const unsubCfg = onSnapshot(doc(firestoreDb, "configuracao_sistema", "global"), async (snap) => {
        if (snap.exists()) {
          await aplicarConfigRemota(snap.data() as ConfiguracaoSistema);
        }
      }, () => {});
      this.unsubRealtime.push(unsubCfg);

      const unsubCfgAlt = onSnapshot(doc(firestoreDb, "system_config", "global"), async (snap) => {
        if (snap.exists()) {
          await aplicarConfigRemota(snap.data() as ConfiguracaoSistema);
        }
      }, () => {});
      this.unsubRealtime.push(unsubCfgAlt);
    } catch {}

    // Escutas secundárias escalonadas em grupos pequenos para nunca saturar o canal HTTP/Firestore no arranque
    if (this.secondaryListenersTimer) {
      clearTimeout(this.secondaryListenersTimer);
      this.secondaryListenersTimer = null;
    }
    for (const t of this.secondaryListenerTimers) {
      clearTimeout(t);
    }
    this.secondaryListenerTimers = [];

    const gruposSecundarios: Array<() => void> = [
      () => {
        registrarEscutaArray<any>("juris", STORAGE_KEYS.JURIS, (j) => Boolean(j && j.id));
        registrarEscutaArray<any>("termos_exame", STORAGE_KEYS.TERMOS_EXAME, (t) => Boolean(t && t.id));
        registrarEscutaArray<any>("solicitacoes_apoio", STORAGE_KEYS.SOLICITACOES_APOIO, (s) => Boolean(s && s.id));
        registrarEscutaArray<any>("horarios", STORAGE_KEYS.HORARIOS, (h) => Boolean(h && h.id));
        registrarEscutaArray<any>("transacoes_financeiras", STORAGE_KEYS.TRANSACOES_FINANCEIRAS, (t) => Boolean(t && t.id));
        registrarEscutaArray<any>("recibos", STORAGE_KEYS.RECIBOS, (r) => Boolean(r && r.id));
        registrarEscutaArray<any>("despesas_escolares", STORAGE_KEYS.DESPESAS_ESCOLARES, (d) => Boolean(d && d.id));
      },
      () => {
        registrarEscutaArray<any>("delegacoes_poderes", STORAGE_KEYS.DELEGACOES_PODERES, (d) => Boolean(d && d.id));
        registrarEscutaArray<any>("acoes_delegadas_logs", STORAGE_KEYS.ACOES_DELEGADAS_LOGS, (l) => Boolean(l && l.id));
        registrarEscutaArray<any>("biblioteca", STORAGE_KEYS.BIBLIOTECA, (b) => Boolean(b && b.id));
        registrarEscutaArray<any>("biblioteca_acessos", STORAGE_KEYS.BIBLIOTECA_ACESSOS, (ba) => Boolean(ba && ba.id));
        registrarEscutaArray<any>("presencas", STORAGE_KEYS.PRESENCAS, (p) => Boolean(p && p.funcionarioId && p.data), undefined, undefined, (p) => p.id || `${p.funcionarioId}_${p.data}`);
        registrarEscutaArray<any>("presencas_alunos", STORAGE_KEYS.PRESENCAS_ALUNOS, (p) => Boolean(p && p.alunoId && p.data), undefined, undefined, (p) => p.id || `${p.alunoId}_${p.data}_${p.tempoLectivo}`);
        registrarEscutaArray<any>("patrimonio", STORAGE_KEYS.PATRIMONIO, (p) => Boolean(p && p.id));
      },
      () => {
        registrarEscutaArray<any>("regras_mac", STORAGE_KEYS.REGRAS_MAC, (r) => Boolean(r && r.id));
        registrarEscutaArray<any>("tipos_avaliacao", STORAGE_KEYS.TIPOS_AVALIACAO, (t) => Boolean(t && t.id));
        registrarEscutaArray<any>("anos_lectivos_configs", STORAGE_KEYS.ANOS_LECTIVOS_CONFIGS, (c) => Boolean(c && c.id));
        registrarEscutaArray<any>("turnos_configs", STORAGE_KEYS.TURNOS_CONFIGS, (t) => Boolean(t && t.id));
        registrarEscutaArray<any>("classes_configs", STORAGE_KEYS.CLASSES_CONFIGS, (c) => Boolean(c && c.id));
        registrarEscutaArray<any>("cursos", STORAGE_KEYS.CURSOS, (c) => Boolean(c && c.id));
        registrarEscutaArray<any>("areas_formacao", STORAGE_KEYS.AREAS_FORMACAO, (a) => Boolean(a && a.id));
      },
      () => {
        registrarEscutaArray<any>("salas_aulas", STORAGE_KEYS.SALAS_AULAS, (s) => Boolean(s && s.id));
        registrarEscutaArray<any>(
          "alteracoes_notas_direcao",
          STORAGE_KEYS.ALTERACOES_NOTAS_DIRECAO,
          (r) => Boolean(r && r.id),
          (existing, remote) => ({
            ...existing,
            ...remote,
            lidoPeloProfessor: Boolean(existing?.lidoPeloProfessor || remote?.lidoPeloProfessor)
          })
        );
        registrarEscutaArray<any>("relatorios_acontecimentos", STORAGE_KEYS.RELATORIOS_ACONTECIMENTOS, (r) => Boolean(r && r.id));
        registrarEscutaArray<any>("coordenacoes", STORAGE_KEYS.COORDENACOES, (c) => Boolean(c && c.id));
        registrarEscutaArray<any>("tipos_coordenacao", STORAGE_KEYS.TIPOS_COORDENACAO, (t) => Boolean(t && t.id));
        registrarEscutaArray<any>("relatorios_pedagogicos", STORAGE_KEYS.RELATORIOS_PEDAGOGICOS, (r) => Boolean(r && r.id));
        registrarEscutaArray<any>("planos_atividades", STORAGE_KEYS.PLANOS_ATIVIDADES, (a) => Boolean(a && a.id));
      },
      () => {
        registrarEscutaArray<any>("horarios_provas", STORAGE_KEYS.HORARIOS_PROVAS, (h) => Boolean(h && h.id));
        registrarEscutaArray<any>("mapas_fiscalizacao", STORAGE_KEYS.MAPAS_FISCALIZACAO, (m) => Boolean(m && m.id));
        registrarEscutaArray<any>("atas_provas", STORAGE_KEYS.ATAS_PROVAS, (a) => Boolean(a && a.id));
        registrarEscutaArray<any>("mapas_ferias", STORAGE_KEYS.MAPAS_FERIAS, (f) => Boolean(f && f.id));
        registrarEscutaArray<any>("estoque_limpeza", STORAGE_KEYS.ESTOQUE_LIMPEZA, (m) => Boolean(m && m.id));
        registrarEscutaArray<any>("movimentos_estoque_limpeza", STORAGE_KEYS.MOVIMENTOS_LIMPEZA, (mv) => Boolean(mv && mv.id));
        registrarEscutaArray<any>("consultas_admissao", STORAGE_KEYS.CONSULTAS_ADMISSAO, (c) => Boolean(c && c.id));
        registrarEscutaArray<any>("registo_salarios", STORAGE_KEYS.REGISTOS_SALARIOS, (s) => Boolean(s && s.id));
        registrarEscutaArray<any>("comissoes_trabalho", STORAGE_KEYS.COMISSOES_TRABALHO, (c) => Boolean(c && c.id));
        registrarEscutaArray<any>("reunioes_comissoes", STORAGE_KEYS.REUNIOES_COMISSOES, (r) => Boolean(r && r.id));
        registrarEscutaArray<any>("visitas_supervisao", STORAGE_KEYS.VISITAS_SUPERVISAO, (v) => Boolean(v && v.id));
        registrarEscutaArray<any>("fichas_avaliacao_desempenho", STORAGE_KEYS.FICHAS_AVALIACAO_DESEMPENHO, (f) => Boolean(f && f.id));
        registrarEscutaArray<any>("regras_juri", STORAGE_KEYS.REGRAS_JURI_PERSONALIZADAS, (r) => Boolean(r && r.id));
        registrarEscutaArray<any>("relatorios_encerramento", STORAGE_KEYS.RELATORIOS_ENCERRAMENTO_ANO, (r) => Boolean(r && r.id));
      },
      () => {
        registrarEscutaMapa("configuracoes_financeiras", STORAGE_KEYS.CONFIGURACOES_FINANCEIRAS, (docId, d) => d.escolaId || docId);
        registrarEscutaMapa("historico_completo", STORAGE_KEYS.HISTORICO_COMPLETO, (docId, d) => d.alunoId || docId);
        registrarEscutaMapa("configuracoes_passes", STORAGE_KEYS.CONFIGURACOES_PASSES, (docId, d) => d.escolaId || docId);
        registrarEscutaMapa("configuracoes_documentos", STORAGE_KEYS.CONFIGURACOES_DOCUMENTOS, (docId, d) => (d.escolaId && d.tipoDocumento) ? `${d.escolaId}_${d.tipoDocumento}` : docId);
        registrarEscutaMapa("delegacoes_cobranca", STORAGE_KEYS.DELEGACOES_COBRANCA, (docId, d) => d.escolaId || docId, (d) => d.lista || d);
        registrarEscutaMapa("financas_pessoais", STORAGE_KEYS.FINANCAS_PESSOAIS, (docId, d) => d.userId || docId);
      }
    ];

    gruposSecundarios.forEach((registrarGrupo, idx) => {
      const tentarRegistrarGrupo = (tentativa: number) => {
        if (!this.escutasAtivas || !this.canUseFirestore() || !firestoreDb) return;
        // Se ainda houver itens graváveis na fila offline, aguardar alguns segundos para não disputar Long Polling com o envio
        const pendentesReais = offlineStorage.obterPendencias().filter(
          (p) => !String(p.ultimoErro || '').toLowerCase().includes('permission-denied')
        );
        if (pendentesReais.length > 0 && tentativa < 8) {
          const tRetry = setTimeout(() => tentarRegistrarGrupo(tentativa + 1), 2000);
          this.secondaryListenerTimers.push(tRetry);
          return;
        }
        registrarGrupo();
      };
      const t = setTimeout(() => tentarRegistrarGrupo(0), 2400 + idx * 850);
      this.secondaryListenerTimers.push(t);
    });
  }

  /**
   * Buscar TODOS os candidatos correspondentes no Firebase (online) e dispositivo (offline),
   * respeitando prioridade estrita: Admin -> ID -> BI normalizado -> Email -> Nome exato.
   * Nunca funde nem descarta utilizadores com BI diferente ou escolas diferentes.
   */
  public async buscarCandidatosPerfilUsuario(
    identificador: string,
    escolaPreferidaId?: string
  ): Promise<{ candidatos: Funcionario[]; matchTipo: 'admin' | 'id' | 'bi' | 'email' | 'nome' | 'nenhum' }> {
    const termo = (identificador || '').trim().toLowerCase();
    if (!termo) return { candidatos: [], matchTipo: 'nenhum' };

    const locaisBase = getCachedLocal<Funcionario[]>(STORAGE_KEYS.FUNCIONARIOS, []);
    const buscaLocal = filtrarCandidatosLogin(identificador, Array.isArray(locaisBase) ? locaisBase : [], escolaPreferidaId);

    if (!this.canUseFirestore() || !firestoreDb) {
      return buscaLocal;
    }

    const isAdminKeyword =
      termo === 'admin' ||
      termo === 'admin.geral' ||
      termo === 'admingeral' ||
      termo === 'superadmin' ||
      termo === 'administrador';
    const firestoreTimeoutMs = buscaLocal.candidatos.length > 0 ? 4000 : 6000;
    const remotos: Funcionario[] = [];
    const mapDocFunc = (d: any): Funcionario | null => {
      if (!d || (typeof d.exists === 'function' && !d.exists())) return null;
      const data = typeof d.data === 'function' ? d.data() : d;
      if (!data || typeof data !== 'object') return null;
      return { ...(data as Funcionario), id: (data as any).id || d.id };
    };

    try {
      const funcsRef = collection(firestoreDb, "funcionarios");
      const usersRef = collection(firestoreDb, "users");

      if (isAdminKeyword) {
        const adminRes = await withTimeout(
          Promise.all([
            getDocs(query(funcsRef, where("role", "==", "AdminGeral"))).catch(() => null),
            getDocs(query(usersRef, where("role", "==", "AdminGeral"))).catch(() => null)
          ]),
          firestoreTimeoutMs
        );
        if (adminRes !== FIRESTORE_TIMEOUT_TOKEN) {
          const [snapAdmin, snapAdminUsers] = adminRes;
          if (snapAdmin && !snapAdmin.empty) {
            snapAdmin.docs.forEach((d: any) => { const m = mapDocFunc(d); if (m) remotos.push(m); });
          }
          if (snapAdminUsers && !snapAdminUsers.empty) {
            snapAdminUsers.docs.forEach((d: any) => { const m = mapDocFunc(d); if (m) remotos.push(m); });
          }
        }
      } else {
        const biUpper = identificador.trim().toUpperCase();
        const biNorm = normalizarDocumentoBI(identificador);
        const idTrim = identificador.trim();
        const parallelQueries: Array<Promise<any>> = [
          getDocs(query(funcsRef, where("email", "==", termo), limit(10))).catch(() => null),
          getDocs(query(funcsRef, where("numeroBI", "==", biUpper), limit(10))).catch(() => null),
          getDoc(doc(firestoreDb, "funcionarios", idTrim)).catch(() => null),
          getDocs(query(usersRef, where("email", "==", termo), limit(10))).catch(() => null),
          getDoc(doc(firestoreDb, "users", idTrim)).catch(() => null)
        ];
        if (biNorm && biNorm !== biUpper) {
          parallelQueries.push(getDocs(query(funcsRef, where("numeroBI", "==", biNorm), limit(10))).catch(() => null));
          parallelQueries.push(getDocs(query(usersRef, where("numeroBI", "==", biNorm), limit(10))).catch(() => null));
        }

        const parallelRes = await withTimeout(Promise.all(parallelQueries), firestoreTimeoutMs);

        if (parallelRes !== FIRESTORE_TIMEOUT_TOKEN) {
          const [snapEmail, snapBI, docDirect, snapUsersEmail, docUserDirect, snapBINorm, snapUsersBINorm] = parallelRes;
          const coletarSnap = (s: any) => {
            if (!s) return;
            if (Array.isArray(s.docs) && !s.empty) {
              s.docs.forEach((d: any) => { const m = mapDocFunc(d); if (m) remotos.push(m); });
            } else if (typeof s.exists === 'function' && s.exists()) {
              const m = mapDocFunc(s);
              if (m) remotos.push(m);
            }
          };
          coletarSnap(snapEmail);
          coletarSnap(snapBI);
          coletarSnap(docDirect);
          coletarSnap(snapUsersEmail);
          coletarSnap(docUserDirect);
          coletarSnap(snapBINorm);
          coletarSnap(snapUsersBINorm);
        }

        // Se ainda não encontrou candidatos por consultas indexadas (ex: BI com espaços/hífens, nome ou email em caixa diferente), varrer ambas as coleções
        const prelim = filtrarCandidatosLogin(
          identificador,
          [...remotos, ...(Array.isArray(locaisBase) ? locaisBase : [])],
          escolaPreferidaId
        );
        if (prelim.candidatos.length === 0) {
          const fullRes = await withTimeout(
            Promise.all([
              getDocs(funcsRef).catch(() => null),
              getDocs(usersRef).catch(() => null)
            ]),
            5500
          );
          if (fullRes !== FIRESTORE_TIMEOUT_TOKEN) {
            const [snapAllFuncs, snapAllUsers] = fullRes;
            if (snapAllFuncs && !snapAllFuncs.empty) {
              snapAllFuncs.docs.forEach((d: any) => { const m = mapDocFunc(d); if (m) remotos.push(m); });
            }
            if (snapAllUsers && !snapAllUsers.empty) {
              snapAllUsers.docs.forEach((d: any) => { const m = mapDocFunc(d); if (m) remotos.push(m); });
            }
          }
        }
      }
    } catch (err) {
      this.registrarErroPermissao(err);
      console.warn('[SGE Firebase Sync] Falha ao consultar perfis no Firestore, recorrendo ao dispositivo:', err);
    }

    // Atualizar localmente todos os perfis remotos com correspondência segura (por ID, sem sobrescrever outro BI)
    const filtradosRemotos = filtrarCandidatosLogin(identificador, remotos, escolaPreferidaId);
    for (const r of filtradosRemotos.candidatos) {
      this.atualizarUsuarioNoDispositivo(r);
    }

    // Combinar remotos + locais garantindo unicidade por ID (remoto mais recente prevalece se mesmo ID e sem conflito de BI)
    const combinado = [...(Array.isArray(locaisBase) ? locaisBase : []), ...remotos];
    return filtrarCandidatosLogin(identificador, combinado, escolaPreferidaId);
  }

  /**
   * Buscar perfil do usuário no Firebase (online) ou do dispositivo (offline).
   */
  public async buscarPerfilUsuario(identificador: string, escolaPreferidaId?: string): Promise<Funcionario | null> {
    const res = await this.buscarCandidatosPerfilUsuario(identificador, escolaPreferidaId);
    return res.candidatos[0] || null;
  }

  public buscarPerfilNoDispositivo(termo: string, escolaPreferidaId?: string): Funcionario | null {
    try {
      if (typeof window === 'undefined') return null;
      const funcs = getCachedLocal<Funcionario[]>(STORAGE_KEYS.FUNCIONARIOS, []);
      if (!Array.isArray(funcs)) return null;
      return filtrarCandidatosLogin(termo, funcs, escolaPreferidaId).candidatos[0] || null;
    } catch {
      return null;
    }
  }

  /**
   * Salva o perfil no dispositivo e diretamente no Firebase Firestore.
   */
  public async salvarPerfilUsuario(funcionario: Funcionario): Promise<boolean> {
    this.atualizarUsuarioNoDispositivo(funcionario);
    const ok = await this.gravarDocumentoDireto(
      "funcionarios",
      funcionario.id,
      funcionario,
      ["users"],
      `Perfil de ${funcionario.nomeCompleto}`
    );
    offlineStorage.registarMutacao(
      'Utilizador',
      'ATUALIZAR',
      ok
        ? `Perfil de ${funcionario.nomeCompleto} salvo diretamente no Firebase e no dispositivo.`
        : `Perfil de ${funcionario.nomeCompleto} salvo no dispositivo (fila offline ativa).`,
      funcionario.nomeCompleto
    );
    return true;
  }

  public atualizarUsuarioNoDispositivo(user: Funcionario) {
    try {
      if (typeof window === 'undefined') return;
      const funcs = getCachedLocal<Funcionario[]>(STORAGE_KEYS.FUNCIONARIOS, []);
      const userIdTrim = (user.id || '').trim();
      const userBiNorm = normalizarDocumentoBI(user.numeroBI);
      const userEmailNorm = normalizarEmailIdentidade(user.email);

      // Correspondência estrita:
      // 1) Sempre priorizar o ID exato (sem conflito de BI diferente)
      let idx = userIdTrim ? funcs.findIndex(f => (f.id || '').trim() === userIdTrim && !temConflitoBI(f, user)) : -1;
      // 2) Se não existir pelo ID, só reaproveitar registo se o BI for IDÊNTICO (mesma pessoa física) ou se não houver ID e e-mail+escola coincidirem sem conflito de BI
      if (idx < 0 && userBiNorm) {
        idx = funcs.findIndex(f => {
          const fBi = normalizarDocumentoBI(f.numeroBI);
          return fBi && fBi === userBiNorm && !temConflitoEscola(f.escolaId, user.escolaId);
        });
      }
      if (idx < 0 && !userIdTrim && userEmailNorm) {
        idx = funcs.findIndex(f =>
          normalizarEmailIdentidade(f.email) === userEmailNorm &&
          !temConflitoBI(f, user) &&
          !temConflitoEscola(f.escolaId, user.escolaId)
        );
      }

      const fotoResolvida =
        user.fotoUrl === '__idb_media__'
          ? (offlineStorage.obterMidiaEmCache('funcionario', user.id) || '')
          : (user.fotoUrl !== undefined ? user.fotoUrl : (idx >= 0 ? (funcs[idx].fotoUrl || '') : ''));

      const mergedFunc: Funcionario = idx >= 0
        ? {
            ...funcs[idx],
            ...user,
            id: funcs[idx].id || user.id,
            escolaId: (user.escolaId && user.escolaId !== 'todas') ? user.escolaId : (funcs[idx].escolaId || user.escolaId),
            password: user.password || funcs[idx].password || '',
            fotoUrl: fotoResolvida
          }
        : { ...user, fotoUrl: fotoResolvida };

      if (idx >= 0) {
        funcs[idx] = mergedFunc;
      } else {
        funcs.push(mergedFunc);
      }

      if (fotoResolvida && !fotoResolvida.startsWith('blob:') && fotoResolvida !== '__idb_media__') {
        offlineStorage.definirMidiaEmCache('funcionario', mergedFunc.id, fotoResolvida);
        offlineStorage.salvarMidia('funcionario', mergedFunc.id, fotoResolvida, mergedFunc.atualizadoEm);
      }

      const slimmedFuncs = funcs.map((item) => {
        if (item?.id && typeof item.fotoUrl === 'string' && item.fotoUrl.length > 2048 && item.fotoUrl !== '__idb_media__') {
          offlineStorage.definirMidiaEmCache('funcionario', item.id, item.fotoUrl);
          return { ...item, fotoUrl: '__idb_media__' };
        }
        return item;
      });
      const serializedFuncs = JSON.stringify(slimmedFuncs);
      persistirJsonComFallback(STORAGE_KEYS.FUNCIONARIOS, slimmedFuncs, serializedFuncs);
      offlineStorage.gravarChaveNoIndexedDB(STORAGE_KEYS.FUNCIONARIOS, JSON.stringify(funcs));
      offlineStorage.salvarFuncionarioNoIndexedDB(mergedFunc);

      const curRaw = localStorage.getItem('sge_current_user') || localStorage.getItem('sge_user');
      if (curRaw) {
        try {
          const cur = JSON.parse(curRaw);
          if (cur.id === user.id || (cur.email && user.email && cur.email.toLowerCase() === user.email.toLowerCase())) {
            const mergedCur = { ...cur, ...mergedFunc };
            const slimCur = mergedCur.fotoUrl && mergedCur.fotoUrl.length > 2048
              ? { ...mergedCur, fotoUrl: '__idb_media__' }
              : mergedCur;
            try {
              localStorage.setItem('sge_user', JSON.stringify(slimCur));
              localStorage.setItem('sge_current_user', JSON.stringify(slimCur));
            } catch {}
            invalidateLocalCache('sge_current_user');
            invalidateLocalCache('sge_user');
            offlineStorage.gravarChaveNoIndexedDB('sge_current_user', JSON.stringify(mergedCur));
          }
        } catch {}
      }
    } catch (e) {
      console.warn('[SGE Firebase Sync] Erro ao gravar utilizador no dispositivo:', e);
    }
  }

  private async reconstruirConfiguracaoComChunks(configFromFirebase: ConfiguracaoSistema): Promise<ConfiguracaoSistema> {
    if (configFromFirebase.insigniaChunksCount && configFromFirebase.insigniaChunksCount > 0 && firestoreDb) {
      try {
        const chunkPromises = Array.from({ length: configFromFirebase.insigniaChunksCount }, (_, i) =>
          getDoc(doc(firestoreDb!, "configuracao_sistema", `insignia_chunk_${i}`))
        );
        const chunkSnaps = await Promise.all(chunkPromises);
        const chunks = chunkSnaps.map(cSnap => (cSnap.exists() ? (cSnap.data().chunk || '') : ''));
        if (chunks.every(Boolean)) {
          configFromFirebase.insigniaNacionalUrl = chunks.join('');
        }
      } catch (chunkErr) {
        console.warn('[SGE Firebase Sync] Falha ao reconstruir chunks da insígnia:', chunkErr);
      }
    }

    if (configFromFirebase.insigniaNacionalUrl === '[CHUNKED]' || configFromFirebase.insigniaNacionalUrl === '__idb_media__') {
      let restored = '';
      try {
        const parsed = getCachedLocal<any>(STORAGE_KEYS.CONFIGURACAO_SISTEMA, null);
        if (parsed?.insigniaNacionalUrl && parsed.insigniaNacionalUrl !== '[CHUNKED]' && parsed.insigniaNacionalUrl !== '__idb_media__') {
          restored = parsed.insigniaNacionalUrl;
        }
      } catch {}
      if (!restored) {
        restored = await offlineStorage.obterMidia('config', 'global', 'insigniaNacionalUrl');
      }
      configFromFirebase.insigniaNacionalUrl = restored || '';
    }
    return configFromFirebase;
  }

  public async buscarConfiguracaoSistema(): Promise<ConfiguracaoSistema | null> {
    const lerLocalConfig = (): ConfiguracaoSistema | null => {
      try {
        if (typeof window === 'undefined') return null;
        const cfg = getCachedLocal<ConfiguracaoSistema | null>(STORAGE_KEYS.CONFIGURACAO_SISTEMA, null);
        if (cfg && (!cfg.insigniaNacionalUrl || cfg.insigniaNacionalUrl === '__idb_media__' || cfg.insigniaNacionalUrl === '[CHUNKED]')) {
          const cachedIns = offlineStorage.obterMidiaEmCache('config', 'global', 'insigniaNacionalUrl');
          if (cachedIns) cfg.insigniaNacionalUrl = cachedIns;
        }
        return cfg;
      } catch {
        return null;
      }
    };

    if (typeof window !== 'undefined' && Date.now() - this.lastConfigFetchTs < 30000) {
      const cached = lerLocalConfig();
      if (cached) return cached;
    }

    if (this.configFetchPromise) {
      return this.configFetchPromise;
    }

    this.configFetchPromise = (async () => {
      const localAntes = lerLocalConfig();
      if (this.canUseFirestore() && firestoreDb) {
        try {
          const cfgSnaps = await withTimeout(
            Promise.all([
              getDoc(doc(firestoreDb, "configuracao_sistema", "global")).catch(() => null),
              getDoc(doc(firestoreDb, "system_config", "global")).catch(() => null)
            ]),
            7000
          );

          if (cfgSnaps !== FIRESTORE_TIMEOUT_TOKEN) {
            const [docSnap, docSnapAlt] = cfgSnaps;
            let configFromFirebase: ConfiguracaoSistema | null = null;
            if (docSnap && docSnap.exists()) {
              configFromFirebase = docSnap.data() as ConfiguracaoSistema;
            } else if (docSnapAlt && docSnapAlt.exists()) {
              configFromFirebase = docSnapAlt.data() as ConfiguracaoSistema;
            }

            if (configFromFirebase) {
              configFromFirebase = await this.reconstruirConfiguracaoComChunks(configFromFirebase);
              const tLocal = localAntes?.atualizadoEm ? Date.parse(String(localAntes.atualizadoEm)) : 0;
              const tRemote = configFromFirebase.atualizadoEm ? Date.parse(String(configFromFirebase.atualizadoEm)) : 0;
              const localIns = localAntes?.insigniaNacionalUrl && localAntes.insigniaNacionalUrl !== '__idb_media__' && localAntes.insigniaNacionalUrl !== '[CHUNKED]'
                ? localAntes.insigniaNacionalUrl
                : (
                    offlineStorage.obterMidiaEmCache('config', 'global', 'insigniaNacionalUrl') ||
                    offlineStorage.obterMidiaEmCache('config', 'sistema', 'insigniaNacionalUrl') ||
                    ''
                  );
              const remoteIns = configFromFirebase.insigniaNacionalUrl && configFromFirebase.insigniaNacionalUrl !== '__idb_media__' && configFromFirebase.insigniaNacionalUrl !== '[CHUNKED]'
                ? configFromFirebase.insigniaNacionalUrl
                : '';

              if (localAntes && !isNaN(tLocal) && !isNaN(tRemote) && tLocal > tRemote + 500) {
                // Local é mais recente: preservar local e enviar ao Firestore em segundo plano
                this.gravarConfiguracaoNoFirestore(localAntes).catch(() => {});
                return localAntes;
              }

              const mesclada: ConfiguracaoSistema = {
                ...(localAntes || {}),
                ...configFromFirebase,
                insigniaNacionalUrl: configFromFirebase.insigniaExcluidaExplicitamente ? '' : (remoteIns || localIns || '')
              };
              if (mesclada.insigniaNacionalUrl) {
                offlineStorage.definirMidiaEmCache('config', 'global', mesclada.insigniaNacionalUrl, 'insigniaNacionalUrl');
                offlineStorage.definirMidiaEmCache('config', 'sistema', mesclada.insigniaNacionalUrl, 'insigniaNacionalUrl');
                offlineStorage.salvarMidia('config', 'global', mesclada.insigniaNacionalUrl, mesclada.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
                offlineStorage.salvarMidia('config', 'sistema', mesclada.insigniaNacionalUrl, mesclada.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
              }
              this.lastConfigFetchTs = Date.now();
              if (typeof window !== 'undefined') {
                const serCfg = JSON.stringify(mesclada);
                if (getCachedRawMarker(STORAGE_KEYS.CONFIGURACAO_SISTEMA) !== serCfg) {
                  persistirJsonComFallback(STORAGE_KEYS.CONFIGURACAO_SISTEMA, mesclada, serCfg);
                  offlineStorage.gravarChaveNoIndexedDB(STORAGE_KEYS.CONFIGURACAO_SISTEMA, serCfg, mesclada.atualizadoEm).catch(() => {});
                  window.dispatchEvent(new CustomEvent('sge_configuracao_sistema_atualizada', { detail: mesclada }));
                }
              }
              return mesclada;
            }
          }
        } catch (err) {
          console.warn('[SGE Firebase Sync] Falha ao carregar configuração do Firestore:', err);
        }
      }

      return localAntes;
    })();

    try {
      return await this.configFetchPromise;
    } finally {
      this.configFetchPromise = null;
    }
  }

  public async gravarConfiguracaoNoFirestore(config: ConfiguracaoSistema): Promise<boolean> {
    let insigniaFinal = config.insigniaNacionalUrl || '';
    if (insigniaFinal === '__idb_media__' || insigniaFinal === '[CHUNKED]') {
      insigniaFinal =
        (await offlineStorage.obterMidia('config', 'global', 'insigniaNacionalUrl')) ||
        (await offlineStorage.obterMidia('config', 'sistema', 'insigniaNacionalUrl')) ||
        '';
    }
    if (insigniaFinal) {
      offlineStorage.definirMidiaEmCache('config', 'global', insigniaFinal, 'insigniaNacionalUrl');
      offlineStorage.definirMidiaEmCache('config', 'sistema', insigniaFinal, 'insigniaNacionalUrl');
      await offlineStorage.salvarMidia('config', 'global', insigniaFinal, config.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
      await offlineStorage.salvarMidia('config', 'sistema', insigniaFinal, config.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
    }

    const cfgPersistida: ConfiguracaoSistema = {
      ...config,
      insigniaNacionalUrl: insigniaFinal
    };

    if (!this.canUseFirestore() || !firestoreDb) {
      offlineStorage.adicionarPendencia('configuracao_sistema', 'ATUALIZAR', 'Configuração Global do Sistema', cfgPersistida, 'global', ['system_config']);
      this.queueMutationSeq++;
      this.agendarProcessamentoPendencias(true);
      return false;
    }

    try {
      if (insigniaFinal && insigniaFinal.length > 40000 && (insigniaFinal.startsWith('data:') || insigniaFinal.includes(';base64,'))) {
        try {
          const comprimida = await comprimirImagemBase64(insigniaFinal, 360, 0.78);
          if (comprimida && comprimida.length < insigniaFinal.length) {
            insigniaFinal = comprimida;
            cfgPersistida.insigniaNacionalUrl = comprimida;
            cfgPersistida.insigniaOtimizada = true;
            offlineStorage.definirMidiaEmCache('config', 'global', comprimida, 'insigniaNacionalUrl');
            await offlineStorage.salvarMidia('config', 'global', comprimida, cfgPersistida.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
            if (typeof window !== 'undefined') {
              const ser = JSON.stringify(cfgPersistida);
              persistirJsonComFallback(STORAGE_KEYS.CONFIGURACAO_SISTEMA, cfgPersistida, ser);
              offlineStorage.gravarChaveNoIndexedDB(STORAGE_KEYS.CONFIGURACAO_SISTEMA, ser, cfgPersistida.atualizadoEm).catch(() => {});
            }
          }
        } catch {}
      }

      const CHUNK_SIZE = 240000;
      let chunksCount = 0;
      let payloadInsignia = insigniaFinal;

      if (insigniaFinal && insigniaFinal.length > 350000) {
        chunksCount = Math.ceil(insigniaFinal.length / CHUNK_SIZE);
        await Promise.all(
          Array.from({ length: chunksCount }, (_, i) => {
            const chunkStr = insigniaFinal.substring(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
            return setDoc(doc(firestoreDb!, "configuracao_sistema", `insignia_chunk_${i}`), { chunk: chunkStr, index: i, total: chunksCount });
          })
        );
        payloadInsignia = "[CHUNKED]";
      }

      const payload: Record<string, any> = sanitizarParaFirestore({
        ...cfgPersistida,
        id: 'global',
        nomeSistema: String(cfgPersistida.nomeSistema || 'SKOLA360').slice(0, 150),
        subtituloSistema: String(cfgPersistida.subtituloSistema || '').slice(0, 250),
        ministerioNome: String(cfgPersistida.ministerioNome || '').slice(0, 250),
        pais: String(cfgPersistida.pais || 'República de Angola').slice(0, 100),
        modoProducao: !!cfgPersistida.modoProducao,
        sincronizacaoFirebaseAtiva: true,
        insigniaNacionalUrl: payloadInsignia,
        insigniaChunksCount: chunksCount,
        modoAuditoriaForense: !!cfgPersistida.modoAuditoriaForense,
        validarBIComAlgoritmoNacional: !!cfgPersistida.validarBIComAlgoritmoNacional,
        permitirAutoRegistoEscolas: !!cfgPersistida.permitirAutoRegistoEscolas,
        bloqueioPorFalhasLogin: !!cfgPersistida.bloqueioPorFalhasLogin,
        criadoPorAdminEmail: String(cfgPersistida.criadoPorAdminEmail || '').slice(0, 150),
        dataInicializacao: String(cfgPersistida.dataInicializacao || '').slice(0, 80),
        atualizadoEm: cfgPersistida.atualizadoEm || new Date().toISOString()
      });

      const writeRes = await withTimeout(
        Promise.allSettled([
          setDoc(doc(firestoreDb, "configuracao_sistema", "global"), payload, { merge: true }),
          setDoc(doc(firestoreDb, "system_config", "global"), payload, { merge: true })
        ]),
        6500
      );
      if (writeRes === FIRESTORE_TIMEOUT_TOKEN || writeRes[0].status !== 'fulfilled') {
        offlineStorage.adicionarPendencia('configuracao_sistema', 'ATUALIZAR', 'Configuração Global do Sistema', cfgPersistida, 'global', ['system_config']);
        this.queueMutationSeq++;
        this.agendarProcessamentoPendencias(true);
        return false;
      }
      offlineStorage.removerPendenciaPorDocumento('configuracao_sistema', 'global');

      return true;
    } catch (e) {
      console.warn('[SGE Firebase Sync] Erro ao gravar configuração no Firestore:', e);
      offlineStorage.adicionarPendencia('configuracao_sistema', 'ATUALIZAR', 'Configuração Global do Sistema', cfgPersistida, 'global', ['system_config']);
      this.queueMutationSeq++;
      this.agendarProcessamentoPendencias(true);
      return false;
    }
  }

  public async salvarConfiguracaoSistema(config: ConfiguracaoSistema): Promise<boolean> {
    const cfgAtualizada = { ...config, atualizadoEm: bumpIsoTimestamp(config.atualizadoEm) };
    if (cfgAtualizada.insigniaNacionalUrl && cfgAtualizada.insigniaNacionalUrl !== '__idb_media__' && cfgAtualizada.insigniaNacionalUrl !== '[CHUNKED]') {
      offlineStorage.definirMidiaEmCache('config', 'global', cfgAtualizada.insigniaNacionalUrl, 'insigniaNacionalUrl');
      offlineStorage.definirMidiaEmCache('config', 'sistema', cfgAtualizada.insigniaNacionalUrl, 'insigniaNacionalUrl');
      offlineStorage.salvarMidia('config', 'global', cfgAtualizada.insigniaNacionalUrl, cfgAtualizada.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
      offlineStorage.salvarMidia('config', 'sistema', cfgAtualizada.insigniaNacionalUrl, cfgAtualizada.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
    } else if (cfgAtualizada.insigniaNacionalUrl === '') {
      offlineStorage.salvarMidia('config', 'global', '', cfgAtualizada.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
      offlineStorage.salvarMidia('config', 'sistema', '', cfgAtualizada.atualizadoEm, 'insigniaNacionalUrl').catch(() => {});
    }
    if (typeof window !== 'undefined') {
      const ser = JSON.stringify(cfgAtualizada);
      persistirJsonComFallback(STORAGE_KEYS.CONFIGURACAO_SISTEMA, cfgAtualizada, ser);
      offlineStorage.gravarChaveNoIndexedDB(STORAGE_KEYS.CONFIGURACAO_SISTEMA, ser, cfgAtualizada.atualizadoEm).catch(() => {});
    }
    this.lastConfigFetchTs = Date.now();
    await this.gravarConfiguracaoNoFirestore(cfgAtualizada);
    return true;
  }

  /**
   * Helper genérico para descarregar e reconciliar bidirecionalmente uma coleção tipo Array no Firebase
   */
  private async puxarColecaoArray<T extends Record<string, any>>(
    colecao: string,
    storageKey: string,
    options?: {
      filterValid?: (item: T) => boolean;
      preserveFieldFn?: (local: T | undefined, remote: T) => T;
      getIdFn?: (item: T) => string;
      uploadLocalIfRemoteEmpty?: boolean;
      extraColecoes?: string[];
      timeoutMs?: number;
    }
  ): Promise<T[]> {
    if (!firestoreDb || !this.canUseFirestore()) {
      return getCachedLocal<T[]>(storageKey, []);
    }
    const snapRes = await withTimeout(getDocs(collection(firestoreDb, colecao)), options?.timeoutMs ?? 6500).catch((err) => {
      this.registrarErroPermissao(err);
      return FIRESTORE_TIMEOUT_TOKEN;
    });
    if (snapRes === FIRESTORE_TIMEOUT_TOKEN) {
      return getCachedLocal<T[]>(storageKey, []);
    }
    const snap = snapRes;
    const remotos: T[] = [];
    snap.forEach(d => {
      const data = d.data() as T;
      if (data) {
        remotos.push({ ...data, id: data.id || d.id });
      }
    });

    const getId = options?.getIdFn || ((i: T) => i.id);
    const deveSubirLocais = options?.uploadLocalIfRemoteEmpty !== false;
    const jaSincronizouAntes = localStorage.getItem(`sge_remote_synced_${colecao}`) === 'true';

    if (remotos.length > 0 || (!snap.metadata.fromCache && jaSincronizouAntes)) {
      let itensParaSubir: T[] = [];
      const aplicados = this.aplicarSnapshotArray(
        storageKey,
        colecao,
        remotos,
        snap.metadata.fromCache,
        options?.filterValid,
        options?.preserveFieldFn,
        getId,
        (lista) => {
          itensParaSubir = lista;
        }
      );
      if (deveSubirLocais && itensParaSubir.length > 0 && !snap.metadata.fromCache) {
        const lote = itensParaSubir
          .map(v => ({ id: getId(v), dados: v }))
          .filter(entry => Boolean(entry.id));
        if (lote.length > 0) {
          await this.gravarLoteDireto(colecao, lote, options?.extraColecoes, { preserveTimestamps: true });
        }
      }
      return aplicados;
    } else if (deveSubirLocais) {
      const locais = getCachedLocal<T[]>(storageKey, []);
      const pendentesDel = new Set(
        offlineStorage.obterPendencias()
          .filter(p => (p.entidade || '').toLowerCase() === colecao.toLowerCase() && p.acao === 'ELIMINAR')
          .map(p => p.docId || p.dados?.id)
          .filter(Boolean)
      );
      const validos = (options?.filterValid ? locais.filter(options.filterValid) : locais).filter(
        v => !pendentesDel.has(getId(v))
      );
      if (validos.length > 0 && !snap.metadata.fromCache) {
        const lote = validos
          .map(v => ({ id: getId(v), dados: v }))
          .filter(entry => Boolean(entry.id));
        if (lote.length > 0) {
          const pushedOk = await this.gravarLoteDireto(colecao, lote, options?.extraColecoes, { preserveTimestamps: true });
          if (pushedOk) {
            try {
              localStorage.setItem(`sge_remote_synced_${colecao}`, 'true');
            } catch {}
          }
        }
        return validos;
      }
    }
    return getCachedLocal<T[]>(storageKey, []);
  }

  /**
   * Helper genérico para descarregar e reconciliar bidirecionalmente coleções tipo Record<string, any> (Map por chave)
   */
  private async puxarColecaoMapa(
    colecao: string,
    storageKey: string,
    docToKeyFn?: (docId: string, data: any) => string,
    unwrapFn?: (data: any) => any,
    wrapForUploadFn?: (k: string, val: any) => Record<string, any>
  ): Promise<void> {
    if (!firestoreDb || !this.canUseFirestore()) return;
    const snapRes = await withTimeout(getDocs(collection(firestoreDb, colecao)), 6500).catch((err) => {
      this.registrarErroPermissao(err);
      return FIRESTORE_TIMEOUT_TOKEN;
    });
    if (snapRes === FIRESTORE_TIMEOUT_TOKEN) return;
    const snap = snapRes;
    const localMap = { ...getCachedLocal<Record<string, any>>(storageKey, {}) };
    const pendentes = offlineStorage.obterPendencias().filter(p => (p.entidade || '').toLowerCase() === colecao.toLowerCase());
    const pendingMap = new Map(pendentes.map(p => [p.docId || p.dados?.id, p]));
    const jaSincronizouAntes = localStorage.getItem(`sge_remote_synced_${colecao}`) === 'true';
    const previouslySyncedKeys = new Set(safeParseJson<string[]>(localStorage.getItem(`sge_synced_map_keys_${colecao}`), []));
    const remoteKeys = new Set<string>();
    const missingButUnsynced: Array<[string, any]> = [];

    snap.forEach(d => {
      const rawData = d.data();
      const mapKey = docToKeyFn ? docToKeyFn(d.id, rawData) : d.id;
      remoteKeys.add(mapKey);
      const pend = pendingMap.get(d.id) || pendingMap.get(mapKey);
      if (pend) {
        if (pend.acao === 'ELIMINAR') {
          delete localMap[mapKey];
        }
        return; // preserva alteração ou eliminação local pendente
      }
      const unwrapped = unwrapFn ? unwrapFn(rawData) : rawData;
      const localVal = localMap[mapKey];
      const tLocal = localVal && typeof localVal === 'object' && localVal.atualizadoEm ? Date.parse(String(localVal.atualizadoEm)) : NaN;
      const tRemote = rawData && typeof rawData === 'object' && rawData.atualizadoEm ? Date.parse(String(rawData.atualizadoEm)) : NaN;
      if (!isNaN(tLocal) && !isNaN(tRemote) && tLocal > tRemote + 500) {
        missingButUnsynced.push([mapKey, localVal]);
        return;
      }
      localMap[mapKey] = unwrapped;
    });

    if (!snap.metadata.fromCache) {
      for (const [k, v] of Object.entries(localMap)) {
        if (!remoteKeys.has(k)) {
          const pend = pendingMap.get(k);
          const removidoRemotamente = jaSincronizouAntes && previouslySyncedKeys.has(k) && (!pend || pend.acao === 'ELIMINAR');
          if (removidoRemotamente) {
            delete localMap[k];
          } else if (!pend || pend.acao !== 'ELIMINAR') {
            missingButUnsynced.push([k, v]);
          }
        }
      }

      if (missingButUnsynced.length > 0) {
        const agoraUpload = new Date().toISOString();
        const lote = missingButUnsynced.map(([k, v]) => ({
          id: k,
          dados: wrapForUploadFn
            ? wrapForUploadFn(k, v)
            : (typeof v === 'object' && v !== null
                ? { ...v, id: v.id || k, atualizadoEm: v.atualizadoEm || agoraUpload }
                : { id: k, valor: v, atualizadoEm: agoraUpload })
        }));
        await this.gravarLoteDireto(colecao, lote, undefined, { preserveTimestamps: true });
        lote.forEach(item => remoteKeys.add(item.id));
      }

      try {
        localStorage.setItem(`sge_synced_map_keys_${colecao}`, JSON.stringify(Array.from(remoteKeys)));
      } catch {}
    }

    if (Object.keys(localMap).length > 0 || jaSincronizouAntes) {
      try {
        const serMap = JSON.stringify(localMap);
        if (getCachedRawMarker(storageKey) !== serMap) {
          persistirJsonComFallback(storageKey, localMap, serMap);
        }
        if (!snap.empty && !snap.metadata.fromCache) {
          try {
            localStorage.setItem(`sge_remote_synced_${colecao}`, 'true');
          } catch {}
        }
      } catch {}
    }
  }

  /**
   * Download Ultra-Rápido em 3 Ondas Paralelas (com deduplicação de concorrência)
   */
  public async puxarTudoDoFirebase(
    forceReload: boolean = false,
    aguardarSecundarias: boolean = false,
    options?: { manual?: boolean; silent?: boolean }
  ): Promise<{ sucesso: boolean; mensagem: string }> {
    if (!this.canUseFirestore() || !firestoreDb) {
      return { sucesso: false, mensagem: 'Modo offline: utilizando dados guardados no dispositivo.' };
    }

    if (this.pullPromise && !forceReload) {
      if (aguardarSecundarias && this.backgroundWavePromise) {
        await this.pullPromise;
        await this.backgroundWavePromise;
        return { sucesso: true, mensagem: 'Dados remotos sincronizados com sucesso!' };
      }
      return this.pullPromise;
    }

    const isManual = Boolean(options?.manual);
    const isInitialOpen = !this.initialOpenNotified;
    const isSilent = Boolean(options?.silent) || (!isManual && !isInitialOpen);

    const executePull = async (): Promise<{ sucesso: boolean; mensagem: string }> => {
      try {
        if (!isSilent) {
          this.emSincronizacao = true;
          this.atualizarProgresso(18, 'A carregar dados essenciais do Firebase...');
        }

        // ============================================================
        // ONDA 1 (CRÍTICA): Configuração, Escolas, Funcionários e Users em paralelo
        // ============================================================
        await Promise.allSettled([
          this.buscarConfiguracaoSistema(),
          this.puxarColecaoArray<Escola>("escolas", STORAGE_KEYS.ESCOLAS, {
            filterValid: (esc) => Boolean(esc && esc.id && !isDemoEscola(esc)),
            preserveFieldFn: (existing, esc) => this.mergeEscolaRemota(existing, esc),
            uploadLocalIfRemoteEmpty: true,
            extraColecoes: ["schools"],
            timeoutMs: 8000
          }),
          (async () => {
            const [funcsRes, usersSnapRes] = await Promise.allSettled([
              this.puxarColecaoArray<Funcionario>("funcionarios", STORAGE_KEYS.FUNCIONARIOS, {
                filterValid: (f) => Boolean(f && f.id && f.nomeCompleto && !isDemoFunc(f)),
                preserveFieldFn: (existing, rf) => {
                  const fotoExistente =
                    existing?.fotoUrl && existing.fotoUrl !== '__idb_media__'
                      ? existing.fotoUrl
                      : (existing?.id ? (offlineStorage.obterMidiaEmCache('funcionario', existing.id) || '') : '');
                  const fotoFinal = rf.fotoUrl !== undefined ? rf.fotoUrl : fotoExistente;
                  if (rf.id && rf.fotoUrl !== undefined) {
                    offlineStorage.definirMidiaEmCache('funcionario', rf.id, rf.fotoUrl);
                  }
                  return {
                    ...existing,
                    ...rf,
                    password: rf.password || existing?.password || '',
                    fotoUrl: fotoFinal
                  };
                },
                uploadLocalIfRemoteEmpty: true,
                extraColecoes: ["users"],
                timeoutMs: 8000
              }),
              firestoreDb ? withTimeout(getDocs(collection(firestoreDb, "users")), 8000) : Promise.resolve(FIRESTORE_TIMEOUT_TOKEN)
            ]);

            let listaConsolidada = funcsRes.status === 'fulfilled' ? funcsRes.value : getCachedLocal<Funcionario[]>(STORAGE_KEYS.FUNCIONARIOS, []);
            try {
              const snapUsersRes = usersSnapRes.status === 'fulfilled' ? usersSnapRes.value : FIRESTORE_TIMEOUT_TOKEN;
              if (snapUsersRes !== FIRESTORE_TIMEOUT_TOKEN && !snapUsersRes.empty) {
                const mapCons = new Map(listaConsolidada.map(f => [f.id, f]));
                const extras: Funcionario[] = [];
                let mudou = false;
                snapUsersRes.forEach(d => {
                  const u = d.data() as Funcionario;
                  const uid = u?.id || d.id;
                  if (!u || !u.nomeCompleto || isDemoFunc({ ...u, id: uid })) return;
                  const uNorm = { ...u, id: uid };
                  const localExisting = mapCons.get(uid);
                  if (!localExisting) {
                    mapCons.set(uid, uNorm);
                    extras.push(uNorm);
                    mudou = true;
                  } else {
                    const tLoc = localExisting.atualizadoEm ? Date.parse(String(localExisting.atualizadoEm)) : 0;
                    const tRem = uNorm.atualizadoEm ? Date.parse(String(uNorm.atualizadoEm)) : 0;
                    if (tRem > tLoc + 500) {
                      const merged = {
                        ...localExisting,
                        ...uNorm,
                        password: uNorm.password || localExisting.password || '',
                        fotoUrl: uNorm.fotoUrl !== undefined ? uNorm.fotoUrl : localExisting.fotoUrl
                      };
                      mapCons.set(uid, merged);
                      extras.push(merged);
                      mudou = true;
                    }
                  }
                });
                if (mudou) {
                  listaConsolidada = Array.from(mapCons.values());
                  const serFuncs = JSON.stringify(listaConsolidada);
                  persistirJsonComFallback(STORAGE_KEYS.FUNCIONARIOS, listaConsolidada, serFuncs);
                  offlineStorage.gravarChaveNoIndexedDB(STORAGE_KEYS.FUNCIONARIOS, serFuncs);
                  if (extras.length > 0) {
                    this.gravarLoteDireto("funcionarios", extras.map(e => ({ id: e.id, dados: e }))).catch(() => {});
                  }
                }
              }
            } catch {}

            if (listaConsolidada.length > 0) {
              offlineStorage.salvarFuncionariosLoteNoIndexedDB(listaConsolidada).catch(() => {});
            }
            if (listaConsolidada.some(f => f.role === 'AdminGeral' && f.ativo !== false)) {
              localStorage.setItem('sge_admin_configured', 'true');
              localStorage.setItem('sge_setup_inicial_concluido', 'true');
            }
          })()
        ]);

        this.reconciliarDiretoresLocal(true);
        if (!isSilent) {
          this.atualizarProgresso(55, 'A sincronizar turmas, alunos e pautas...');
        }
        this.agendarNotificacaoRemota(true);

        // ============================================================
        // ONDA 2 (ACADÉMICA PRINCIPAL): Dividida em 2 sub-lotes suaves para evitar saturação do stream
        // ============================================================
        await Promise.allSettled([
          this.puxarColecaoArray<Turma>("turmas", STORAGE_KEYS.TURMAS, { filterValid: (t) => Boolean(t && t.id), uploadLocalIfRemoteEmpty: true }),
          this.puxarColecaoArray<any>("disciplinas", STORAGE_KEYS.DISCIPLINAS, { filterValid: (d) => Boolean(d && d.id), uploadLocalIfRemoteEmpty: true }),
          this.puxarColecaoArray<Aluno>("alunos", STORAGE_KEYS.ALUNOS, { filterValid: (a) => Boolean(a && a.id && !isDemoAluno(a)), uploadLocalIfRemoteEmpty: true, timeoutMs: 8500 }),
          this.puxarColecaoArray<any>("atribuicoes", STORAGE_KEYS.ATRIBUICOES, { filterValid: (at) => Boolean(at && at.id), uploadLocalIfRemoteEmpty: true }),
          this.puxarColecaoArray<any>("avaliacoes", STORAGE_KEYS.AVALIACOES, { filterValid: (av) => Boolean(av && av.id), uploadLocalIfRemoteEmpty: true }),
          this.puxarColecaoArray<any>("notas", STORAGE_KEYS.NOTAS_CONSOLIDADAS, {
            filterValid: (n) => Boolean(n && (n.id || n.alunoId)),
            getIdFn: (n) => n.id || `${n.alunoId}_${n.disciplinaId}_${n.trimestre}_${n.anoLectivo || 'padrao'}`,
            uploadLocalIfRemoteEmpty: true,
            timeoutMs: 8500
          }),
          this.puxarColecaoArray<any>("notas_estudantes", STORAGE_KEYS.NOTAS, {
            filterValid: (n) => Boolean(n && (n.id || n.avaliacaoId)),
            getIdFn: (n) => n.id || `${n.avaliacaoId}_${n.alunoId}`,
            uploadLocalIfRemoteEmpty: true,
            timeoutMs: 8500
          })
        ]);

        await Promise.allSettled([
          this.puxarColecaoArray<any>("anos_lectivos_configs", STORAGE_KEYS.ANOS_LECTIVOS_CONFIGS, { filterValid: (c) => Boolean(c && c.id) }),
          (async () => {
            if (!firestoreDb) return;
            try {
              const snap = await withTimeout(getDoc(doc(firestoreDb, "configuracao_sistema", "anos_lectivos")), 6000);
              if (snap !== FIRESTORE_TIMEOUT_TOKEN && snap.exists() && Array.isArray(snap.data().anos)) {
                const serAnos = JSON.stringify(snap.data().anos);
                if (getCachedRawMarker(STORAGE_KEYS.ANOS_LECTIVOS) !== serAnos) {
                  persistirJsonComFallback(STORAGE_KEYS.ANOS_LECTIVOS, snap.data().anos, serAnos);
                  offlineStorage.gravarChaveNoIndexedDB(STORAGE_KEYS.ANOS_LECTIVOS, serAnos);
                }
              }
            } catch {}
          })(),
          this.puxarColecaoArray<any>("turnos_configs", STORAGE_KEYS.TURNOS_CONFIGS, { filterValid: (t) => Boolean(t && t.id) }),
          this.puxarColecaoArray<any>("classes_configs", STORAGE_KEYS.CLASSES_CONFIGS, { filterValid: (c) => Boolean(c && c.id) }),
          this.puxarColecaoArray<any>("cursos", STORAGE_KEYS.CURSOS, { filterValid: (c) => Boolean(c && c.id) }),
          this.puxarColecaoArray<any>("regras_mac", STORAGE_KEYS.REGRAS_MAC, { filterValid: (r) => Boolean(r && r.id) }),
          this.puxarColecaoArray<any>("tipos_avaliacao", STORAGE_KEYS.TIPOS_AVALIACAO, { filterValid: (t) => Boolean(t && t.id) }),
          this.puxarColecaoArray<any>("horarios", STORAGE_KEYS.HORARIOS, { filterValid: (h) => Boolean(h && h.id) })
        ]);

        // Sistema 100% operacional imediatamente após Onda 2; Onda 3 sincroniza em segundo plano sem bloquear o arranque
        this.lastBackgroundPullTs = Date.now();
        this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
        if (!isSilent) {
          this.emSincronizacao = false;
          this.atualizarProgresso(100, 'Sistema pronto! A concluir módulos complementares em segundo plano...');
        }
        this.notificarStatus();
        this.agendarNotificacaoRemota(true);

        // ============================================================
        // ONDA 3 (COMPLEMENTAR SILENCIOSA EM LOTES CONTROLADOS): Finanças, Biblioteca, Júris, Planos, Auditoria
        // ============================================================
        const runSecondaryWave = async () => {
          if (!aguardarSecundarias) {
            await new Promise((r) => setTimeout(r, 150));
          }
          const secondaryTasks: Array<() => Promise<any>> = [
            () => this.puxarColecaoArray<any>("juris", STORAGE_KEYS.JURIS, { filterValid: (j) => Boolean(j && j.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("termos_exame", STORAGE_KEYS.TERMOS_EXAME, { filterValid: (t) => Boolean(t && t.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("mensagens", STORAGE_KEYS.MENSAGENS, {
              filterValid: (m) => Boolean(m && m.id),
              uploadLocalIfRemoteEmpty: true,
              preserveFieldFn: (existing, remote) => {
                const mergedReadMap = { ...(remote?.lidaPorUsuarios || {}), ...(existing?.lidaPorUsuarios || {}) };
                const lidaFinal = Boolean(existing?.lida || remote?.lida || Object.keys(mergedReadMap).length > 0);
                return {
                  ...existing,
                  ...remote,
                  lida: lidaFinal,
                  ...(Object.keys(mergedReadMap).length > 0 ? { lidaPorUsuarios: mergedReadMap } : {})
                };
              }
            }),
            () => this.puxarColecaoArray<any>("solicitacoes_apoio", STORAGE_KEYS.SOLICITACOES_APOIO, { filterValid: (s) => Boolean(s && s.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("areas_formacao", STORAGE_KEYS.AREAS_FORMACAO, { filterValid: (a) => Boolean(a && a.id) }),
            () => this.puxarColecaoArray<any>("salas_aulas", STORAGE_KEYS.SALAS_AULAS, { filterValid: (s) => Boolean(s && s.id) }),
            () => this.puxarColecaoArray<any>("solicitacoes_nota", STORAGE_KEYS.SOLICITACOES_NOTA, {
              filterValid: (s) => Boolean(s && s.id),
              preserveFieldFn: (existing, remote) => {
                if (existing && (existing.estado === 'Aprovado' || existing.estado === 'Rejeitado') && remote?.estado === 'Pendente') {
                  return { ...remote, ...existing };
                }
                return { ...existing, ...remote };
              }
            }),
            () => this.puxarColecaoArray<any>("presencas", STORAGE_KEYS.PRESENCAS, {
              filterValid: (p) => Boolean(p && p.funcionarioId && p.data),
              getIdFn: (p) => p.id || `${p.funcionarioId}_${p.data}`
            }),
            () => this.puxarColecaoArray<any>("presencas_alunos", STORAGE_KEYS.PRESENCAS_ALUNOS, {
              filterValid: (p) => Boolean(p && p.alunoId && p.data),
              getIdFn: (p) => p.id || `${p.alunoId}_${p.data}_${p.tempoLectivo}`
            }),
            () => this.puxarColecaoArray<any>("biblioteca", STORAGE_KEYS.BIBLIOTECA, { filterValid: (b) => Boolean(b && b.id) }),
            () => this.puxarColecaoArray<any>("biblioteca_acessos", STORAGE_KEYS.BIBLIOTECA_ACESSOS, { filterValid: (ba) => Boolean(ba && ba.id) }),
            () => this.puxarColecaoArray<any>("recibos", STORAGE_KEYS.RECIBOS, { filterValid: (r) => Boolean(r && r.id) }),
            () => this.puxarColecaoArray<any>("transacoes_financeiras", STORAGE_KEYS.TRANSACOES_FINANCEIRAS, { filterValid: (t) => Boolean(t && t.id) }),
            () => this.puxarColecaoArray<any>("despesas_escolares", STORAGE_KEYS.DESPESAS_ESCOLARES, { filterValid: (d) => Boolean(d && d.id) }),
            () => this.puxarColecaoArray<any>("patrimonio", STORAGE_KEYS.PATRIMONIO, { filterValid: (p) => Boolean(p && p.id) }),
            () => this.puxarColecaoArray<any>("alteracoes_notas_direcao", STORAGE_KEYS.ALTERACOES_NOTAS_DIRECAO, {
              filterValid: (r) => Boolean(r && r.id),
              preserveFieldFn: (existing, remote) => ({
                ...existing,
                ...remote,
                lidoPeloProfessor: Boolean(existing?.lidoPeloProfessor || remote?.lidoPeloProfessor)
              })
            }),
            () => this.puxarColecaoArray<any>("relatorios_acontecimentos", STORAGE_KEYS.RELATORIOS_ACONTECIMENTOS, { filterValid: (r) => Boolean(r && r.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("coordenacoes", STORAGE_KEYS.COORDENACOES, { filterValid: (c) => Boolean(c && c.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("tipos_coordenacao", STORAGE_KEYS.TIPOS_COORDENACAO, { filterValid: (t) => Boolean(t && t.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("relatorios_pedagogicos", STORAGE_KEYS.RELATORIOS_PEDAGOGICOS, { filterValid: (r) => Boolean(r && r.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("planos_atividades", STORAGE_KEYS.PLANOS_ATIVIDADES, { filterValid: (a) => Boolean(a && a.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("horarios_provas", STORAGE_KEYS.HORARIOS_PROVAS, { filterValid: (h) => Boolean(h && h.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("mapas_fiscalizacao", STORAGE_KEYS.MAPAS_FISCALIZACAO, { filterValid: (m) => Boolean(m && m.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("atas_provas", STORAGE_KEYS.ATAS_PROVAS, { filterValid: (a) => Boolean(a && a.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("mapas_ferias", STORAGE_KEYS.MAPAS_FERIAS, { filterValid: (f) => Boolean(f && f.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("estoque_limpeza", STORAGE_KEYS.ESTOQUE_LIMPEZA, { filterValid: (m) => Boolean(m && m.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("movimentos_estoque_limpeza", STORAGE_KEYS.MOVIMENTOS_LIMPEZA, { filterValid: (mv) => Boolean(mv && mv.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("consultas_admissao", STORAGE_KEYS.CONSULTAS_ADMISSAO, { filterValid: (c) => Boolean(c && c.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("registo_salarios", STORAGE_KEYS.REGISTOS_SALARIOS, { filterValid: (s) => Boolean(s && s.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("comissoes_trabalho", STORAGE_KEYS.COMISSOES_TRABALHO, { filterValid: (c) => Boolean(c && c.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("reunioes_comissoes", STORAGE_KEYS.REUNIOES_COMISSOES, { filterValid: (r) => Boolean(r && r.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("visitas_supervisao", STORAGE_KEYS.VISITAS_SUPERVISAO, { filterValid: (v) => Boolean(v && v.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("fichas_avaliacao_desempenho", STORAGE_KEYS.FICHAS_AVALIACAO_DESEMPENHO, { filterValid: (f) => Boolean(f && f.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("regras_juri", STORAGE_KEYS.REGRAS_JURI_PERSONALIZADAS, { filterValid: (r) => Boolean(r && r.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("relatorios_encerramento", STORAGE_KEYS.RELATORIOS_ENCERRAMENTO_ANO, { filterValid: (r) => Boolean(r && r.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("delegacoes_poderes", STORAGE_KEYS.DELEGACOES_PODERES, { filterValid: (d) => Boolean(d && d.id) }),
            () => this.puxarColecaoArray<any>("acoes_delegadas_logs", STORAGE_KEYS.ACOES_DELEGADAS_LOGS, { filterValid: (l) => Boolean(l && l.id) }),
            () => this.puxarColecaoArray<any>("auditoria", STORAGE_KEYS.AUDITORIA, { filterValid: (l) => Boolean(l && l.id), uploadLocalIfRemoteEmpty: true }),
            () => this.puxarColecaoArray<any>("sessoes_ativas", STORAGE_KEYS.SESSOES_ATIVAS, {
              filterValid: (s) => Boolean(s && (s.userId || s.id)),
              getIdFn: (s) => s.userId || s.id
            }),
            () => this.puxarColecaoMapa("configuracoes_financeiras", STORAGE_KEYS.CONFIGURACOES_FINANCEIRAS, (docId, d) => d.escolaId || docId),
            () => this.puxarColecaoMapa("historico_completo", STORAGE_KEYS.HISTORICO_COMPLETO, (docId, d) => d.alunoId || docId),
            () => this.puxarColecaoMapa("configuracoes_passes", STORAGE_KEYS.CONFIGURACOES_PASSES, (docId, d) => d.escolaId || docId, undefined, (escolaId, v) => ({ ...v, escolaId, id: escolaId })),
            () => this.puxarColecaoMapa("configuracoes_documentos", STORAGE_KEYS.CONFIGURACOES_DOCUMENTOS, (docId, d) => (d.escolaId && d.tipoDocumento) ? `${d.escolaId}_${d.tipoDocumento}` : docId),
            () => this.puxarColecaoMapa("delegacoes_cobranca", STORAGE_KEYS.DELEGACOES_COBRANCA, (docId, d) => d.escolaId || docId, (d) => d.lista || d, (escolaId, lista) => ({ id: escolaId, escolaId, lista })),
            () => this.puxarColecaoMapa("financas_pessoais", STORAGE_KEYS.FINANCAS_PESSOAIS, (docId, d) => d.userId || docId)
          ];

          const BATCH_SIZE = 10;
          for (let i = 0; i < secondaryTasks.length; i += BATCH_SIZE) {
            if (!this.canUseFirestore()) break;
            const batch = secondaryTasks.slice(i, i + BATCH_SIZE);
            await Promise.allSettled(batch.map((task) => task()));
            if (i + BATCH_SIZE < secondaryTasks.length && !aguardarSecundarias) {
              await new Promise((r) => setTimeout(r, 20));
            }
          }
          this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
          this.agendarNotificacaoRemota();
        };

        this.backgroundWavePromise = runSecondaryWave().finally(() => {
          this.backgroundWavePromise = null;
        });

        if (aguardarSecundarias) {
          await this.backgroundWavePromise;
        }

        const agoraTs = Date.now();
        const deveNotificarRemoto =
          isManual ||
          isInitialOpen ||
          agoraTs - this.lastRemoteToastTs >= this.REMOTE_NOTIFY_INTERVAL_MS;

        if (typeof window !== 'undefined' && deveNotificarRemoto) {
          this.initialOpenNotified = true;
          this.lastRemoteToastTs = agoraTs;
          window.dispatchEvent(new CustomEvent('sge_sync_notificacao', {
            detail: {
              sucesso: true,
              mensagem: 'Dados sincronizados entre o dispositivo e o Firebase!',
              hora: this.ultimaSincronizacao
            }
          }));
        }

        return { sucesso: true, mensagem: 'Dados remotos sincronizados com sucesso!' };
      } catch (err: any) {
        console.warn('[SGE Firebase Sync] Falha ao descarregar dados remotos:', err);
        if (!isSilent) {
          this.emSincronizacao = false;
          this.atualizarProgresso(0, 'Falha ao descarregar dados do Firestore.');
        }
        return { sucesso: false, mensagem: err?.message || 'Falha ao descarregar dados do Firestore' };
      } finally {
        this.pullPromise = null;
      }
    };

    this.pullPromise = executePull();
    return this.pullPromise;
  }

  /**
   * Sincronização Completa e Imediata Bidirecional em Lotes Paralelos
   */
  public async sincronizarTudoImediato(): Promise<{ sucesso: boolean; mensagem: string }> {
    if (this.syncPromise) return this.syncPromise;

    const runSync = async (): Promise<{ sucesso: boolean; mensagem: string }> => {
      this.emSincronizacao = true;
      this.notificarStatus();

      try {
        await offlineStorage.hidratarArmazenamentoDoIndexedDB();

        if (this.canUseFirestore() && firestoreDb) {
          // 1. Primeiro envia pendências offline (inclui eliminações)
          await this.processarPendenciasOffline();

          // 2. Ler configuração LOCAL primeiro antes de puxar do remoto (evita sobrescrever insígnia local ainda não sincronizada)
          const configLocalAtual = typeof window !== 'undefined'
            ? getCachedLocal<ConfiguracaoSistema | null>(STORAGE_KEYS.CONFIGURACAO_SISTEMA, null)
            : null;

          // 3. Enviar apenas registos ainda não sincronizados ou modificados após a última sincronização
          const precisaUpload = (item: any, docId: string, syncedSet: Set<string>, syncedTsMap: Record<string, number>): boolean => {
            if (!docId) return false;
            if (!syncedSet.has(docId)) return true;
            const tAtu = item?.atualizadoEm ? Date.parse(String(item.atualizadoEm)) : 0;
            const tSync = Math.max(
              item?.sincronizadoEm ? Date.parse(String(item.sincronizadoEm)) || 0 : 0,
              Number(syncedTsMap[docId] || 0)
            );
            return tAtu > 0 && (!tSync || tAtu > tSync + 1000);
          };

          const uploadArray = async (storageKey: string, colecao: string, extraColecoes?: string[], getIdFn: (item: any) => string = (i) => i.id, filterFn?: (item: any) => boolean) => {
            const list = getCachedLocal<any[]>(storageKey, []);
            if (!Array.isArray(list) || list.length === 0) return;
            const syncedSet = this.obterIdsSincronizados(colecao);
            const syncedTsMap = this.obterMapaTimestampsSincronizados(colecao);
            const validList = filterFn ? list.filter(filterFn) : list;
            const itens = validList
              .map(item => ({ id: getIdFn(item), dados: item }))
              .filter(entry => Boolean(entry.id) && precisaUpload(entry.dados, entry.id, syncedSet, syncedTsMap));
            if (itens.length > 0) {
              await this.gravarLoteDireto(colecao, itens, extraColecoes);
            }
          };

          const uploadMap = async (storageKey: string, colecao: string, wrapFn?: (k: string, val: any) => Record<string, any>) => {
            const obj = getCachedLocal<Record<string, any>>(storageKey, {});
            const entries = Object.entries(obj || {});
            if (entries.length === 0) return;
            const syncedSet = this.obterIdsSincronizados(colecao);
            const syncedTsMap = this.obterMapaTimestampsSincronizados(colecao);
            const itens = entries
              .map(([k, v]) => ({
                id: k,
                dados: wrapFn ? wrapFn(k, v) : (typeof v === 'object' && v !== null ? { ...v, id: v.id || k } : { id: k, valor: v })
              }))
              .filter(entry => precisaUpload(entry.dados, entry.id, syncedSet, syncedTsMap));
            if (itens.length > 0) {
              await this.gravarLoteDireto(colecao, itens);
            }
          };

          const uploadConfigIfNeeded = async () => {
            if (!configLocalAtual) return;
            const remoteSnap = await getDoc(doc(firestoreDb!, "configuracao_sistema", "global"));
            const remoteCfg = remoteSnap.exists() ? (remoteSnap.data() as ConfiguracaoSistema) : null;
            const tLocal = configLocalAtual.atualizadoEm ? Date.parse(String(configLocalAtual.atualizadoEm)) : 0;
            const tRemote = remoteCfg?.atualizadoEm ? Date.parse(String(remoteCfg.atualizadoEm)) : 0;
            const temDadosCustomLocal = Boolean(configLocalAtual.insigniaNacionalUrl || configLocalAtual.criadoPorAdminEmail);
            if (!remoteCfg || tLocal > tRemote || (temDadosCustomLocal && !remoteCfg.insigniaNacionalUrl)) {
              await this.gravarConfiguracaoNoFirestore(configLocalAtual);
            }
          };

          await Promise.allSettled([
            uploadConfigIfNeeded(),
            uploadArray(STORAGE_KEYS.FUNCIONARIOS, "funcionarios", ["users"], (f) => f.id, (f) => Boolean(f && f.id && f.nomeCompleto && !isDemoFunc(f))),
            uploadArray(STORAGE_KEYS.ESCOLAS, "escolas", ["schools"], (e) => e.id, (e) => Boolean(e && e.id && !isDemoEscola(e))),
            uploadArray(STORAGE_KEYS.ALUNOS, "alunos", undefined, (a) => a.id, (a) => Boolean(a && a.id && !isDemoAluno(a))),
            uploadArray(STORAGE_KEYS.TURMAS, "turmas"),
            uploadArray(STORAGE_KEYS.DISCIPLINAS, "disciplinas"),
            uploadArray(STORAGE_KEYS.AVALIACOES, "avaliacoes"),
            // NotaEstudante (sge_notas) -> notas_estudantes ; NotaTrimestralConsolidada (sge_notas_consolidadas) -> notas
            uploadArray(STORAGE_KEYS.NOTAS, "notas_estudantes", undefined, (n) => n.id || `${n.avaliacaoId}_${n.alunoId}`),
            uploadArray(STORAGE_KEYS.NOTAS_CONSOLIDADAS, "notas", undefined, (n) => n.id || `${n.alunoId}_${n.disciplinaId}_${n.trimestre}_${n.anoLectivo || 'padrao'}`),
            uploadArray(STORAGE_KEYS.SOLICITACOES_APOIO, "solicitacoes_apoio"),
            uploadArray(STORAGE_KEYS.MENSAGENS, "mensagens"),
            uploadArray(STORAGE_KEYS.ATRIBUICOES, "atribuicoes"),
            uploadArray(STORAGE_KEYS.JURIS, "juris"),
            uploadArray(STORAGE_KEYS.TERMOS_EXAME, "termos_exame"),
            uploadArray(STORAGE_KEYS.ANOS_LECTIVOS_CONFIGS, "anos_lectivos_configs"),
            (async () => {
              const anos = getCachedLocal<string[]>(STORAGE_KEYS.ANOS_LECTIVOS, []);
              if (anos.length > 0) await this.salvarAnosLectivosLista(anos);
            })(),
            uploadArray(STORAGE_KEYS.TURNOS_CONFIGS, "turnos_configs"),
            uploadArray(STORAGE_KEYS.CLASSES_CONFIGS, "classes_configs"),
            uploadArray(STORAGE_KEYS.CURSOS, "cursos"),
            uploadArray(STORAGE_KEYS.AREAS_FORMACAO, "areas_formacao"),
            uploadArray(STORAGE_KEYS.SALAS_AULAS, "salas_aulas"),
            uploadArray(STORAGE_KEYS.REGRAS_MAC, "regras_mac"),
            uploadArray(STORAGE_KEYS.TIPOS_AVALIACAO, "tipos_avaliacao"),
            uploadArray(STORAGE_KEYS.SOLICITACOES_NOTA, "solicitacoes_nota"),
            uploadArray(STORAGE_KEYS.PRESENCAS, "presencas", undefined, (p) => p.id || `${p.funcionarioId}_${p.data}`),
            uploadArray(STORAGE_KEYS.PRESENCAS_ALUNOS, "presencas_alunos", undefined, (p) => p.id || `${p.alunoId}_${p.data}_${p.tempoLectivo}`),
            uploadArray(STORAGE_KEYS.HORARIOS, "horarios"),
            uploadArray(STORAGE_KEYS.BIBLIOTECA, "biblioteca"),
            uploadArray(STORAGE_KEYS.BIBLIOTECA_ACESSOS, "biblioteca_acessos"),
            uploadArray(STORAGE_KEYS.RECIBOS, "recibos"),
            uploadArray(STORAGE_KEYS.TRANSACOES_FINANCEIRAS, "transacoes_financeiras"),
            uploadArray(STORAGE_KEYS.DESPESAS_ESCOLARES, "despesas_escolares"),
            uploadArray(STORAGE_KEYS.PATRIMONIO, "patrimonio"),
            uploadArray(STORAGE_KEYS.ALTERACOES_NOTAS_DIRECAO, "alteracoes_notas_direcao"),
            uploadArray(STORAGE_KEYS.RELATORIOS_ACONTECIMENTOS, "relatorios_acontecimentos"),
            uploadArray(STORAGE_KEYS.COORDENACOES, "coordenacoes"),
            uploadArray(STORAGE_KEYS.TIPOS_COORDENACAO, "tipos_coordenacao"),
            uploadArray(STORAGE_KEYS.RELATORIOS_PEDAGOGICOS, "relatorios_pedagogicos"),
            uploadArray(STORAGE_KEYS.PLANOS_ATIVIDADES, "planos_atividades"),
            uploadArray(STORAGE_KEYS.HORARIOS_PROVAS, "horarios_provas"),
            uploadArray(STORAGE_KEYS.MAPAS_FISCALIZACAO, "mapas_fiscalizacao"),
            uploadArray(STORAGE_KEYS.ATAS_PROVAS, "atas_provas"),
            uploadArray(STORAGE_KEYS.MAPAS_FERIAS, "mapas_ferias"),
            uploadArray(STORAGE_KEYS.ESTOQUE_LIMPEZA, "estoque_limpeza"),
            uploadArray(STORAGE_KEYS.MOVIMENTOS_LIMPEZA, "movimentos_estoque_limpeza"),
            uploadArray(STORAGE_KEYS.CONSULTAS_ADMISSAO, "consultas_admissao"),
            uploadArray(STORAGE_KEYS.REGISTOS_SALARIOS, "registo_salarios"),
            uploadArray(STORAGE_KEYS.COMISSOES_TRABALHO, "comissoes_trabalho"),
            uploadArray(STORAGE_KEYS.REUNIOES_COMISSOES, "reunioes_comissoes"),
            uploadArray(STORAGE_KEYS.VISITAS_SUPERVISAO, "visitas_supervisao"),
            uploadArray(STORAGE_KEYS.FICHAS_AVALIACAO_DESEMPENHO, "fichas_avaliacao_desempenho"),
            uploadArray(STORAGE_KEYS.REGRAS_JURI_PERSONALIZADAS, "regras_juri"),
            uploadArray(STORAGE_KEYS.RELATORIOS_ENCERRAMENTO_ANO, "relatorios_encerramento"),
            uploadArray(STORAGE_KEYS.DELEGACOES_PODERES, "delegacoes_poderes"),
            uploadArray(STORAGE_KEYS.ACOES_DELEGADAS_LOGS, "acoes_delegadas_logs"),
            uploadArray(STORAGE_KEYS.AUDITORIA, "auditoria"),
            uploadMap(STORAGE_KEYS.CONFIGURACOES_FINANCEIRAS, "configuracoes_financeiras"),
            uploadMap(STORAGE_KEYS.HISTORICO_COMPLETO, "historico_completo"),
            uploadMap(STORAGE_KEYS.CONFIGURACOES_PASSES, "configuracoes_passes", (escolaId, v) => ({ ...v, escolaId, id: escolaId })),
            uploadMap(STORAGE_KEYS.CONFIGURACOES_DOCUMENTOS, "configuracoes_documentos"),
            uploadMap(STORAGE_KEYS.DELEGACOES_COBRANCA, "delegacoes_cobranca", (escolaId, lista) => ({ id: escolaId, escolaId, lista })),
            uploadMap(STORAGE_KEYS.FINANCAS_PESSOAIS, "financas_pessoais")
          ]);

          // 4. Descarregar estado reconciliado completo do Firestore
          await this.puxarTudoDoFirebase(true, true, { manual: true });
        }

        await offlineStorage.sincronizar();

        this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
        this.emSincronizacao = false;
        this.notificarStatus();

        return {
          sucesso: this.canUseFirestore(),
          mensagem: this.canUseFirestore()
            ? 'Sincronização imediata concluída com sucesso entre o Firebase e o dispositivo!'
            : 'Sem ligação à internet. Os dados permanecem salvos no dispositivo e subirão automaticamente assim que ficar online.'
        };
      } catch (e: any) {
        console.error('[SGE Firebase Sync] Erro global na sincronização:', e);
        this.emSincronizacao = false;
        this.notificarStatus();
        return {
          sucesso: false,
          mensagem: 'Dados preservados no dispositivo. A sincronização com o Firebase será retomada automaticamente.'
        };
      } finally {
        this.syncPromise = null;
      }
    };

    this.syncPromise = runSync();
    return this.syncPromise;
  }

  // =========================================================================
  // RECONCILIAÇÃO & SINCRONIZAÇÃO ATÓMICA DE DIRETORES GERAIS <-> ESCOLAS
  // =========================================================================

  private mergeEscolaRemota(existing: Escola | undefined, esc: Escola): Escola {
    const tLocal = existing?.atualizadoEm ? Date.parse(String(existing.atualizadoEm)) : 0;
    const tRemote = esc.atualizadoEm ? Date.parse(String(esc.atualizadoEm)) : 0;
    const remotoMaisRecenteOuIgual = isNaN(tRemote) || isNaN(tLocal) || tRemote >= tLocal;

    const placeholders = new Set([
      'não atribuído',
      'nao atribuido',
      'pendente de nomeação',
      'pendente de nomeacao',
      'pendente',
      'a designar',
      ''
    ]);
    const nomeRemotoNorm = (esc.diretorGeralNome || '').trim().toLowerCase();
    const remotoTemDiretorReal =
      Boolean(esc.diretorGeralId) ||
      (Boolean(esc.diretorGeralNome) && !placeholders.has(nomeRemotoNorm));
    const remotoRemoveuDiretor =
      remotoMaisRecenteOuIgual &&
      !esc.diretorGeralId &&
      (nomeRemotoNorm === 'não atribuído' || nomeRemotoNorm === 'nao atribuido');

    let diretorGeralId = esc.diretorGeralId || existing?.diretorGeralId;
    let diretorGeralNome = !placeholders.has(nomeRemotoNorm)
      ? esc.diretorGeralNome
      : (existing?.diretorGeralNome && !placeholders.has(existing.diretorGeralNome.trim().toLowerCase()) ? existing.diretorGeralNome : '');
    let diretorGeralEmail = esc.diretorGeralEmail || existing?.diretorGeralEmail;
    let diretorGeralTelefone = esc.diretorGeralTelefone || existing?.diretorGeralTelefone;
    let diretorGeralGenero = esc.diretorGeralGenero || existing?.diretorGeralGenero;

    if (remotoRemoveuDiretor) {
      diretorGeralId = undefined;
      diretorGeralNome = '';
      diretorGeralEmail = undefined;
      diretorGeralTelefone = undefined;
    } else if (remotoTemDiretorReal && remotoMaisRecenteOuIgual) {
      diretorGeralId = esc.diretorGeralId;
      diretorGeralNome = !placeholders.has(nomeRemotoNorm)
        ? esc.diretorGeralNome
        : (existing?.diretorGeralNome && !placeholders.has(existing.diretorGeralNome.trim().toLowerCase()) ? existing.diretorGeralNome : '');
      diretorGeralEmail = esc.diretorGeralEmail ?? existing?.diretorGeralEmail;
      diretorGeralTelefone = esc.diretorGeralTelefone ?? existing?.diretorGeralTelefone;
      diretorGeralGenero = esc.diretorGeralGenero ?? existing?.diretorGeralGenero;
    }

    const isValidaMidia = (v?: string) => Boolean(v && v.trim() !== '' && v !== '__idb_media__' && !v.startsWith('blob:'));
    const escolaIdResolvido = esc.id || existing?.id || '';
    const cachedLogo = escolaIdResolvido
      ? (offlineStorage.obterMidiaEmCache('escola', escolaIdResolvido, 'logotipoUrl') ||
         offlineStorage.obterMidiaEmCache('escola', escolaIdResolvido, 'logotipo') || '')
      : '';
    const remoteLogo = isValidaMidia(esc.logotipoUrl) ? esc.logotipoUrl! : (isValidaMidia(esc.logotipo) ? esc.logotipo! : '');
    const localLogo = isValidaMidia(existing?.logotipoUrl) ? existing!.logotipoUrl! : (isValidaMidia(existing?.logotipo) ? existing!.logotipo! : cachedLogo);
    const logotipoResolvido = remoteLogo ? (remotoMaisRecenteOuIgual || !localLogo ? remoteLogo : localLogo) : localLogo;
    if (escolaIdResolvido && isValidaMidia(logotipoResolvido)) {
      offlineStorage.definirMidiaEmCache('escola', escolaIdResolvido, logotipoResolvido, 'logotipoUrl');
      offlineStorage.salvarMidia('escola', escolaIdResolvido, logotipoResolvido, esc.atualizadoEm || existing?.atualizadoEm, 'logotipoUrl').catch(() => {});
    }

    const resolverAssinaturaMerge = (
      campo: 'assinaturaDiretorUrl' | 'assinaturaSubdiretorPedagogicoUrl' | 'assinaturaSubdiretorAdministrativoUrl'
    ): string => {
      const cached = escolaIdResolvido ? (offlineStorage.obterMidiaEmCache('escola', escolaIdResolvido, campo) || '') : '';
      const rem = isValidaMidia(esc[campo]) ? esc[campo]! : '';
      const loc = isValidaMidia(existing?.[campo]) ? existing![campo]! : cached;
      const res = rem ? (remotoMaisRecenteOuIgual || !loc ? rem : loc) : loc;
      if (escolaIdResolvido && isValidaMidia(res)) {
        offlineStorage.definirMidiaEmCache('escola', escolaIdResolvido, res, campo);
        offlineStorage.salvarMidia('escola', escolaIdResolvido, res, esc.atualizadoEm || existing?.atualizadoEm, campo).catch(() => {});
      }
      return res;
    };

    const assinaturaResolvida = resolverAssinaturaMerge('assinaturaDiretorUrl');
    const assinaturaSubPedResolvida = resolverAssinaturaMerge('assinaturaSubdiretorPedagogicoUrl');
    const assinaturaSubAdmResolvida = resolverAssinaturaMerge('assinaturaSubdiretorAdministrativoUrl');

    const merged: Escola = {
      ...existing,
      ...esc,
      nomeOficial: esc.nomeOficial || (esc as any).nome || existing?.nomeOficial || 'Escola',
      nome: (esc as any).nome || esc.nomeOficial || existing?.nome,
      diretorGeralId,
      diretorGeralNome,
      diretorGeralEmail,
      diretorGeralTelefone,
      diretorGeralGenero,
      logotipo: logotipoResolvido,
      logotipoUrl: logotipoResolvido,
      assinaturaDiretorUrl: assinaturaResolvida || undefined,
      assinaturaSubdiretorPedagogicoUrl: assinaturaSubPedResolvida || undefined,
      assinaturaSubdiretorAdministrativoUrl: assinaturaSubAdmResolvida || undefined
    };
    if (!esc.sessaoApoioTecnicoAtiva) {
      delete merged.sessaoApoioTecnicoAtiva;
    }
    return merged;
  }

  /**
   * Reconcilia localmente em ambos os sentidos (Funcionários <-> Escolas) para eliminar
   * qualquer discrepância entre Admin Geral e os painéis das escolas.
   */
  public reconciliarDiretoresLocal(pushRepairsToFirebase: boolean = false): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const escLocais = getCachedLocal<Escola[]>(STORAGE_KEYS.ESCOLAS, []);
      const funcLocais = getCachedLocal<Funcionario[]>(STORAGE_KEYS.FUNCIONARIOS, []);
      if (!Array.isArray(escLocais) || escLocais.length === 0) return false;

      const pendentes = offlineStorage.obterPendencias();
      const pendingDeleteFuncIds = new Set(
        pendentes.filter(p => p.entidade === 'funcionarios' && p.acao === 'ELIMINAR').map(p => p.docId || p.dados?.id)
      );
      const hasPendingFuncUpserts = pendentes.some(p => p.entidade === 'funcionarios' && p.acao !== 'ELIMINAR');
      const funcionariosJaSincronizados = localStorage.getItem('sge_remote_synced_funcionarios') === 'true';

      const isDiretorAtivo = (f: Funcionario) =>
        Boolean(f) &&
        !isDemoFunc(f) &&
        !pendingDeleteFuncIds.has(f.id) &&
        f.role !== 'AdminGeral' &&
        f.ativo !== false &&
        (f.role === 'DiretorGeral' ||
          (f.cargo || '').toLowerCase().includes('diretor geral') ||
          (f.cargo || '').toLowerCase().includes('director geral'));

      const idsOutrasEscolas = (escAtual: Escola, f: Funcionario) =>
        escLocais.some(
          other =>
            other.id !== escAtual.id &&
            ((f.escolaId && (f.escolaId === other.id || (other.codigoEscola && f.escolaId === other.codigoEscola))) ||
              other.diretorGeralId === f.id)
        );

      let alterouEsc = false;
      let alterouFunc = false;
      const escolasReparadas: Escola[] = [];

      const escAtualizadas = escLocais.map(esc => {
        const candidatosDaEscola = funcLocais.filter(
          f =>
            isDiretorAtivo(f) &&
            (f.escolaId === esc.id || (esc.codigoEscola && f.escolaId === esc.codigoEscola))
        );

        let dir: Funcionario | undefined;
        if (candidatosDaEscola.length > 0) {
          // Priorizar o diretor já apontado por diretorGeralId se ainda ativo e mais recente, ou o mais recente atribuído à escola
          const ordenado = [...candidatosDaEscola].sort((a, b) => {
            const tA = a.atualizadoEm ? Date.parse(String(a.atualizadoEm)) || 0 : 0;
            const tB = b.atualizadoEm ? Date.parse(String(b.atualizadoEm)) || 0 : 0;
            if (tB !== tA) return tB - tA;
            if (a.id === esc.diretorGeralId) return -1;
            if (b.id === esc.diretorGeralId) return 1;
            return 0;
          });
          dir = ordenado[0];
        } else {
          dir =
            funcLocais.find(f => isDiretorAtivo(f) && esc.diretorGeralId && f.id === esc.diretorGeralId && !idsOutrasEscolas(esc, f)) ||
            (esc.diretorGeralEmail
              ? funcLocais.find(
                  f =>
                    isDiretorAtivo(f) &&
                    f.email &&
                    f.email.trim().toLowerCase() === esc.diretorGeralEmail!.trim().toLowerCase() &&
                    !idsOutrasEscolas(esc, f)
                )
              : undefined);
        }

        if (dir) {
          // Garantir que dir.escolaId aponta para esc.id
          const idxF = funcLocais.findIndex(f => f.id === dir!.id);
          if (idxF >= 0 && funcLocais[idxF].escolaId !== esc.id) {
            funcLocais[idxF] = { ...funcLocais[idxF], escolaId: esc.id };
            alterouFunc = true;
          }

          const precisaAtualizarEsc =
            esc.diretorGeralId !== dir.id ||
            esc.diretorGeralNome !== dir.nomeCompleto ||
            (dir.email && esc.diretorGeralEmail !== dir.email) ||
            (dir.telefone && esc.diretorGeralTelefone !== dir.telefone) ||
            (!esc.diretorGeralGenero && Boolean(dir.genero));

          if (precisaAtualizarEsc) {
            alterouEsc = true;
            const corrigida: Escola = {
              ...esc,
              diretorGeralId: dir.id,
              diretorGeralNome: dir.nomeCompleto,
              diretorGeralGenero: dir.genero || esc.diretorGeralGenero || 'M',
              diretorGeralEmail: dir.email || esc.diretorGeralEmail,
              diretorGeralTelefone: dir.telefone || esc.diretorGeralTelefone
            };
            escolasReparadas.push(corrigida);
            return corrigida;
          }
          return esc;
        }

        // Se funcionarios já foi sincronizado remotamente (sem pendências locais) e o diretor antigo não existe ou ficou inativo
        if (funcionariosJaSincronizados && !hasPendingFuncUpserts && esc.diretorGeralId) {
          const antigoExisteAtivo = funcLocais.some(f => f.id === esc.diretorGeralId && isDiretorAtivo(f) && (!f.escolaId || f.escolaId === esc.id));
          if (!antigoExisteAtivo) {
            alterouEsc = true;
            const limpa: Escola = {
              ...esc,
              diretorGeralId: undefined,
              diretorGeralNome: '',
              diretorGeralEmail: undefined,
              diretorGeralTelefone: undefined
            };
            escolasReparadas.push(limpa);
            return limpa;
          }
        }

        return esc;
      });

      if (alterouFunc) {
        const serFuncs = JSON.stringify(funcLocais);
        persistirJsonComFallback(STORAGE_KEYS.FUNCIONARIOS, funcLocais, serFuncs);
        offlineStorage.salvarFuncionariosLoteNoIndexedDB(funcLocais);
      }

      if (alterouEsc) {
        const serEsc = JSON.stringify(escAtualizadas);
        persistirJsonComFallback(STORAGE_KEYS.ESCOLAS, escAtualizadas, serEsc);
        offlineStorage.gravarChaveNoIndexedDB(STORAGE_KEYS.ESCOLAS, serEsc);
        if (pushRepairsToFirebase && escolasReparadas.length > 0 && this.canUseFirestore()) {
          this.gravarLoteDireto(
            "escolas",
            escolasReparadas.map(e => ({ id: e.id, dados: e })),
            ["schools"]
          ).catch(() => {});
        }
      }

      return alterouEsc || alterouFunc;
    } catch {
      return false;
    }
  }

  /**
   * Sincronização Atómica (writeBatch) de Atribuição de Diretor Geral <-> Escola:
   * Grava em simultâneo `funcionarios/{dirId}`, `users/{dirId}`, `escolas/{escId}` e `schools/{escId}`
   * numa única transação batch no Firestore + fila offline garantida se sem rede.
   */
  public async sincronizarAtribuicaoDiretor(
    diretor: Funcionario,
    escola: Escola,
    diretoresSubstituidos?: Funcionario[]
  ): Promise<boolean> {
    if (!diretor?.id || !escola?.id) return false;

    const agora = diretor.atualizadoEm || escola.atualizadoEm || new Date().toISOString();
    const diretorFinal: Funcionario = { ...diretor, escolaId: escola.id, atualizadoEm: agora };
    const escolaFinal: Escola = {
      ...escola,
      diretorGeralId: diretorFinal.id,
      diretorGeralNome: diretorFinal.nomeCompleto,
      diretorGeralGenero: diretorFinal.genero || escola.diretorGeralGenero || 'M',
      diretorGeralEmail: diretorFinal.email || escola.diretorGeralEmail,
      diretorGeralTelefone: diretorFinal.telefone || escola.diretorGeralTelefone,
      atualizadoEm: agora
    };

    // Enfileira pendências offline sincronamente antes de qualquer await
    offlineStorage.adicionarPendencia(
      "funcionarios",
      "ATUALIZAR",
      `Diretor Geral ${diretorFinal.nomeCompleto} (${escolaFinal.nomeOficial})`,
      diretorFinal,
      diretorFinal.id,
      ["users"]
    );
    offlineStorage.adicionarPendencia(
      "escolas",
      "ATUALIZAR",
      `Vínculo Diretor -> Escola ${escolaFinal.nomeOficial}`,
      escolaFinal,
      escolaFinal.id,
      ["schools"]
    );
    if (diretoresSubstituidos && diretoresSubstituidos.length > 0) {
      for (const oldDir of diretoresSubstituidos) {
        if (oldDir.id !== diretorFinal.id) {
          offlineStorage.adicionarPendencia(
            "funcionarios",
            "ATUALIZAR",
            `Substituição Diretor anterior ${oldDir.nomeCompleto}`,
            oldDir,
            oldDir.id,
            ["users"]
          );
        }
      }
    }

    this.atualizarUsuarioNoDispositivo(diretorFinal);
    this.emitirBroadcastDiretorEscola();
    this.agendarNotificacaoRemota(true);

    if (this.canUseFirestore() && firestoreDb) {
      try {
        const [payloadDir, payloadEsc] = await Promise.all([
          this.prepararPayloadComLimiteDeTamanho(diretorFinal, "funcionarios"),
          this.prepararPayloadComLimiteDeTamanho(escolaFinal, "escolas")
        ]);

        const batch = writeBatch(firestoreDb);
        batch.set(doc(firestoreDb, "funcionarios", diretorFinal.id), payloadDir, { merge: true });
        batch.set(doc(firestoreDb, "users", diretorFinal.id), payloadDir, { merge: true });
        batch.set(doc(firestoreDb, "escolas", escolaFinal.id), payloadEsc, { merge: true });
        batch.set(doc(firestoreDb, "schools", escolaFinal.id), payloadEsc, { merge: true });

        const antigosValidos = (diretoresSubstituidos || []).filter(o => o.id && o.id !== diretorFinal.id);
        for (const oldDir of antigosValidos) {
          const payloadOld = await this.prepararPayloadComLimiteDeTamanho(oldDir, "funcionarios");
          batch.set(doc(firestoreDb, "funcionarios", oldDir.id), payloadOld, { merge: true });
          batch.set(doc(firestoreDb, "users", oldDir.id), payloadOld, { merge: true });
        }

        const commitRes = await withTimeout(batch.commit(), 3500);
        if (commitRes === FIRESTORE_TIMEOUT_TOKEN) {
          throw new Error('Timeout ao sincronizar atribuição de diretor');
        }

        offlineStorage.removerPendenciaPorDocumento("funcionarios", diretorFinal.id);
        offlineStorage.removerPendenciaPorDocumento("escolas", escolaFinal.id);
        for (const oldDir of antigosValidos) {
          offlineStorage.removerPendenciaPorDocumento("funcionarios", oldDir.id);
        }
        this.registrarIdsSincronizados("funcionarios", [diretorFinal.id, ...antigosValidos.map(o => o.id)]);
        this.registrarIdsSincronizados("escolas", [escolaFinal.id]);
        this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
        this.notificarStatus();
        this.emitirBroadcastDiretorEscola();
        return true;
      } catch (err) {
        this.registrarErroPermissao(err);
        console.warn('[SGE Firebase Sync] Batch atómico de atribuição de diretor falhou, mantendo na fila:', err);
      }
    }

    this.agendarProcessamentoPendencias();
    return false;
  }

  /**
   * Desvinculação/Remoção Atómica de Diretor Geral da Escola (writeBatch):
   * Remove o perfil do diretor em `funcionarios`/`users` e limpa os campos na escola em `escolas`/`schools`.
   */
  public async desvincularDiretorEscola(diretorId: string, escolaAtualizada?: Escola): Promise<boolean> {
    if (!diretorId) return false;
    const agora = new Date().toISOString();

    offlineStorage.adicionarPendencia(
      "funcionarios",
      "ELIMINAR",
      `Remoção Diretor Geral ${diretorId}`,
      { id: diretorId },
      diretorId,
      ["users"]
    );

    if (escolaAtualizada) {
      const escolaJsonOffline: Record<string, any> = {
        ...escolaAtualizada,
        diretorGeralId: '',
        diretorGeralNome: '',
        diretorGeralEmail: '',
        diretorGeralTelefone: '',
        atualizadoEm: agora
      };
      offlineStorage.adicionarPendencia(
        "escolas",
        "ATUALIZAR",
        `Desvinculação Diretor -> Escola ${escolaAtualizada.nomeOficial}`,
        escolaJsonOffline,
        escolaAtualizada.id,
        ["schools"]
      );
    }

    this.emitirBroadcastDiretorEscola();
    this.agendarNotificacaoRemota(true);

    if (this.canUseFirestore() && firestoreDb) {
      try {
        const batch = writeBatch(firestoreDb);
        batch.delete(doc(firestoreDb, "funcionarios", diretorId));
        batch.delete(doc(firestoreDb, "users", diretorId));

        if (escolaAtualizada?.id) {
          const payloadClear = {
            diretorGeralId: deleteField(),
            diretorGeralEmail: deleteField(),
            diretorGeralTelefone: deleteField(),
            diretorGeralNome: '',
            atualizadoEm: agora
          };
          batch.set(doc(firestoreDb, "escolas", escolaAtualizada.id), payloadClear, { merge: true });
          batch.set(doc(firestoreDb, "schools", escolaAtualizada.id), payloadClear, { merge: true });
        }

        const commitRes = await withTimeout(batch.commit(), 3500);
        if (commitRes === FIRESTORE_TIMEOUT_TOKEN) {
          throw new Error('Timeout ao desvincular diretor');
        }
        offlineStorage.removerPendenciaPorDocumento("funcionarios", diretorId);
        this.registrarIdsSincronizados("funcionarios", [], [diretorId]);
        if (escolaAtualizada?.id) {
          offlineStorage.removerPendenciaPorDocumento("escolas", escolaAtualizada.id);
        }
        this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
        this.notificarStatus();
        this.emitirBroadcastDiretorEscola();
        return true;
      } catch (err) {
        this.registrarErroPermissao(err);
        console.warn('[SGE Firebase Sync] Batch atómico de remoção de diretor falhou, mantendo na fila:', err);
      }
    }

    this.agendarProcessamentoPendencias();
    return false;
  }

  // =========================================================================
  // MÉTODOS DE PERSISTÊNCIA DIRETA POR ENTIDADE (Online -> Firebase + Device)
  // =========================================================================

  public async eliminarFuncionario(funcionarioId: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("funcionarios", funcionarioId, ["users"], `Remoção de utilizador ${funcionarioId}`);
  }

  public async salvarFuncionariosLote(funcs: Funcionario[]): Promise<boolean> {
    return this.gravarLoteDireto("funcionarios", funcs.map(f => ({ id: f.id, dados: f })), ["users"]);
  }

  public async salvarAluno(aluno: Aluno): Promise<boolean> {
    return this.gravarDocumentoDireto("alunos", aluno.id, aluno, undefined, `Aluno ${aluno.nomeCompleto}`);
  }

  public async salvarAlunosLote(alunos: Aluno[]): Promise<boolean> {
    return this.gravarLoteDireto("alunos", alunos.map(a => ({ id: a.id, dados: a })));
  }

  public async excluirAluno(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("alunos", id, ["students"], `Remoção de aluno ${id}`);
  }

  public async salvarTurma(turma: Turma): Promise<boolean> {
    return this.gravarDocumentoDireto("turmas", turma.id, turma, undefined, `Turma ${turma.nome}`);
  }

  public async salvarTurmasLote(turmas: Turma[]): Promise<boolean> {
    return this.gravarLoteDireto("turmas", turmas.map(t => ({ id: t.id, dados: t })));
  }

  public async eliminarTurma(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("turmas", id, undefined, `Remoção de turma ${id}`);
  }

  public async salvarNota(nota: NotaTrimestralConsolidada): Promise<boolean> {
    const id = nota.id || `${nota.alunoId}_${nota.disciplinaId}_${nota.trimestre}_${nota.anoLectivo || 'padrao'}`;
    return this.gravarDocumentoDireto("notas", id, { ...nota, id }, undefined, `Nota consolidada ${id}`);
  }

  public async salvarNotasConsolidadasLote(lista: NotaTrimestralConsolidada[]): Promise<boolean> {
    return this.gravarLoteDireto(
      "notas",
      lista.map(n => {
        const id = n.id || `${n.alunoId}_${n.disciplinaId}_${n.trimestre}_${n.anoLectivo || 'padrao'}`;
        return { id, dados: { ...n, id } };
      })
    );
  }

  public async salvarNotaEstudante(nota: any): Promise<boolean> {
    const id = nota.id || `${nota.avaliacaoId}_${nota.alunoId}`;
    return this.gravarDocumentoDireto("notas_estudantes", id, { ...nota, id }, undefined, `Nota de avaliação ${id}`);
  }

  public async salvarNotasLote(notas: any[]): Promise<boolean> {
    return this.gravarLoteDireto(
      "notas_estudantes",
      notas.map(n => {
        const id = n.id || `${n.avaliacaoId}_${n.alunoId}`;
        return { id, dados: { ...n, id } };
      })
    );
  }

  public async eliminarNota(id: string): Promise<boolean> {
    const r1 = await this.eliminarDocumentoDireto("notas", id, ["notas_estudantes"], `Remoção de nota ${id}`);
    return r1;
  }

  public async salvarAvaliacao(av: any): Promise<boolean> {
    return this.gravarDocumentoDireto("avaliacoes", av.id, av, undefined, `Avaliação ${av.titulo || av.id}`);
  }

  public async eliminarAvaliacao(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("avaliacoes", id, undefined, `Remoção de avaliação ${id}`);
  }

  public async salvarSolicitacaoApoio(sol: SolicitacaoApoioTecnico): Promise<boolean> {
    return this.gravarDocumentoDireto("solicitacoes_apoio", sol.id, sol, undefined, `Apoio Técnico ${sol.id}`);
  }

  public async salvarMensagem(msg: Mensagem): Promise<boolean> {
    return this.gravarDocumentoDireto("mensagens", msg.id, msg, undefined, `Mensagem ${msg.titulo || msg.id}`);
  }

  public async salvarEscola(escola: Escola): Promise<boolean> {
    const payload = { ...escola } as Record<string, any>;
    if (!escola.sessaoApoioTecnicoAtiva) {
      payload.sessaoApoioTecnicoAtiva = null;
    }
    return this.gravarDocumentoDireto("escolas", escola.id, payload, ["schools"], `Escola ${escola.nomeOficial}`);
  }

  public async salvarEscolasLote(escolas: Escola[]): Promise<boolean> {
    return this.gravarLoteDireto(
      "escolas",
      escolas.map(e => {
        const payload = { ...e } as Record<string, any>;
        if (!e.sessaoApoioTecnicoAtiva) {
          payload.sessaoApoioTecnicoAtiva = null;
        }
        return { id: e.id, dados: payload };
      }),
      ["schools"]
    );
  }

  public async encerrarSessaoApoioNoFirestore(escolaId: string, escolaSnapshot?: Escola): Promise<boolean> {
    if (!escolaId) return false;
    const agora = new Date().toISOString();
    const baseData: Record<string, any> = escolaSnapshot
      ? { ...escolaSnapshot, id: escolaId, sessaoApoioTecnicoAtiva: null, atualizadoEm: agora }
      : { id: escolaId, sessaoApoioTecnicoAtiva: null, atualizadoEm: agora };

    offlineStorage.adicionarPendencia(
      "escolas",
      "ATUALIZAR",
      `Encerramento apoio técnico (${escolaId})`,
      baseData,
      escolaId,
      ["schools"]
    );

    if (this.canUseFirestore() && firestoreDb) {
      try {
        const clearPayload = { sessaoApoioTecnicoAtiva: deleteField(), atualizadoEm: agora };
        const results = await withTimeout(
          Promise.allSettled([
            setDoc(doc(firestoreDb, "escolas", escolaId), clearPayload, { merge: true }),
            setDoc(doc(firestoreDb, "schools", escolaId), clearPayload, { merge: true })
          ]),
          3500
        );
        if (results !== FIRESTORE_TIMEOUT_TOKEN && results[0].status === 'fulfilled') {
          offlineStorage.removerPendenciaPorDocumento("escolas", escolaId);
          this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
          this.notificarStatus();
          return true;
        }
        if (results !== FIRESTORE_TIMEOUT_TOKEN && results[0].status === 'rejected') {
          this.registrarErroPermissao(results[0].reason);
        }
      } catch (err) {
        this.registrarErroPermissao(err);
      }
    }
    this.agendarProcessamentoPendencias();
    return false;
  }

  public async eliminarEscola(
    id: string,
    idsRelacionados?: {
      alunosIds?: string[];
      funcionariosIds?: string[];
      avaliacoesIds?: string[];
      notasEstudantesIds?: string[];
      notasConsolidadasIds?: string[];
      bibliotecaIds?: string[];
      mensagensIds?: string[];
      docConfigKeys?: string[];
    }
  ): Promise<boolean> {
    if (!id) return false;
    const syncedClean = () => {
      try {
        this.registrarIdsSincronizados('escolas', [], [id]);
        if (idsRelacionados?.alunosIds?.length) this.registrarIdsSincronizados('alunos', [], idsRelacionados.alunosIds);
        if (idsRelacionados?.funcionariosIds?.length) this.registrarIdsSincronizados('funcionarios', [], idsRelacionados.funcionariosIds);
      } catch {}
    };

    if (this.canUseFirestore() && firestoreDb) {
      try {
        const colecoesParaApagar = [
          "escolas", "schools", "alunos", "students", "turmas", "disciplinas", "atribuicoes",
          "funcionarios", "users", "transacoes_financeiras", "despesas_escolares", "patrimonio",
          "notas", "notas_estudantes", "avaliacoes", "juris", "termos_exame",
          "presencas", "presencas_alunos", "horarios", "mensagens", "biblioteca",
          "biblioteca_acessos", "biblioteca_arquivos", "recibos", "delegacoes_poderes",
          "acoes_delegadas_logs", "alteracoes_notas_direcao", "anos_lectivos_configs",
          "turnos_configs", "classes_configs", "cursos", "areas_formacao", "salas_aulas",
          "regras_mac", "tipos_avaliacao", "solicitacoes_nota", "solicitacoes_apoio",
          "relatorios_acontecimentos", "coordenacoes", "tipos_coordenacao",
          "relatorios_pedagogicos", "planos_atividades", "horarios_provas",
          "mapas_fiscalizacao", "atas_provas", "mapas_ferias", "estoque_limpeza",
          "movimentos_estoque_limpeza", "consultas_admissao", "registo_salarios", "comissoes_trabalho",
          "reunioes_comissoes", "visitas_supervisao", "fichas_avaliacao_desempenho", "regras_juri", "relatorios_encerramento", "auditoria", "sessoes_ativas",
          "historico_completo", "financas_pessoais", "configuracoes_documentos",
          "configuracoes_financeiras", "configuracoes_passes", "delegacoes_cobranca"
        ];

        const refsParaEliminar = new Map<string, ReturnType<typeof doc>>();
        const addRef = (col: string, docId: string) => {
          if (!col || !docId) return;
          refsParaEliminar.set(`${col}/${docId}`, doc(firestoreDb!, col, docId));
        };

        // 1. Documentos singleton indexados diretamente por escolaId
        addRef("escolas", id);
        addRef("schools", id);
        addRef("configuracoes_financeiras", id);
        addRef("configuracoes_passes", id);
        addRef("delegacoes_cobranca", id);

        // 2. Documentos relacionais explícitos (mesmo que não possuam escolaId gravado)
        (idsRelacionados?.alunosIds || []).forEach(aId => {
          addRef("alunos", aId);
          addRef("students", aId);
          addRef("historico_completo", aId);
        });
        (idsRelacionados?.funcionariosIds || []).forEach(fId => {
          addRef("funcionarios", fId);
          addRef("users", fId);
          addRef("financas_pessoais", fId);
          addRef("sessoes_ativas", fId);
        });
        (idsRelacionados?.avaliacoesIds || []).forEach(avId => addRef("avaliacoes", avId));
        (idsRelacionados?.notasEstudantesIds || []).forEach(nId => addRef("notas_estudantes", nId));
        (idsRelacionados?.notasConsolidadasIds || []).forEach(ncId => addRef("notas", ncId));
        (idsRelacionados?.bibliotecaIds || []).forEach(bId => addRef("biblioteca", bId));
        (idsRelacionados?.mensagensIds || []).forEach(mId => addRef("mensagens", mId));
        (idsRelacionados?.docConfigKeys || []).forEach(k => addRef("configuracoes_documentos", k));

        // 3. Consultas em paralelo por escolaId em todas as coleções
        await Promise.allSettled(
          colecoesParaApagar.map(async (colNome) => {
            try {
              const q = query(collection(firestoreDb!, colNome), where("escolaId", "==", id));
              const snap = await withTimeout(getDocs(q), 6500);
              if (snap !== FIRESTORE_TIMEOUT_TOKEN && !snap.empty) {
                snap.docs.forEach(d => addRef(colNome, d.id));
              }
            } catch {}
          })
        );

        // 4. Chunks de PDFs de biblioteca órfãos (caso docId esteja na lista)
        if (idsRelacionados?.bibliotecaIds?.length) {
          await Promise.allSettled(
            idsRelacionados.bibliotecaIds.map(async (docId) => {
              try {
                const qChunks = query(collection(firestoreDb!, "biblioteca_arquivos"), where("docId", "==", docId));
                const snapC = await withTimeout(getDocs(qChunks), 4500);
                if (snapC !== FIRESTORE_TIMEOUT_TOKEN && !snapC.empty) {
                  snapC.docs.forEach(d => addRef("biblioteca_arquivos", d.id));
                }
              } catch {}
            })
          );
        }

        const batchRes = await this.executarWriteBatchDeletes(Array.from(refsParaEliminar.values()));
        syncedClean();
        if (batchRes.ok) {
          offlineStorage.removerPendenciaPorDocumento("escolas", id);
          this.ultimaSincronizacao = new Date().toLocaleTimeString('pt-AO');
          this.notificarStatus();
          return true;
        }
      } catch (e) {
        this.registrarErroPermissao(e);
        console.warn('[SGE Firebase Sync] Erro ao eliminar escola em cascata no Firestore:', e);
      }
    }

    syncedClean();
    offlineStorage.adicionarPendencia(
      "escolas",
      "ELIMINAR_ESCOLA_CASCATA",
      `Eliminação total em cascata da escola ${id}`,
      { id, idsRelacionados },
      id,
      ["schools"]
    );
    this.queueMutationSeq++;
    this.notificarStatus();
    this.agendarProcessamentoPendencias(true);
    return false;
  }

  public async salvarDisciplina(disc: any): Promise<boolean> {
    return this.gravarDocumentoDireto("disciplinas", disc.id, disc, undefined, `Disciplina ${disc.nome}`);
  }

  public async salvarDisciplinasLote(discs: any[]): Promise<boolean> {
    return this.gravarLoteDireto("disciplinas", discs.map(d => ({ id: d.id, dados: d })));
  }

  public async eliminarDisciplina(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("disciplinas", id, undefined, `Remoção de disciplina ${id}`);
  }

  public async salvarAtribuicao(atrib: any): Promise<boolean> {
    return this.gravarDocumentoDireto("atribuicoes", atrib.id, atrib, undefined, `Atribuição docente ${atrib.id}`);
  }

  public async salvarAtribuicoesLote(atribs: any[]): Promise<boolean> {
    return this.gravarLoteDireto("atribuicoes", atribs.map(a => ({ id: a.id, dados: a })));
  }

  public async removerAtribuicao(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("atribuicoes", id, undefined, `Remoção de atribuição ${id}`);
  }

  public async salvarCoordenacao(coord: any): Promise<boolean> {
    return this.gravarDocumentoDireto("coordenacoes", coord.id, coord, undefined, `Coordenação ${coord.tipoCoordenacao || coord.id}`);
  }

  public async removerCoordenacao(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("coordenacoes", id, undefined, `Remoção de coordenação ${id}`);
  }

  public async salvarJuri(juri: any): Promise<boolean> {
    return this.gravarDocumentoDireto("juris", juri.id, juri, undefined, `Comissão de Júri ${juri.nomeJuri || juri.id}`);
  }

  public async eliminarJuri(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("juris", id, undefined, `Remoção de júri ${id}`);
  }

  public async salvarTermoExame(termo: any): Promise<boolean> {
    return this.gravarDocumentoDireto("termos_exame", termo.id, termo, undefined, `Termo de exame ${termo.id}`);
  }

  public async eliminarTermoExame(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("termos_exame", id, undefined, `Remoção de termo de exame ${id}`);
  }

  public async salvarAnoLectivoConfig(cfg: any): Promise<boolean> {
    return this.gravarDocumentoDireto("anos_lectivos_configs", cfg.id, cfg, undefined, `Ano letivo ${cfg.rotulo || cfg.id}`);
  }

  public async eliminarAnoLectivoConfig(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("anos_lectivos_configs", id, undefined, `Remoção de ano letivo ${id}`);
  }

  public async salvarAnosLectivosLista(anos: string[]): Promise<boolean> {
    return this.gravarDocumentoDireto("configuracao_sistema", "anos_lectivos", { id: "anos_lectivos", anos }, undefined, `Lista de anos letivos`);
  }

  public async salvarTurnoConfig(turno: any): Promise<boolean> {
    return this.gravarDocumentoDireto("turnos_configs", turno.id, turno, undefined, `Turno ${turno.nome}`);
  }

  public async eliminarTurnoConfig(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("turnos_configs", id, undefined, `Remoção de turno ${id}`);
  }

  public async salvarClasseConfig(classe: any): Promise<boolean> {
    return this.gravarDocumentoDireto("classes_configs", classe.id, classe, undefined, `Classe ${classe.nome}`);
  }

  public async salvarClassesLote(classes: any[]): Promise<boolean> {
    return this.gravarLoteDireto("classes_configs", classes.map(c => ({ id: c.id, dados: c })));
  }

  public async eliminarClasseConfig(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("classes_configs", id, undefined, `Remoção de classe ${id}`);
  }

  public async salvarCurso(curso: any): Promise<boolean> {
    return this.gravarDocumentoDireto("cursos", curso.id, curso, undefined, `Curso ${curso.nome}`);
  }

  public async eliminarCurso(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("cursos", id, undefined, `Remoção de curso ${id}`);
  }

  public async salvarAreaFormacao(area: any): Promise<boolean> {
    return this.gravarDocumentoDireto("areas_formacao", area.id, area, undefined, `Área de Formação ${area.nome}`);
  }

  public async eliminarAreaFormacao(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("areas_formacao", id, undefined, `Remoção de área de formação ${id}`);
  }

  public async salvarSalaAula(sala: any): Promise<boolean> {
    return this.gravarDocumentoDireto("salas_aulas", sala.id, sala, undefined, `Sala de Aula ${sala.nome}`);
  }

  public async eliminarSalaAula(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("salas_aulas", id, undefined, `Remoção de sala ${id}`);
  }

  public async salvarRegraMAC(regra: any): Promise<boolean> {
    return this.gravarDocumentoDireto("regras_mac", regra.id, regra, undefined, `Regra MAC ${regra.id}`);
  }

  public async salvarRegrasMACLote(regras: any[]): Promise<boolean> {
    return this.gravarLoteDireto("regras_mac", regras.map(r => ({ id: r.id, dados: r })));
  }

  public async salvarTipoAvaliacao(tipo: any): Promise<boolean> {
    return this.gravarDocumentoDireto("tipos_avaliacao", tipo.id, tipo, undefined, `Tipo de avaliação ${tipo.nome}`);
  }

  public async salvarTiposAvaliacaoLote(tipos: any[]): Promise<boolean> {
    return this.gravarLoteDireto("tipos_avaliacao", tipos.map(t => ({ id: t.id, dados: t })));
  }

  public async salvarSolicitacaoNota(sol: any): Promise<boolean> {
    return this.gravarDocumentoDireto("solicitacoes_nota", sol.id, sol, undefined, `Solicitação de nota ${sol.id}`);
  }

  public async salvarPresencaFuncionario(p: any): Promise<boolean> {
    const id = p.id || `${p.funcionarioId}_${p.data}`;
    return this.gravarDocumentoDireto("presencas", id, { ...p, id }, undefined, `Presença funcionário ${id}`);
  }

  public async salvarPresencasFuncionariosLote(items: any[]): Promise<boolean> {
    return this.gravarLoteDireto(
      "presencas",
      items.map(p => {
        const id = p.id || `${p.funcionarioId}_${p.data}`;
        return { id, dados: { ...p, id } };
      })
    );
  }

  public async eliminarPresencaFuncionario(funcionarioId: string, data: string, docId?: string): Promise<boolean> {
    const id = docId || `${funcionarioId}_${data}`;
    return this.eliminarDocumentoDireto("presencas", id, undefined, `Remoção presença ${id}`);
  }

  public async salvarPresencaAluno(item: any): Promise<boolean> {
    const id = item.id || `${item.alunoId}_${item.data}_${item.tempoLectivo}`;
    return this.gravarDocumentoDireto("presencas_alunos", id, { ...item, id }, undefined, `Presença aluno ${id}`);
  }

  public async salvarPresencasAlunosLote(items: any[]): Promise<boolean> {
    return this.gravarLoteDireto(
      "presencas_alunos",
      items.map(item => {
        const id = item.id || `${item.alunoId}_${item.data}_${item.tempoLectivo}`;
        return { id, dados: { ...item, id } };
      })
    );
  }

  public async salvarHorario(item: any): Promise<boolean> {
    return this.gravarDocumentoDireto("horarios", item.id, item, undefined, `Horário ${item.id}`);
  }

  public async salvarHorariosLote(itens: any[]): Promise<boolean> {
    return this.gravarLoteDireto(
      "horarios",
      (itens || []).map(item => ({ id: item.id, dados: item }))
    );
  }

  public async eliminarHorario(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("horarios", id, undefined, `Remoção de horário ${id}`);
  }

  public async eliminarHorariosLote(ids: string[]): Promise<boolean> {
    return this.eliminarLoteDireto("horarios", ids, undefined, `Remoção de horário`);
  }

  private async enviarChunksPdfParaFirestore(
    docId: string,
    base64: string,
    escolaId?: string,
    label?: string
  ): Promise<number> {
    if (!docId || !base64 || !this.canUseFirestore() || !firestoreDb) return 0;
    const progressKey = `sge_pdf_chunks_done_${docId}`;
    try {
      const totalChunks = Math.max(1, Math.ceil(base64.length / PDF_CHUNK_SIZE));
      const nowIso = new Date().toISOString();

      // Recuperar fragmentos já enviados em tentativas anteriores para retomar de onde parou sem reiniciar do 0
      const doneSet = new Set<number>();
      try {
        const rawDone = typeof localStorage !== 'undefined' ? localStorage.getItem(progressKey) : null;
        if (rawDone) {
          const parsed = JSON.parse(rawDone);
          if (parsed?.totalChunks === totalChunks && Array.isArray(parsed.done)) {
            parsed.done.forEach((n: number) => {
              if (Number.isInteger(n) && n >= 0 && n < totalChunks) doneSet.add(n);
            });
          }
        }
      } catch {}

      const persistProgress = () => {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(progressKey, JSON.stringify({ totalChunks, done: Array.from(doneSet) }));
          }
        } catch {}
      };

      const enviarChunkComRetry = async (chunkIdx: number): Promise<boolean> => {
        if (doneSet.has(chunkIdx)) return true;
        const slice = base64.slice(chunkIdx * PDF_CHUNK_SIZE, (chunkIdx + 1) * PDF_CHUNK_SIZE);
        const chunkId = `${docId}_chunk_${chunkIdx}`;

        for (let attempt = 0; attempt < 3; attempt++) {
          if (!this.canUseFirestore() || !firestoreDb) return false;
          const res = await withTimeout(
            setDoc(doc(firestoreDb, 'biblioteca_arquivos', chunkId), {
              id: chunkId,
              docId,
              escolaId: escolaId || '',
              chunkIndex: chunkIdx,
              totalChunks,
              data: slice,
              atualizadoEm: nowIso
            }),
            18000
          );
          if (res !== FIRESTORE_TIMEOUT_TOKEN) {
            doneSet.add(chunkIdx);
            return true;
          }
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
        return false;
      };

      const CONCURRENCY = 3;
      const pendingIndices = Array.from({ length: totalChunks }, (_, idx) => idx).filter((idx) => !doneSet.has(idx));

      for (let i = 0; i < pendingIndices.length; i += CONCURRENCY) {
        if (!this.canUseFirestore() || !firestoreDb) {
          persistProgress();
          return 0;
        }
        const batchIndices = pendingIndices.slice(i, i + CONCURRENCY);
        const results = await Promise.allSettled(batchIndices.map((idx) => enviarChunkComRetry(idx)));
        persistProgress();

        const pct = Math.min(95, 15 + Math.round((doneSet.size / Math.max(1, totalChunks)) * 80));
        this.atualizarProgresso(
          pct,
          `A sincronizar ficheiro "${label || docId}" (${doneSet.size}/${totalChunks} partes)...`
        );

        if (results.some((r) => r.status === 'rejected' || r.value === false)) {
          return 0;
        }
      }

      if (doneSet.size < totalChunks) return 0;
      try {
        if (typeof localStorage !== 'undefined') localStorage.removeItem(progressKey);
      } catch {}
      return totalChunks;
    } catch {
      return 0;
    }
  }

  public async salvarDocumentoBiblioteca(docItem: DocumentoBiblioteca): Promise<boolean> {
    if (!docItem?.id) return false;
    const docId = docItem.id;
    const isLink = docItem.tipoRecurso === 'Link';
    const metaPayload: DocumentoBiblioteca = {
      ...docItem,
      arquivoArmazenamentoId: isLink ? docItem.arquivoArmazenamentoId : docId,
      url: isLink ? docItem.url : '__idb_pdf__',
      arquivoUrl: isLink ? docItem.arquivoUrl : '__idb_pdf__',
      atualizadoEm: docItem.atualizadoEm || new Date().toISOString()
    };

    // Enfileira de imediato ANTES de qualquer upload para garantir persistência e retoma automática mesmo se fechar o separador
    offlineStorage.adicionarPendencia(
      'biblioteca',
      'ATUALIZAR',
      `Documento biblioteca ${docItem.titulo || docId}`,
      metaPayload,
      docId
    );
    this.notificarStatus();

    if (!isLink) {
      const b64Local = await offlineStorage.obterPdfBibliotecaBase64(docId);
      if (b64Local) {
        metaPayload.arquivoChunksCount = Math.max(1, Math.ceil(b64Local.length / PDF_CHUNK_SIZE));
        if (this.canUseFirestore() && firestoreDb) {
          const estavaEmSync = this.emSincronizacao;
          if (!estavaEmSync) {
            this.emSincronizacao = true;
            this.atualizarProgresso(12, `A enviar "${docItem.titulo || docId}" para a nuvem...`);
          }
          try {
            const uploaded = await this.enviarChunksPdfParaFirestore(docId, b64Local, docItem.escolaId, docItem.titulo);
            if (uploaded <= 0) {
              this.queueMutationSeq++;
              this.agendarProcessamentoPendencias(true);
              return false;
            }
            metaPayload.arquivoChunksCount = uploaded;
          } finally {
            if (!estavaEmSync) {
              this.emSincronizacao = false;
              this.atualizarProgresso(0, '');
              this.notificarStatus();
            }
          }
        } else {
          this.queueMutationSeq++;
          this.agendarProcessamentoPendencias(true);
          return false;
        }
      }
    }

    return this.gravarDocumentoDireto('biblioteca', docId, metaPayload, undefined, `Documento biblioteca ${docItem.titulo || docId}`);
  }

  public async baixarPdfBiblioteca(docItem: DocumentoBiblioteca): Promise<Blob | null> {
    if (!docItem?.id) return null;
    // 1. Verificar primeiro no dispositivo (IndexedDB — 100% instantâneo offline)
    const blobLocal = await offlineStorage.obterPdfBibliotecaBlob(docItem.id);
    if (blobLocal) return blobLocal;

    // 2. Suporte a dataURL legado guardado diretamente no documento
    const rawUrl = docItem.arquivoUrl || docItem.url || '';
    if (rawUrl.startsWith('data:') || (rawUrl.length > 100 && !rawUrl.startsWith('http') && rawUrl !== '__idb_pdf__')) {
      const parsedBlob = base64ToBlob(rawUrl, docItem.arquivoMimeType || 'application/pdf');
      if (parsedBlob) {
        await offlineStorage.salvarPdfBiblioteca(docItem.id, parsedBlob, {
          nome: docItem.arquivoNome || `${docItem.titulo}.pdf`,
          mimeType: docItem.arquivoMimeType || 'application/pdf',
          updatedAt: docItem.atualizadoEm
        });
        return parsedBlob;
      }
    }

    // 3. Descarregar fragmentos da nuvem Firestore quando online e guardar offline no dispositivo
    if (this.canUseFirestore() && firestoreDb) {
      try {
        const chunksData: string[] = [];
        const totalEsperado = Number(docItem.arquivoChunksCount || 0);
        if (totalEsperado > 0) {
          const indices = Array.from({ length: totalEsperado }, (_, i) => i);
          const snaps = await withTimeout(
            Promise.all(indices.map(i => getDoc(doc(firestoreDb!, 'biblioteca_arquivos', `${docItem.id}_chunk_${i}`)))),
            15000
          );
          if (snaps !== FIRESTORE_TIMEOUT_TOKEN) {
            const ordered = snaps
              .filter(s => s.exists())
              .map(s => s.data() as { chunkIndex: number; data: string })
              .sort((a, b) => a.chunkIndex - b.chunkIndex);
            if (ordered.length === totalEsperado) {
              ordered.forEach(c => chunksData.push(c.data));
            }
          }
        } else {
          const q = query(collection(firestoreDb, 'biblioteca_arquivos'), where('docId', '==', docItem.id));
          const snap = await withTimeout(getDocs(q), 12000);
          if (snap !== FIRESTORE_TIMEOUT_TOKEN && !snap.empty) {
            const ordered = snap.docs
              .map(d => d.data() as { chunkIndex: number; data: string })
              .sort((a, b) => a.chunkIndex - b.chunkIndex);
            ordered.forEach(c => chunksData.push(c.data));
          }
        }

        if (chunksData.length > 0) {
          const fullBase64 = chunksData.join('');
          const blob = base64ToBlob(fullBase64, docItem.arquivoMimeType || 'application/pdf');
          if (blob) {
            await offlineStorage.salvarPdfBiblioteca(docItem.id, blob, {
              nome: docItem.arquivoNome || `${docItem.titulo}.pdf`,
              mimeType: docItem.arquivoMimeType || 'application/pdf',
              updatedAt: docItem.atualizadoEm
            });
            return blob;
          }
        }
      } catch (err) {
        console.warn('[SGE Biblioteca] Erro ao descarregar PDF do Firebase:', err);
      }
    }

    // 4. Fallback para URL externa se existir e estiver online
    if (rawUrl && rawUrl.startsWith('http') && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const resp = await fetch(rawUrl);
        if (resp.ok) {
          const fetchedBlob = await resp.blob();
          await offlineStorage.salvarPdfBiblioteca(docItem.id, fetchedBlob, {
            nome: docItem.arquivoNome || `${docItem.titulo}.pdf`,
            mimeType: 'application/pdf'
          });
          return fetchedBlob;
        }
      } catch {}
    }

    return null;
  }

  public async eliminarDocumentoBiblioteca(docId: string, arquivoChunksCount?: number): Promise<boolean> {
    if (!docId) return false;
    await offlineStorage.removerPdfBiblioteca(docId);
    if (this.canUseFirestore() && firestoreDb) {
      try {
        const tasks: Promise<void>[] = [];
        if (arquivoChunksCount && arquivoChunksCount > 0) {
          for (let i = 0; i < arquivoChunksCount; i++) {
            tasks.push(deleteDoc(doc(firestoreDb, 'biblioteca_arquivos', `${docId}_chunk_${i}`)));
          }
        } else {
          const q = query(collection(firestoreDb, 'biblioteca_arquivos'), where('docId', '==', docId));
          const snap = await withTimeout(getDocs(q), 5000);
          if (snap !== FIRESTORE_TIMEOUT_TOKEN && !snap.empty) {
            snap.docs.forEach(d => tasks.push(deleteDoc(d.ref)));
          }
        }
        if (tasks.length > 0) {
          await withTimeout(Promise.allSettled(tasks), 7000);
        }
      } catch {}
    }
    return this.eliminarDocumentoDireto('biblioteca', docId, undefined, `Remoção documento biblioteca ${docId}`);
  }

  public async salvarAcessoBiblioteca(acesso: any): Promise<boolean> {
    return this.gravarDocumentoDireto("biblioteca_acessos", acesso.id, acesso, undefined, `Acesso biblioteca ${acesso.alunoNome || acesso.id}`);
  }

  public async salvarRecibo(rec: any): Promise<boolean> {
    return this.gravarDocumentoDireto("recibos", rec.id, rec, undefined, `Recibo ${rec.numeroRecibo || rec.id}`);
  }

  public async salvarConfiguracaoFinanceira(cfg: any): Promise<boolean> {
    return this.gravarDocumentoDireto("configuracoes_financeiras", cfg.escolaId, { ...cfg, id: cfg.escolaId }, undefined, `Configuração financeira ${cfg.escolaId}`);
  }

  public async salvarTransacaoFinanceira(tx: any): Promise<boolean> {
    return this.gravarDocumentoDireto("transacoes_financeiras", tx.id, tx, undefined, `Transação ${tx.numeroRecibo || tx.id}`);
  }

  public async eliminarTransacaoFinanceira(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("transacoes_financeiras", id, undefined, `Eliminação transação ${id}`);
  }

  public async salvarDespesaEscolar(d: any): Promise<boolean> {
    return this.gravarDocumentoDireto("despesas_escolares", d.id, d, undefined, `Despesa ${d.descricao || d.id}`);
  }

  public async eliminarDespesaEscolar(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("despesas_escolares", id, undefined, `Eliminação despesa ${id}`);
  }

  public async salvarItemPatrimonio(item: any): Promise<boolean> {
    return this.gravarDocumentoDireto("patrimonio", item.id, item, undefined, `Património ${item.nomeItem || item.id}`);
  }

  public async eliminarItemPatrimonio(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("patrimonio", id, undefined, `Eliminação património ${id}`);
  }

  public async salvarHistoricoEscolarCompleto(hist: any): Promise<boolean> {
    return this.gravarDocumentoDireto("historico_completo", hist.alunoId, { ...hist, id: hist.alunoId }, undefined, `Histórico escolar ${hist.alunoId}`);
  }

  public async salvarConfiguracaoPasses(escolaId: string, cfg: any): Promise<boolean> {
    return this.gravarDocumentoDireto("configuracoes_passes", escolaId, { ...cfg, id: escolaId, escolaId }, undefined, `Passes escola ${escolaId}`);
  }

  public async salvarAlteracaoNotaDirecao(reg: any): Promise<boolean> {
    return this.gravarDocumentoDireto("alteracoes_notas_direcao", reg.id, reg, undefined, `Retificação de nota ${reg.id}`);
  }

  public async salvarConfiguracaoDocumento(cfg: any): Promise<boolean> {
    const id = `${cfg.escolaId}_${cfg.tipoDocumento}`;
    return this.gravarDocumentoDireto("configuracoes_documentos", id, { ...cfg, id }, undefined, `Config documento ${id}`);
  }

  public async salvarDelegacoesCobranca(escolaId: string, lista: any[]): Promise<boolean> {
    return this.gravarDocumentoDireto("delegacoes_cobranca", escolaId, { id: escolaId, escolaId, lista }, undefined, `Delegações cobrança ${escolaId}`);
  }

  public async salvarDelegacaoPoderes(del: any): Promise<boolean> {
    return this.gravarDocumentoDireto("delegacoes_poderes", del.id, del, undefined, `Delegação de poderes ${del.id}`);
  }

  public async salvarAcaoDelegadaLog(log: any): Promise<boolean> {
    return this.gravarDocumentoDireto("acoes_delegadas_logs", log.id, log, undefined, `Ação delegada ${log.id}`);
  }

  public async salvarLogAuditoria(log: any): Promise<boolean> {
    if (!log?.id) return false;
    return this.gravarDocumentoDireto(
      "auditoria",
      log.id,
      { ...log, atualizadoEm: log.atualizadoEm || new Date().toISOString() },
      undefined,
      `Auditoria: ${log.acao || log.id}`
    );
  }

  public async salvarRelatorioAcontecimento(rel: any): Promise<boolean> {
    return this.gravarDocumentoDireto("relatorios_acontecimentos", rel.id, rel, undefined, `Relatório ${rel.titulo || rel.id}`);
  }

  public async eliminarRelatorioAcontecimento(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("relatorios_acontecimentos", id, undefined, `Eliminação de relatório ${id}`);
  }

  public async salvarTipoCoordenacao(tipo: any): Promise<boolean> {
    return this.gravarDocumentoDireto("tipos_coordenacao", tipo.id, tipo, undefined, `Tipo de Coordenação ${tipo.tipo || tipo.id}`);
  }

  public async removerTipoCoordenacao(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("tipos_coordenacao", id, undefined, `Eliminação de tipo de coordenação ${id}`);
  }

  public async salvarRelatorioPedagogico(rel: any): Promise<boolean> {
    return this.gravarDocumentoDireto("relatorios_pedagogicos", rel.id, rel, undefined, `Relatório Pedagógico ${rel.tituloDocumento || rel.id}`);
  }

  public async removerRelatorioPedagogico(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("relatorios_pedagogicos", id, undefined, `Eliminação de relatório pedagógico ${id}`);
  }

  public async salvarAtividadePlano(atv: any): Promise<boolean> {
    return this.gravarDocumentoDireto("planos_atividades", atv.id, atv, undefined, `Atividade do Plano ${atv.titulo || atv.id}`);
  }

  public async removerAtividadePlano(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("planos_atividades", id, undefined, `Eliminação de atividade do plano ${id}`);
  }

  public async salvarFinancasPessoais(dados: any): Promise<boolean> {
    if (!dados?.userId) return false;
    return this.gravarDocumentoDireto("financas_pessoais", dados.userId, { ...dados, id: dados.userId }, undefined, `Finanças pessoais ${dados.userId}`);
  }

  public async salvarHorarioProva(item: any): Promise<boolean> {
    return this.gravarDocumentoDireto("horarios_provas", item.id, item, undefined, `Horário de prova ${item.disciplinaNome || item.id}`);
  }

  public async eliminarHorarioProva(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("horarios_provas", id, undefined, `Eliminação de horário de prova ${id}`);
  }

  public async salvarMapaFiscalizacao(mapa: any): Promise<boolean> {
    return this.gravarDocumentoDireto("mapas_fiscalizacao", mapa.id, mapa, undefined, `Mapa de fiscalização ${mapa.turmaNome || mapa.id}`);
  }

  public async eliminarMapaFiscalizacao(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("mapas_fiscalizacao", id, undefined, `Eliminação de mapa de fiscalização ${id}`);
  }

  public async salvarAtaProva(ata: any): Promise<boolean> {
    return this.gravarDocumentoDireto("atas_provas", ata.id, ata, undefined, `Ata de prova ${ata.turmaNome || ata.id}`);
  }

  public async eliminarAtaProva(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("atas_provas", id, undefined, `Eliminação de ata de prova ${id}`);
  }

  public async salvarMapaFerias(item: any): Promise<boolean> {
    return this.gravarDocumentoDireto("mapas_ferias", item.id, item, undefined, `Mapa de Férias ${item.funcionarioNome || item.id}`);
  }

  public async eliminarMapaFerias(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("mapas_ferias", id, undefined, `Eliminação de férias ${id}`);
  }

  public async salvarMaterialLimpeza(item: any): Promise<boolean> {
    return this.gravarDocumentoDireto("estoque_limpeza", item.id, item, undefined, `Material de Limpeza ${item.nome || item.id}`);
  }

  public async eliminarMaterialLimpeza(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("estoque_limpeza", id, undefined, `Eliminação de material de limpeza ${id}`);
  }

  public async salvarMovimentoLimpeza(mov: any): Promise<boolean> {
    return this.gravarDocumentoDireto("movimentos_estoque_limpeza", mov.id, mov, undefined, `Movimento Limpeza ${mov.materialNome || mov.id}`);
  }

  public async eliminarMovimentoLimpeza(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("movimentos_estoque_limpeza", id, undefined, `Eliminação de movimento de limpeza ${id}`);
  }

  public async salvarConsultaAdmissao(consulta: any): Promise<boolean> {
    return this.gravarDocumentoDireto("consultas_admissao", consulta.id, consulta, undefined, `Consulta de admissão ${consulta.nomeCandidato || consulta.id}`);
  }

  public async eliminarConsultaAdmissao(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("consultas_admissao", id, undefined, `Eliminação de consulta de admissão ${id}`);
  }

  public async salvarRegistoSalario(reg: any): Promise<boolean> {
    return this.gravarDocumentoDireto("registo_salarios", reg.id, reg, undefined, `Folha salarial ${reg.funcionarioNome || reg.id}`);
  }

  public async salvarRegistosSalariosLote(regs: any[]): Promise<boolean> {
    return this.gravarLoteDireto("registo_salarios", regs.map(r => ({ id: r.id, dados: r })));
  }

  public async eliminarRegistoSalario(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("registo_salarios", id, undefined, `Eliminação de registo salarial ${id}`);
  }

  public async salvarComissaoTrabalho(comissao: any): Promise<boolean> {
    return this.gravarDocumentoDireto("comissoes_trabalho", comissao.id, comissao, undefined, `Comissão de trabalho ${comissao.nome || comissao.id}`);
  }

  public async eliminarComissaoTrabalho(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("comissoes_trabalho", id, undefined, `Eliminação de comissão de trabalho ${id}`);
  }

  public async salvarReuniaoComissao(reuniao: any): Promise<boolean> {
    return this.gravarDocumentoDireto("reunioes_comissoes", reuniao.id, reuniao, undefined, `Reunião comissão ${reuniao.titulo || reuniao.id}`);
  }

  public async eliminarReuniaoComissao(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("reunioes_comissoes", id, undefined, `Eliminação de reunião de comissão ${id}`);
  }

  public async salvarVisitaSupervisao(visita: any): Promise<boolean> {
    return this.gravarDocumentoDireto("visitas_supervisao", visita.id, visita, undefined, `Visita de supervisão ${visita.avaliadoNome || visita.id}`);
  }

  public async eliminarVisitaSupervisao(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("visitas_supervisao", id, undefined, `Eliminação de visita de supervisão ${id}`);
  }

  public async salvarFichaAvaliacaoDesempenho(ficha: any): Promise<boolean> {
    return this.gravarDocumentoDireto("fichas_avaliacao_desempenho", ficha.id, ficha, undefined, `Avaliação de desempenho ${ficha.funcionarioNome || ficha.id}`);
  }

  public async eliminarFichaAvaliacaoDesempenho(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("fichas_avaliacao_desempenho", id, undefined, `Eliminação de avaliação de desempenho ${id}`);
  }

  public async salvarRegraJuri(regra: any): Promise<boolean> {
    return this.gravarDocumentoDireto("regras_juri", regra.id, regra, undefined, `Regra de júri ${regra.criterio?.nome || regra.id}`);
  }

  public async eliminarRegraJuri(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("regras_juri", id, undefined, `Eliminação de regra de júri ${id}`);
  }

  public async salvarRelatorioEncerramento(relatorio: any): Promise<boolean> {
    return this.gravarDocumentoDireto("relatorios_encerramento", relatorio.id, relatorio, undefined, `Relatório de encerramento ${relatorio.anoLectivo || relatorio.id}`);
  }

  public async eliminarRelatorioEncerramento(id: string): Promise<boolean> {
    return this.eliminarDocumentoDireto("relatorios_encerramento", id, undefined, `Eliminação de relatório de encerramento ${id}`);
  }

  public async eliminarDadosAnoLectivoCascata(
    colecoesEIds: Array<{ colecao: string; ids: string[]; extraColecoes?: string[] }>
  ): Promise<void> {
    await Promise.allSettled(
      (colecoesEIds || [])
        .filter(item => item.ids && item.ids.length > 0)
        .map(item => this.eliminarLoteDireto(item.colecao, item.ids, item.extraColecoes, `Cascata Ano Letivo (${item.colecao})`))
    );
  }

  public async salvarSessaoAtiva(sessao: any): Promise<boolean> {
    if (!this.canUseFirestore() || !firestoreDb || !sessao?.userId) return false;
    try {
      await setDoc(doc(firestoreDb, "sessoes_ativas", sessao.userId), sanitizarParaFirestore(sessao), { merge: true });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Buscar Administrador Geral remoto no Firestore em paralelo com proteção contra internet lenta
   */
  public async buscarAdminGeralRemoto(timeoutMs: number = 5000): Promise<{ admin: Funcionario | null; timeout: boolean; erro: boolean }> {
    if (!this.canUseFirestore() || !firestoreDb) {
      return { admin: null, timeout: false, erro: true };
    }

    try {
      const timeoutPromise = new Promise<{ timeout: true }>((resolve) => {
        setTimeout(() => resolve({ timeout: true }), timeoutMs);
      });

      const queryPromise = (async (): Promise<{ admin: Funcionario | null; timeout: false; erro: boolean }> => {
        try {
          const [snap1, snap2] = await Promise.all([
            getDocs(query(collection(firestoreDb!, "funcionarios"), where("role", "==", "AdminGeral"), limit(1))).catch(() => null),
            getDocs(query(collection(firestoreDb!, "users"), where("role", "==", "AdminGeral"), limit(1))).catch(() => null)
          ]);

          const adminDoc = (snap1 && !snap1.empty) ? snap1.docs[0] : ((snap2 && !snap2.empty) ? snap2.docs[0] : null);
          if (adminDoc) {
            const rawAdmin = adminDoc.data() as Funcionario;
            const adminData: Funcionario = { ...rawAdmin, id: rawAdmin.id || adminDoc.id };
            this.atualizarUsuarioNoDispositivo(adminData);
            if (typeof window !== 'undefined') {
              localStorage.setItem('sge_admin_configured', 'true');
              localStorage.setItem('sge_setup_inicial_concluido', 'true');
            }
            return { admin: adminData, timeout: false, erro: false };
          }

          return { admin: null, timeout: false, erro: false };
        } catch (err) {
          console.warn('[SGE Firebase Sync] Erro interno ao buscar Admin Geral remoto:', err);
          return { admin: null, timeout: false, erro: true };
        }
      })();

      const resultado = await Promise.race([queryPromise, timeoutPromise]);
      if ('timeout' in resultado && resultado.timeout) {
        return { admin: null, timeout: true, erro: false };
      }

      return resultado as { admin: Funcionario | null; timeout: boolean; erro: boolean };
    } catch (e) {
      console.warn('[SGE Firebase Sync] Erro ao buscar Admin Geral remoto:', e);
      return { admin: null, timeout: false, erro: true };
    }
  }

  public getStatus(): SyncStatus {
    const isOnline = this.isOnline();
    let totalUsers = 0;
    try {
      if (typeof window !== 'undefined') {
        const funcs = getCachedLocal<any[]>(STORAGE_KEYS.FUNCIONARIOS, []);
        if (Array.isArray(funcs)) totalUsers = funcs.length;
      }
    } catch {}

    return {
      isOnline,
      modoOffline: !isOnline,
      firestoreDisponivel: this.canUseFirestore(),
      emSincronizacao: this.emSincronizacao,
      progressoPercentual: this.progressoPercentual,
      etapaAtual: this.etapaAtual,
      ultimaSincronizacao: this.ultimaSincronizacao,
      totalUsuariosSincronizados: totalUsers,
      totalPendentes: offlineStorage.obterTotalPendentes(),
      configSincronizada: true,
      permissaoNegada: this.permissaoNegadaDetectada
    };
  }

  public subscreverStatus(listener: (status: SyncStatus) => void): () => void {
    this.listeners.push(listener);
    listener(this.getStatus());
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notificarStatus() {
    const s = this.getStatus();
    this.listeners.forEach(l => l(s));
  }
}

export const firebaseSyncEngine = new FirebaseSyncEngine();
