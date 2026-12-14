import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const BUILD_TIMESTAMP = new Date().toISOString();
const APP_BUILD_VERSION = `sge-${BUILD_TIMESTAMP.replace(/[:.TZ-]/g, '').slice(0, 14)}`;

function sgeBuildVersionPlugin(version: string, buildTime: string): Plugin {
  const payload = JSON.stringify({ version, buildTime }, null, 2);
  const handleSubpathRewrite = (req: any, res: any, next: () => void, isPreview: boolean) => {
    const rawUrl = req.url || '/';
    const qIdx = rawUrl.indexOf('?');
    const urlPath = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
    const querySuffix = qIdx >= 0 ? rawUrl.slice(qIdx) : '';

    if (urlPath === '/version.json' || urlPath.endsWith('/version.json')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.end(payload);
      return;
    }

    // Permitir acesso transparente via /docs, /docs/, /documentos e /docs/documentos (com ou sem barra final)
    if (
      urlPath === '/docs' ||
      urlPath === '/docs/' ||
      urlPath === '/documentos' ||
      urlPath === '/documentos/' ||
      urlPath === '/docs/documentos' ||
      urlPath === '/docs/documentos/'
    ) {
      req.url = (isPreview ? '/index.html' : '/') + querySuffix;
    } else if (urlPath.startsWith('/docs/documentos/')) {
      req.url = urlPath.slice('/docs/documentos'.length) + querySuffix;
    } else if (urlPath.startsWith('/docs/')) {
      req.url = urlPath.slice('/docs'.length) + querySuffix;
    } else if (urlPath.startsWith('/documentos/')) {
      req.url = urlPath.slice('/documentos'.length) + querySuffix;
    }
    next();
  };

  return {
    name: 'sge-build-version-plugin',
    configureServer(server) {
      server.middlewares.use((req, res, next) => handleSubpathRewrite(req, res, next, false));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => handleSubpathRewrite(req, res, next, true));
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html: string) {
        const metaTags = `<meta name="sge-build-version" content="${version}" />\n    <meta name="sge-build-time" content="${buildTime}" />`;
        if (html.includes('name="sge-build-version"')) return html;
        return html.replace('</head>', `    ${metaTags}\n  </head>`);
      }
    }
  };
}

export default defineConfig(() => {
  return {
    base: './',
    define: {
      __SGE_APP_VERSION__: JSON.stringify(APP_BUILD_VERSION),
      __SGE_BUILD_TIME__: JSON.stringify(BUILD_TIMESTAMP),
    },
    plugins: [
      react(),
      tailwindcss(),
      sgeBuildVersionPlugin(APP_BUILD_VERSION, BUILD_TIMESTAMP),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        manifest: false,
        includeAssets: [],
        workbox: {
          maximumFileSizeToCacheInBytes: 24 * 1024 * 1024,
          importScripts: ['./sw-notifications.js'],
          // Pre-cache integral do shell, todos os módulos da aplicação e bibliotecas de PDF/Excel para uso 100% offline sem consentimento prévio
          globPatterns: [
            'index.html',
            '404.html',
            'manifest.json',
            'sw-notifications.js',
            'robots.txt',
            'sitemap.xml',
            '*.{ico,png,svg}',
            '**/*.css',
            'assets/**/*.{js,css,woff2}'
          ],
          globIgnores: [
            '**/version.json'
          ],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [
            /robots\.txt$/i,
            /sitemap\.xml$/i,
            /version\.json/i,
            /\.json(\?.*)?$/i,
            /sw\.js(\?.*)?$/i,
            /sw-notifications\.js(\?.*)?$/i,
            /workbox-.*\.js(\?.*)?$/i,
            /[?&]sge_check=/i,
            /[?&]_sge_v=/i
          ],
          cleanupOutdatedCaches: true,
          skipWaiting: false,
          clientsClaim: true,
          runtimeCaching: [
            {
              urlPattern: /\/version\.json(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /index\.html\?.*sge_check=/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /[?&]_sge_v=/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'sge-html-refresh-cache',
                networkTimeoutSeconds: 4,
              },
            },
            {
              urlPattern: /\/assets\/.*\.(js|css|woff2?)(\?.*)?$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'sge-modules-runtime-cache',
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'classic',
        },
      }),
    ],
    build: {
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) {
              return 'vendor-react';
            }
            if (/[\\/]node_modules[\\/](firebase|@firebase)[\\/]/.test(id)) {
              return 'vendor-firebase';
            }
            if (/[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor)[\\/]/.test(id)) {
              return 'vendor-recharts';
            }
            if (/[\\/]node_modules[\\/](xlsx)[\\/]/.test(id)) {
              return 'vendor-xlsx';
            }
            if (/[\\/]node_modules[\\/](jspdf|html2canvas)[\\/]/.test(id)) {
              return 'vendor-pdf';
            }
            if (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id)) {
              return 'vendor-icons';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
