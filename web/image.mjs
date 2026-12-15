export function parsePages(value, count) {
  const selected = new Set();
  for (const token of value.replaceAll('，', ',').split(',')) {
    const match = /^\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*$/.exec(token);
    if (!match) throw Error('请按 1-3, 5 的格式填写页码。');
    const first = Number(match[1]), last = Number(match[2] ?? match[1]);
    if (first < 1 || last > count || last < first) throw Error('页码超出范围或顺序有误。');
    for (let page = first; page <= last; page++) selected.add(page);
  }
  return Array.from(selected).sort((a, b) => a - b);
}

function bmp(canvas, dpi) {
  const { width, height } = canvas;
  const stride = Math.ceil(3 * width / 4) * 4;
  const pixels = new Uint8Array(stride * height);
  const header = new Uint8Array(54);
  const view = new DataView(header.buffer);
  header.set([66, 77]);
  for (const [offset, value] of [[2, 54 + pixels.length], [10, 54], [14, 40], [18, width], [22, height], [34, pixels.length], [38, Math.round(dpi / .0254)], [42, Math.round(dpi / .0254)]]) {
    view.setUint32(offset, value, true);
  }
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  const ctx = canvas.getContext('2d');
  for (let top = 0; top < height; top += 64) {
    const rows = Math.min(64, height - top);
    const { data } = ctx.getImageData(0, top, width, rows);
    for (let y = 0; y < rows; y++) {
      let dest = (height - 1 - top - y) * stride;
      let src = y * width * 4;
      for (let x = 0; x < width; x++, src += 4) {
        pixels[dest++] = data[src + 2];
        pixels[dest++] = data[src + 1];
        pixels[dest++] = data[src];
      }
    }
  }
  return new Blob([header, pixels], { type: 'image/bmp' });
}

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

async function pngDensity(blob, dpi) {
  const data = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(data.buffer);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4); // pHYs
  dv.setUint32(8, Math.round(dpi / .0254));
  dv.setUint32(12, Math.round(dpi / .0254));
  chunk[16] = 1;
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  for (let pos = 8; pos + 12 <= data.length; ) {
    const length = view.getUint32(pos), type = view.getUint32(pos + 4);
    if (type === 0x70485973 || type === 0x49444154) {
      const next = type === 0x70485973 ? pos + length + 12 : pos;
      return new Blob([blob.slice(0, pos), chunk, blob.slice(next)], { type: 'image/png' });
    }
    pos += length + 12;
  }
  throw Error('无法写入 PNG 分辨率。');
}

async function jpegDensity(blob, dpi) {
  const head = new Uint8Array(await blob.slice(0, 18).arrayBuffer());
  // JFIF stores integer density. Below 1 DPI use square pixels with unspecified units.
  const density = dpi < 1 ? new Uint8Array([0, 0, 1, 0, 1]) :
    new Uint8Array([1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255]);
  if (head[2] === 255 && head[3] === 224 && String.fromCharCode(...head.slice(6, 11)) === 'JFIF\0') {
    return new Blob([blob.slice(0, 13), density, blob.slice(18)], { type: 'image/jpeg' });
  }
  const jfif = Uint8Array.of(255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, ...density, 0, 0);
  return new Blob([blob.slice(0, 2), jfif, blob.slice(2)], { type: 'image/jpeg' });
}

export async function encode(canvas, format, dpi, quality) {
  if (format === 'bmp') return bmp(canvas, dpi);
  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise(resolve => canvas.toBlob(resolve, mime, quality));
  if (!blob || blob.type !== mime) throw new RangeError('浏览器无法编码此图片，请降低 DPI 重试。');
  return format === 'jpg' ? jpegDensity(blob, dpi) : pngDensity(blob, dpi);
}
