import { periodicBackupService } from './periodicBackupService';
import { firebaseSyncEngine } from './firebaseSyncEngine';
import { offlineStorage } from './offlineStorage';

export type UpdateValidationStatus = 'idle' | 'validated' | 'retry_needed';

export interface AppUpdateState {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  offlineReady: boolean;
  updatingNow: boolean;
  lastCheckedAt: string | null;
  checkSource: 'sw' | 'version_json' | null;
  offlineNotice?: string | null;
  updateValidationStatus?: UpdateValidationStatus;
  validatedVersion?: string | null;
  updateValidationMessage?: string | null;
}

const RELOAD_GUARD_KEY = 'sge_last_update_reload_ts';
const DISMISSED_VERSION_KEY = 'sge_update_dismissed_version';
const STORAGE_BROADCAST_KEY = 'sge_update_broadcast_signal';
const PENDING_UPDATE_VALIDATION_KEY = 'sge_pending_update_validation';
const ACK_APPLIED_VERSION_KEY = 'sge_ack_applied_version';

function getCurrentBuildVersion(): string {
  try {
    return typeof __SGE_APP_VERSION__ !== 'undefined' ? __SGE_APP_VERSION__ : 'dev-local';
  } catch {
    return 'dev-local';
  }
}

function getCurrentBuildTime(): string {
  try {
    return typeof __SGE_BUILD_TIME__ !== 'undefined' ? __SGE_BUILD_TIME__ : '';
  } catch {
    return '';
  }
}

function getCurrentAppVersion(): string {
  if (typeof document === 'undefined') return '';
  try {
    const meta = document.querySelector('meta[name="sge-app-version"]');
    return meta?.getAttribute('content')?.trim() || '';
  } catch {
    return '';
  }
}

function wasRecentlyAcknowledged(version: string): boolean {
  if (!version || typeof localStorage === 'undefined') return false;
  try {
    const raw = localStorage.getItem(ACK_APPLIED_VERSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { version?: string; ts?: number };
    if (!parsed || typeof parsed.ts !== 'number') return false;
    if (Date.now() - parsed.ts > 2 * 60 * 1000) {
      localStorage.removeItem(ACK_APPLIED_VERSION_KEY);
      return false;
    }
    return parsed.version === version || parsed.version === '*';
  } catch {
    return false;
  }
}

function compararSemver(a: string, b: string): number {
  const parse = (v: string) =>
    String(v || '')
      .replace(/^[^0-9]*/, '')
      .split('.')
      .slice(0, 3)
      .map((n) => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) {
      return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
    }
  }
  return 0;
}

function normalizarBaseUrl(rawHref: string): string | null {
  try {
    const u = new URL(rawHref);
    let p = u.pathname || '/';
    if (/\/documentos$/i.test(p)) {
      p = `${p}/`;
    } else if (/\/docs$/i.test(p)) {
      p = `${p}/`;
    } else if (!p.endsWith('/')) {
      p = p.replace(/\/[^/]*$/, '/');
    }
    return `${u.origin}${p || '/'}`;
  } catch {
    return null;
  }
}

class AppUpdateService {
  private initialized = false;
  private handlingManualUpdate = false;
  private swRegistration: ServiceWorkerRegistration | null = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private checkInFlightPromise: Promise<{ hasUpdate: boolean; state: AppUpdateState }> | null = null;
  private listeners = new Set<(state: AppUpdateState) => void>();
  private state: AppUpdateState = {
    currentVersion: getCurrentBuildVersion(),
    latestVersion: null,
    updateAvailable: false,
    offlineReady: false,
    updatingNow: false,
    lastCheckedAt: null,
    checkSource: null,
    offlineNotice: null,
    updateValidationStatus: 'idle',
    validatedVersion: null,
    updateValidationMessage: null
  };

  public getState(): AppUpdateState {
    return { ...this.state };
  }

  public subscrever(cb: (state: AppUpdateState) => void): () => void {
    this.listeners.add(cb);
    cb(this.getState());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit() {
    const snapshot = this.getState();
    this.listeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {}
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sge_app_update_changed', { detail: snapshot }));
    }
  }

  private setState(partial: Partial<AppUpdateState>) {
    this.state = { ...this.state, ...partial };
    this.emit();
  }

  public isUpdateDismissed(): boolean {
    try {
      if (typeof sessionStorage === 'undefined') return false;
      const v = sessionStorage.getItem(DISMISSED_VERSION_KEY);
      return Boolean(v && this.state.latestVersion && v === this.state.latestVersion);
    } catch {
      return false;
    }
  }

  public dispensarBannerTemporariamente(): void {
    try {
      if (typeof sessionStorage !== 'undefined' && this.state.latestVersion) {
        sessionStorage.setItem(DISMISSED_VERSION_KEY, this.state.latestVersion);
      }
    } catch {}
    this.emit();
  }

  public dispensarValidacaoPosAtualizacao(): void {
    this.setState({
      updateValidationStatus: 'idle',
      validatedVersion: null,
      updateValidationMessage: null
    });
  }

  private validarAplicacaoPosReload(): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(PENDING_UPDATE_VALIDATION_KEY);
      if (!raw) return;
      const intent = JSON.parse(raw) as {
        fromVersion?: string;
        expectedVersion?: string;
        attemptedAt?: number;
        source?: string;
      };
      if (!intent || typeof intent.attemptedAt !== 'number') {
        localStorage.removeItem(PENDING_UPDATE_VALIDATION_KEY);
        return;
      }
      // Ignorar pedidos expirados (> 15 minutos)
      if (Date.now() - intent.attemptedAt > 15 * 60 * 1000) {
        localStorage.removeItem(PENDING_UPDATE_VALIDATION_KEY);
        return;
      }

      const atual = this.state.currentVersion;
      const esperada = intent.expectedVersion || '';
      const anterior = intent.fromVersion || '';
      const mudouDeVersao = Boolean(atual && anterior && atual !== anterior);
      const bateComEsperada = Boolean(esperada && !esperada.startsWith('Nova versão') && atual === esperada);

      localStorage.removeItem(PENDING_UPDATE_VALIDATION_KEY);

      if (bateComEsperada || mudouDeVersao || intent.source === 'sw' || esperada.startsWith('Nova versão')) {
        try {
          sessionStorage.removeItem(DISMISSED_VERSION_KEY);
          localStorage.setItem(
            ACK_APPLIED_VERSION_KEY,
            JSON.stringify({ version: atual || '*', ts: Date.now() })
          );
        } catch {}
        this.setState({
          updateAvailable: false,
          latestVersion: null,
          checkSource: null,
          updateValidationStatus: 'validated',
          validatedVersion: atual,
          updateValidationMessage: `Atualização ${atual} aplicada, validada e pronta a utilizar.`
        });
        setTimeout(() => {
          if (this.state.updateValidationStatus === 'validated') {
            this.dispensarValidacaoPosAtualizacao();
          }
        }, 7000);
      } else {
        // Caso a versão carregada ainda coincida com a anterior, limpar estado de aviso
        // e deixar a verificação real de rede confirmar se existe mesmo uma versão mais nova no servidor.
        this.setState({
          updateAvailable: false,
          latestVersion: null,
          checkSource: null,
          updateValidationStatus: 'idle',
          validatedVersion: null,
          updateValidationMessage: null
        });
      }
    } catch {
      try {
        localStorage.removeItem(PENDING_UPDATE_VALIDATION_KEY);
      } catch {}
    }
  }

  private obterCandidatosBaseUrl(): string[] {
    const bases = new Set<string>();
    if (typeof window === 'undefined') return [];

    try {
      const fromDocBase = normalizarBaseUrl(document.baseURI);
      if (fromDocBase) bases.add(fromDocBase);
    } catch {}

    try {
      const fromLoc = normalizarBaseUrl(window.location.href);
      if (fromLoc) bases.add(fromLoc);

      const path = window.location.pathname || '/';
      const origin = window.location.origin;

      const idxDocs = path.indexOf('/docs/');
      if (idxDocs !== -1) {
        bases.add(`${origin}${path.slice(0, idxDocs + 6)}`);
      } else if (/\/docs$/i.test(path)) {
        bases.add(`${origin}${path}/`);
      }

      const idxDocumentos = path.indexOf('/documentos/');
      if (idxDocumentos !== -1) {
        bases.add(`${origin}${path.slice(0, idxDocumentos + 12)}`);
      } else if (/\/documentos$/i.test(path)) {
        bases.add(`${origin}${path}/`);
      }

      if (window.location.hostname.toLowerCase().endsWith('.github.io')) {
        const segs = path.split('/').filter(Boolean);
        if (segs.length > 0 && segs[0].toLowerCase() !== 'docs' && segs[0].toLowerCase() !== 'documentos') {
          bases.add(`${origin}/${segs[0]}/`);
          bases.add(`${origin}/${segs[0]}/docs/`);
          bases.add(`${origin}/${segs[0]}/documentos/`);
        }
      }

      if (path.startsWith('/docs')) {
        bases.add(`${origin}/docs/`);
      }
      if (path.startsWith('/documentos')) {
        bases.add(`${origin}/documentos/`);
      }
      const lista = Array.from(bases);
      return lista.slice(0, 4);
    } catch {}

    return Array.from(bases).slice(0, 4);
  }

  private obterBaseUrlPrincipal(): string {
    const candidatos = this.obterCandidatosBaseUrl();
    if (candidatos.length > 0) return candidatos[0];
    return typeof window !== 'undefined' ? `${window.location.origin}/` : '/';
  }

  private extrairScriptPrincipalAtual(): string | null {
    if (typeof document === 'undefined') return null;
    try {
      const scripts = Array.from(document.querySelectorAll('script[type="module"][src]'));
      for (const s of scripts) {
        const src = s.getAttribute('src') || '';
        const match = src.match(/(assets\/index-[^"'?\s]+\.js)/i);
        if (match?.[1]) return match[1];
      }
    } catch {}
    return null;
  }

  public inicializar(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    this.validarAplicacaoPosReload();

    const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);

    // Canal entre separadores para sincronizar atualizações em Chrome, Firefox e Safari
    if ('BroadcastChannel' in window) {
      try {
        this.broadcastChannel = new BroadcastChannel('sge_app_update_channel');
        this.broadcastChannel.onmessage = (e) => {
          if (e.data?.type === 'SGE_RELOAD_AFTER_UPDATE') {
            this.verificarConectividadeReal().then((ok) => {
              if (ok) this.executarReloadSeguro(false);
            });
          } else if (e.data?.type === 'SGE_UPDATE_FOUND' && e.data.version) {
            const incomingVersion = String(e.data.version);
            if (incomingVersion !== this.state.currentVersion) {
              this.setState({
                updateAvailable: true,
                latestVersion: incomingVersion,
                checkSource: e.data.source || 'version_json',
                offlineNotice: null
              });
            }
          }
        };
      } catch {}
    }

    // Fallback para browsers Safari/iOS mais antigos via localStorage storage event
    window.addEventListener('storage', (ev) => {
      if (ev.key !== STORAGE_BROADCAST_KEY || !ev.newValue) return;
      try {
        const msg = JSON.parse(ev.newValue);
        if (msg?.type === 'SGE_RELOAD_AFTER_UPDATE') {
          this.verificarConectividadeReal().then((ok) => {
            if (ok) this.executarReloadSeguro(false);
          });
        } else if (msg?.type === 'SGE_UPDATE_FOUND' && msg.version) {
          const incomingVersion = String(msg.version);
          if (incomingVersion !== this.state.currentVersion) {
            this.setState({
              updateAvailable: true,
              latestVersion: incomingVersion,
              checkSource: msg.source || 'version_json',
              offlineNotice: null
            });
          }
        }
      } catch {}
    });

    if ('serviceWorker' in navigator) {
      try {
        const basePrincipal = this.obterBaseUrlPrincipal();
        const swUrl = isDev
          ? new URL('./sw-notifications.js', basePrincipal).href
          : new URL('./sw.js', basePrincipal).href;

        // Em produção, remover eventual SW isolado antigo (/sw-notifications.js) que compita com ./sw.js
        // Em desenvolvimento, remover eventual SW de produção (/sw.js) para não interferir com o reload local
        if (typeof navigator.serviceWorker.getRegistrations === 'function') {
          navigator.serviceWorker
            .getRegistrations()
            .then((regs) => {
              regs.forEach((r) => {
                const scriptUrl = r.active?.scriptURL || r.waiting?.scriptURL || r.installing?.scriptURL || '';
                if (!isDev && scriptUrl.endsWith('/sw-notifications.js')) {
                  r.unregister().catch(() => {});
                } else if (isDev && scriptUrl.endsWith('/sw.js')) {
                  r.unregister().catch(() => {});
                }
              });
            })
            .catch(() => {});
        }

        // Registo único com updateViaCache: 'none' para evitar competição entre múltiplos registos
        navigator.serviceWorker
          .register(swUrl, { scope: basePrincipal, updateViaCache: 'none' })
          .then((reg) => {
            this.vincularRegistration(reg);
            reg.update().catch(() => {});
            if (reg.active && !reg.waiting) {
              this.setState({ offlineReady: true });
            }
          })
          .catch(() => {});

        navigator.serviceWorker.ready
          .then((reg) => {
            this.vincularRegistration(reg);
            this.setState({ offlineReady: true });
          })
          .catch(() => {});

        // Detetar nova versão assim que o Service Worker encontrar um index.html atualizado
        navigator.serviceWorker.addEventListener('message', (ev: MessageEvent) => {
          const data = ev.data as { type?: string; version?: string } | null;
          if (data?.type === 'SGE_NEW_VERSION_HTML_DETECTED') {
            const incoming = String(data.version || '').trim();
            if (incoming && incoming === this.state.currentVersion) return;
            if (incoming && wasRecentlyAcknowledged(incoming)) return;
            if (incoming && incoming !== this.state.currentVersion) {
              this.marcarAtualizacaoDisponivel(incoming, 'version_json');
            } else {
              this.verificarAtualizacaoAgora().catch(() => {});
            }
          }
        });

        // Quando um novo SW assume controlo (Chrome/Edge/Firefox/Safari), recarregar apenas se estiver online
        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshing || this.handlingManualUpdate) return;
          if (typeof navigator !== 'undefined' && !navigator.onLine) return;
          refreshing = true;
          if (this.state.updatingNow) {
            this.executarReloadSeguro(true);
          }
        });
      } catch {}
    }

    // Verificação rápida (1.5s) + periódica (45s) + foco + reconexão
    setTimeout(() => {
      this.verificarAtualizacaoAgora().catch(() => {});
    }, 1500);

    setInterval(() => {
      if ((typeof navigator === 'undefined' || navigator.onLine) && (typeof document === 'undefined' || document.visibilityState === 'visible')) {
        this.verificarAtualizacaoAgora().catch(() => {});
      }
    }, 45 * 1000);

    window.addEventListener('online', () => {
      this.verificarAtualizacaoAgora().catch(() => {});
    });

    window.addEventListener('sge_rede_status_changed', (ev: Event) => {
      const detail = (ev as CustomEvent<{ online?: boolean }>).detail;
      if (detail?.online) {
        this.verificarAtualizacaoAgora().catch(() => {});
      }
    });

    window.addEventListener('focus', () => {
      this.verificarAtualizacaoAgora().catch(() => {});
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.verificarAtualizacaoAgora().catch(() => {});
      }
    });
  }

  private vincularRegistration(reg: ServiceWorkerRegistration) {
    this.swRegistration = reg;

    if (reg.waiting && !wasRecentlyAcknowledged(this.state.currentVersion)) {
      this.marcarAtualizacaoDisponivel(this.state.latestVersion || 'Nova versão disponível', 'sw');
    }

    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed') {
          if (navigator.serviceWorker.controller) {
            if (!wasRecentlyAcknowledged(this.state.currentVersion)) {
              this.marcarAtualizacaoDisponivel(this.state.latestVersion || 'Nova versão disponível', 'sw');
            }
          } else {
            this.setState({ offlineReady: true });
          }
        }
      });
    });
  }

  private marcarAtualizacaoDisponivel(version: string, source: 'sw' | 'version_json') {
    const cleanVersion = (version || '').trim() || 'Nova versão disponível';
    if (cleanVersion === this.state.currentVersion) return;
    if (wasRecentlyAcknowledged(cleanVersion)) return;

    // Nunca sobrescrever uma versão real detetada via version.json com o texto genérico de SW
    const isGenericNew = cleanVersion.startsWith('Nova versão');
    const currentLatest = this.state.latestVersion || '';
    const isCurrentReal = Boolean(currentLatest && !currentLatest.startsWith('Nova versão'));
    const nextVersion = isGenericNew && isCurrentReal ? currentLatest : cleanVersion;

    if (this.state.updateAvailable && this.state.latestVersion === nextVersion && this.state.checkSource === source) {
      return;
    }

    // Se chegou uma versão nova diferente da anteriormente dispensada, limpar dispensa para voltar a pedir aceitação
    try {
      if (typeof sessionStorage !== 'undefined' && !nextVersion.startsWith('Nova versão')) {
        const dismissed = sessionStorage.getItem(DISMISSED_VERSION_KEY);
        if (dismissed && dismissed !== nextVersion) {
          sessionStorage.removeItem(DISMISSED_VERSION_KEY);
        }
      }
    } catch {}

    this.setState({
      updateAvailable: true,
      latestVersion: nextVersion,
      checkSource: isCurrentReal && isGenericNew ? (this.state.checkSource || source) : source,
      offlineNotice: null
    });

    const payload = { type: 'SGE_UPDATE_FOUND', version: nextVersion, source, ts: Date.now() };
    try {
      this.broadcastChannel?.postMessage(payload);
    } catch {}
    try {
      localStorage.setItem(STORAGE_BROADCAST_KEY, JSON.stringify(payload));
    } catch {}
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sge_nova_versao_disponivel', { detail: { version: nextVersion, source } }));
    }
  }

  private obterCandidatosVersionUrl(): string[] {
    const ts = Date.now();
    const rand = Math.random().toString(36).slice(2, 7);
    const candidatos = new Set<string>();
    for (const base of this.obterCandidatosBaseUrl()) {
      try {
        candidatos.add(new URL(`version.json?t=${ts}&_r=${rand}&sge_check=${ts}`, base).href);
      } catch {}
    }
    return Array.from(candidatos);
  }

  private obterCandidatosHtmlUrl(): string[] {
    const ts = Date.now();
    const rand = Math.random().toString(36).slice(2, 7);
    const candidatos = new Set<string>();
    for (const base of this.obterCandidatosBaseUrl()) {
      try {
        candidatos.add(new URL(`index.html?_r=${rand}&sge_check=${ts}`, base).href);
      } catch {}
    }
    return Array.from(candidatos);
  }

  private extrairVersaoDeHtml(htmlTxt: string): string {
    if (!htmlTxt) return '';
    const metaTagMatch = htmlTxt.match(/<meta\b[^>]*name=["']sge-build-version["'][^>]*>/i);
    if (!metaTagMatch?.[0]) return '';
    const contentMatch = metaTagMatch[0].match(/content=["']([^"']+)["']/i);
    return contentMatch?.[1]?.trim() || '';
  }

  private extrairBuildTimeDeHtml(htmlTxt: string): string {
    if (!htmlTxt) return '';
    const metaTagMatch = htmlTxt.match(/<meta\b[^>]*name=["']sge-build-time["'][^>]*>/i);
    if (!metaTagMatch?.[0]) return '';
    const contentMatch = metaTagMatch[0].match(/content=["']([^"']+)["']/i);
    return contentMatch?.[1]?.trim() || '';
  }

  public getServiceWorkerRegistration(): ServiceWorkerRegistration | null {
    return this.swRegistration;
  }

  public async verificarAtualizacaoAgora(): Promise<{ hasUpdate: boolean; state: AppUpdateState }> {
    if (this.checkInFlightPromise) {
      return this.checkInFlightPromise;
    }
    this.checkInFlightPromise = this.executarVerificacaoAtualizacao().finally(() => {
      this.checkInFlightPromise = null;
    });
    return this.checkInFlightPromise;
  }

  private async executarVerificacaoAtualizacao(): Promise<{ hasUpdate: boolean; state: AppUpdateState }> {
    const nowIso = new Date().toISOString();
    let hasUpdate = false;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.setState({ lastCheckedAt: nowIso });
      return { hasUpdate: this.state.updateAvailable, state: this.getState() };
    }

    const fetchWithTimeout = async (url: string, timeoutMs: number): Promise<Response | null> => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const resp = await fetch(url, {
          method: 'GET',
          cache: 'no-store',
          signal: controller?.signal,
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache'
          }
        });
        if (timer) clearTimeout(timer);
        return resp;
      } catch {
        if (timer) clearTimeout(timer);
        return null;
      }
    };

    const localVersion = this.state.currentVersion;
    const localAppVersion = getCurrentAppVersion();
    const localBuildTimeStr = getCurrentBuildTime();
    const localBuildTimeMs = localBuildTimeStr ? Date.parse(localBuildTimeStr) || 0 : 0;

    // 1. Verificar manifesto version.json nos caminhos candidatos (priorizando o subpath ativo)
    let versionConfirmadaViaJson = false;
    let servidorNaMesmaVersao = false;
    try {
      const candidatos = this.obterCandidatosVersionUrl();
      const resultados = await Promise.allSettled(
        candidatos.map(async (versionUrl) => {
          const resp = await fetchWithTimeout(versionUrl, 3500);
          if (!resp || !resp.ok) return null;
          const rawText = await resp.text().catch(() => '');
          if (!rawText || rawText.trim().startsWith('<')) return null;
          const data = JSON.parse(rawText);
          const version = typeof data?.version === 'string' ? data.version.trim() : '';
          const appVersion = typeof data?.appVersion === 'string' ? data.appVersion.trim() : '';
          const buildTime = typeof data?.buildTime === 'string' ? data.buildTime.trim() : '';
          if (!version && !appVersion && !buildTime) return null;
          return { version, appVersion, buildTime };
        })
      );
      for (const r of resultados) {
        if (r.status === 'fulfilled' && r.value) {
          const remoteVersion = r.value.version || r.value.appVersion;
          const remoteAppVersion = r.value.appVersion;
          const remoteBuildMs = r.value.buildTime ? Date.parse(r.value.buildTime) || 0 : 0;
          const versaoMaisAntigaEmCache = Boolean(
            remoteBuildMs > 0 && localBuildTimeMs > 0 && remoteBuildMs < localBuildTimeMs - 1000
          );
          if (versaoMaisAntigaEmCache) {
            continue;
          }
          versionConfirmadaViaJson = true;
          const mudouSemver = Boolean(
            remoteAppVersion &&
            localAppVersion &&
            compararSemver(remoteAppVersion, localAppVersion) > 0
          );
          const buildMaisRecente = Boolean(
            remoteBuildMs &&
            localBuildTimeMs &&
            localVersion !== 'dev-local' &&
            remoteBuildMs > localBuildTimeMs + 1000
          );
          const mudouVersao = Boolean(
            remoteVersion &&
            localVersion &&
            localVersion !== 'dev-local' &&
            remoteVersion !== localVersion &&
            (!remoteBuildMs || !localBuildTimeMs || remoteBuildMs > localBuildTimeMs + 1000)
          );
          if (mudouSemver || mudouVersao || buildMaisRecente) {
            hasUpdate = true;
            this.marcarAtualizacaoDisponivel(remoteVersion || 'Nova versão disponível', 'version_json');
          } else {
            servidorNaMesmaVersao = true;
          }
          break;
        }
      }
    } catch {}

    // 2. Verificar diretamente o meta sge-build-version, sge-build-time E o hash do script principal no index.html remoto
    if (!hasUpdate && !servidorNaMesmaVersao && localVersion !== 'dev-local') {
      try {
        const localMainScript = this.extrairScriptPrincipalAtual();
        const htmlCandidatos = this.obterCandidatosHtmlUrl();
        const htmlResultados = await Promise.allSettled(
          htmlCandidatos.map(async (htmlUrl) => {
            const resp = await fetchWithTimeout(htmlUrl, 3500);
            if (!resp || !resp.ok) return '';
            return await resp.text().catch(() => '');
          })
        );
        for (const r of htmlResultados) {
          if (r.status !== 'fulfilled' || !r.value) continue;
          const htmlTxt = r.value;
          const htmlVersion = this.extrairVersaoDeHtml(htmlTxt);
          const htmlBuildTime = this.extrairBuildTimeDeHtml(htmlTxt);
          const htmlBuildMs = htmlBuildTime ? Date.parse(htmlBuildTime) || 0 : 0;
          const scriptMatch = htmlTxt.match(/assets\/index-[^"'?\s]+\.js/i);
          const remoteScript = scriptMatch?.[0] || '';
          if (!htmlVersion && !remoteScript && !htmlBuildMs) continue;
          if (htmlBuildMs > 0 && localBuildTimeMs > 0 && htmlBuildMs < localBuildTimeMs - 1000) {
            continue;
          }

          if (htmlBuildMs && localBuildTimeMs && htmlBuildMs > localBuildTimeMs + 1000) {
            hasUpdate = true;
            this.marcarAtualizacaoDisponivel(htmlVersion || 'Nova versão disponível', 'version_json');
            break;
          }
          if (htmlVersion && htmlVersion !== localVersion && (!htmlBuildMs || !localBuildTimeMs || htmlBuildMs > localBuildTimeMs + 1000)) {
            hasUpdate = true;
            this.marcarAtualizacaoDisponivel(htmlVersion, 'version_json');
            break;
          }
          if (localMainScript && remoteScript && remoteScript !== localMainScript) {
            hasUpdate = true;
            this.marcarAtualizacaoDisponivel(htmlVersion || `Nova versão (${remoteScript.slice(-10, -3)})`, 'version_json');
            break;
          }
          servidorNaMesmaVersao = true;
          break;
        }
      } catch {}
    }

    // 3. Verificar Service Worker diretamente (deteta SW novo mesmo se version.json ainda estiver a propagar)
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = this.swRegistration || (await navigator.serviceWorker.getRegistration().catch(() => null));
        if (reg) {
          this.swRegistration = reg;
          await reg.update().catch(() => {});
          if (reg.waiting) {
            if (servidorNaMesmaVersao && wasRecentlyAcknowledged(localVersion)) {
              // Ativar silenciosamente o SW idêntico que ficou preso sem voltar a mostrar o banner
              try {
                reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              } catch {}
            } else if (!wasRecentlyAcknowledged(localVersion)) {
              hasUpdate = true;
              this.marcarAtualizacaoDisponivel(this.state.latestVersion || 'Nova versão disponível', 'sw');
            }
          }
        }
      }
    } catch {}

    // Se o servidor confirmou que já estamos na mesma versão e não existe atualização real pendente, limpar o banner!
    if (!hasUpdate && (versionConfirmadaViaJson || servidorNaMesmaVersao)) {
      this.setState({
        updateAvailable: false,
        latestVersion: null,
        checkSource: null,
        lastCheckedAt: nowIso
      });
      return { hasUpdate: false, state: this.getState() };
    }

    if (!versionConfirmadaViaJson && this.state.updateAvailable) {
      hasUpdate = true;
    }

    this.setState({ lastCheckedAt: nowIso });
    return { hasUpdate: hasUpdate || this.state.updateAvailable, state: this.getState() };
  }

  private async verificarConectividadeReal(): Promise<boolean> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return false;
    }
    const urls = [...this.obterCandidatosVersionUrl(), ...this.obterCandidatosHtmlUrl()].slice(0, 4);
    const checks = await Promise.allSettled(
      urls.map(async (url) => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), 3000) : null;
        try {
          const resp = await fetch(url, {
            method: 'GET',
            cache: 'no-store',
            signal: controller?.signal,
            headers: {
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              Pragma: 'no-cache'
            }
          });
          if (timeoutId) clearTimeout(timeoutId);
          return resp.ok || resp.status < 500;
        } catch {
          if (timeoutId) clearTimeout(timeoutId);
          return false;
        }
      })
    );
    return checks.some((c) => c.status === 'fulfilled' && c.value === true);
  }

  private async limparCachesStaleEPreCaches(
    incluirWorkboxPrecache: boolean,
    incluirHtmlEManifesto: boolean = false
  ): Promise<void> {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => {
            if (k.includes('google-fonts') || k.includes('gstatic-fonts')) {
              return false;
            }
            if (
              !incluirHtmlEManifesto &&
              (k.includes('sge-html-navigation-cache') || k.includes('sge-offline-manifest-cache'))
            ) {
              return false;
            }
            if (!incluirWorkboxPrecache && k.includes('workbox-precache')) return false;
            return true;
          })
          .map((k) => caches.delete(k).catch(() => {}))
      );
    } catch {}
  }

  private executarReloadSeguro(forceManual: boolean = false) {
    if (typeof window === 'undefined') return;
    if (!forceManual) {
      try {
        const lastReload = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
        if (Date.now() - lastReload < 10000) {
          return;
        }
      } catch {}
    }
    try {
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
      if (this.state.latestVersion && !this.state.latestVersion.startsWith('Nova versão')) {
        sessionStorage.removeItem(DISMISSED_VERSION_KEY);
      }
      if (typeof localStorage !== 'undefined') {
        const expected = this.state.latestVersion || 'Nova versão';
        localStorage.setItem(
          PENDING_UPDATE_VALIDATION_KEY,
          JSON.stringify({
            fromVersion: this.state.currentVersion,
            expectedVersion: expected,
            source: this.state.checkSource || 'version_json',
            attemptedAt: Date.now()
          })
        );
        localStorage.setItem(
          ACK_APPLIED_VERSION_KEY,
          JSON.stringify({
            version: !expected.startsWith('Nova versão') ? expected : this.state.currentVersion || '*',
            ts: Date.now()
          })
        );
        localStorage.removeItem(STORAGE_BROADCAST_KEY);
      }
    } catch {}
    try {
      const url = new URL(window.location.href);
      url.searchParams.set(
        '_sge_v',
        this.state.latestVersion && !this.state.latestVersion.startsWith('Nova versão')
          ? this.state.latestVersion
          : String(Date.now())
      );
      url.searchParams.set('_t', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  }

  public async aplicarAtualizacaoESincronizar(): Promise<void> {
    if (this.state.updatingNow) return;
    this.handlingManualUpdate = true;
    this.setState({ updatingNow: true, offlineNotice: null });

    let podeRecarregar = false;

    try {
      // 0. Garantir espelhamento imediato para IndexedDB antes de qualquer operação
      offlineStorage.flushEspelhoSync();

      // 1. Snapshot de segurança em IndexedDB antes de atualizar
      await periodicBackupService
        .criarSnapshotAgora('pre_atualizacao', 'Salvaguarda automática antes de atualizar a versão do sistema')
        .catch(() => {});

      // 2. Verificar conectividade real antes de limpar caches ou reiniciar (evita travar utilizadores sem internet)
      const online = await this.verificarConectividadeReal();
      if (!online) {
        this.setState({
          updatingNow: false,
          offlineNotice:
            'Sem ligação à internet neste momento. Pode continuar a trabalhar normalmente offline; a atualização será aplicada quando estiver online.'
        });
        return;
      }

      // 3. Escoar fila offline pendente para a nuvem com internet ativa (até 8s antes de reiniciar)
      await Promise.race([
        firebaseSyncEngine.processarPendenciasOffline().catch(() => {}),
        new Promise<void>((r) => setTimeout(r, 8000))
      ]);

      // 4. Atualizar Service Worker e limpar caches antigos para garantir carregamento imediato da versão nova
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = this.swRegistration || (await navigator.serviceWorker.getRegistration().catch(() => null));
        if (reg) {
          this.swRegistration = reg;
          await reg.update().catch(() => {});
          if (reg.installing) {
            await new Promise<void>((resolve) => {
              const timer = setTimeout(resolve, 2500);
              reg.installing?.addEventListener('statechange', () => {
                if (reg.installing?.state === 'installed' || reg.waiting) {
                  clearTimeout(timer);
                  resolve();
                }
              });
            });
          }
        }
      }

      // Limpar TODAS as caches da app (incluindo HTML, refresh e manifesto) para garantir que o reload carrega a versão nova
      const temSwEmEspera = Boolean(this.swRegistration?.waiting);
      await this.limparCachesStaleEPreCaches(true, true);

      if (temSwEmEspera && this.swRegistration?.waiting) {
        const waitingSw = this.swRegistration.waiting;
        let controllerChanged = false;
        await new Promise<void>((resolve) => {
          let resolved = false;
          const done = () => {
            if (!resolved) {
              resolved = true;
              resolve();
            }
          };
          const timer = setTimeout(done, 2500);
          navigator.serviceWorker.addEventListener(
            'controllerchange',
            () => {
              controllerChanged = true;
              clearTimeout(timer);
              done();
            },
            { once: true }
          );
          try {
            waitingSw.postMessage({ type: 'SKIP_WAITING' });
          } catch {
            clearTimeout(timer);
            done();
          }
        });

        // Se o SW antigo não cedeu controlo a tempo e ainda há SW preso em espera, cancelar registo para evitar loop infinito da notificação
        if (!controllerChanged && this.swRegistration?.waiting) {
          await this.swRegistration.unregister().catch(() => {});
          this.swRegistration = null;
        }
      }

      // Atualizar in-place o Service Worker mantendo o shell offline funcional caso a ligação oscile após o reload
      if (!temSwEmEspera && this.swRegistration) {
        await this.swRegistration.update().catch(() => {});
      }

      // Gravar o novo index.html diretamente na cache de navegação para garantir abertura imediata mesmo offline após o reload
      try {
        if (typeof caches !== 'undefined') {
          const base = this.obterBaseUrlPrincipal();
          const freshUrl = new URL(`index.html?_sge_fresh=${Date.now()}`, base).href;
          const freshResp = await fetch(freshUrl, { cache: 'reload' });
          const ct = (freshResp.headers.get('content-type') || '').toLowerCase();
          if (freshResp.ok && freshResp.status === 200 && ct.includes('text/html')) {
            const navCache = await caches.open('sge-html-navigation-cache');
            await navCache.put(new URL('index.html', base).href, freshResp.clone());
            await navCache.put(base, freshResp.clone());
          }
        }
      } catch {}

      try {
        localStorage.removeItem(STORAGE_BROADCAST_KEY);
      } catch {}
      const reloadPayload = { type: 'SGE_RELOAD_AFTER_UPDATE', ts: Date.now() };
      try {
        this.broadcastChannel?.postMessage(reloadPayload);
      } catch {}

      // Limpar imediatamente o estado do aviso para nunca reaparecer durante a transição
      this.setState({
        updateAvailable: false,
        latestVersion: null,
        checkSource: null
      });

      podeRecarregar = true;
    } finally {
      if (podeRecarregar) {
        this.executarReloadSeguro(true);
      } else {
        this.handlingManualUpdate = false;
        this.setState({ updatingNow: false });
      }
    }
  }
}

export const appUpdateService = new AppUpdateService();
