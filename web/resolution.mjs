// PDF.js returns the rotated page size in points, including the PDF UserUnit.
export function pixels(value) {
  return Math.max(1, Math.ceil(value - 4 * Number.EPSILON * value));
}

export function outputPlan(width, height, target) {
  if (![width, height, target].every(n => Number.isFinite(n) && n > 0)) {
    throw Error('请检查页面尺寸和分辨率。');
  }
  function dimensions(dpi) {
    const scale = dpi / 72;
    return { dpi, scale, width: pixels(width * scale), height: pixels(height * scale) };
  }
  function fits(plan) {
    return Math.max(plan.width, plan.height) <= 16384 && plan.width * plan.height <= 64000000;
  }
  const requested = dimensions(target);
  if (fits(requested)) return requested;

  // Check rounded pixel dimensions, including at the exact image-area boundary.
  // Some engineering files use a large UserUnit and require a scale below 1 DPI.
  let step = 1;
  while (!fits(dimensions(step))) step /= 10;
  let low = 1;
  let high = Math.floor(Math.min(target, 16384 * 72 / Math.max(width, height)) / step);
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (fits(dimensions(mid * step))) low = mid;
    else high = mid - 1;
  }
  return dimensions(low * step);
}
