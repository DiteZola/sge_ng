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
define(['./workbox-719b0dbd'], (function (workbox) { 'use strict';

  importScripts("./sw-notifications.js");
  self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
      self.skipWaiting();
    }
  });
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "index.html",
    "revision": "d1fbac8ebecd8aa409722c45f2790853"
  }, {
    "url": "404.html",
    "revision": "1f77ca47840df5b9ede388533f05a5e0"
  }, {
    "url": "manifest.json",
    "revision": "e443656b619d7fe9e8b90e788bb8af7b"
  }, {
    "url": "sw-notifications.js",
    "revision": "bbb5bf2d83c1650edd21b7de94d79f7f"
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
    "url": "assets/index-MVg8Gf78.css",
    "revision": null
  }, {
    "url": "assets/vendor-xlsx-iJMskejc.js",
    "revision": null
  }, {
    "url": "assets/vendor-recharts-pZeisM3h.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-C8KKMolX.js",
    "revision": null
  }, {
    "url": "assets/vendor-pdf-Bo0TjaM6.js",
    "revision": null
  }, {
    "url": "assets/vendor-icons-DyB3v8lM.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-Dfr8U4TP.js",
    "revision": null
  }, {
    "url": "assets/storage-Di7GRtSb.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-hePW80VL.js",
    "revision": null
  }, {
    "url": "assets/qrCodeUtils-Dq3SB3-W.js",
    "revision": null
  }, {
    "url": "assets/purify.es-Bvo9QlJ8.js",
    "revision": null
  }, {
    "url": "assets/periodicBackupService-DlO9X3UG.js",
    "revision": null
  }, {
    "url": "assets/pdfGenerator-DMWbhP0I.js",
    "revision": null
  }, {
    "url": "assets/pautaExcelExporter-emLFiiDx.js",
    "revision": null
  }, {
    "url": "assets/offlineStorage-Dw_GiR8e.js",
    "revision": null
  }, {
    "url": "assets/macEngine-WDix99pF.js",
    "revision": null
  }, {
    "url": "assets/index.es-CxODXjte.js",
    "revision": null
  }, {
    "url": "assets/index-DXgcb4BR.js",
    "revision": null
  }, {
    "url": "assets/imageCompressor-BY9DaNCq.js",
    "revision": null
  }, {
    "url": "assets/firebaseSyncEngine-DYdMDz7H.js",
    "revision": null
  }, {
    "url": "assets/financialAnalytics-DAYJwGG6.js",
    "revision": null
  }, {
    "url": "assets/enrollmentProgression-qzNqbukz.js",
    "revision": null
  }, {
    "url": "assets/documentTemplateResolver-BQX_ws2b.js",
    "revision": null
  }, {
    "url": "assets/directorHelper-BitAmydb.js",
    "revision": null
  }, {
    "url": "assets/dateFormat-QE49f7CD.js",
    "revision": null
  }, {
    "url": "assets/curriculoAngola-B76aSOpn.js",
    "revision": null
  }, {
    "url": "assets/academicHierarchyService-D0GFjE8b.js",
    "revision": null
  }, {
    "url": "assets/VacationMapView-BeZVuYT1.js",
    "revision": null
  }, {
    "url": "assets/UserProfileView-Cgl2LL3O.js",
    "revision": null
  }, {
    "url": "assets/TechnicalSupportView-BJWgCCnn.js",
    "revision": null
  }, {
    "url": "assets/SystemInitialSetupView-1tF7OO1A.js",
    "revision": null
  }, {
    "url": "assets/SystemAuditBackupView-3H-x498B.js",
    "revision": null
  }, {
    "url": "assets/SyncProgressBarAndNotification-BmamYWgS.js",
    "revision": null
  }, {
    "url": "assets/StudentsView-DrviaLLa.js",
    "revision": null
  }, {
    "url": "assets/StudentRankingSection-bYy0GVoR.js",
    "revision": null
  }, {
    "url": "assets/StudentPassesView-CP8gkZyv.js",
    "revision": null
  }, {
    "url": "assets/StudentClassListPdfDocument-DXfgHX-e.js",
    "revision": null
  }, {
    "url": "assets/StudentAttendanceReportView-DR4UcFat.js",
    "revision": null
  }, {
    "url": "assets/StatisticsView-DUomupSy.js",
    "revision": null
  }, {
    "url": "assets/StaffPassCard--FeoYU9f.js",
    "revision": null
  }, {
    "url": "assets/SchoolCalendarView-BqAGRDUB.js",
    "revision": null
  }, {
    "url": "assets/ScheduleTimetableView-TsPYWVNh.js",
    "revision": null
  }, {
    "url": "assets/SalaryPayrollView-hf4FS_YY.js",
    "revision": null
  }, {
    "url": "assets/ReportsView-DOlRVQFi.js",
    "revision": null
  }, {
    "url": "assets/RealtimeSecurityModal-DgT56JIQ.js",
    "revision": null
  }, {
    "url": "assets/QrScannerModal-BD81kfn6.js",
    "revision": null
  }, {
    "url": "assets/ProvasFiscalizacaoView-Cmfqd8pM.js",
    "revision": null
  }, {
    "url": "assets/PrintingDocumentsView-D2-Y8i0Z.js",
    "revision": null
  }, {
    "url": "assets/PatrimonyView-BHpHq3A5.js",
    "revision": null
  }, {
    "url": "assets/ParentStudentReportView-iHkIf8qg.js",
    "revision": null
  }, {
    "url": "assets/PWAInstallNotification-DFNYB-24.js",
    "revision": null
  }, {
    "url": "assets/ModalJustificarFaltaFuncionario-Df7-VFgN.js",
    "revision": null
  }, {
    "url": "assets/MinhasFinancasView-DbsAFAf5.js",
    "revision": null
  }, {
    "url": "assets/LocationPicker-DwGnJ9xG.js",
    "revision": null
  }, {
    "url": "assets/LegalPoliciesModal-BuB9Sb-3.js",
    "revision": null
  }, {
    "url": "assets/JuryCommissionView-DERDQp60.js",
    "revision": null
  }, {
    "url": "assets/InitialSetupModal-CR_uoBH9.js",
    "revision": null
  }, {
    "url": "assets/HumanResourcesView-DKGPwkE8.js",
    "revision": null
  }, {
    "url": "assets/GuidedTourModal-BAQ06aes.js",
    "revision": null
  }, {
    "url": "assets/FeeReceiptsA4Sheet-BCCkaXJf.js",
    "revision": null
  }, {
    "url": "assets/ExecutiveDirectionView-D6ZGmMsX.js",
    "revision": null
  }, {
    "url": "assets/EvaluationMacView-9bd5Q8K3.js",
    "revision": null
  }, {
    "url": "assets/DocumentTemplateConfigModal-CkyeisGJ.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-BT3pm5rH.js",
    "revision": null
  }, {
    "url": "assets/CookieConsentBanner-CJCirgkZ.js",
    "revision": null
  }, {
    "url": "assets/CommunicationLibraryView-B9RUoqaJ.js",
    "revision": null
  }, {
    "url": "assets/CleaningStockView-Ck8-DE2U.js",
    "revision": null
  }, {
    "url": "assets/ArchitectureDocsView-I3Zy78-l.js",
    "revision": null
  }, {
    "url": "assets/AngolaDateInput-CLZoIPX7.js",
    "revision": null
  }, {
    "url": "assets/AdministrativeFinanceView-Dw-Dx4Be.js",
    "revision": null
  }, {
    "url": "assets/AdminGlobalSchoolsView-CBJpWfg8.js",
    "revision": null
  }, {
    "url": "assets/ActivityPlanView-CESpQy-O.js",
    "revision": null
  }, {
    "url": "assets/AcademicManagementView-Ct-Jmj6g.js",
    "revision": null
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/robots\.txt$/i, /sitemap\.xml$/i, /version\.json/i, /\.json(\?.*)?$/i, /sw\.js(\?.*)?$/i, /sw-notifications\.js(\?.*)?$/i, /workbox-.*\.js(\?.*)?$/i, /[?&]sge_check=/i, /[?&]_sge_v=/i]
  }));
  workbox.registerRoute(/\/version\.json(\?.*)?$/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/index\.html\?.*sge_check=/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/[?&]_sge_v=/i, new workbox.NetworkFirst({
    "cacheName": "sge-html-refresh-cache",
    "networkTimeoutSeconds": 4,
    plugins: []
  }), 'GET');
  workbox.registerRoute(/\/assets\/.*\.(js|css|woff2?)(\?.*)?$/i, new workbox.StaleWhileRevalidate({
    "cacheName": "sge-modules-runtime-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 250,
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
