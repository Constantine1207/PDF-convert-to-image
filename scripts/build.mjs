import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const path = value => fileURLToPath(new URL(value, root));
await rm(path('dist'), { recursive: true, force: true });
await cp(path('web'), path('dist'), { recursive: true });
const target = path('dist/vendor');
await mkdir(target);
const pdf = 'node_modules/pdfjs-dist/';
for (const name of ['cmaps', 'iccs', 'standard_fonts', 'wasm', 'LICENSE']) {
  await cp(path(pdf + name), target + '/' + name, { recursive: true });
}
for (const name of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
  await cp(path(pdf + 'build/' + name), target + '/' + name);
}
await cp(path('node_modules/jszip/dist/jszip.min.js'), target + '/jszip.min.js');
await cp(path('node_modules/jszip/LICENSE.markdown'), target + '/JSZip-LICENSE.md');
await cp(path('LICENSE'), path('dist/LICENSE.txt'));
const notices = {
  'core-util-is': 'LICENSE', immediate: 'LICENSE.txt', inherits: 'LICENSE', isarray: 'README.md',
  lie: 'license.md', pako: 'LICENSE', 'process-nextick-args': 'license.md', 'readable-stream': 'LICENSE',
  'safe-buffer': 'LICENSE', setimmediate: 'LICENSE.txt', string_decoder: 'LICENSE', 'util-deprecate': 'LICENSE',
};
await mkdir(target + '/licenses');
for (const [name, file] of Object.entries(notices)) {
  await cp(path('node_modules/' + name + '/' + file), target + '/licenses/' + name + '.txt');
}
