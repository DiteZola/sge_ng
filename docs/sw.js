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
    "url": "assets/index-C2Y67S1t.css",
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
    "url": "assets/vendor-firebase-Dfr8U4TP.js",
    "revision": null
  }, {
    "url": "assets/storage-CQtRZdyr.js",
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
    "url": "assets/periodicBackupService-Ddf3pI8q.js",
    "revision": null
  }, {
    "url": "assets/pdfGenerator-DMWbhP0I.js",
    "revision": null
  }, {
    "url": "assets/pautaExcelExporter-emLFiiDx.js",
    "revision": null
  }, {
    "url": "assets/offlineStorage-DtLUVsb6.js",
    "revision": null
  }, {
    "url": "assets/macEngine-WDix99pF.js",
    "revision": null
  }, {
    "url": "assets/index.es-CxODXjte.js",
    "revision": null
  }, {
    "url": "assets/index-DGgI0Vgo.js",
    "revision": null
  }, {
    "url": "assets/imageCompressor-BY9DaNCq.js",
    "revision": null
  }, {
    "url": "assets/financialAnalytics-DAYJwGG6.js",
    "revision": null
  }, {
    "url": "assets/enrollmentProgression-qzNqbukz.js",
    "revision": null
  }, {
    "url": "assets/documentTemplateResolver-DBn6SWVo.js",
    "revision": null
  }, {
    "url": "assets/documentExpiryHelper-CYw27Tlc.js",
    "revision": null
  }, {
    "url": "assets/directorHelper-Cr3osuUR.js",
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
    "url": "assets/WorkCommissionsModule-CsWlrn1d.js",
    "revision": null
  }, {
    "url": "assets/VacationMapView-C_u675GM.js",
    "revision": null
  }, {
    "url": "assets/UserProfileView-DALA0UHa.js",
    "revision": null
  }, {
    "url": "assets/TechnicalSupportView-BOE09fRa.js",
    "revision": null
  }, {
    "url": "assets/SystemInitialSetupView-CmfEXS0E.js",
    "revision": null
  }, {
    "url": "assets/SystemAuditBackupView-DO0FZILX.js",
    "revision": null
  }, {
    "url": "assets/SyncProgressBarAndNotification-CY4XSZEl.js",
    "revision": null
  }, {
    "url": "assets/StudentsView-1010IqQh.js",
    "revision": null
  }, {
    "url": "assets/StudentRankingSection-Dbxs_LvE.js",
    "revision": null
  }, {
    "url": "assets/StudentPassesView-BFVUIxID.js",
    "revision": null
  }, {
    "url": "assets/StudentClassListPdfDocument-BgzL46ui.js",
    "revision": null
  }, {
    "url": "assets/StudentAttendanceReportView-BbqLbD6z.js",
    "revision": null
  }, {
    "url": "assets/StatisticsView-AUvcq_E5.js",
    "revision": null
  }, {
    "url": "assets/StaffPassCard-R3d7Bu28.js",
    "revision": null
  }, {
    "url": "assets/SchoolCalendarView-DJdFUR4x.js",
    "revision": null
  }, {
    "url": "assets/ScheduleTimetableView-mNkMYVDB.js",
    "revision": null
  }, {
    "url": "assets/SalaryPayrollView-CxW3NP0e.js",
    "revision": null
  }, {
    "url": "assets/ReportsView-B4GxM6Iv.js",
    "revision": null
  }, {
    "url": "assets/RealtimeSecurityModal-BChQRhM1.js",
    "revision": null
  }, {
    "url": "assets/QrScannerModal-8weOVd4u.js",
    "revision": null
  }, {
    "url": "assets/ProvasFiscalizacaoView-BBXw-t3v.js",
    "revision": null
  }, {
    "url": "assets/PrintingDocumentsView-CvfEmWRG.js",
    "revision": null
  }, {
    "url": "assets/PeriodUnlockComponents-C7DzU962.js",
    "revision": null
  }, {
    "url": "assets/PatrimonyView-DX-IKhY9.js",
    "revision": null
  }, {
    "url": "assets/ParentStudentReportView-PvsMUC56.js",
    "revision": null
  }, {
    "url": "assets/PWAInstallNotification-Dssy3TyE.js",
    "revision": null
  }, {
    "url": "assets/OfficialSignatureStamp-3-MsZdiP.js",
    "revision": null
  }, {
    "url": "assets/ModalJustificarFaltaFuncionario-KeiUAGxj.js",
    "revision": null
  }, {
    "url": "assets/MinhasFinancasView-Cy8DUcYB.js",
    "revision": null
  }, {
    "url": "assets/LocationPicker-Bk61xnd_.js",
    "revision": null
  }, {
    "url": "assets/LegalPoliciesModal-BU7_QJD7.js",
    "revision": null
  }, {
    "url": "assets/JuryCommissionView-eBr0IyNt.js",
    "revision": null
  }, {
    "url": "assets/InitialSetupModal-CuJVEp7X.js",
    "revision": null
  }, {
    "url": "assets/HumanResourcesView-CxxHcO1w.js",
    "revision": null
  }, {
    "url": "assets/GuidedTourModal-DZ2zjQ8x.js",
    "revision": null
  }, {
    "url": "assets/FeeReceiptsA4Sheet-CRxhIGYR.js",
    "revision": null
  }, {
    "url": "assets/ExpensePasswordWidget-1k_cBZdE.js",
    "revision": null
  }, {
    "url": "assets/ExecutiveDirectionView-06VV8uA6.js",
    "revision": null
  }, {
    "url": "assets/ExcelSchoolDataImportModal-C50hd9oV.js",
    "revision": null
  }, {
    "url": "assets/EvaluationMacView-DNUDciET.js",
    "revision": null
  }, {
    "url": "assets/DocumentTemplateConfigModal-Dtx5Cvyn.js",
    "revision": null
  }, {
    "url": "assets/DocumentExpiryBanner-CziG41rQ.js",
    "revision": null
  }, {
    "url": "assets/DelegationsManagementView-Bh0ihN9M.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-QKt3Ew7O.js",
    "revision": null
  }, {
    "url": "assets/CookieConsentBanner-B26U3Ldj.js",
    "revision": null
  }, {
    "url": "assets/CommunicationLibraryView-cBzeVpr8.js",
    "revision": null
  }, {
    "url": "assets/CleaningStockView-DXIDDllC.js",
    "revision": null
  }, {
    "url": "assets/ArchitectureDocsView-BsRZ9IgI.js",
    "revision": null
  }, {
    "url": "assets/AngolaDateInput-BCGP68gc.js",
    "revision": null
  }, {
    "url": "assets/AdministrativeFinanceView-FfR7psf9.js",
    "revision": null
  }, {
    "url": "assets/AdminGlobalSchoolsView-aXMx3KJ3.js",
    "revision": null
  }, {
    "url": "assets/ActivityPlanView-D7WRy7F5.js",
    "revision": null
  }, {
    "url": "assets/AcademicManagementView-DPDes2RH.js",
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
