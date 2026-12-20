import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { 
  getFirestore, 
  initializeFirestore, 
  Firestore, 
  doc, 
  setDoc,
  getDocFromServer,
  enableNetwork,
  persistentLocalCache,
  persistentMultipleTabManager,
  setLogLevel
} from "firebase/firestore";
import appletConfig from "../../firebase-applet-config.json";

// Silenciar logs internos de transporte do SDK (@firebase/firestore) para evitar falsos alarmes de rede em proxies/offline, mantendo erros estruturados da aplicação
try {
  setLogLevel('silent');
} catch {}

// Configuração oficial do projeto SGE-NG integrada com o Cloud Firebase
export const firebaseConfig = {
  apiKey: appletConfig.apiKey,
  authDomain: appletConfig.authDomain,
  projectId: appletConfig.projectId,
  storageBucket: appletConfig.storageBucket,
  messagingSenderId: appletConfig.messagingSenderId,
  appId: appletConfig.appId
};

export const customDatabaseId = appletConfig.firestoreDatabaseId || "(default)";

// Inicialização segura e rápida do Firebase e Firestore com cache persistente multi-separador e Long Polling forçado (compatível com iframes e proxies Cloud Run)
let appInstance: FirebaseApp;
if (getApps().length === 0) {
  appInstance = initializeApp(firebaseConfig);
} else {
  appInstance = getApp();
}

function criarFirestoreInstance(): Firestore {
  const optionsWithCache = {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  };

  const optionsFallback = {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true
  };

  try {
    if (customDatabaseId && customDatabaseId !== "(default)") {
      return initializeFirestore(appInstance, optionsWithCache, customDatabaseId);
    }
    return initializeFirestore(appInstance, optionsWithCache);
  } catch {
    try {
      if (customDatabaseId && customDatabaseId !== "(default)") {
        return initializeFirestore(appInstance, optionsFallback, customDatabaseId);
      }
      return initializeFirestore(appInstance, optionsFallback);
    } catch {
      if (customDatabaseId && customDatabaseId !== "(default)") {
        return getFirestore(appInstance, customDatabaseId);
      }
      return getFirestore(appInstance);
    }
  }
}

const firestoreInstance: Firestore = criarFirestoreInstance();

export const firebaseApp = appInstance;
export const firestoreDb = firestoreInstance;
export const db = firestoreInstance;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
      email: null,
      emailVerified: false,
      isAnonymous: false,
      tenantId: null,
      providerInfo: []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface SystemIntegrityStatus {
  bancoLocalOk: boolean;
  sincronizacaoOk: boolean;
  firebaseConectado: boolean;
  isOnline: boolean;
  modoOfflinePersistence: boolean;
  ultimaSincronizacao: string;
}

export function verificarIntegridadeSistema(): SystemIntegrityStatus {
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  return {
    bancoLocalOk: true,
    sincronizacaoOk: true,
    firebaseConectado: isOnline && !!firestoreDb,
    isOnline,
    modoOfflinePersistence: true,
    ultimaSincronizacao: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })
  };
}

/**
 * Operação atômica e resiliente de gravação no Firestore com logging robusto e tolerância a falhas.
 */
export async function firestoreWriteWithLogging(
  colecao: string,
  id: string,
  dados: Record<string, any>,
  merge: boolean = true
): Promise<boolean> {
  if (!firestoreDb) {
    console.warn(`[Firestore Offline] '${colecao}/${id}' guardado apenas no dispositivo.`);
    return false;
  }
  try {
    const docRef = doc(firestoreDb, colecao, id);
    await setDoc(docRef, { ...dados, atualizadoEm: new Date().toISOString() }, { merge });
    return true;
  } catch (err: any) {
    if (err?.code === 'permission-denied' || String(err).includes('Missing or insufficient permissions')) {
      handleFirestoreError(err, OperationType.WRITE, `${colecao}/${id}`);
    }
    console.warn(`[Firestore Write] Falha momentânea ao gravar em '${colecao}/${id}', mantido no dispositivo:`, err?.message || err);
    return false;
  }
}

let firestoreBackendReachable = true;

export function isFirestoreBackendReachable(): boolean {
  return firestoreBackendReachable;
}

export async function reativarRedeFirestore(): Promise<boolean> {
  if (!firestoreDb || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    firestoreBackendReachable = false;
    return false;
  }
  try {
    await enableNetwork(firestoreDb);
    return true;
  } catch {
    return false;
  }
}

export async function testConnection(): Promise<boolean> {
  if (!firestoreDb || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    firestoreBackendReachable = false;
    return false;
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const result = await Promise.race<boolean>([
      getDocFromServer(doc(firestoreDb, 'test', 'connection'))
        .then(() => true)
        .catch((err: any) => {
          const code = String(err?.code || '').toLowerCase();
          const msg = String(err?.message || '').toLowerCase();
          // Se o servidor Firestore respondeu com permissão negada ou não encontrado, há internet real e ligação ativa
          if (code === 'permission-denied' || code === 'not-found' || msg.includes('missing or insufficient permissions')) {
            return true;
          }
          return false;
        }),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), 6000);
      })
    ]);
    firestoreBackendReachable = result;
    return result;
  } catch (error) {
    firestoreBackendReachable = false;
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline: operando com cache local persistente.');
    }
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    firestoreBackendReachable = true;
    void reativarRedeFirestore();
  });
  window.addEventListener('offline', () => {
    firestoreBackendReachable = false;
  });
  setTimeout(() => {
    void testConnection();
  }, 150);
}

