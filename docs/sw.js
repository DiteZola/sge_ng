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
    "revision": "6533eb0573045c0ed5bccc6669803f22"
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
    "url": "assets/index-DBqdPviM.css",
    "revision": null
  }, {
    "url": "assets/xlsx-iJMskejc.js",
    "revision": null
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/vendor-icons-b56jmULL.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-Dfr8U4TP.js",
    "revision": null
  }, {
    "url": "assets/storage-bzeG0-6H.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-hePW80VL.js",
    "revision": null
  }, {
    "url": "assets/qrCodeUtils-ZshSd9RF.js",
    "revision": null
  }, {
    "url": "assets/purify.es-Bvo9QlJ8.js",
    "revision": null
  }, {
    "url": "assets/periodicBackupService-DHZnJBHk.js",
    "revision": null
  }, {
    "url": "assets/pdfGenerator-C66BekWx.js",
    "revision": null
  }, {
    "url": "assets/pautaExcelExporter-DDp4rF0n.js",
    "revision": null
  }, {
    "url": "assets/offlineStorage-zLjKY1a5.js",
    "revision": null
  }, {
    "url": "assets/index.es-CjvYHFpi.js",
    "revision": null
  }, {
    "url": "assets/index-74HsXEpw.js",
    "revision": null
  }, {
    "url": "assets/imageCompressor-BY9DaNCq.js",
    "revision": null
  }, {
    "url": "assets/firebaseSyncEngine-Cd66W1El.js",
    "revision": null
  }, {
    "url": "assets/enrollmentProgression-D57gUMAA.js",
    "revision": null
  }, {
    "url": "assets/directorHelper-BOTCCPwb.js",
    "revision": null
  }, {
    "url": "assets/dateFormat-QE49f7CD.js",
    "revision": null
  }, {
    "url": "assets/curriculoAngola-DTqvbFi8.js",
    "revision": null
  }, {
    "url": "assets/VacationMapView-DMa9nulX.js",
    "revision": null
  }, {
    "url": "assets/UserProfileView-q9ESYyKF.js",
    "revision": null
  }, {
    "url": "assets/TechnicalSupportView-Cm74vUEQ.js",
    "revision": null
  }, {
    "url": "assets/SystemInitialSetupView-CHyobcEH.js",
    "revision": null
  }, {
    "url": "assets/SystemAuditBackupView-eVvVtdKE.js",
    "revision": null
  }, {
    "url": "assets/SyncProgressBarAndNotification-D7HPWvJQ.js",
    "revision": null
  }, {
    "url": "assets/StudentsView-H7MmyUTA.js",
    "revision": null
  }, {
    "url": "assets/StudentRankingSection-B6FO6ful.js",
    "revision": null
  }, {
    "url": "assets/StudentPassesView-yKpXXrfw.js",
    "revision": null
  }, {
    "url": "assets/StudentClassListPdfDocument-BBuXBv_M.js",
    "revision": null
  }, {
    "url": "assets/StudentAttendanceReportView-CrBGYQam.js",
    "revision": null
  }, {
    "url": "assets/StatisticsView-Q_liUfOe.js",
    "revision": null
  }, {
    "url": "assets/SchoolPassCard-Cnj9o58a.js",
    "revision": null
  }, {
    "url": "assets/SchoolCalendarView-Bn3SoWV7.js",
    "revision": null
  }, {
    "url": "assets/ScheduleTimetableView-BKE1E1Pe.js",
    "revision": null
  }, {
    "url": "assets/ReportsView-CDM7NpYy.js",
    "revision": null
  }, {
    "url": "assets/RealtimeSecurityModal-M7EVJ3kS.js",
    "revision": null
  }, {
    "url": "assets/QrScannerModal-CqXwUXgY.js",
    "revision": null
  }, {
    "url": "assets/ProvasFiscalizacaoView-D5zujKL8.js",
    "revision": null
  }, {
    "url": "assets/PrintingDocumentsView-BgPDmpdD.js",
    "revision": null
  }, {
    "url": "assets/PieChart-B7JBVrJ_.js",
    "revision": null
  }, {
    "url": "assets/PatrimonyView-RLjRmcEy.js",
    "revision": null
  }, {
    "url": "assets/ParentStudentReportView-wyHPvYFj.js",
    "revision": null
  }, {
    "url": "assets/PWAInstallNotification-BvSZJY7N.js",
    "revision": null
  }, {
    "url": "assets/ModalJustificarFaltaFuncionario-FtcJEPO4.js",
    "revision": null
  }, {
    "url": "assets/MinhasFinancasView-CvUMG6y3.js",
    "revision": null
  }, {
    "url": "assets/LocationPicker-iKXGXLpZ.js",
    "revision": null
  }, {
    "url": "assets/LegalPoliciesModal-b2bro0H3.js",
    "revision": null
  }, {
    "url": "assets/JuryCommissionView-BaSJIoJp.js",
    "revision": null
  }, {
    "url": "assets/InitialSetupModal-CbFMoefh.js",
    "revision": null
  }, {
    "url": "assets/HumanResourcesView-CVG7OEQB.js",
    "revision": null
  }, {
    "url": "assets/GuidedTourModal-D64XvJWN.js",
    "revision": null
  }, {
    "url": "assets/FeeReceiptsA4Sheet-RfEIyDdf.js",
    "revision": null
  }, {
    "url": "assets/ExecutiveDirectionView-DooCApnJ.js",
    "revision": null
  }, {
    "url": "assets/EvaluationMacView-Cd40R8Et.js",
    "revision": null
  }, {
    "url": "assets/DocumentTemplateConfigModal-yNU22wwI.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-BHxTT_pP.js",
    "revision": null
  }, {
    "url": "assets/CookieConsentBanner-BrQoG77M.js",
    "revision": null
  }, {
    "url": "assets/CommunicationLibraryView-DHD9HomX.js",
    "revision": null
  }, {
    "url": "assets/CleaningStockView-BaV7of8b.js",
    "revision": null
  }, {
    "url": "assets/ArchitectureDocsView-DNXp05cp.js",
    "revision": null
  }, {
    "url": "assets/AppUpdateBanner-a8elO4Zi.js",
    "revision": null
  }, {
    "url": "assets/AngolaDateInput-CyOkGVLB.js",
    "revision": null
  }, {
    "url": "assets/AdministrativeFinanceView-CMqM76rk.js",
    "revision": null
  }, {
    "url": "assets/AdminGlobalSchoolsView-BCWefV2N.js",
    "revision": null
  }, {
    "url": "assets/ActivityPlanView-D7zwbxDS.js",
    "revision": null
  }, {
    "url": "assets/AcademicManagementView-BmTnAm0M.js",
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
