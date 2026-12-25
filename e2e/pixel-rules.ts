export type Rgb = readonly [number, number, number];

export type Region = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };

export type RuleQuery = Region & { readonly colour: Rgb };

export type Query = { readonly rules: readonly RuleQuery[]; readonly hairline: Region };

export type Seen = { readonly rules: readonly boolean[]; readonly hairline: boolean };

export function parseRgb(colour: string): Rgb {
  const [r = 0, g = 0, b = 0] = [...colour.matchAll(/\d+(?:\.\d+)?/gu)].map(([each]) => Number(each));
  return [r, g, b];
}

export const pixelProbeSource = (png: string, query: Query): string => `(async () => {
  const query = ${JSON.stringify(query)};
  const blob = await (await fetch('data:image/png;base64,${png}')).blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
  const at = (x, y) => context.getImageData(Math.round(x), Math.round(y), 1, 1).data;
  const near = (pixel, colour, tolerance) => [0, 1, 2].every((i) => Math.abs(pixel[i] - colour[i]) <= tolerance);
  const rows = (region) => {
    const found = [];
    for (let y = Math.ceil(region.y0); y < region.y1; y += 1) found.push(y);
    return found;
  };
  const columns = (region) => {
    const found = [];
    for (let x = Math.ceil(region.x0); x < region.x1; x += 1) found.push(x);
    return found;
  };
  const share = (cells, test) => cells.filter(test).length / Math.max(cells.length, 1);
  const rules = query.rules.map((rule) =>
    rows(rule).some((y) => share(columns(rule), (x) => near(at(x, y), rule.colour, 32)) >= 0.9),
  );
  const hairlineColumns = columns(query.hairline);
  const hairlineRows = rows(query.hairline);
  const counts = new Map();
  for (const x of hairlineColumns) {
    const p = at(x, query.hairline.y0 + 0.5);
    const key = p[0] + ',' + p[1] + ',' + p[2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const background = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
  const hairline = hairlineColumns.some(
    (x) => share(hairlineRows, (y) => !near(at(x, y), background, 6)) >= 0.9,
  );
  return { rules, hairline };
})()`;

export const largestShadeDifferenceSource = (one: Buffer, other: Buffer): string => `(async () => {
  const read = async (png) => {
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  };
  const a = await read('${one.toString('base64')}');
  const b = await read('${other.toString('base64')}');
  if (a.width !== b.width || a.height !== b.height) return 255;
  return a.data.reduce((largest, shade, i) => Math.max(largest, Math.abs(shade - b.data[i])), 0);
})()`;
