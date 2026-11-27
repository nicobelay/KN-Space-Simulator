// Empaqueta la app web en un único HTML y genera el módulo para la app móvil.
// Uso: node build.mjs   (requiere esbuild: npm i -D esbuild)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const r = await build({
  entryPoints: [resolve(here, 'src/main.ts')],
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2019',
  outdir: 'out', loader: { '.css': 'css', '.png': 'dataurl' },
});
const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = r.outputFiles.find((f) => f.path.endsWith('.css')).text;
const html = readFileSync(resolve(here, 'index.template.html'), 'utf8')
  .replaceAll('__FAVICON__', () => 'data:image/png;base64,' + readFileSync(resolve(here, 'assets/kn-favicon.png')).toString('base64'))
  .replace('/*__CSS__*/', () => css)
  .replace('/*__JS__*/', () => js.replace(/<\/script/gi, '<\\/script'));
mkdirSync(resolve(here, 'dist'), { recursive: true });
writeFileSync(resolve(here, 'dist/kn-space-simulator.html'), html);
const mod = `// Archivo generado por web/build.mjs — no editar a mano.\nconst html: string = ${JSON.stringify(html)};\nexport default html;\n`;
writeFileSync(resolve(here, '../app/src/simulatorHtml.ts'), mod);
console.log(`OK · ${(html.length / 1024).toFixed(0)} KB → dist/kn-space-simulator.html y app/src/simulatorHtml.ts`);
