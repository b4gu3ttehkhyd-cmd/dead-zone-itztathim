import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {build, defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {viteSingleFile} from 'vite-plugin-singlefile';

const rootDir = import.meta.dirname ?? process.cwd();

function normalizeBasePath(raw?: string): string {
  const trimmed = (raw || '/').trim();
  if (!trimmed || trimmed === '/' || trimmed === './') return '/';
  const withoutSlashes = trimmed.replace(/^\/+|\/+$/g, '');
  return withoutSlashes ? `/${withoutSlashes}/` : '/';
}

function getLatestMtimeMs(targetPath: string): number {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = stat.mtimeMs;
  for (const entry of fs.readdirSync(targetPath, {withFileTypes: true})) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const childMtime = getLatestMtimeMs(path.join(targetPath, entry.name));
    if (childMtime > newest) newest = childMtime;
  }
  return newest;
}

function stripPwaExternalLinksForSingleFile(html: string): string {
  return html
    .replace(/<link\b[^>]*rel=["']manifest["'][^>]*>\s*/gi, '')
    .replace(/<script\b[^>]*id=["']vite-plugin-pwa:register-sw["'][^>]*><\/script>\s*/gi, '');
}

export default defineConfig(({command}) => {
  const isBuild = command === 'build';
  const isGitHubPages = process.env.GITHUB_PAGES === 'true';
  const basePath = normalizeBasePath(process.env.VITE_BASE_PATH);
  const gameOutDir = process.env.GAME_OUT_DIR ? path.resolve(rootDir, process.env.GAME_OUT_DIR) : path.resolve(rootDir, 'dist');
  let devStandaloneBuildPromise: Promise<void> | null = null;

  return {
    base: basePath,
    define: {
      ...(isBuild ? {'process.env.NODE_ENV': JSON.stringify('production')} : {}),
      __DZ_DEFAULT_API_BASE__: JSON.stringify(
        (process.env.SHARED_APP_URL || process.env.APP_URL || '').replace(/\/+$/, '')
      ),
    },
    plugins: [
      react(),
      tailwindcss(),
      viteSingleFile(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [],
        includeManifestIcons: false,
        manifest: {
          id: basePath,
          name: 'Shibuya Fog — Tokyo Zombie Base Defense',
          short_name: 'Shibuya Fog',
          description: 'Foggy Tokyo zombie base defense, up to 4-player co-op. Phone, Chromebook and PC Max modes.',
          theme_color: '#0b1020',
          background_color: '#0b1020',
          display: 'standalone',
          display_override: ['fullscreen', 'standalone'],
          orientation: 'landscape',
          start_url: isGitHubPages
            ? basePath
            : `${basePath}document/d/1q8X9vK2mN7pL4rT6wZ0yB3cF5hJ8kM1nP/edit`,
          scope: basePath,
          categories: ['games'],
          icons: [
            {
              src: `${basePath}pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePath}pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePath}pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          // Precache static icons/fonts only; serve the single-file HTML app shell NetworkFirst
          // so players always receive new updates immediately on first load (including in Google Sites)
          // while still falling back to the cached shell when offline.
          globPatterns: ['**/*.{ico,png,svg,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**'],
          navigateFallback: null,
          manifestTransforms: [
            (manifestEntries) => {
              const byUrl = new Map<string, (typeof manifestEntries)[number]>();
              for (const entry of manifestEntries) {
                const existing = byUrl.get(entry.url);
                if (!existing || (!existing.revision && entry.revision)) {
                  byUrl.set(entry.url, entry);
                }
              }
              return {manifest: Array.from(byUrl.values())};
            },
          ],
          runtimeCaching: [
            {
              urlPattern: ({request, url}) =>
                request.mode === 'navigate' ||
                url.pathname.endsWith('/') ||
                url.pathname.endsWith('/index.html') ||
                url.pathname.includes('/document/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'dz3d-app-shell',
                networkTimeoutSeconds: 4,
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
          enabled: true,
          type: 'module',
        },
      }),
      // Serves the standalone single-file HTML bundle during dev preview so
      // clicking FULL SCREEN or copying Google Sites HTML always gets the
      // latest compiled build (never a stale cached file).
      {
        name: 'serve-standalone-bundle-in-dev',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use('/__dz_standalone.html', async (_req, res) => {
            try {
              const singleFilePath = path.resolve(rootDir, 'dead-zone-3d-singlefile.html');
              const distIndexPath = path.resolve(rootDir, 'dist', 'index.html');
              const srcLatest = Math.max(
                getLatestMtimeMs(path.resolve(rootDir, 'src')),
                getLatestMtimeMs(path.resolve(rootDir, 'index.html')),
                getLatestMtimeMs(path.resolve(rootDir, 'vite.config.ts'))
              );

              const distMtime = fs.existsSync(distIndexPath) ? fs.statSync(distIndexPath).mtimeMs : 0;
              if (!distMtime || srcLatest > distMtime + 250) {
                if (!devStandaloneBuildPromise) {
                  devStandaloneBuildPromise = build({
                    root: rootDir,
                    configFile: path.resolve(rootDir, 'vite.config.ts'),
                    logLevel: 'silent',
                  })
                    .then(() => undefined)
                    .finally(() => {
                      devStandaloneBuildPromise = null;
                    });
                }
                await devStandaloneBuildPromise;
              }

              const chosen = fs.existsSync(singleFilePath)
                ? singleFilePath
                : fs.existsSync(distIndexPath)
                  ? distIndexPath
                  : null;

              if (chosen) {
                res.statusCode = 200;
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
                res.setHeader('Access-Control-Allow-Origin', '*');
                res.end(fs.readFileSync(chosen, 'utf8'));
              } else {
                res.statusCode = 404;
                res.end('Standalone bundle not found');
              }
            } catch (err) {
              res.statusCode = 500;
              res.end(err instanceof Error ? err.message : 'Failed to build standalone bundle');
            }
          });
        },
      },
      // Copies src/assets into dist/ and encodes the built single-file bundle
      // safely so Google Sites / sandbox loop-protectors cannot corrupt it,
      // writing PWA-ready HTML to dist/index.html and self-contained HTML to
      // dead-zone-3d-singlefile.html.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = gameOutDir;
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const builtHtml = path.resolve(distDir, 'index.html');
          const exportHtml = path.resolve(rootDir, 'dead-zone-3d-singlefile.html');
          if (fs.existsSync(builtHtml)) {
            const rawHtml = fs.readFileSync(builtHtml, 'utf8');
            const scriptMatch = rawHtml.match(/<script\b[^>]*type="module"[^>]*>([\s\S]*?)<\/script>/);
            if (scriptMatch) {
              const jsCode = scriptMatch[1];
              const hasModuleSyntax = /^\s*(import|export)\b/m.test(jsCode);
              const payload = hasModuleSyntax ? jsCode : `(function(){\n${jsCode}\n})();`;
              const b64 = Buffer.from(payload, 'utf8').toString('base64');
              const stripped = rawHtml.replace(scriptMatch[0], '');
              const bootBlock = [
                `<div id="dz-bundle" style="display:none" aria-hidden="true">${b64}</div>`,
                `<script>`,
                `(function(){`,
                `var el=document.getElementById("dz-bundle");`,
                `if(!el)return;`,
                `var b64=el.textContent.trim();`,
                `window.__DZ_BUNDLE_B64__=b64;`,
                `window.__DZ_BUNDLE_MODULE__=${hasModuleSyntax ? 'true' : 'false'};`,
                `var raw=atob(b64);`,
                `el.remove();`,
                `var bytes=Uint8Array.from(raw,function(c){return c.charCodeAt(0);});`,
                `var s=document.createElement("script");`,
                hasModuleSyntax ? `s.type="module";` : ``,
                `s.textContent=new TextDecoder().decode(bytes);`,
                `document.body.appendChild(s);`,
                `})();`,
                `</script>`,
              ].join('');
              const finalHostedHtml = stripped
                .replace(
                  /href="(?:\.\/|\/)(apple-touch-icon\.png|icon\.svg|pwa-192x192\.png|pwa-512x512\.png|manifest\.webmanifest)"/g,
                  `href="${basePath}$1"`
                )
                .replace(/src="(?:\.\/|\/)registerSW\.js"/g, `src="${basePath}registerSW.js"`)
                .replace(
                  /url\((['"]?)(?:\.\/|\/)assets\/aistudio\/image_ea64e031\.png\1\)/g,
                  `url($1${basePath}assets/aistudio/image_ea64e031.png$1)`
                )
                .replace(
                  '<!doctype html>',
                  '<!doctype html>\n<!-- Shibuya Fog PWA & Standalone Bundle -->'
                )
                .replace('</body>', `${bootBlock}\n  </body>`);
              const finalSingleFileHtml = stripPwaExternalLinksForSingleFile(finalHostedHtml).replace(
                '<!-- Shibuya Fog PWA & Standalone Bundle -->',
                '<!-- Shibuya Fog Standalone HTML Bundle -->'
              );
              fs.writeFileSync(builtHtml, finalHostedHtml, 'utf8');
              fs.writeFileSync(path.resolve(distDir, '404.html'), finalHostedHtml, 'utf8');
              fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '', 'utf8');
              if (!process.env.GAME_OUT_DIR) fs.writeFileSync(exportHtml, finalSingleFileHtml, 'utf8');
            } else {
              fs.writeFileSync(path.resolve(distDir, '404.html'), rawHtml, 'utf8');
              fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '', 'utf8');
              if (!process.env.GAME_OUT_DIR) fs.writeFileSync(exportHtml, stripPwaExternalLinksForSingleFile(rawHtml), 'utf8');
            }
          }
          if (isGitHubPages) {
            const distAistudioDir = path.resolve(distDir, 'assets', 'aistudio');
            if (fs.existsSync(distAistudioDir)) {
              for (const entry of fs.readdirSync(distAistudioDir)) {
                if (entry !== 'image_ea64e031.png') {
                  fs.rmSync(path.resolve(distAistudioDir, entry), {recursive: true, force: true});
                }
              }
            }
          }
          const registerSwPath = path.resolve(distDir, 'registerSW.js');
          if (fs.existsSync(registerSwPath)) {
            const regCode = fs
              .readFileSync(registerSwPath, 'utf8')
              .replace(/register\(['"]\.?\/sw\.js['"]/g, `register('${basePath}sw.js'`)
              .replace(/scope:\s*['"]\.?\/['"]/g, `scope: '${basePath}'`);
            fs.writeFileSync(registerSwPath, regCode, 'utf8');
          }
        },
      },
    ],
    build: {
      outDir: gameOutDir,
      emptyOutDir: false,
      minify: true,
      cssMinify: true,
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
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
