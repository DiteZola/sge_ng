/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-9b522e38'], (function (workbox) { 'use strict';

  importScripts("./sw-notifications.js");
  self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
      self.skipWaiting();
    }
  });

  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "index.html",
    "revision": "0ef86b6706fee3885ab423b8b668099a"
  }, {
    "url": "404.html",
    "revision": "28d8535f15b28105aca9899eef77ccc5"
  }, {
    "url": "manifest.json",
    "revision": "e443656b619d7fe9e8b90e788bb8af7b"
  }, {
    "url": "sw-notifications.js",
    "revision": "c98ada7a621b3d036bc31ce5d11857c1"
  }, {
    "url": "robots.txt",
    "revision": "cb9147dc3564429734ece795725c5fef"
  }, {
    "url": "sitemap.xml",
    "revision": "d8530abaca2f156cd106d97a7d511f3f"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "c7972da76b104ae95a78489402274a55"
  }, {
    "url": "pwa-512x512.png",
    "revision": "c7972da76b104ae95a78489402274a55"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a5c54e034b26c7583b844dbf9890ca57"
  }, {
    "url": "icon.svg",
    "revision": "293309fdc038c89ab9bbbe70fd91b917"
  }, {
    "url": "favicon.ico",
    "revision": "843944875402099b19ca3eda4be12c81"
  }, {
    "url": "favicon-32x32.png",
    "revision": "b8dd4d35477638c0f96aae5b04bf3a31"
  }, {
    "url": "favicon-16x16.png",
    "revision": "abf064b518c8ef030c37a4bdbf92ee70"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "80f4d91273c38518c75fd2e474d0cc75"
  }, {
    "url": "assets/index-DB7hzpK9.css",
    "revision": null
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/vendor-recharts-BIYy1BZ6.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-BpNPxJDQ.js",
    "revision": null
  }, {
    "url": "assets/vendor-icons-ChRtMkuX.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-Dfr8U4TP.js",
    "revision": null
  }, {
    "url": "assets/storage-C_iAUqxl.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-hePW80VL.js",
    "revision": null
  }, {
    "url": "assets/qrCodeUtils-CNKN_LG7.js",
    "revision": null
  }, {
    "url": "assets/purify.es-Bvo9QlJ8.js",
    "revision": null
  }, {
    "url": "assets/periodicBackupService-BO75jxnq.js",
    "revision": null
  }, {
    "url": "assets/pautaExcelExporter-3xCXYBCF.js",
    "revision": null
  }, {
    "url": "assets/offlineStorage-Db1NtaV5.js",
    "revision": null
  }, {
    "url": "assets/index.es-CCVB7FyY.js",
    "revision": null
  }, {
    "url": "assets/index-BFPRtQIF.js",
    "revision": null
  }, {
    "url": "assets/imageCompressor-BY9DaNCq.js",
    "revision": null
  }, {
    "url": "assets/firebaseSyncEngine-BPjqIc_t.js",
    "revision": null
  }, {
    "url": "assets/financialAnalytics-CJ4IoUaD.js",
    "revision": null
  }, {
    "url": "assets/enrollmentProgression-Cq0LPpxb.js",
    "revision": null
  }, {
    "url": "assets/directorHelper-BVYlrXDf.js",
    "revision": null
  }, {
    "url": "assets/dateFormat-QE49f7CD.js",
    "revision": null
  }, {
    "url": "assets/curriculoAngola-B4nTxMn0.js",
    "revision": null
  }, {
    "url": "assets/VacationMapView-DbE2PMTB.js",
    "revision": null
  }, {
    "url": "assets/UserProfileView-DfUuUITL.js",
    "revision": null
  }, {
    "url": "assets/TechnicalSupportView-D1v7YaoI.js",
    "revision": null
  }, {
    "url": "assets/SystemInitialSetupView-CLa-qDHQ.js",
    "revision": null
  }, {
    "url": "assets/SystemAuditBackupView-DB6VdivR.js",
    "revision": null
  }, {
    "url": "assets/SyncProgressBarAndNotification-rHhRY-CK.js",
    "revision": null
  }, {
    "url": "assets/StudentsView-R-nKYCw5.js",
    "revision": null
  }, {
    "url": "assets/StudentRankingSection-CMwcXqQv.js",
    "revision": null
  }, {
    "url": "assets/StudentPassesView-CEEXIL-N.js",
    "revision": null
  }, {
    "url": "assets/StudentClassListPdfDocument-D82tHwSC.js",
    "revision": null
  }, {
    "url": "assets/StudentAttendanceReportView-B9NMR819.js",
    "revision": null
  }, {
    "url": "assets/StatisticsView-CHitqbeu.js",
    "revision": null
  }, {
    "url": "assets/SchoolPassCard-CBCDmDBq.js",
    "revision": null
  }, {
    "url": "assets/SchoolCalendarView-DPMgpIXw.js",
    "revision": null
  }, {
    "url": "assets/ScheduleTimetableView-DP26UoIT.js",
    "revision": null
  }, {
    "url": "assets/ReportsView-CHqnCh5s.js",
    "revision": null
  }, {
    "url": "assets/RealtimeSecurityModal-D2yNRA3A.js",
    "revision": null
  }, {
    "url": "assets/ProvasFiscalizacaoView-D4cV6O5q.js",
    "revision": null
  }, {
    "url": "assets/PrintingDocumentsView-BussSzki.js",
    "revision": null
  }, {
    "url": "assets/PatrimonyView-BDqmtY7q.js",
    "revision": null
  }, {
    "url": "assets/ParentStudentReportView-yOMT5mhZ.js",
    "revision": null
  }, {
    "url": "assets/PWAInstallNotification-DO0y24vO.js",
    "revision": null
  }, {
    "url": "assets/ModalJustificarFaltaFuncionario-DrApwDIC.js",
    "revision": null
  }, {
    "url": "assets/MinhasFinancasView-5CAcPkMx.js",
    "revision": null
  }, {
    "url": "assets/LocationPicker-DmfRv0ot.js",
    "revision": null
  }, {
    "url": "assets/LegalPoliciesModal-DHQaiIp-.js",
    "revision": null
  }, {
    "url": "assets/JuryCommissionView-D66adJui.js",
    "revision": null
  }, {
    "url": "assets/InitialSetupModal-DODZKRGq.js",
    "revision": null
  }, {
    "url": "assets/HumanResourcesView-DydCL1bs.js",
    "revision": null
  }, {
    "url": "assets/GuidedTourModal-DnWLhNEv.js",
    "revision": null
  }, {
    "url": "assets/FeeReceiptsA4Sheet-o5z6uodz.js",
    "revision": null
  }, {
    "url": "assets/ExecutiveDirectionView-lq4VDLn5.js",
    "revision": null
  }, {
    "url": "assets/EvaluationMacView-DMHyMhBk.js",
    "revision": null
  }, {
    "url": "assets/DocumentTemplateConfigModal-Da2RFXsX.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-C8qBdObD.js",
    "revision": null
  }, {
    "url": "assets/CookieConsentBanner-1HxtcJZA.js",
    "revision": null
  }, {
    "url": "assets/CommunicationLibraryView-C61lqWa-.js",
    "revision": null
  }, {
    "url": "assets/CleaningStockView-DXiV0GY6.js",
    "revision": null
  }, {
    "url": "assets/ArchitectureDocsView-BlIJakSF.js",
    "revision": null
  }, {
    "url": "assets/AngolaDateInput-_-ghvKZQ.js",
    "revision": null
  }, {
    "url": "assets/AdministrativeFinanceView-NPembEA3.js",
    "revision": null
  }, {
    "url": "assets/AdminGlobalSchoolsView-BFl3MOP-.js",
    "revision": null
  }, {
    "url": "assets/ActivityPlanView-CpzVVLCL.js",
    "revision": null
  }, {
    "url": "assets/AcademicManagementView-BRJHDF4I.js",
    "revision": null
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/robots\.txt$/i, /sitemap\.xml$/i, /version\.json$/i]
  }));
  workbox.registerRoute(/\/version\.json(\?.*)?$/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/\/assets\/.*\.(js|css|woff2?)(\?.*)?$/i, new workbox.StaleWhileRevalidate({
    "cacheName": "sge-modules-runtime-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 80,
      maxAgeSeconds: 2592000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
