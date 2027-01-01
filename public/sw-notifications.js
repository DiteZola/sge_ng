// Service Worker Notifications & Offline App-Shell Handler for SKOLA360
// Handles Push events, Offline/Closed-Browser Scheduled Alerts (PeriodicSync, Sync, TimestampTrigger),
// Shared IndexedDB Reminder State, Notification Click deep-linking, and Offline App-Shell Caching.

const IS_WORKBOX = typeof self.__WB_MANIFEST !== 'undefined';
const SGE_APP_SHELL_CACHE = 'sge-ng-app-shell-v5';
const SGE_RUNTIME_CACHE = 'sge-ng-runtime-v5';

const REMINDER_DB_NAME = 'SGE_NG_SW_REMINDERS_DB';
const REMINDER_DB_VERSION = 1;
const REMINDER_STORE = 'state';

const SCOPE_URL = (self.registration && self.registration.scope) || new URL('./', self.location.href).href;
function scopeUrl(rel = '') {
  try {
    return new URL(rel, SCOPE_URL).href;
  } catch {
    return rel || './';
  }
}

const SGE_APP_SHELL_URLS = [
  '',
  'index.html',
  'manifest.json',
  'icon.svg',
  'favicon.ico',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'apple-touch-icon.png',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png'
].map((p) => scopeUrl(p));

function isViteDevRequest(url) {
  const p = url.pathname;
  return (
    p.startsWith('/src/') ||
    p.startsWith('/@') ||
    p.startsWith('/node_modules/') ||
    p.includes('.hot-update.') ||
    p.startsWith('/api/') ||
    p.endsWith('/version.json') ||
    p.endsWith('/sw.js') ||
    p.endsWith('/sw-notifications.js') ||
    url.searchParams.has('sge_check') ||
    url.searchParams.has('_sge_v') ||
    url.searchParams.has('ping') ||
    url.searchParams.has('v') ||
    url.searchParams.has('t')
  );
}

function isImmutableOrStaticAsset(url) {
  const p = url.pathname;
  if (isViteDevRequest(url)) return false;
  return (
    url.href.startsWith(scopeUrl('assets/')) ||
    /\.(png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot|css|mjs|js|json|webmanifest)$/i.test(p)
  );
}

// ==========================================
// INDEXEDDB PARTILHADO PARA LEMBRETES OFFLINE / BROWSER FECHADO
// ==========================================
function openReminderDB() {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(REMINDER_DB_NAME, REMINDER_DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(REMINDER_STORE)) {
          db.createObjectStore(REMINDER_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readReminderRecord(id) {
  const db = await openReminderDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(REMINDER_STORE, 'readonly');
      const store = tx.objectStore(REMINDER_STORE);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeReminderRecord(record) {
  const db = await openReminderDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(REMINDER_STORE, 'readwrite');
      const store = tx.objectStore(REMINDER_STORE);
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function parseMinutos(hhmm) {
  if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return null;
  const parts = hhmm.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function formatMinutos(totalMin) {
  const norm = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getLocalDateIso(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizarTextoDiaSW(txt) {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function isDiaLetivoAutorizadoSW(state, now) {
  const mapaDias = {
    0: 'Domingo',
    1: 'Segunda-feira',
    2: 'Terça-feira',
    3: 'Quarta-feira',
    4: 'Quinta-feira',
    5: 'Sexta-feira',
    6: 'Sábado'
  };
  const day = now.getDay();
  const diaHoje = mapaDias[day];
  if (!diaHoje) return { ativo: false, diaHoje: '' };

  const dataHoje = getLocalDateIso(now);
  const cfgFds = state.diasEstudoTrabalhoFimDeSemana || null;
  const datasEspecificas = Array.isArray(cfgFds && cfgFds.datasEspecificas) ? cfgFds.datasEspecificas : [];
  const dataEspecificaAutorizada = datasEspecificas.includes(dataHoje);
  const horarios = Array.isArray(state.horarios) ? state.horarios : [];
  const temAulaNoDia = horarios.some((h) => h && h.diaSemana === diaHoje);

  if (day === 0) {
    const ok = Boolean((cfgFds && cfgFds.domingoAtivo) || dataEspecificaAutorizada || temAulaNoDia);
    return { ativo: ok, diaHoje };
  }
  if (day === 6) {
    const ok = Boolean((cfgFds && cfgFds.sabadoAtivo) || dataEspecificaAutorizada || temAulaNoDia);
    return { ativo: ok, diaHoje };
  }

  const eventos = Array.isArray(state.eventosCalendario) ? state.eventosCalendario : [];
  const bloqueioHoje = eventos.find((ev) => {
    if (!ev || !ev.dataInicio) return false;
    const fim = ev.dataFim || ev.dataInicio;
    if (dataHoje < ev.dataInicio || dataHoje > fim) return false;
    const tipoNorm = normalizarTextoDiaSW(ev.tipo);
    const tituloNorm = normalizarTextoDiaSW(ev.titulo);
    if (
      tituloNorm.includes('estudo') ||
      tituloNorm.includes('trabalho escolar') ||
      tipoNorm.includes('avaliacao') ||
      tipoNorm.includes('exame')
    ) {
      return false;
    }
    return (
      tipoNorm.includes('feriado') ||
      tipoNorm.includes('pausa') ||
      tipoNorm.includes('ferias') ||
      tipoNorm.includes('suspens') ||
      tipoNorm.includes('nao letivo')
    );
  });

  if (bloqueioHoje && !dataEspecificaAutorizada) {
    return { ativo: false, diaHoje };
  }

  return { ativo: true, diaHoje };
}

function computeDueLessonReminders(state, now) {
  if (!state || !state.prefs) return [];
  const prefs = state.prefs;
  if (!prefs.notificarMudancaTempo && !prefs.notificarTerminoTempo) return [];

  const statusDia = isDiaLetivoAutorizadoSW(state, now);
  if (!statusDia.ativo || !statusDia.diaHoje) return [];
  const diaHoje = statusDia.diaHoje;

  const minutosAgora = now.getHours() * 60 + now.getMinutes();
  const dataHoje = getLocalDateIso(now);
  const icon = state.escolaIcon || scopeUrl('pwa-192x192.png');
  const candidatos = [];
  const temposCobertos = new Set();

  const horarios = Array.isArray(state.horarios) ? state.horarios : [];
  const horariosHoje = horarios.filter((h) => {
    if (!h || h.diaSemana !== diaHoje) return false;
    if (state.userRole === 'Professor') {
      return (
        h.professorId === state.userId ||
        (h.professorNome &&
          state.userNome &&
          String(h.professorNome).toLowerCase() === String(state.userNome).toLowerCase())
      );
    }
    return true;
  });

  horariosHoje.forEach((h) => {
    const minIni = parseMinutos(h.horaInicio);
    const minFim = parseMinutos(h.horaFim);
    if (minIni === null || minFim === null) return;
    const turmaRotulo = h.turmaNome ? `${h.classe} - ${h.turmaNome}` : h.classe || 'Turma';

    if (prefs.notificarMudancaTempo && prefs.avisoPrevio5Min) {
      const targetMin = minIni - 5;
      temposCobertos.add(`START5_${h.numeroTempo}`);
      candidatos.push({
        targetMin,
        dedupeKey: `${dataHoje}_${h.id}_AVISO5_${formatMinutos(targetMin)}`,
        title: `⏰ Faltam 5 min para o ${h.numeroTempo}º Tempo`,
        body: `Mudança de tempo às ${h.horaInicio}: ${h.disciplinaNome} (${turmaRotulo}). Sala ${h.sala || '—'}.`,
        tag: `sge-tempo-pre-${h.id}-${dataHoje}`,
        icon,
        categoria: 'MUDANCA_TEMPO',
        tab: 'horarios',
        entityId: h.id,
        urgente: false
      });
    }

    if (prefs.notificarMudancaTempo) {
      temposCobertos.add(`START_${h.numeroTempo}`);
      candidatos.push({
        targetMin: minIni,
        dedupeKey: `${dataHoje}_${h.id}_INICIO_${h.horaInicio}`,
        title: `🔔 Mudança de Tempo: Início do ${h.numeroTempo}º Tempo`,
        body: `${h.disciplinaNome} iniciou às ${h.horaInicio} (${turmaRotulo}). Sala ${h.sala || '—'}.`,
        tag: `sge-tempo-ini-${h.id}-${dataHoje}`,
        icon,
        categoria: 'MUDANCA_TEMPO',
        tab: 'horarios',
        entityId: h.id,
        urgente: false
      });
    }

    if (prefs.notificarTerminoTempo && prefs.avisoPrevio5Min) {
      const targetMin = minFim - 5;
      temposCobertos.add(`END5_${h.numeroTempo}`);
      candidatos.push({
        targetMin,
        dedupeKey: `${dataHoje}_${h.id}_FIM5_${formatMinutos(targetMin)}`,
        title: `⏱️ Faltam 5 min para Término do ${h.numeroTempo}º Tempo`,
        body: `A aula de ${h.disciplinaNome} (${turmaRotulo}) termina às ${h.horaFim}. Prepare o sumário.`,
        tag: `sge-tempo-prefim-${h.id}-${dataHoje}`,
        icon,
        categoria: 'TERMINO_TEMPO',
        tab: 'horarios',
        entityId: h.id,
        urgente: false
      });
    }

    if (prefs.notificarTerminoTempo) {
      temposCobertos.add(`END_${h.numeroTempo}`);
      candidatos.push({
        targetMin: minFim,
        dedupeKey: `${dataHoje}_${h.id}_FIM_${h.horaFim}`,
        title: `⏹️ Término do ${h.numeroTempo}º Tempo Letivo`,
        body: `O tempo de ${h.disciplinaNome} (${turmaRotulo}) terminou às ${h.horaFim}.`,
        tag: `sge-tempo-fim-${h.id}-${dataHoje}`,
        icon,
        categoria: 'TERMINO_TEMPO',
        tab: 'horarios',
        entityId: h.id,
        urgente: false
      });
    }
  });

  // Tempos letivos gerais da escola + turnos
  const slotsGerais = [];
  const temposHorarios = Array.isArray(state.temposHorarios) ? state.temposHorarios : [];
  temposHorarios.forEach((t) => {
    const ini = parseMinutos(t.inicio);
    const fim = parseMinutos(t.fim);
    if (ini === null || fim === null) return;
    slotsGerais.push({
      id: `TEMPO_${t.numero}`,
      rotuloTurno: 'Horário Oficial',
      numeroTempo: t.numero,
      inicioMin: ini,
      fimMin: fim,
      inicioStr: t.inicio,
      fimStr: t.fim
    });
  });

  if (slotsGerais.length === 0 && Array.isArray(state.turnos)) {
    state.turnos.forEach((turno) => {
      const minIniTurno = parseMinutos(turno.horaInicio);
      const minFimTurno = parseMinutos(turno.horaFim);
      if (minIniTurno === null || minFimTurno === null || minFimTurno <= minIniTurno) return;
      const numTempos = Math.max(1, turno.temposLectivos || 5);
      const intervalo = Math.max(0, turno.intervaloMinutos ?? 15);
      const duracaoAula = 45;
      const metadeTempos = Math.ceil(numTempos / 2);
      let cursor = minIniTurno;
      for (let n = 1; n <= numTempos; n++) {
        const ini = cursor;
        const fim = Math.min(minFimTurno, ini + duracaoAula);
        if (ini >= minFimTurno) break;
        slotsGerais.push({
          id: `${turno.id}_T${n}`,
          rotuloTurno: `Turno ${turno.nome}`,
          numeroTempo: n,
          inicioMin: ini,
          fimMin: fim,
          inicioStr: formatMinutos(ini),
          fimStr: formatMinutos(fim)
        });
        cursor = fim + (n === metadeTempos ? intervalo : 5);
      }
    });
  }

  slotsGerais.forEach((slot) => {
    if (prefs.notificarMudancaTempo && prefs.avisoPrevio5Min && !temposCobertos.has(`START5_${slot.numeroTempo}`)) {
      const targetMin = slot.inicioMin - 5;
      candidatos.push({
        targetMin,
        dedupeKey: `${dataHoje}_GERAL_${slot.id}_AVISO5_${formatMinutos(targetMin)}`,
        title: `⏰ Faltam 5 min — ${slot.numeroTempo}º Tempo (${slot.rotuloTurno})`,
        body: `Mudança de tempo letivo às ${slot.inicioStr}. ${state.escolaNome || 'SKOLA360'}.`,
        tag: `sge-geral-pre-${slot.id}-${dataHoje}`,
        icon,
        categoria: 'MUDANCA_TEMPO',
        tab: 'horarios',
        urgente: false
      });
    }

    if (prefs.notificarMudancaTempo && !temposCobertos.has(`START_${slot.numeroTempo}`)) {
      candidatos.push({
        targetMin: slot.inicioMin,
        dedupeKey: `${dataHoje}_GERAL_${slot.id}_INICIO_${slot.inicioStr}`,
        title: `🔔 Mudança de Tempo — ${slot.numeroTempo}º Tempo (${slot.rotuloTurno})`,
        body: `Início oficial do ${slot.numeroTempo}º tempo letivo (${slot.inicioStr} - ${slot.fimStr}).`,
        tag: `sge-geral-ini-${slot.id}-${dataHoje}`,
        icon,
        categoria: 'MUDANCA_TEMPO',
        tab: 'horarios',
        urgente: false
      });
    }

    if (prefs.notificarTerminoTempo && prefs.avisoPrevio5Min && !temposCobertos.has(`END5_${slot.numeroTempo}`)) {
      const targetMin = slot.fimMin - 5;
      candidatos.push({
        targetMin,
        dedupeKey: `${dataHoje}_GERAL_${slot.id}_FIM5_${formatMinutos(targetMin)}`,
        title: `⏱️ Faltam 5 min para Término — ${slot.numeroTempo}º Tempo`,
        body: `O ${slot.numeroTempo}º tempo (${slot.rotuloTurno}) termina às ${slot.fimStr}.`,
        tag: `sge-geral-prefim-${slot.id}-${dataHoje}`,
        icon,
        categoria: 'TERMINO_TEMPO',
        tab: 'horarios',
        urgente: false
      });
    }

    if (prefs.notificarTerminoTempo && !temposCobertos.has(`END_${slot.numeroTempo}`)) {
      candidatos.push({
        targetMin: slot.fimMin,
        dedupeKey: `${dataHoje}_GERAL_${slot.id}_FIM_${slot.fimStr}`,
        title: `⏹️ Término de Tempo — ${slot.numeroTempo}º Tempo (${slot.rotuloTurno})`,
        body: `Encerramento do ${slot.numeroTempo}º tempo letivo às ${slot.fimStr}.`,
        tag: `sge-geral-fim-${slot.id}-${dataHoje}`,
        icon,
        categoria: 'TERMINO_TEMPO',
        tab: 'horarios',
        urgente: false
      });
    }
  });

  // Disparar os que estão na janela [targetMin, targetMin + 2]
  return candidatos.filter((c) => minutosAgora >= c.targetMin && minutosAgora <= c.targetMin + 2);
}

async function checkAndDispatchDueReminders() {
  try {
    const state = await readReminderRecord('schedule_state');
    const firedRec = (await readReminderRecord('fired_keys')) || { id: 'fired_keys', entries: {} };
    const entries = firedRec.entries && typeof firedRec.entries === 'object' ? { ...firedRec.entries } : {};
    const nowMs = Date.now();
    const cutoff = nowMs - 36 * 60 * 60 * 1000;
    Object.keys(entries).forEach((k) => {
      if (!entries[k] || entries[k] < cutoff) delete entries[k];
    });

    const defaultIcon = scopeUrl('pwa-192x192.png');
    let changed = false;

    // 1. Verificar comunicações / mensagens pendentes em fila offline
    const queuedRec = await readReminderRecord('queued_comms');
    if (queuedRec && Array.isArray(queuedRec.items) && queuedRec.items.length > 0) {
      const remaining = [];
      for (const q of queuedRec.items) {
        if (!q || !q.title) continue;
        // Nunca exibir notificação direcionada a outro utilizador ativo no dispositivo
        if (q.destinatarioUserId && state?.userId && q.destinatarioUserId !== state.userId) {
          remaining.push(q);
          continue;
        }
        if (q.dedupeKey && entries[q.dedupeKey]) continue;
        if (q.dedupeKey) {
          entries[q.dedupeKey] = nowMs;
          changed = true;
        }
        await self.registration.showNotification(q.title, {
          body: q.body || '',
          icon: q.icon || defaultIcon,
          badge: defaultIcon,
          tag: q.tag || `sge-comm-${Date.now()}`,
          renotify: true,
          requireInteraction: Boolean(q.urgente),
          vibrate: q.urgente ? [220, 100, 220, 100, 220] : [140, 70, 140],
          data: {
            url: scopeUrl(''),
            tab: q.tab || 'comunicacao',
            subTab: q.subTab || '',
            entityId: q.entityId || '',
            categoria: q.categoria || 'COMUNICACAO'
          },
          actions: [
            { action: 'abrir', title: 'Abrir no SKOLA360' },
            { action: 'dispensar', title: 'Dispensar' }
          ]
        });
      }
      await writeReminderRecord({ id: 'queued_comms', items: remaining });
    }

    // 2. Verificar lembretes de mudança de tempo (5 min antes e hora exata) mesmo sem separador aberto
    if (state && state.prefs && state.prefs.executarEmSegundoPlanoSW !== false) {
      const due = computeDueLessonReminders(state, new Date());
      for (const item of due) {
        if (entries[item.dedupeKey]) continue;
        entries[item.dedupeKey] = nowMs;
        changed = true;
        await self.registration.showNotification(item.title, {
          body: item.body,
          icon: item.icon || defaultIcon,
          badge: defaultIcon,
          tag: item.tag,
          renotify: true,
          requireInteraction: false,
          silent: !state.prefs.somAtivo,
          vibrate: [160, 80, 160],
          data: {
            url: scopeUrl(''),
            tab: item.tab || 'horarios',
            subTab: '',
            entityId: item.entityId || '',
            categoria: item.categoria || 'MUDANCA_TEMPO'
          },
          actions: [
            { action: 'abrir', title: 'Abrir Horário' },
            { action: 'dispensar', title: 'Dispensar' }
          ]
        });
      }
    }

    if (changed) {
      await writeReminderRecord({ id: 'fired_keys', entries });
    }
  } catch {}
}

if (!IS_WORKBOX) {
  self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
      caches.open(SGE_APP_SHELL_CACHE).then((cache) =>
        Promise.allSettled(
          SGE_APP_SHELL_URLS.map((url) =>
            fetch(new Request(url, { cache: 'reload' }))
              .then((res) => {
                if (res && res.ok) return cache.put(url, res);
              })
              .catch(() => {})
          )
        )
      )
    );
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (k) =>
                  (k.startsWith('sge-ng-app-shell-') && k !== SGE_APP_SHELL_CACHE) ||
                  (k.startsWith('sge-ng-runtime-') && k !== SGE_RUNTIME_CACHE)
              )
              .map((k) => caches.delete(k))
          )
        )
        .then(() => self.clients.claim())
        .then(() => checkAndDispatchDueReminders())
    );
  });

  self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (!req || req.method !== 'GET') return;

    let url;
    try {
      url = new URL(req.url);
    } catch {
      return;
    }

    if (url.origin !== self.location.origin) return;
    if (isViteDevRequest(url)) return;

    const isNavigation = req.mode === 'navigate' || req.destination === 'document';
    const isImmutable = !isNavigation && isImmutableOrStaticAsset(url);

    event.respondWith(
      (async () => {
        const cacheName = isImmutable ? SGE_RUNTIME_CACHE : SGE_APP_SHELL_CACHE;
        const cache = await caches.open(cacheName);

        if (isImmutable) {
          const cached = (await cache.match(req)) || (await caches.match(req));
          if (cached) {
            fetch(req)
              .then((netRes) => {
                if (netRes && netRes.ok && (netRes.type === 'basic' || netRes.type === 'default')) {
                  cache.put(req, netRes.clone()).catch(() => {});
                }
              })
              .catch(() => {});
            return cached;
          }
          const networkRes = await fetch(req);
          if (networkRes && networkRes.ok && (networkRes.type === 'basic' || networkRes.type === 'default')) {
            cache.put(req, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        }

        if (isNavigation) {
          const indexHref = scopeUrl('index.html');
          const cachedShell =
            (await cache.match(req)) ||
            (await cache.match(indexHref)) ||
            (await cache.match(scopeUrl(''))) ||
            (await caches.match(indexHref));

          try {
            const networkPromise = fetch(req).then((networkRes) => {
              if (networkRes && networkRes.ok && (networkRes.type === 'basic' || networkRes.type === 'default')) {
                cache.put(req, networkRes.clone()).catch(() => {});
                cache.put(indexHref, networkRes.clone()).catch(() => {});
              }
              return networkRes;
            });

            if (cachedShell) {
              return await Promise.race([
                networkPromise,
                new Promise((resolve) => setTimeout(() => resolve(cachedShell), 3500))
              ]);
            }
            return await networkPromise;
          } catch {
            if (cachedShell) return cachedShell;
            return new Response(
              '<!doctype html><html lang="pt"><meta charset="utf-8"><title>SKOLA360 Offline</title><body style="font-family:sans-serif;padding:24px;text-align:center;"><h2>SKOLA360 Modo Offline</h2><p>Recarregue a página para restaurar a sessão local.</p></body></html>',
              { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            );
          }
        }

        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.ok && (networkRes.type === 'basic' || networkRes.type === 'default')) {
            cache.put(req, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        } catch {
          const cached = (await cache.match(req)) || (await caches.match(req));
          if (cached) return cached;
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })()
    );
  });
} else {
  // Garantir que o shell HTML principal esteja SEMPRE disponível offline em modo Workbox (raiz, /docs/, /documentos e qualquer query param)
  self.addEventListener('install', (event) => {
    event.waitUntil(
      caches
        .open('sge-html-navigation-cache')
        .then((cache) =>
          Promise.allSettled(
            ['', 'index.html'].map((rel) => {
              const target = scopeUrl(rel);
              return fetch(new Request(target, { cache: 'reload' }))
                .then((res) => {
                  const ct = (res.headers.get('content-type') || '').toLowerCase();
                  if (res && res.ok && res.status === 200 && res.type !== 'opaque' && ct.includes('text/html')) {
                    return cache.put(target, res);
                  }
                })
                .catch(() => {});
            })
          )
        )
        .catch(() => {})
    );
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      Promise.allSettled([
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((k) => k.startsWith('sge-ng-app-shell-') || k.startsWith('sge-ng-runtime-'))
                .map((k) => caches.delete(k).catch(() => {}))
            )
          ),
        purgePoisonedModuleCache(),
        self.clients.claim(),
        checkAndDispatchDueReminders(),
        // Preparar imediatamente TODOS os módulos em segundo plano assim que o SW ativa
        runFullOfflinePrecache({ force: false })
      ])
    );
  });

  // Interceptador prioritário de navegação HTML para garantir abertura 100% persistente ao fechar e reabrir offline
  self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (!req || req.method !== 'GET') return;

    let url;
    try {
      url = new URL(req.url);
    } catch {
      return;
    }
    if (url.origin !== self.location.origin) return;
    if (isViteDevRequest(url)) return;

    const isNavigation = req.mode === 'navigate' || req.destination === 'document';
    if (!isNavigation) return;

    event.respondWith(
      (async () => {
        const navCache = await caches.open('sge-html-navigation-cache');
        const indexHref = scopeUrl('index.html');
        const rootHref = scopeUrl('');
        const isForcedUpdateReload =
          url.searchParams.has('_sge_v') ||
          url.searchParams.has('_t') ||
          url.searchParams.has('_sge_fresh');
        const rawCachedShell =
          (await navCache.match(req, { ignoreSearch: true })) ||
          (await navCache.match(indexHref, { ignoreSearch: true })) ||
          (await navCache.match(rootHref, { ignoreSearch: true })) ||
          (await caches.match(indexHref, { ignoreSearch: true })) ||
          (await caches.match(rootHref, { ignoreSearch: true }));

        const cachedShell =
          rawCachedShell &&
          rawCachedShell.status === 200 &&
          rawCachedShell.type !== 'opaque' &&
          (rawCachedShell.headers.get('content-type') || '').toLowerCase().includes('text/html')
            ? rawCachedShell
            : null;

        // Se o dispositivo estiver offline, devolver o shell guardado IMEDIATAMENTE sem esperar timeout de rede
        if (typeof self.navigator !== 'undefined' && self.navigator.onLine === false && cachedShell) {
          return cachedShell;
        }

        const extractHtmlMeta = (html) => {
          const verMatch =
            html.match(/<meta\b[^>]*name=["']sge-build-version["'][^>]*content=["']([^"']+)["']/i) ||
            html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']sge-build-version["']/i);
          const timeMatch =
            html.match(/<meta\b[^>]*name=["']sge-build-time["'][^>]*content=["']([^"']+)["']/i) ||
            html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']sge-build-time["']/i);
          const scriptMatch = html.match(/assets\/index-[^"'?\s]+\.js/i);
          return {
            version: verMatch?.[1]?.trim() || '',
            buildMs: timeMatch?.[1] ? Date.parse(timeMatch[1]) || 0 : 0,
            script: scriptMatch?.[0] || ''
          };
        };

        const networkPromise = fetch(req, isForcedUpdateReload ? { cache: 'reload' } : undefined)
          .then(async (networkRes) => {
            const ct = (networkRes.headers.get('content-type') || '').toLowerCase();
            if (
              networkRes &&
              networkRes.ok &&
              networkRes.status === 200 &&
              networkRes.type !== 'opaque' &&
              (networkRes.type === 'basic' || networkRes.type === 'default') &&
              ct.includes('text/html')
            ) {
              try {
                const newHtml = await networkRes.clone().text();
                let mudouVersao = false;
                let novaVersao = '';
                if (!isForcedUpdateReload && cachedShell) {
                  try {
                    const oldHtml = await cachedShell.clone().text();
                    const oldMeta = extractHtmlMeta(oldHtml);
                    const newMeta = extractHtmlMeta(newHtml);
                    const newerTimestamp =
                      newMeta.buildMs > 0 && oldMeta.buildMs > 0
                        ? newMeta.buildMs > oldMeta.buildMs + 1000
                        : false;
                    const versionChanged =
                      Boolean(newMeta.version && oldMeta.version && newMeta.version !== oldMeta.version) &&
                      (!newMeta.buildMs || !oldMeta.buildMs || newerTimestamp);
                    if (newerTimestamp || versionChanged || (newMeta.script && oldMeta.script && newMeta.script !== oldMeta.script && (!newMeta.buildMs || !oldMeta.buildMs || newerTimestamp))) {
                      mudouVersao = true;
                      novaVersao = newMeta.version || '';
                    }
                  } catch {}
                }

                await navCache.put(req, networkRes.clone());
                await navCache.put(indexHref, networkRes.clone());
                await navCache.put(rootHref, networkRes.clone());

                if (mudouVersao) {
                  sgeVerifiedCompleteVersion = '';
                  await purgePoisonedModuleCache();
                  try {
                    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
                    for (const c of clients) {
                      try {
                        c.postMessage({
                          type: 'SGE_NEW_VERSION_HTML_DETECTED',
                          version: novaVersao || 'Nova versão disponível'
                        });
                      } catch {}
                    }
                  } catch {}
                }
              } catch {}

              // Assegurar em segundo plano que todos os chunks desta versão estão guardados em cache persistente
              if (!sgeOfflinePrecachePromise) {
                setTimeout(() => {
                  runFullOfflinePrecache({ force: false }).catch(() => {});
                }, 4500);
              }
              return networkRes;
            }
            return null;
          })
          .catch(() => null);

        if (cachedShell) {
          const timeoutMs = isForcedUpdateReload ? 8000 : 1200;
          const raceWinner = await Promise.race([
            networkPromise,
            new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs))
          ]);
          return raceWinner || cachedShell;
        }

        const netRes = await networkPromise;
        if (netRes) return netRes;

        return new Response(
          '<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SKOLA360 Offline</title><body style="font-family:system-ui,sans-serif;background:#0F2942;color:#fff;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0;padding:24px;text-align:center;"><div><h2>SKOLA360 Modo Offline</h2><p style="color:#cbd5e1;font-size:14px;">Ligue-se à internet uma única vez para transferir os ficheiros iniciais. Depois o sistema abrirá sempre mesmo sem internet.</p><button onclick="location.reload()" style="margin-top:12px;padding:10px 20px;border:0;border-radius:10px;background:#2563eb;color:#fff;font-weight:700;cursor:pointer;">Tentar Novamente</button></div></body></html>',
          { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      })()
    );
  });
}

// ==========================================
// VALIDAÇÃO DE RESPOSTAS ESTÁTICAS & PRÉ-CACHE COMPLETO OFFLINE (offline-chunks.json)
// ==========================================
let sgeOfflinePrecachePromise = null;
let sgeVerifiedCompleteVersion = '';
let sgeLastOfflineStatus = { cached: 0, total: 0, ready: false, caching: false, version: '' };

function isValidStaticAssetResponse(assetUrl, res) {
  if (!res || !res.ok || res.status !== 200) return false;
  if (res.type === 'opaque' || res.type === 'opaqueredirect' || res.type === 'error') return false;
  const lowerUrl = String(assetUrl || '').toLowerCase().split('?')[0].split('#')[0];
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  if (lowerUrl.endsWith('.html') || lowerUrl.endsWith('/')) {
    return ct.includes('text/html');
  }
  // Nunca aceitar HTML disfarçado para ficheiros JS/CSS/JSON/imagens/fontes
  if (ct.includes('text/html')) return false;
  if (lowerUrl.endsWith('.css')) {
    return ct === '' || ct.includes('text/css');
  }
  if (lowerUrl.endsWith('.js') || lowerUrl.endsWith('.mjs')) {
    return ct === '' || ct.includes('javascript') || ct.includes('ecmascript');
  }
  if (lowerUrl.endsWith('.json')) {
    return ct === '' || ct.includes('json');
  }
  return true;
}

async function purgePoisonedModuleCache() {
  try {
    const cacheName = IS_WORKBOX ? 'sge-modules-runtime-cache' : SGE_RUNTIME_CACHE;
    const cache = await caches.open(cacheName);
    const reqs = await cache.keys();
    await Promise.allSettled(
      reqs.map(async (req) => {
        try {
          const res = await cache.match(req);
          if (!isValidStaticAssetResponse(req.url, res)) {
            await cache.delete(req);
          }
        } catch {}
      })
    );
  } catch {}
}

async function broadcastOfflineCacheStatus(status) {
  sgeLastOfflineStatus = { ...status };
  try {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of clients) {
      try {
        c.postMessage({ type: 'SGE_OFFLINE_CACHE_PROGRESS', ...sgeLastOfflineStatus });
      } catch {}
    }
  } catch {}
}

async function runFullOfflinePrecache(options = {}) {
  if (sgeOfflinePrecachePromise) return sgeOfflinePrecachePromise;

  sgeOfflinePrecachePromise = (async () => {
    const runtimeCacheName = IS_WORKBOX ? 'sge-modules-runtime-cache' : SGE_RUNTIME_CACHE;
    const navCacheName = IS_WORKBOX ? 'sge-html-navigation-cache' : SGE_APP_SHELL_CACHE;
    const runtimeCache = await caches.open(runtimeCacheName);
    const navCache = await caches.open(navCacheName);
    const manifestCache = await caches.open('sge-offline-manifest-cache');

    // 1. Ler manifesto completo de chunks (offline-chunks.json)
    const manifestUrl = scopeUrl('offline-chunks.json');
    let manifest = null;
    try {
      const res = await fetch(manifestUrl, { cache: 'no-cache' });
      if (isValidStaticAssetResponse(manifestUrl, res)) {
        manifest = await res.clone().json();
        await manifestCache.put(manifestUrl, res);
      }
    } catch {}
    if (!manifest) {
      try {
        const cachedManifest = await manifestCache.match(manifestUrl, { ignoreSearch: true });
        if (cachedManifest) manifest = await cachedManifest.json();
      } catch {}
    }

    const version = String(manifest?.version || manifest?.appVersion || '');

    // Caminho rápido: se esta versão já foi totalmente verificada e não é forçado
    if (
      !options.force &&
      version &&
      sgeVerifiedCompleteVersion === version &&
      sgeLastOfflineStatus.ready &&
      sgeLastOfflineStatus.total > 0
    ) {
      return sgeLastOfflineStatus;
    }

    // 2. Garantir shell HTML e ficheiros essenciais em cache para navegação offline
    const shellUrls = [
      '',
      'index.html',
      '404.html',
      'manifest.json',
      'icon.svg',
      'pwa-192x192.png',
      'pwa-512x512.png'
    ].map((rel) => scopeUrl(rel));
    if (Array.isArray(options.extraShellUrls)) {
      for (const u of options.extraShellUrls) {
        if (typeof u === 'string' && u.startsWith(self.location.origin) && !shellUrls.includes(u)) {
          shellUrls.push(u);
        }
      }
    }
    for (const u of shellUrls) {
      try {
        const existing = await navCache.match(u, { ignoreSearch: true });
        const validExisting = existing && isValidStaticAssetResponse(u, existing);
        if (!validExisting || options.force) {
          if (existing && !validExisting) {
            await navCache.delete(u).catch(() => {});
          }
          const res = await fetch(u, { cache: 'no-cache' });
          if (isValidStaticAssetResponse(u, res)) {
            await navCache.put(u, res.clone());
            if (u.endsWith('/index.html')) {
              await navCache.put(scopeUrl(''), res.clone());
            }
          }
        }
      } catch {}
    }

    const rawChunks = Array.isArray(manifest?.chunks) ? manifest.chunks : [];
    const chunkUrls = Array.from(
      new Set(
        rawChunks
          .filter((c) => typeof c === 'string' && c.trim().length > 0)
          .map((c) => scopeUrl(c.replace(/^\/+/, '')))
      )
    );

    const total = chunkUrls.length;
    if (total === 0) {
      const status = { cached: 0, total: 0, ready: false, caching: false, version };
      await broadcastOfflineCacheStatus(status);
      return status;
    }

    // 3. Verificar quais módulos já estão na cache (limpando entradas inválidas/opacas) e descarregar apenas os em falta em lotes suaves de 4
    const missing = [];
    let cached = 0;
    for (const u of chunkUrls) {
      const rtHit = await runtimeCache.match(u, { ignoreSearch: true });
      if (rtHit) {
        if (isValidStaticAssetResponse(u, rtHit)) {
          cached += 1;
          continue;
        }
        await runtimeCache.delete(u).catch(() => {});
      }
      const anyHit = await caches.match(u, { ignoreSearch: true });
      if (anyHit && isValidStaticAssetResponse(u, anyHit)) {
        cached += 1;
      } else {
        missing.push(u);
      }
    }

    if (missing.length === 0) {
      if (version) sgeVerifiedCompleteVersion = version;
      const doneStatus = { cached: total, total, ready: true, caching: false, version };
      await broadcastOfflineCacheStatus(doneStatus);
      return doneStatus;
    }

    await broadcastOfflineCacheStatus({ cached, total, ready: false, caching: true, version });

    const fetchChunkWithRetry = async (u) => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const res = await fetch(u, { credentials: 'same-origin', cache: attempt === 1 ? 'reload' : 'default' });
          if (isValidStaticAssetResponse(u, res)) {
            await runtimeCache.put(u, res);
            return true;
          }
        } catch {}
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
      return false;
    };

    const BATCH_SIZE = 4;
    for (let i = 0; i < missing.length; i += BATCH_SIZE) {
      const slice = missing.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(slice.map((u) => fetchChunkWithRetry(u)));
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) cached += 1;
      }
      await broadcastOfflineCacheStatus({
        cached,
        total,
        ready: cached >= total,
        caching: i + BATCH_SIZE < missing.length,
        version
      });
      if (i + BATCH_SIZE < missing.length) {
        await new Promise((r) => setTimeout(r, 120));
      }
    }

    const ready = cached >= total;
    if (ready && version) sgeVerifiedCompleteVersion = version;
    const finalStatus = { cached, total, ready, caching: false, version };
    await broadcastOfflineCacheStatus(finalStatus);
    return finalStatus;
  })()
    .catch(async () => {
      const fallback = { ...sgeLastOfflineStatus, caching: false };
      await broadcastOfflineCacheStatus(fallback);
      return fallback;
    })
    .finally(() => {
      sgeOfflinePrecachePromise = null;
    });

  return sgeOfflinePrecachePromise;
}

async function inspectOfflineCacheStatus() {
  try {
    const runtimeCacheName = IS_WORKBOX ? 'sge-modules-runtime-cache' : SGE_RUNTIME_CACHE;
    const runtimeCache = await caches.open(runtimeCacheName);
    const manifestCache = await caches.open('sge-offline-manifest-cache');
    const cachedManifest = await manifestCache.match(scopeUrl('offline-chunks.json'), { ignoreSearch: true });
    if (!cachedManifest) {
      return sgeLastOfflineStatus;
    }
    const manifest = await cachedManifest.json();
    const rawChunks = Array.isArray(manifest?.chunks) ? manifest.chunks : [];
    const chunkUrls = Array.from(
      new Set(rawChunks.filter((c) => typeof c === 'string' && c.trim()).map((c) => scopeUrl(c.replace(/^\/+/, ''))))
    );
    let cached = 0;
    for (const u of chunkUrls) {
      const hit =
        (await runtimeCache.match(u, { ignoreSearch: true })) ||
        (await caches.match(u, { ignoreSearch: true }));
      if (hit && isValidStaticAssetResponse(u, hit)) cached += 1;
    }
    const total = chunkUrls.length;
    const version = String(manifest?.version || manifest?.appVersion || '');
    const ready = total > 0 && cached >= total;
    if (ready && version) sgeVerifiedCompleteVersion = version;
    const status = {
      cached,
      total,
      ready,
      caching: Boolean(sgeOfflinePrecachePromise),
      version
    };
    sgeLastOfflineStatus = status;
    return status;
  } catch {
    return sgeLastOfflineStatus;
  }
}

// Verificação periódica em segundo plano (Periodic Background Sync API)
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'sge-check-reminders') {
    event.waitUntil(checkAndDispatchDueReminders());
  }
});

// Background Sync fallback ao restabelecer rede / ciclo do sistema
self.addEventListener('sync', (event) => {
  if (event.tag === 'sge-check-reminders') {
    event.waitUntil(checkAndDispatchDueReminders());
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      try {
        data = { title: 'SKOLA360 • Notificação Escolar', body: event.data.text() };
      } catch {
        data = { title: 'SKOLA360 • Notificação Escolar', body: 'Nova atualização no sistema.' };
      }
    }
  }

  const defaultIcon = scopeUrl('pwa-192x192.png');
  const title = data.title || 'SKOLA360 • Alerta Escolar';
  const options = {
    body: data.body || '',
    icon: data.icon || defaultIcon,
    badge: data.badge || defaultIcon,
    tag: data.tag || `sge-push-${Date.now()}`,
    renotify: true,
    requireInteraction: Boolean(data.requireInteraction || data.urgente),
    vibrate: data.urgente ? [200, 100, 200, 100, 250] : [150, 80, 150],
    silent: Boolean(data.silent),
    data: {
      url: data.url || scopeUrl(''),
      tab: data.tab || 'dashboard',
      subTab: data.subTab || '',
      categoria: data.categoria || 'SISTEMA',
      entityId: data.entityId || '',
      timestamp: Date.now()
    },
    actions: Array.isArray(data.actions) ? data.actions : [
      { action: 'abrir', title: 'Abrir no SKOLA360' },
      { action: 'dispensar', title: 'Dispensar' }
    ]
  };

  event.waitUntil(
    Promise.allSettled([
      self.registration.showNotification(title, options),
      checkAndDispatchDueReminders()
    ])
  );
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;

  if (payload.type === 'SGE_SHOW_NOTIFICATION' && payload.notification) {
    const n = payload.notification;
    event.waitUntil(
      (async () => {
        // Garantir isolamento por utilizador mesmo ao nível do Service Worker
        const destUserId = n.data && n.data.destinatarioUserId;
        if (destUserId) {
          try {
            const state = await readReminderRecord('schedule_state');
            if (state && state.userId && state.userId !== destUserId) {
              return;
            }
          } catch {}
        }
        const defaultIcon = scopeUrl('pwa-192x192.png');
        const title = n.title || 'SKOLA360 • Alerta';
        const options = {
          body: n.body || '',
          icon: n.icon || defaultIcon,
          badge: n.badge || defaultIcon,
          tag: n.tag || `sge-local-${Date.now()}`,
          renotify: true,
          requireInteraction: Boolean(n.requireInteraction || n.urgente),
          vibrate: n.urgente ? [220, 100, 220, 100, 220] : [140, 70, 140],
          silent: Boolean(n.silent),
          data: n.data || { url: scopeUrl(''), tab: 'dashboard' },
          actions: Array.isArray(n.actions) ? n.actions : [
            { action: 'abrir', title: 'Ver Detalhes' },
            { action: 'dispensar', title: 'Fechar' }
          ]
        };
        await self.registration.showNotification(title, options);
      })()
    );
  }

  if (payload.type === 'SGE_SYNC_REMINDER_STATE' && payload.state) {
    event.waitUntil(
      writeReminderRecord({ ...payload.state, id: 'schedule_state' }).then(() =>
        checkAndDispatchDueReminders()
      )
    );
  }

  if (payload.type === 'SGE_CHECK_REMINDERS_NOW') {
    event.waitUntil(checkAndDispatchDueReminders());
  }

  if (payload.type === 'SGE_WARM_CACHE' && Array.isArray(payload.urls)) {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(SGE_APP_SHELL_CACHE);
        const runtime = await caches.open(IS_WORKBOX ? 'sge-modules-runtime-cache' : SGE_RUNTIME_CACHE);
        const uniqueUrls = Array.from(new Set(payload.urls)).filter((u) => {
          if (typeof u !== 'string' || !u.startsWith(self.location.origin)) return false;
          try {
            return !isViteDevRequest(new URL(u));
          } catch {
            return false;
          }
        });
        await Promise.allSettled(
          uniqueUrls.map(async (u) => {
            try {
              const parsed = new URL(u);
              const targetCache = isImmutableOrStaticAsset(parsed) ? runtime : cache;
              const existing = await caches.match(u);
              if (existing) return;
              const res = await fetch(u);
              if (res && res.ok) {
                await targetCache.put(u, res);
              }
            } catch {}
          })
        );
      })()
    );
  }

  if (payload.type === 'SGE_PRECACHE_ALL_CHUNKS') {
    event.waitUntil(
      runFullOfflinePrecache({
        force: Boolean(payload.force),
        extraShellUrls: Array.isArray(payload.extraShellUrls) ? payload.extraShellUrls : []
      })
    );
  }

  if (payload.type === 'SGE_GET_OFFLINE_CACHE_STATUS') {
    event.waitUntil(
      inspectOfflineCacheStatus().then((status) => {
        if (event.source && typeof event.source.postMessage === 'function') {
          event.source.postMessage({ type: 'SGE_OFFLINE_CACHE_PROGRESS', ...status });
        } else {
          return broadcastOfflineCacheStatus(status);
        }
      })
    );
  }

  if (payload.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dispensar') {
    return;
  }

  const notifData = event.notification.data || {};
  const targetUrl = notifData.url || scopeUrl('');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'SGE_NOTIFICATION_CLICK',
            data: notifData
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl).then((newClient) => {
          if (newClient) {
            setTimeout(() => {
              newClient.postMessage({
                type: 'SGE_NOTIFICATION_CLICK',
                data: notifData
              });
            }, 800);
          }
        });
      }
    })
  );
});
