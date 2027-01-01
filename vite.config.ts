import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const PKG_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    return typeof pkg?.version === 'string' && pkg.version.trim() ? pkg.version.trim() : '1.6.0';
  } catch {
    return '1.6.0';
  }
})();
const BUILD_TIMESTAMP = new Date().toISOString();
const APP_BUILD_VERSION = `sge-${BUILD_TIMESTAMP.replace(/[:.TZ-]/g, '').slice(0, 14)}`;

function sgeSyncDocsPlugin(): Plugin {
  return {
    name: 'sge-sync-docs-plugin',
    apply: 'build',
    closeBundle() {
      try {
        const rootDir = process.cwd();
        const distDir = path.resolve(rootDir, 'dist');
        const docsDir = path.resolve(rootDir, 'docs');
        if (!fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
          throw new Error('dist/index.html não encontrado após o build.');
        }

        fs.rmSync(docsDir, { recursive: true, force: true });
        fs.cpSync(distDir, docsDir, { recursive: true });
        fs.writeFileSync(path.join(docsDir, '.nojekyll'), '');

        const distIndex = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
        const docsIndex = fs.readFileSync(path.join(docsDir, 'index.html'), 'utf8');
        if (distIndex !== docsIndex) {
          throw new Error('Falha de integridade: docs/index.html difere de dist/index.html.');
        }

        const dist404 = path.join(distDir, '404.html');
        if (fs.existsSync(dist404)) {
          fs.copyFileSync(dist404, path.resolve(rootDir, '404.html'));
        }
      } catch (err) {
        console.error('[sge-sync-docs-plugin] Erro ao sincronizar docs/:', err);
        throw err;
      }
    }
  };
}

function sgeBuildVersionPlugin(version: string, buildTime: string, appVersion: string): Plugin {
  const payload = JSON.stringify({ version, appVersion, buildTime }, null, 2);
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

    if (urlPath === '/offline-chunks.json' || urlPath.endsWith('/offline-chunks.json')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.end(JSON.stringify({ version, appVersion, buildTime, chunks: [] }, null, 2));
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
    generateBundle(_options, bundle) {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload
      });

      // Lista completa de todos os chunks JS/CSS/fontes gerados no build para garantir 100% de funcionamento offline
      const chunks = Object.keys(bundle)
        .filter((fileName) => /\.(js|mjs|css|woff2?)$/i.test(fileName) && !/^(sw|workbox-).*\.js$/i.test(path.basename(fileName)))
        .sort();
      const manifestPayload = JSON.stringify(
        {
          version,
          appVersion,
          buildTime,
          total: chunks.length,
          chunks
        },
        null,
        2
      );
      this.emitFile({
        type: 'asset',
        fileName: 'offline-chunks.json',
        source: manifestPayload
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html: string) {
        const cleaned = html.replace(/<script\b[^>]*data-sge-dev-root-redirect=["']true["'][^>]*>[\s\S]*?<\/script>\s*/i, '');
        const metaTags = `<meta name="sge-build-version" content="${version}" />\n    <meta name="sge-app-version" content="${appVersion}" />\n    <meta name="sge-build-time" content="${buildTime}" />`;
        if (cleaned.includes('name="sge-build-version"')) return cleaned;
        return cleaned.replace('</head>', `    ${metaTags}\n  </head>`);
      }
    }
  };
}

function sgeStripCrossoriginPlugin(): Plugin {
  return {
    name: 'sge-strip-crossorigin-plugin',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Remove o.crossOrigin="" from Vite's runtime preload-helper chunk so dynamic imports never force CORS mode
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk' && /preload|commonjsHelpers/i.test(item.fileName)) {
          item.code = item.code.replace(
            /\.crossOrigin\s*=\s*(?:[`'"])(?:anonymous)?(?:[`'"])/g,
            '.crossOrigin=void 0'
          );
        }
      }
    },
    transformIndexHtml: {
      order: 'post',
      handler(html: string, ctx) {
        // 1. Remove crossorigin attributes from same-origin tags
        let out = html.replace(/(<(?:link|script)\b[^>]*?)\s+crossorigin(?:=["'][^"']*["'])?/gi, '$1');

        // 2. Inline the compiled main CSS directly into built index.html so the app can NEVER fail
        //    with "Falha ao carregar módulo (index-*.css)" from proxies, mobile WebViews or poisoned caches.
        const bundle = ctx && ctx.bundle;
        if (bundle) {
          out = out.replace(
            /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](?:\.\/|\/)?(assets\/[^"'?]+\.css)(?:\?[^"']*)?["'][^>]*>\s*/gi,
            (fullMatch, assetKey: string) => {
              const asset = bundle[assetKey];
              if (asset && asset.type === 'asset' && asset.source) {
                const rawCss = typeof asset.source === 'string'
                  ? asset.source
                  : Buffer.from(asset.source).toString('utf8');
                const safeCss = rawCss.replace(/<\/style/gi, '<\\/style');
                return `<style data-sge-inlined-css="true" data-sge-source="${assetKey}">${safeCss}</style>\n    `;
              }
              return fullMatch;
            }
          );
        }
        return out;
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
      sgeBuildVersionPlugin(APP_BUILD_VERSION, BUILD_TIMESTAMP, PKG_VERSION),
      sgeStripCrossoriginPlugin(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        manifest: false,
        includeAssets: [],
        workbox: {
          maximumFileSizeToCacheInBytes: 24 * 1024 * 1024,
          importScripts: ['./sw-notifications.js'],
          // Pre-cache leve (manifesto offline-chunks.json e ícones); todos os módulos JS/CSS/fontes são baixados com validação de Content-Type pelo SW
          globPatterns: [
            'manifest.json',
            'offline-chunks.json',
            'sw-notifications.js',
            'robots.txt',
            'sitemap.xml',
            '*.{ico,png,svg}'
          ],
          globIgnores: [
            '**/version.json',
            '**/index.html',
            '**/404.html'
          ],
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          skipWaiting: false,
          clientsClaim: true,
          runtimeCaching: [
            {
              urlPattern: /\/version\.json(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/(sw\.js|sw-notifications\.js|workbox-.*\.js)(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /index\.html\?.*sge_check=/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ request }: { request: Request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'sge-html-navigation-cache',
                networkTimeoutSeconds: 3,
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /[?&]_sge_v=/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'sge-html-refresh-cache',
                networkTimeoutSeconds: 5,
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /\/offline-chunks\.json(\?.*)?$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'sge-offline-manifest-cache',
                networkTimeoutSeconds: 4,
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /\/assets\/.*\.(js|mjs|css|woff2?)(\?.*)?$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'sge-modules-runtime-cache',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [200],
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
      sgeSyncDocsPlugin(),
    ],
    build: {
      target: 'es2020',
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Isolar helper de preload do Vite para nunca acoplar módulos pesados (ex.: PDF) ao arranque inicial
            if (/preload-helper|commonjsHelpers/i.test(id)) {
              return 'vendor-preload';
            }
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
            if (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id)) {
              return 'vendor-icons';
            }
          },
        },
      },
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(process.cwd(), '.'),
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'recharts',
        'motion',
        'firebase/app',
        'firebase/firestore',
      ],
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
