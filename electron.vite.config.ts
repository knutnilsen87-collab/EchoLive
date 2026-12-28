import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';

// The dev server (127.0.0.1 only) needs inline scripts for React Fast Refresh and a websocket.
// The production build keeps the strict Content-Security-Policy from index.html.
const devCsp = (): Plugin => ({
  name: 'echolive-dev-csp',
  apply: 'serve',
  transformIndexHtml: (html) => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
});

// `import { X } from 'lucide-react'` makes the build open every icon in the package (over 2,000 small files), which
// takes minutes on a slow drive. This points each import straight at the icon file it needs.
const directIcons = (): Plugin => {
  const files = new Map<string, string>();
  return {
    name: 'echolive-direct-icons',
    apply: 'build',
    enforce: 'pre',
    buildStart() {
      const index = readFileSync(resolve(import.meta.dirname, 'node_modules/lucide-react/dist/esm/lucide-react.mjs'), 'utf8');
      for (const [, names, file] of index.matchAll(/export \{([^}]+)\} from '\.\/icons\/([\w-]+)\.mjs'/g))
        for (const [, name] of names.matchAll(/default as (\w+)/g)) files.set(name, file);
    },
    transform(code, id) {
      if (!/\.tsx?$/.test(id) || !code.includes("'lucide-react'")) return null;
      const out = code.replace(/import \{([^}]+)\} from 'lucide-react';/g, (whole, list: string) => {
        const parts = list.split(',').map((p) => p.trim()).filter((p) => p && !p.startsWith('type '));
        const direct = parts.map((p) => {
          const [name, local = name] = p.split(/\s+as\s+/);
          const file = files.get(name);
          return file ? `import ${local} from 'lucide-react/icons/${file}';` : null;
        });
        // An unknown name keeps the normal import, so a new version of the package can never break the build.
        return direct.includes(null) ? whole : direct.join(' ');
      });
      return { code: out, map: null };
    }
  };
};

const alias = {
  '@shared': resolve(import.meta.dirname, 'src/shared'),
  '@core': resolve(import.meta.dirname, 'src/core')
};

export default defineConfig({
  main: {
    resolve: { alias },
    build: {
      externalizeDeps: { exclude: ['music-metadata'] },
      rollupOptions: {
        input: {
          index: resolve(import.meta.dirname, 'src/main/index.ts'),
          'analysis-worker': resolve(import.meta.dirname, 'src/core/analysis/worker.ts')
        }
      }
    }
  },
  preload: {
    resolve: { alias },
    build: {
      rollupOptions: {
        input: { index: resolve(import.meta.dirname, 'src/preload/index.ts') },
        output: { format: 'cjs', entryFileNames: '[name].cjs' }
      }
    }
  },
  renderer: {
    root: resolve(import.meta.dirname, 'src/renderer'),
    resolve: { alias: { ...alias, '@renderer': resolve(import.meta.dirname, 'src/renderer/src') } },
    server: { host: '127.0.0.1', strictPort: false },
    plugins: [directIcons(), react(), tailwindcss(), devCsp()],
    build: { rollupOptions: { input: resolve(import.meta.dirname, 'src/renderer/index.html') } }
  }
});
