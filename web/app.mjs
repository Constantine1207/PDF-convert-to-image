import { getDocument, GlobalWorkerOptions } from './vendor/pdf.min.mjs';
import { encode, parsePages } from './image.mjs';

const $ = id => document.getElementById(id);
const assets = new URL('./vendor/', import.meta.url).href;
GlobalWorkerOptions.workerSrc = assets + 'pdf.worker.min.mjs';
let doc, pageNumber = 1, basename = '', busy = false, pageSize = null;
const format = () => document.querySelector('[name=format]:checked').value;
const pixels = value => Math.max(1, Math.ceil(value - 4 * Number.EPSILON * value));
const hints = { jpg: '文件较小，适合照片和日常分享。', png: '无损压缩，适合线稿、文字和工程图。', bmp: '24 位无压缩位图，导出文件较大。' };

function message(value, error = false) {
  $('status').textContent = value;
  $('status').classList.toggle('error', error);
}
function update() {
  $('file').disabled = $('sample').disabled = $('settings').disabled = busy;
  $('export').disabled = busy || !doc;
  $('prev').disabled = busy || !doc || pageNumber === 1;
  $('next').disabled = busy || !doc || pageNumber === doc.numPages;
  $('pager').textContent = doc ? pageNumber + ' / ' + doc.numPages : '— / —';
  $('qualityRow').hidden = format() !== 'jpg';
  $('rangeRow').hidden = $('scope').value !== 'range';
  $('formatHint').textContent = hints[format()];
  $('qualityText').value = $('quality').value + '%';
  if (pageSize) {
    const dimensions = pageSize.map(n => pixels(n * Number($('dpi').value) / 72));
    $('size').textContent = dimensions.join(' × ') + ' px';
  }
}
async function run(action) {
  if (busy) return;
  busy = true;
  update();
  try { await action(); }
  catch (e) { message(e.message || '处理失败，请重新选择文件。', true); }
  finally { busy = false; update(); }
}
async function draw(page, canvas, scale, forBmp = false) {
  const viewport = page.getViewport({ scale });
  const w = pixels(viewport.width), h = pixels(viewport.height);
  if (w * h > 64e6 || Math.max(w, h) > 16384) throw Error('此页输出尺寸超过上限，请降低 DPI 或缩小原始页面。');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: forBmp });
  await page.render({ canvasContext: ctx, canvas, viewport, background: '#ffffff' }).promise;
}
async function preview(n) {
  const page = await doc.getPage(n);
  const size = page.getViewport({ scale: 1 });
  await draw(page, $('preview'), Math.min(960 / size.width, 800 / size.height));
  pageSize = [size.width, size.height];
  pageNumber = n;
  $('empty').hidden = true;
  $('preview').hidden = false;
  page.cleanup();
  update();
}
async function load(file) {
  message('正在打开 PDF…');
  const input = file ? { data: new Uint8Array(await file.arrayBuffer()) } : { url: './sample.pdf' };
  const task = getDocument({ ...input, isEvalSupported: false, cMapUrl: assets + 'cmaps/', cMapPacked: true,
    standardFontDataUrl: assets + 'standard_fonts/', wasmUrl: assets + 'wasm/', iccUrl: assets + 'iccs/' });
  task.onPassword = (respond, reason) => {
    const pw = window.prompt(reason === 2 ? '密码有误，请重新输入。' : '请输入 PDF 打开密码。');
    respond(pw === null ? new Error('已取消打开加密文件。') : pw);
  };
  let next;
  try { next = await task.promise; }
  catch (error) { await task.destroy(); throw Error(error.name === 'InvalidPDFException' ? '无法读取此 PDF，请检查文件是否损坏。' : error.message); }
  if (doc) await doc.destroy();
  doc = next;
  pageNumber = 1;
  pageSize = null;
  $('preview').hidden = true;
  $('empty').hidden = false;
  $('size').textContent = '页面尺寸';
  const name = file?.name ?? '示例图纸.pdf';
  basename = name.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_') || 'PDF';
  $('fileInfo').textContent = name + ' · ' + doc.numPages + ' 页';
  $('range').value = '';
  await preview(1);
  message('');
}
function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function exportPages() {
  const pages = $('scope').value === 'current' ? [pageNumber] : $('scope').value === 'range' ?
    parsePages($('range').value, doc.numPages) : Array.from({ length: doc.numPages }, (_, i) => i + 1);
  const ext = format(), dpi = Number($('dpi').value);
  const zip = pages.length > 1 ? new window.JSZip() : null;
  const canvas = document.createElement('canvas');
  let total = 0;
  try {
    for (const [i, n] of pages.entries()) {
      message('正在渲染第 ' + n + ' 页（' + (i + 1) + ' / ' + pages.length + '）…');
      const page = await doc.getPage(n);
      let blob;
      try {
        await draw(page, canvas, dpi / 72, ext === 'bmp');
        blob = await encode(canvas, ext, dpi, Number($('quality').value) / 100);
      } finally { page.cleanup(); canvas.width = canvas.height = 1; }
      const name = basename + '-p' + String(n).padStart(Math.max(3, String(doc.numPages).length), '0') + '.' + ext;
      if (zip) {
        total += blob.size;
        if (total > 256 * 1024 ** 2) throw Error('本次图片总量超过 256 MiB，请分批选择页码导出。');
        zip.file(name, blob);
      } else save(blob, name);
    }
    if (zip) {
      message('正在生成 ZIP…');
      save(await zip.generateAsync({ type: 'blob', compression: 'STORE' }), basename + '-' + dpi + 'dpi.zip');
    }
    message('已生成 ' + pages.length + ' 张图片，请查看浏览器下载。');
  } finally { canvas.width = canvas.height = 1; }
}
$('file').onchange = e => { const file = e.target.files[0]; e.target.value = ''; if (file) run(() => load(file)); };
$('drop').ondragover = e => { e.preventDefault(); if (!busy) $('drop').classList.add('over'); };
$('drop').ondragleave = () => $('drop').classList.remove('over');
$('drop').ondrop = e => {
  e.preventDefault(); $('drop').classList.remove('over');
  if (busy) return;
  if (e.dataTransfer.files.length !== 1) return message('请每次选择一个 PDF。', true);
  run(() => load(e.dataTransfer.files[0]));
};
$('sample').onclick = () => run(() => load(null));
$('prev').onclick = () => run(() => preview(pageNumber - 1));
$('next').onclick = () => run(() => preview(pageNumber + 1));
$('export').onclick = () => run(exportPages);
$('settings').oninput = update;
update();
