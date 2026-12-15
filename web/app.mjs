import { outputPlan, pixels } from './resolution.mjs';
import { getDocument, GlobalWorkerOptions } from './vendor/pdf.min.mjs';
import { encode, parsePages } from './image.mjs';

const $ = id => document.getElementById(id);
const assets = new URL('./vendor/', import.meta.url).href;
GlobalWorkerOptions.workerSrc = assets + 'pdf.worker.min.mjs';
let doc, pageNumber = 1, basename = '', busy = false, pageSize = null;
const format = () => document.querySelector('[name=format]:checked').value;
function requestedDpi() {
  if ($('dpi').value !== 'custom') return Number($('dpi').value);
  const value = $('customDpi').valueAsNumber;
  return Number.isInteger(value) && value >= 1 && value <= 2400 ? value : null;
}

function dpiLabel(value) {
  return Number(value.toPrecision(6)) + ' DPI';
}

function updateResolution() {
  const custom = $('dpi').value === 'custom';
  $('customRow').hidden = !custom;
  const target = requestedDpi();
  const hint = $('dpiHint');
  $('export').disabled = busy || !doc || !target;
  $('customDpi').setAttribute('aria-invalid', String(!target));
  hint.className = '';
  if (!target) {
    hint.className = 'error';
    hint.textContent = '请输入 1 至 2400 之间的整数。';
    $('size').textContent = '—';
    return;
  }
  const plan = pageSize && outputPlan(...pageSize, target);
  $('size').textContent = plan ? plan.width + ' × ' + plan.height + ' px' : '页面尺寸';
  if (plan && plan.dpi < target) {
    hint.className = 'adjusted';
    hint.textContent = '第 ' + pageNumber + ' 页尺寸过大，已从 ' + dpiLabel(target) +
      ' 自动调至 ' + dpiLabel(plan.dpi) + '。将完整保留此页，其他页单独计算。';
  } else {
    const prefix = plan ? '当前页 ' + dpiLabel(plan.dpi) + '。' : '';
    hint.textContent = prefix + (custom ? '可输入 1–2400 的整数。' : '') + '超大页面会自动降低 DPI。';
  }
}
const hints = { jpg: '文件较小，适合照片和日常分享。', png: '无损压缩，适合线稿、文字和工程图。', bmp: '24 位无压缩位图，导出文件较大。' };

function message(value, error = false) {
  $('status').textContent = value;
  $('status').classList.toggle('error', error);
}
function update() {
  $('file').disabled = $('sample').disabled = $('settings').disabled = busy;
  updateResolution();
  $('prev').disabled = busy || !doc || pageNumber === 1;
  $('next').disabled = busy || !doc || pageNumber === doc.numPages;
  $('pager').textContent = doc ? pageNumber + ' / ' + doc.numPages : '— / —';
  $('qualityRow').hidden = format() !== 'jpg';
  $('rangeRow').hidden = $('scope').value !== 'range';
  $('formatHint').textContent = hints[format()];
  $('qualityText').value = $('quality').value + '%';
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
  if (w * h > 64e6 || Math.max(w, h) > 16384) throw new RangeError('页面超出画布范围。');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: forBmp });
  if (!ctx || ctx.isContextLost?.()) throw new RangeError('画布内存不足。');
  await page.render({ canvasContext: ctx, canvas, viewport, background: '#ffffff' }).promise;
  if (ctx.isContextLost?.()) throw new RangeError('画布内存不足。');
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
async function renderImage(page, target, ext, quality) {
  const size = page.getViewport({ scale: 1 });
  let plan = outputPlan(size.width, size.height, target);
  for (let attempt = 0; ; attempt++) {
    const canvas = document.createElement('canvas');
    try {
      await draw(page, canvas, plan.scale, ext === 'bmp');
      const blob = await encode(canvas, ext, plan.dpi, quality);
      return { blob, dpi: plan.dpi };
    } catch (error) {
      const capacityError = error instanceof RangeError ||
        ['InvalidStateError', 'EncodingError', 'IndexSizeError'].includes(error.name);
      if (!capacityError || attempt >= 4) throw error;
      const next = plan.dpi >= 2 ? Math.floor(plan.dpi * 0.7) : plan.dpi / 2;
      plan = outputPlan(size.width, size.height, next);
      message('浏览器无法处理当前尺寸，正在用 ' + dpiLabel(next) + ' 重试…');
    } finally {
      canvas.width = canvas.height = 1;
    }
  }
}

async function downloadBatch(zip, number, final) {
  message('正在生成 ZIP…');
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  const name = basename + '-part' + number + '.zip';
  if (number === 1 && final) {
    save(blob, basename + '.zip');
    return;
  }
  message('图片较大，已分批打包。请下载第 ' + number + ' 批' + (final ? '（最后一批）。' : '后继续。'));
  $('parts').hidden = false;
  $('partSave').textContent = final ? '下载最后一批 ZIP' : '下载本批 ZIP 并继续';
  $('partSave').focus();
  await new Promise(resolve => {
    $('partSave').onclick = () => {
      save(blob, name);
      $('parts').hidden = true;
      $('partSave').onclick = null;
      resolve();
    };
  });
}

async function exportPages() {
  const pages = $('scope').value === 'current' ? [pageNumber] : $('scope').value === 'range' ?
    parsePages($('range').value, doc.numPages) : Array.from({ length: doc.numPages }, (_, i) => i + 1);
  const target = requestedDpi();
  if (!target) throw Error('请填写有效的自定义 DPI。');
  const ext = format();
  const quality = Number($('quality').value) / 100;
  let zip = pages.length > 1 ? new window.JSZip() : null;
  let total = 0, batch = 1, adjusted = 0, lowest = target;
  for (const [i, n] of pages.entries()) {
    message('正在渲染第 ' + n + ' 页（' + (i + 1) + ' / ' + pages.length + '）…');
    const page = await doc.getPage(n);
    let image;
    try {
      image = await renderImage(page, target, ext, quality);
    } finally {
      page.cleanup();
    }
    const { blob, dpi } = image;
    if (dpi < target) adjusted++;
    lowest = Math.min(lowest, dpi);
    const suffix = dpi < target ? '-' + Number(dpi.toPrecision(6)) + 'dpi' : '';
    const name = basename + '-p' + String(n).padStart(Math.max(3, String(doc.numPages).length), '0') + suffix + '.' + ext;
    if (zip) {
      if (total && total + blob.size > 256 * 1024 ** 2) {
        await downloadBatch(zip, batch++, false);
        zip = new window.JSZip();
        total = 0;
      }
      total += blob.size;
      zip.file(name, blob);
    } else {
      save(blob, name);
    }
  }
  if (zip) await downloadBatch(zip, batch, true);
  const detail = adjusted ? '其中 ' + adjusted + ' 页已自动降至适合的分辨率，最低 ' + dpiLabel(lowest) + '。' : '';
  message('已生成 ' + pages.length + ' 张图片。' + detail + '请查看浏览器下载。');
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
$('settings').oninput = () => { message(''); update(); };
update();
