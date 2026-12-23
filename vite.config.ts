import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex').slice(0, 10);

const mapFiles = readdirSync('public/maps')
  .filter((name) => name.endsWith('.pmtiles'))
  .map((name) => {
    const data = readFileSync(`public/maps/${name}`);
    return { name, size: data.length, version: hash(data) };
  });

/** Writes sw.js with the exact list of files the app needs to start offline. */
function offlineShell(): Plugin {
  return {
    name: 'offline-shell',
    apply: 'build',
    generateBundle(_, bundle) {
      const statics = ['maps/borders.json', 'maps/regions.json', 'maps/sky.webp', 'manifest.webmanifest', 'icon-180.png'];
      const files = ['./', ...statics, ...Object.keys(bundle).filter((f) => !f.endsWith('.html') && !f.endsWith('.woff'))];
      const version = hash(
        JSON.stringify(files) +
          readFileSync('index.html', 'utf8') +
          statics.map((f) => hash(readFileSync(`public/${f}`))).join(),
      );
      const source = readFileSync('platform/sw.js', 'utf8')
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace("['__FILES__']", JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  // Relative paths: the site works under any repository name on GitHub Pages.
  base: './',
  plugins: [react(), offlineShell()],
  define: { __MAP_FILES__: JSON.stringify(mapFiles) },
  worker: { format: 'es' },
  build: { target: 'safari17', chunkSizeWarningLimit: 1500 },
});
