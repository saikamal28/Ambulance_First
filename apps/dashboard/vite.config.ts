import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const sharedRoot = resolve(projectRoot, '../../shared');

/**
 * Serves the Flutter web build of the mobile apps at /mobile/ (copied into
 * public/mobile by `npm run build:mobile`). Same origin = same localStorage,
 * so the Customer / Driver / Provider apps and these dashboards share the
 * phase-1 booking store (src/shared/afBus.ts).
 */
const mobileApp = (): Plugin => {
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    if (req.url === '/mobile' || req.url === '/mobile/') req.url = '/mobile/index.html';
    next();
  };
  return {
    name: 'af-mobile-app',
    configureServer(server) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
  };
};

export default defineConfig(({ mode }) => ({
  // Release builds print nothing to the browser console (no logs, no debugger statements). Errors are shown to the
  // user as friendly messages and reported to the server instead (src/shared/clientErrors.ts).
  build: mode === 'production'
    ? { rolldownOptions: { output: { minify: { compress: { dropConsole: true, dropDebugger: true } } } } }
    : undefined,
  plugins: [mobileApp(), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolve(projectRoot, '.'),
    },
  },
  server: {
    fs: { allow: [projectRoot, sharedRoot] },
    // Compile the first screens while the dev server starts, not after somebody signs in.
    warmup: {
      clientFiles: [
        './src/main.tsx',
        './src/components/layout/CustomerCareLayout.tsx',
        './src/features/customer-care/pages/DashboardPage.tsx',
        './src/admin/App.tsx',
        './src/admin/features/dashboard/DashboardPage.tsx',
      ],
    },
  },
}));
