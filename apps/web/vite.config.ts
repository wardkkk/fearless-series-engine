import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// Dev only: serve locally exported GRID artifacts at /local/*.json (never copied into a build).
function localArtifacts(): Plugin {
  return {
    name: 'local-artifacts',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/local', async (req, res, next) => {
        const name = (req.url ?? '').replace(/^\//, '').replace(/\?.*$/, '');
        if (!/^[a-z]+\.json$/.test(name)) return next();
        try {
          const buf = await readFile(resolve(__dirname, '../../data/artifacts', name));
          res.setHeader('Content-Type', 'application/json');
          res.end(buf);
        } catch {
          next();
        }
      });
    },
  };
}

export default defineConfig({ base: './', plugins: [localArtifacts()] });
