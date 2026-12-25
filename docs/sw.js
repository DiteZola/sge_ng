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
define(['./workbox-360d799d'], (function (workbox) { 'use strict';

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
    "url": "manifest.json",
    "revision": "e443656b619d7fe9e8b90e788bb8af7b"
  }, {
    "url": "sw-notifications.js",
    "revision": "f778755ad9d0bc1f72e3027c924bbd78"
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
    "url": "assets/index-BchN2615.css",
    "revision": null
  }, {
    "url": "assets/vendor-xlsx-iJMskejc.js",
    "revision": null
  }, {
    "url": "assets/vendor-recharts-BVVokFDF.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-DYYcX3EC.js",
    "revision": null
  }, {
    "url": "assets/vendor-pdf-Bo0TjaM6.js",
    "revision": null
  }, {
    "url": "assets/vendor-icons-BcFv8tSZ.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-D9nhbNIX.js",
    "revision": null
  }, {
    "url": "assets/storage-DD54AW_5.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-hePW80VL.js",
    "revision": null
  }, {
    "url": "assets/qrCodeUtils-BsgGEwJz.js",
    "revision": null
  }, {
    "url": "assets/purify.es-Bvo9QlJ8.js",
    "revision": null
  }, {
    "url": "assets/periodicBackupService-Co1c-L5E.js",
    "revision": null
  }, {
    "url": "assets/pdfGenerator-DMWbhP0I.js",
    "revision": null
  }, {
    "url": "assets/pautaExcelExporter-5b6yTfk7.js",
    "revision": null
  }, {
    "url": "assets/offlineStorage-BTi-SzJF.js",
    "revision": null
  }, {
    "url": "assets/macEngine-fka7TQ6M.js",
    "revision": null
  }, {
    "url": "assets/index.es-CxODXjte.js",
    "revision": null
  }, {
    "url": "assets/index-CisdBRfw.js",
    "revision": null
  }, {
    "url": "assets/imageCompressor-CEsZvbVF.js",
    "revision": null
  }, {
    "url": "assets/financialAnalytics-DAYJwGG6.js",
    "revision": null
  }, {
    "url": "assets/enrollmentProgression-Ba-3cEb-.js",
    "revision": null
  }, {
    "url": "assets/documentTemplateResolver-CN07XnKw.js",
    "revision": null
  }, {
    "url": "assets/documentExpiryHelper-CYw27Tlc.js",
    "revision": null
  }, {
    "url": "assets/directorHelper-CxHGxrIU.js",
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
    "url": "assets/YearEndClosureReportBanner-I4eO4fdh.js",
    "revision": null
  }, {
    "url": "assets/WorkCommissionsModule-5i_QiHus.js",
    "revision": null
  }, {
    "url": "assets/VacationMapView-DWc0nwAp.js",
    "revision": null
  }, {
    "url": "assets/UserProfileView-B93NlDZq.js",
    "revision": null
  }, {
    "url": "assets/TechnicalSupportView-CZcmdvCO.js",
    "revision": null
  }, {
    "url": "assets/SystemInitialSetupView-B1agbwBs.js",
    "revision": null
  }, {
    "url": "assets/SystemAuditBackupView-IKec3sXW.js",
    "revision": null
  }, {
    "url": "assets/SyncProgressBarAndNotification-B_RvfVu5.js",
    "revision": null
  }, {
    "url": "assets/StudentsView-CazMba5x.js",
    "revision": null
  }, {
    "url": "assets/StudentRankingSection-BwJccMOo.js",
    "revision": null
  }, {
    "url": "assets/StudentPassesView-Bfbu20Q3.js",
    "revision": null
  }, {
    "url": "assets/StudentClassListPdfDocument-PHKB0dpO.js",
    "revision": null
  }, {
    "url": "assets/StudentAttendanceReportView-fqxA8hKY.js",
    "revision": null
  }, {
    "url": "assets/StatisticsView-DQhc-3Jk.js",
    "revision": null
  }, {
    "url": "assets/StaffPassCard-BazC70nB.js",
    "revision": null
  }, {
    "url": "assets/SchoolCalendarView-TpZIRPuS.js",
    "revision": null
  }, {
    "url": "assets/ScheduleTimetableView-DEOjxf3n.js",
    "revision": null
  }, {
    "url": "assets/SalaryPayrollView-B0lglz5n.js",
    "revision": null
  }, {
    "url": "assets/ReportsView-DXWs8vp4.js",
    "revision": null
  }, {
    "url": "assets/RealtimeSecurityModal-BSQLuNeh.js",
    "revision": null
  }, {
    "url": "assets/QrScannerModal-8weOVd4u.js",
    "revision": null
  }, {
    "url": "assets/ProvasFiscalizacaoView-E3wCQGeu.js",
    "revision": null
  }, {
    "url": "assets/PrintingDocumentsView-DlNVbo-y.js",
    "revision": null
  }, {
    "url": "assets/PeriodUnlockComponents-Ccrre75-.js",
    "revision": null
  }, {
    "url": "assets/PatrimonyView-bYSYsIJQ.js",
    "revision": null
  }, {
    "url": "assets/ParentStudentReportView-DAQ3kgDZ.js",
    "revision": null
  }, {
    "url": "assets/PWAInstallNotification-CKeb570t.js",
    "revision": null
  }, {
    "url": "assets/OfficialSignatureStamp-CABSn0I4.js",
    "revision": null
  }, {
    "url": "assets/ModalJustificarFaltaFuncionario-KeiUAGxj.js",
    "revision": null
  }, {
    "url": "assets/MinhasFinancasView-Cn81CMrI.js",
    "revision": null
  }, {
    "url": "assets/LocationPicker-Bk61xnd_.js",
    "revision": null
  }, {
    "url": "assets/LegalPoliciesModal-D_K8flty.js",
    "revision": null
  }, {
    "url": "assets/JuryCommissionView-Dik9N16V.js",
    "revision": null
  }, {
    "url": "assets/InitialSetupModal-CuJVEp7X.js",
    "revision": null
  }, {
    "url": "assets/HumanResourcesView-Ojz4mLB8.js",
    "revision": null
  }, {
    "url": "assets/GuidedTourModal-DZ2zjQ8x.js",
    "revision": null
  }, {
    "url": "assets/FeeReceiptsA4Sheet-C7r5wHM6.js",
    "revision": null
  }, {
    "url": "assets/ExpensePasswordWidget-NyxLb4SQ.js",
    "revision": null
  }, {
    "url": "assets/ExecutiveDirectionView-B4iUusAj.js",
    "revision": null
  }, {
    "url": "assets/ExcelSchoolDataImportModal-BaFyzIR0.js",
    "revision": null
  }, {
    "url": "assets/EvaluationMacView-CWQqOJLq.js",
    "revision": null
  }, {
    "url": "assets/DocumentTemplateConfigModal-Bb9FCrfF.js",
    "revision": null
  }, {
    "url": "assets/DocumentExpiryBanner-CziG41rQ.js",
    "revision": null
  }, {
    "url": "assets/DelegationsManagementView-CT_A4Azn.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-Cg9ffFcP.js",
    "revision": null
  }, {
    "url": "assets/CookieConsentBanner-lkBVlZlf.js",
    "revision": null
  }, {
    "url": "assets/CommunicationLibraryView-Bynk3MZw.js",
    "revision": null
  }, {
    "url": "assets/CleaningStockView-xD13dJCF.js",
    "revision": null
  }, {
    "url": "assets/BatchPautasExportModal-Ds0RWxnq.js",
    "revision": null
  }, {
    "url": "assets/ArchitectureDocsView-BsRZ9IgI.js",
    "revision": null
  }, {
    "url": "assets/AngolaDateInput-BCGP68gc.js",
    "revision": null
  }, {
    "url": "assets/AdministrativeFinanceView-D2kntgqB.js",
    "revision": null
  }, {
    "url": "assets/AdminGlobalSchoolsView-C-IeO8cr.js",
    "revision": null
  }, {
    "url": "assets/ActivityPlanView-CK6Xjg5J.js",
    "revision": null
  }, {
    "url": "assets/AcademicManagementView-DzRac72T.js",
    "revision": null
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(/\/version\.json(\?.*)?$/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/\/(sw\.js|sw-notifications\.js|workbox-.*\.js)(\?.*)?$/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/index\.html\?.*sge_check=/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(({
    request
  }) => request.mode === "navigate", new workbox.NetworkFirst({
    "cacheName": "sge-html-navigation-cache",
    "networkTimeoutSeconds": 3,
    plugins: [new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/[?&]_sge_v=/i, new workbox.NetworkFirst({
    "cacheName": "sge-html-refresh-cache",
    "networkTimeoutSeconds": 3,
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
