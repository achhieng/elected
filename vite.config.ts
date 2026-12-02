import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

// the game's version, shown on the start screen: package.json's "version" (bump it for each release)
const VERSION = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8')).version as string;

/**
 * The maps' data (electorate boundaries, place names) built into the game's own script: a module,
 * virtual:geodata, of gzipped JSON in base64, one string per file in geodata/. It travels inside the
 * app's code, so the live and street maps work wherever the game runs (the artifact viewer, a phone
 * app, a downloaded copy, offline) with nothing to fetch and nothing a host could strip from the page.
 * src/ui/embedded.ts decodes it.
 */
function embedGeodata(): Plugin {
  const id = 'virtual:geodata';
  return {
    name: 'embed-geodata',
    resolveId: (s) => (s === id ? '\0' + id : null),
    load(s) {
      if (s !== '\0' + id) return null;
      const dir = join(__dirname, 'geodata');
      const out: Record<string, string> = {};
      for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) out[f.replace(/\.json$/, '')] = gzipSync(readFileSync(join(dir, f)), { level: 9 }).toString('base64');
      return `export default ${JSON.stringify(out)};`;
    },
  };
}

export default defineConfig({
  // relative paths, so the build works from any folder: a GitHub Pages project site
  // (user.github.io/repo/), the desktop app, or a copy opened from disk
  base: './',
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  plugins: [react(), viteSingleFile(), embedGeodata()],
  test: { globals: true, environment: 'node' },
} as any);
