import { build, context } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const root = fileURLToPath(new URL('../', import.meta.url));
const browserModule = { absWorkingDir: root, bundle: true, format: 'esm' };

export async function buildReactRuntime() {
  await build({
    ...browserModule,
    stdin: {
      contents: [
        "export { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';",
        "export { createRoot, hydrateRoot } from 'react-dom/client';",
        "export { Fragment, jsx, jsxs } from 'react/jsx-runtime';",
      ].join('\n'),
      resolveDir: root,
    },
    outfile: 'web/react-runtime.js',
    minify: true,
  });
}

const app = {
  ...browserModule,
  entryPoints: {app:'web/src/main.jsx',workspace:'web/src/Workspace.jsx'},
  outdir: 'web',
  jsx: 'automatic',
  plugins: [{
    name: 'local-react-runtime',
    setup(builder) {
      builder.onResolve({filter:/^\.\/Workspace\.jsx$/},()=>({path:'./workspace.js',external:true}));
      builder.onResolve({ filter: /^(react|react-dom\/client|react\/jsx-runtime)$/ }, () => ({
        path: './react-runtime.js',
        external: true,
      }));
    },
  }],
};

export function watchableApp() {
  return context(app);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await buildReactRuntime();
  await build({...app,minify:true});
  const temp=mkdtempSync(join(tmpdir(),'qualivern-render-'));
  try {
    const outfile=join(temp,'prerender.cjs');
    await build({absWorkingDir:root,entryPoints:['web/src/prerender.jsx'],bundle:true,platform:'node',format:'cjs',jsx:'automatic',outfile,define:{'process.env.NODE_ENV':'"production"'}});
    createRequire(import.meta.url)(outfile).renderPages(join(root,'web'),process.env.CAREER_CANONICAL_ORIGIN||'https://qualivern.onrender.com');
  } finally {rmSync(temp,{recursive:true,force:true});}
}
