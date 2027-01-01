import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';
import { readFileSync } from 'node:fs';

/** A CSP de produção (nginx.conf), para o `vite preview` servir o build com a mesma política. */
function productionCsp(apiOrigin = ''): string {
  const conf = readFileSync(path.resolve(__dirname, 'nginx.conf'), 'utf8');
  const csp = /add_header Content-Security-Policy "([^"]+)"/.exec(conf)?.[1];
  if (!csp) throw new Error('CSP não encontrada no nginx.conf');
  return csp.replaceAll('${CSP_API_ORIGIN}', apiOrigin);
}

export default defineConfig(({ mode }) => {
  // Alvo do proxy configurável: 8080 costuma estar ocupada por outro projeto local.
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env };
  return {
    plugins: [
      react(),
      VitePWA({
        // Versão nova espera a confirmação (aviso "Atualizar" em src/pwa/updates.ts).
        registerType: 'prompt',
        includeAssets: ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
        manifest: {
          name: 'HELBOR TRILOGY HOME',
          short_name: 'Helbor',
          description: 'Portal de gestão do condomínio HELBOR TRILOGY HOME.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait-primary',
          background_color: '#111111',
          theme_color: '#111111',
          lang: 'pt-BR',
          categories: ['productivity', 'utilities'],
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          importScripts: ['sw-legacy.js'],
          // Na primeira instalação já controla a página aberta (sem precisar recarregar).
          clientsClaim: true,
          // SPA fallback; nunca cachear chamadas à API (sempre rede).
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api/],
          globPatterns: ['**/*.{js,css,html,svg,woff2}'],
          globIgnores: ['sw-legacy.js'],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          // React e o roteador mudam pouco: num chunk à parte, continuam no cache entre deploys.
          manualChunks: (id) =>
            /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/.test(
              id
            )
              ? 'vendor-react'
              : undefined,
        },
      },
    },
    preview: { headers: { 'Content-Security-Policy': productionCsp(env.CSP_API_ORIGIN) } },
    server: {
      port: Number(env.VITE_DEV_PORT ?? 5173),
      proxy: {
        // Backend local. Configurável porque 8080 costuma estar ocupada por outro projeto.
        '/api': {
          target: env.VITE_DEV_API_TARGET ?? 'http://localhost:8080',
          changeOrigin: true,
        },
      },
    },
  };
});
